#!/usr/bin/env node
/**
 * sync-images.mjs — push public/images/*.{png,jpg,jpeg,webp} to Cloudflare
 * Images and refresh src/lib/image-manifest.json.
 *
 * Run it locally whenever raster images change, then commit the updated
 * manifest. CI never runs this (no token there); it just consumes the
 * committed manifest, and the loader falls back to the /public originals for
 * anything the manifest doesn't cover.
 *
 *   CF_ACCOUNT_ID=xxx CF_IMAGES_TOKEN=yyy npm run images:sync
 *
 *   CF_ACCOUNT_ID    Cloudflare account id (dashboard URL, or `wrangler whoami`)
 *   CF_IMAGES_TOKEN  API token with "Account › Cloudflare Images › Edit"
 *
 * SVGs, /public/reels, /public/media and /public/video stay on GitHub Pages and are left untouched.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const IMAGES_DIR = join(ROOT, "public", "images");
const MANIFEST_PATH = join(ROOT, "src", "lib", "image-manifest.json");
const RASTER = /\.(png|jpe?g|webp)$/i;

const ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const TOKEN = process.env.CF_IMAGES_TOKEN;
if (!ACCOUNT_ID || !TOKEN) {
  console.error(
    "Missing CF_ACCOUNT_ID and/or CF_IMAGES_TOKEN.\n" +
      "  CF_ACCOUNT_ID=xxx CF_IMAGES_TOKEN=yyy npm run images:sync",
  );
  process.exit(1);
}

const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/images/v1`;
const authHeader = { Authorization: `Bearer ${TOKEN}` };

/** All raster files under public/images, as posix paths relative to that dir. */
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(abs));
    else if (RASTER.test(entry.name)) out.push(abs);
  }
  return out;
}

/** "/images/products/foo bar 1.png" -> "images/products/foo-bar-1.png" */
function toId(srcKey) {
  return srcKey
    .replace(/^\/+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9/._-]+/g, "-")
    .replace(/-+/g, "-");
}

function sha1(buf) {
  return createHash("sha1").update(buf).digest("hex");
}

async function cf(method, path = "", body, headers) {
  const res = await fetch(API + path, {
    method,
    headers: { ...authHeader, ...headers },
    body,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok && json.success !== false, status: res.status, json };
}

async function deleteImage(id) {
  const { ok, status } = await cf("DELETE", `/${encodeURIComponent(id)}`);
  // 404 == already gone, that's fine
  if (!ok && status !== 404) {
    throw new Error(`delete ${id} failed (HTTP ${status})`);
  }
}

async function uploadImage(id, buf, filename) {
  const form = new FormData();
  form.append("id", id);
  form.append("requireSignedURLs", "false");
  form.append("file", new Blob([buf]), filename);
  const { ok, status, json } = await cf("POST", "", form);
  if (!ok) {
    throw new Error(
      `upload ${id} failed (HTTP ${status}): ${JSON.stringify(json.errors ?? json)}`,
    );
  }
  return json.result; // { id, variants: ["https://imagedelivery.net/<hash>/<id>/public", ...] }
}

/**
 * Какие картинки уже лежат в Cloudflare Images (их id). Фото сайта магазина получают постоянный id из адреса, поэтому
 * уже загруженное узнаём по списку и не перезаливаем, даже если манифест с прошлой выкладки не сохранился (выкладка
 * упала или её коммит манифеста отклонён) — иначе каждая выкладка ~10–14 минут заново заливала ~300 фото.
 * Список не получен — пустой набор (заливаем, как раньше).
 */
async function existingIds() {
  const ids = new Set();
  const v2 = API.replace(/\/v1$/, "/v2");
  let token = "";
  try {
    for (let page = 0; page < 50; page++) {
      const res = await fetch(`${v2}?per_page=10000${token ? `&continuation_token=${encodeURIComponent(token)}` : ""}`, { headers: authHeader });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(`HTTP ${res.status}`);
      for (const im of json.result?.images ?? []) if (im?.id) ids.add(im.id);
      token = json.result?.continuation_token ?? "";
      if (!token) break;
    }
  } catch (e) {
    console.log(`  список картинок Cloudflare не получен (${e.message}) — заливаем как раньше`);
    return new Set();
  }
  return ids;
}

// ---------------------------------------------------------------------------

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
const inCloudflare = await existingIds();
console.log(`  в Cloudflare Images уже ${inCloudflare.size} картинок`);
manifest.ids ??= {};
manifest.digests ??= {};

const files = walk(IMAGES_DIR).sort();
const seen = new Set();
let uploaded = 0;
let skipped = 0;
let pruned = 0;
const LOCAL_GIVE_UP = 5;
let localFailedInRow = 0;
let localSkipped = 0;

for (const abs of files) {
  const rel = relative(IMAGES_DIR, abs).split(/[\\/]/).join(posix.sep);
  const srcKey = `/images/${rel}`;
  seen.add(srcKey);

  const buf = readFileSync(abs);
  const digest = sha1(buf);
  const sizeKb = Math.round(statSync(abs).size / 1024);

  if (manifest.digests[srcKey] === digest && manifest.ids[srcKey]) {
    skipped++;
    continue;
  }

  // Cloudflare отказывает подряд (истёк ключ, кончилась квота) — дальше не пробуем: файл останется без записи
  // в манифесте, и сайт возьмёт его прямо с Pages (как без Cloudflare). Выкладка не падает (2026-12-11: три
  // выкладки подряд упали на этом шаге, и сайт не обновлялся).
  if (localFailedInRow >= LOCAL_GIVE_UP) {
    localSkipped++;
    continue;
  }

  const id = toId(srcKey);
  process.stdout.write(`  ↑ ${srcKey}  (${sizeKb} KB) … `);
  // Always delete-before-upload, not just when the manifest already knew
  // about this id. deleteImage() treats 404 as a no-op, so this is free
  // when the id is genuinely new — and it self-heals the case where a
  // prior run uploaded to Cloudflare but got interrupted (e.g. a push
  // race) before committing the manifest, which otherwise makes the next
  // upload fail with "already exists" and blocks the whole deploy.
  let result;
  try {
    await deleteImage(manifest.ids[srcKey] ?? id);
    result = await uploadImage(id, buf, rel);
    localFailedInRow = 0;
  } catch (e) {
    localFailedInRow++;
    localSkipped++;
    console.log(`пропущено (${e.message})`);
    if (localFailedInRow >= LOCAL_GIVE_UP) console.log(`  ${LOCAL_GIVE_UP} отказов Cloudflare подряд — остальные картинки не загружаем, сайт возьмёт их с Pages`);
    continue;
  }

  manifest.ids[srcKey] = result.id;
  manifest.digests[srcKey] = digest;

  const sample = result.variants?.[0] ?? "";
  const m = sample.match(/imagedelivery\.net\/([^/]+)\//);
  if (m && manifest.accountHash !== m[1]) manifest.accountHash = m[1];

  uploaded++;
  console.log("ok");
}

// Фото товаров с сайта магазина России (превью карточки, один запасной кадр и пэкшоты фасовок из content/ru/catalog.index.json) —
// загрузкой по URL: Cloudflare забирает картинку сам, а сайт берёт её ресайзом и в WebP/AVIF (format=auto), а не
// полноразмерную с ru.coral.club. Ключ манифеста — адрес картинки (его же видит загрузчик next/image).
async function uploadFromUrl(id, url) {
  const form = new FormData();
  form.append("id", id);
  form.append("requireSignedURLs", "false");
  form.append("url", url);
  const { ok, status, json } = await cf("POST", "", form);
  if (!ok) throw new Error(`upload ${url} failed (HTTP ${status}): ${JSON.stringify(json.errors ?? json)}`);
  return json.result;
}
const ruIndex = join(ROOT, "content", "ru", "catalog.index.json");
let remote = 0;
let known = 0;
// Cloudflare не всегда может забрать картинку с сайта магазина (ru.coral.club): тогда каждая из ~300 попыток падает,
// и выкладка теряет на этом ~14 минут. После REMOTE_GIVE_UP неудач подряд — попытки по ссылкам на неделю прекращаются
// (manifest.remoteRetryAfter), картинки остаются с сайта магазина, как и без загрузки.
const REMOTE_GIVE_UP = 5;
const REMOTE_OFF = true;
const remotePaused = manifest.remoteRetryAfter && Date.now() < Date.parse(manifest.remoteRetryAfter);
let failedInRow = 0;
try {
  const { products = [] } = JSON.parse(readFileSync(ruIndex, "utf8"));
  const urls = [...new Set(products.flatMap((p) => [p.preview, ...(p.pictures ?? []), ...(p.variants ?? []).map((v) => v.preview)]).filter((u) => /^https:\/\//.test(u ?? "")))];
  if (remotePaused) console.log(`  картинки сайта магазина: загрузка по ссылкам на паузе до ${manifest.remoteRetryAfter}`);
  for (const url of urls) {
    seen.add(url);
    // фото сайта Coral Club сайт берёт прямо с ru.coral.club (cf-image-loader) — в Cloudflare их больше не копируем;
    // уже загруженные не удаляем (seen), просто не используем
    if (REMOTE_OFF || manifest.ids[url] || remotePaused || failedInRow >= REMOTE_GIVE_UP) continue;
    const id = `ru-site/${sha1(Buffer.from(url)).slice(0, 20)}`;
    // уже в Cloudflare (залита прошлой выкладкой) — только записать в манифест, без перезаливки
    if (inCloudflare.has(id)) {
      manifest.ids[url] = id;
      known++;
      continue;
    }
    process.stdout.write(`  ↑ ${url} … `);
    try {
      await deleteImage(id);
      const result = await uploadFromUrl(id, url);
      manifest.ids[url] = result.id;
      remote++;
      failedInRow = 0;
      console.log("ok");
    } catch (e) {
      // одна недоступная картинка сайта не роняет выкладку: она останется с сайта, как раньше
      failedInRow++;
      console.log(`пропущено (${e.message})`);
    }
  }
  if (failedInRow >= REMOTE_GIVE_UP) {
    manifest.remoteRetryAfter = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    console.log(`  картинки сайта магазина: ${REMOTE_GIVE_UP} неудач подряд — загрузка по ссылкам на паузе до ${manifest.remoteRetryAfter}`);
  } else if (!remotePaused && manifest.remoteRetryAfter) delete manifest.remoteRetryAfter;
} catch {
  /* индекса каталога России нет — только локальные картинки */
}

// Drop (and delete remotely) entries whose file was removed.
for (const srcKey of Object.keys(manifest.ids)) {
  if (seen.has(srcKey)) continue;
  console.log(`  ✕ ${srcKey}  (file gone — removing)`);
  try {
    await deleteImage(manifest.ids[srcKey]);
  } catch (e) {
    console.log(`    не удалено в Cloudflare (${e.message}) — из манифеста убираем всё равно`);
  }
  delete manifest.ids[srcKey];
  delete manifest.digests[srcKey];
  pruned++;
}

// Stable, diff-friendly output.
const sortKeys = (o) =>
  Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
manifest.ids = sortKeys(manifest.ids);
manifest.digests = sortKeys(manifest.digests);
writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");

console.log(
  `\naccountHash: ${manifest.accountHash || "(none yet)"}` +
    `\nuploaded ${uploaded}, from site ${remote}, already in Cloudflare ${known}, skipped ${skipped}, pruned ${pruned}, not uploaded (Cloudflare refused) ${localSkipped}` +
    `\nmanifest → ${relative(ROOT, MANIFEST_PATH)}`,
);
if (!manifest.accountHash) {
  console.log(
    "\nNote: enable Images → Variants → \"Flexible variants\" in the Cloudflare\n" +
      "dashboard, or the resized URLs will 404.",
  );
}
if (localSkipped) {
  console.log(`::warning::Cloudflare Images отказал: ${localSkipped} картинок не загружено, сайт возьмёт их с Pages. Проверьте CF_IMAGES_TOKEN и квоту.`);
}
