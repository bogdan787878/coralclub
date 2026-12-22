#!/usr/bin/env node
/**
 * Отдельная сборка магазина России — только его страницы, без остального сайта.
 *
 *   npm run build:ru                       # сайт в корне домена
 *   RU_BASE_PATH=/shop npm run build:ru    # сайт в папке /shop
 *
 * Результат: dist/ru/ — выложить СОДЕРЖИМОЕ в корень сайта (или в папку RU_BASE_PATH), и dist/ru.zip.
 *
 * Что делает:
 *  1. next build с DEPLOY_TARGET=ru: маршруты — только файлы *.ru.tsx (главная, товар, корзина, вход, оформление);
 *     «Друга клуба», ЛК, лабораторий, прототипов и магазина США в сборке нет;
 *  2. из public/ оставляет только то, на что страницы и их код действительно ссылаются;
 *  3. проверяет, что все локальные ссылки и файлы страниц есть в сборке, и что маршрутов ровно столько, сколько
 *     у магазина России.
 *
 * Магазин США — та же сборка на рынке США (SHOP_MARKET=us, npm run build:us): страницы те же, тексты английские,
 * каталог, цены и наличие — США (content/us), оформление — шлюз Cloudflare. Base path по умолчанию /us,
 * результат — dist/us и dist/us.zip; ролики сообщества (public/reels) остаются.
 *
 * Шлюзу чек-аута нужен адрес сайта в ALLOWED_ORIGINS (packages/gateway/wrangler.toml), иначе вход, регистрация и
 * оформление с нового домена работать не будут.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const US = process.env.SHOP_MARKET === "us";
const NAME = US ? "us" : "ru";
const BASE = (process.env.RU_BASE_PATH ?? (US ? "/us" : "")).replace(/\/+$/, "");
// next build пишет в dist/ru-build (distDir в next.config.ts); сборка США потом переезжает в свою папку
const NEXT_OUT = path.join(ROOT, "dist/ru-build");
const BUILD = path.join(ROOT, `dist/${NAME}-build`);
const OUT = path.join(ROOT, `dist/${NAME}`);

const run = (cmd, args, env = {}) => execFileSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env }, cwd: ROOT });

function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p));
  }
  return out;
}

// 1 ── сборка
rmSync(NEXT_OUT, { recursive: true, force: true });
rmSync(BUILD, { recursive: true, force: true });
rmSync(OUT, { recursive: true, force: true });
// свежий каталог перед каждой выкладкой (GitHub Actions): новые товары витрины и акций главной сайта появляются сами,
// со своими страницами. Не ответило (канон или API) — собираем с закоммиченным каталогом. Локально — по RU_SYNC=1.
if (process.env.CI || process.env.RU_SYNC === "1") {
  try {
    run("node", [US ? "scripts/sync-us-catalog.mjs" : "scripts/sync-ru-catalog.mjs"]);
  } catch {
    console.warn(`! каталог не обновился — сборка с закоммиченным content/${NAME}/catalog.json`);
  }
}
run("npm", ["run", "gen"]);
run("npm", ["run", "mfe"]); // Layout и корзина (public/layout, public/cart)
run("npx", ["next", "build"], { DEPLOY_TARGET: "ru", RU_BASE_PATH: BASE, NEXT_PUBLIC_IMG_VARIANTS: "1", NEXT_PUBLIC_MARKET: US ? "us" : "" });
// next build пишет типы маршрутов этой сборки в общий .next/types — вернуть типы основного сайта
run("npx", ["next", "typegen"]);
if (!existsSync(NEXT_OUT)) throw new Error(`нет результата сборки в ${NEXT_OUT}`);
if (US) renameSync(NEXT_OUT, BUILD);

// 2 ── из public/ — только то, на что ссылаются
const textFiles = walk(BUILD).filter((f) => /\.(html|txt|js|css|json)$/.test(f));
// таблица Cloudflare Images (если ещё попала в код) — пары «путь: id» всего сайта; это не ссылка, убираем
const corpus = textFiles
  .map((f) => readFileSync(path.join(BUILD, f), "utf8"))
  .join("\n")
  .replace(/"\/images\/[^"]*":"[^"]*"/g, "");
const spellings = (rel) => new Set([rel, encodeURI(rel), rel.replaceAll(" ", "%20"), rel.split("/").map(encodeURIComponent).join("/")]);
// путь, собранный в коде из папки и имени (`/images/badges/${icon}.svg`): в коде есть только папка — её файлы оставляем
// (папки второго уровня и глубже: «/images/» целиком не в счёт)
const inUsedDir = (rel) => {
  const dir = rel.slice(0, rel.lastIndexOf("/") + 1);
  return dir.split("/").length > 3 && [`"${dir}`, `'${dir}`, `\`${dir}`].some((v) => corpus.includes(v));
};
const isUsed = (rel) => [...spellings(rel)].some((v) => corpus.includes(v)) || inUsedDir(rel);
let removed = 0;
for (const f of walk(BUILD)) {
  const rel = "/" + f.split(path.sep).join("/");
  if (!/^\/(images|media|fonts|reels|admin|icons|video|videos)\//.test(rel)) continue;
  if (rel === "/fonts/README.md" || !isUsed(rel)) {
    rmSync(path.join(BUILD, f));
    removed++;
  }
}
// папки public/, которых у магазина нет: админка CMS, ролики (у США — есть: истории сообщества), гайд по картинкам
for (const dir of US ? ["admin", "pdp-guide"] : ["admin", "reels", "pdp-guide"]) rmSync(path.join(BUILD, dir), { recursive: true, force: true });
// США: манифест «На экран Домой» — по-английски
if (US) {
  const mf = path.join(BUILD, "manifest.webmanifest");
  if (existsSync(mf)) {
    const m = JSON.parse(readFileSync(mf, "utf8"));
    Object.assign(m, { name: "Coral Club — shop", description: "The Coral Club health system: hydration, restart and personalization.", lang: "en" });
    writeFileSync(mf, JSON.stringify(m, null, 2) + "\n");
  }
}
const dropEmpty = (dir) => {
  for (const name of readdirSync(dir)) {
    const sub = path.join(dir, name);
    if (!statSync(sub).isDirectory()) continue;
    dropEmpty(sub);
    if (!readdirSync(sub).length) rmSync(sub, { recursive: true });
  }
};
dropEmpty(BUILD);
console.log(`убрано ${removed} неиспользуемых файлов public/`);

// свои картинки — WebP нескольких ширин рядом с сайтом (/_img/…), вместо Cloudflare Images
{
  const { makeVariants } = await import("./img-variants.mjs");
  const t = Date.now();
  const r = await makeVariants(BUILD);
  console.log(`картинки: ${r.images} → ${r.variants} WebP разных ширин за ${Math.round((Date.now() - t) / 1000)} с`);
}

// шрифты — по base path
if (BASE) {
  for (const f of walk(BUILD).filter((x) => x.endsWith(".css"))) {
    const p = path.join(BUILD, f);
    const css = readFileSync(p, "utf8");
    const next = css.replaceAll('url("/fonts/', `url("${BASE}/fonts/`).replaceAll("url(/fonts/", `url(${BASE}/fonts/`);
    if (next !== css) writeFileSync(p, next);
  }
}

// 3 ── проверки
mkdirSync(OUT, { recursive: true });
cpSync(BUILD, OUT, { recursive: true });
const exists = (rel) => {
  const p = path.join(OUT, rel);
  if (existsSync(p) && statSync(p).isFile()) return true;
  return existsSync(path.join(p, "index.html"));
};
const missing = new Set();
// лицензионные шрифты в сборке только при ключе FONTS_KEY (scripts/fonts.mjs); без него сайт на запасных шрифтах —
// ссылки на них не ошибка сборки, а предупреждение
const fontsHere = existsSync(path.join(ROOT, "public/fonts")) && readdirSync(path.join(ROOT, "public/fonts")).some((x) => x.endsWith(".woff2"));
let noFonts = 0;
for (const f of walk(OUT).filter((x) => x.endsWith(".html"))) {
  const html = readFileSync(path.join(OUT, f), "utf8");
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    const url = m[1];
    if (url.startsWith("//")) continue;
    if (BASE && !url.startsWith(BASE)) {
      missing.add(`${f}: ${url} (вне ${BASE})`);
      continue;
    }
    let rel = url.slice(BASE.length) || "/";
    try {
      rel = decodeURIComponent(rel);
    } catch {
      /* как есть */
    }
    if (!exists(rel)) {
      if (!fontsHere && rel.startsWith("/fonts/")) noFonts++;
      else missing.add(`${f}: ${url}`);
    }
  }
}
const pages = walk(OUT)
  .filter((f) => f.endsWith("index.html"))
  .map((f) => "/" + path.dirname(f).split(path.sep).join("/").replace(/^\.$/, ""));
const extra = pages.filter((p) => !/^\/(|product\/[^/]+|catalog|search|cart|login|checkout|checkout\/done|_not-found|404)$/.test(p));
const products = pages.filter((p) => p.startsWith("/product/")).length;
console.log(`страниц: ${pages.length} (товаров ${products}), файлов: ${walk(OUT).length}`);
if (extra.length) {
  console.error(`ЛИШНИЕ СТРАНИЦЫ:\n${extra.join("\n")}`);
  process.exitCode = 1;
}
if (noFonts) console.warn(`шрифты: в сборке нет лицензионных шрифтов (нет FONTS_KEY) — ${noFonts} ссылок на них пропущено, сайт на запасных шрифтах`);
if (missing.size) {
  console.error("НЕТ В СБОРКЕ:\n" + [...missing].slice(0, 40).join("\n"));
  process.exitCode = 1;
}

try {
  rmSync(path.join(ROOT, `dist/${NAME}.zip`), { force: true });
  execFileSync("zip", ["-qr", path.join(ROOT, `dist/${NAME}.zip`), "."], { cwd: OUT });
  console.log(`dist/${NAME}.zip записан`);
} catch {
  console.log(`zip недоступен — выкладывайте папку dist/${NAME}`);
}
