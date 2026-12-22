#!/usr/bin/env node
/**
 * Каталог магазина США → content/us/catalog.json (тот же формат, что content/ru/catalog.json)
 *
 *   node scripts/sync-us-catalog.mjs
 *
 * Источники:
 *  - API магазина США (гость, country US, language en): всё, что продаётся на витрине США (разделы каталога),
 *    английские названия, фасовки, фото, короткое описание;
 *  - канон продуктов (Product Master): фазы, домены здоровья, «красота изнутри / снаружи», наборы, форма выпуска и
 *    теги — по артикулу или английскому названию (у США свои артикулы: Гидрамакс Плюс 807201 вместо 80720);
 *    чего в каноне нет — фаза и домен по разделу каталога США;
 *  - наши картинки (content/products/*.json → carouselImages): coralId там — артикулы США.
 *
 * Форма выпуска и теги остаются ключами канона (по-русски): это ключи фильтров и значков; подписи на английском —
 * в lib/ru/market.ts. Цены и наличие сюда не пишутся — страница берёт их из API на лету (по штату покупателя).
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CANON = "https://lucidos.ru/assembler/pm/core.json";
const API = "https://api.coral.club/api/v1";
const APP = "1ec82603-8332-6dd2-9af6-4309c012a93e"; // идентификатор приложения (публичный, как у сайта)
const OUT = path.join(ROOT, "content/us/catalog.json");

/** Разделы витрины, которые магазину не нужны: мерч, литература, стартовые наборы дистрибьютора. */
const SKIP_SECTIONS = new Set([
  "branded-goods",
  "clothing-accessories",
  "butylki",
  "organayzery-gobox",
  "business-goods",
  "household-goods",
  "sporting-goods",
  "travel-goods",
  "literature",
  "distirbutor-enrollment-pack",
  "new-year",
]);

/** Раздел каталога США → домен здоровья канона (для товаров, которых нет в каноне). */
const SECTION_DOMAIN = {
  "immune-support": "immunity",
  digestion: "digestive_gut_health",
  energy: "energy",
  "cardiovascular-health": "heart_cardiovascular",
  joints: "bones_joints",
  "eye-care": "vision_eye_care",
  "weight-management": "metabolism_weight",
  "skin-hair-nails": "skin_hair_nails",
  "women-health": "reproductive_health",
  antistress: "sleep_stress",
  "memory-and-attention": "brain_focus_memory",
  "active-longevity": "healthy_aging",
  "antioxidant-protection": "healthy_aging",
  fitobar: "metabolism_weight",
};
const SECTION_PHASE = { hydration: "hydration", "minerals-for-water": "hydration", detox: "reset", "coral-detox": "reset", "coral-detox-plus": "reset", "programm-colo-vada-plus": "reset", "colo-vada-light": "reset", parashield: "reset", "parashield-plus": "reset", "parashild-k": "reset", hydramax: "hydration", "hydramax-plus": "hydration" };
const BEAUTY_OUT = new Set(["face", "body", "hair", "oral-care", "special-care", "maski-masks", "liumi", "blask"]);

/** Свои слаги, которые уже есть у страниц (галереи PDP): артикул США → слаг. */
const SLUG = {
  807201: "hydramax-plus",
  803801: "hydramax",
  2220: "coral-mine-silver",
  2221: "coral-mine",
  2141: "pentokan",
  225115: "oceanmin",
  91800: "h-500",
  803503: "coral-detox",
  803601: "coral-detox-plus",
  803201: "parashield",
  1210: "go-detox-14-day-cleanse",
};

const json = async (url, init) => {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
};
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// ── канон
const canon = await json(CANON);
const canonByCode = new Map();
const canonByEn = new Map();
for (const p of canon.products) {
  for (const c of [p.code, ...(p.codes ?? [])]) canonByCode.set(Number(c), p);
  if (p.en && !canonByEn.has(norm(p.en))) canonByEn.set(norm(p.en), p);
}

// ── наши картинки: coralId (артикул США) → слаг
const ownBySlug = new Map();
const ownByCode = new Map();
for (const f of readdirSync(path.join(ROOT, "content/products"))) {
  if (!f.endsWith(".json")) continue;
  const d = JSON.parse(readFileSync(path.join(ROOT, "content/products", f), "utf8"));
  const slug = f.slice(0, -5);
  ownBySlug.set(slug, d.carouselImages ?? []);
  if (d.coralId) ownByCode.set(Number(d.coralId), slug);
}

// ── API США, гость
const session = await json(`${API}/auth/session`, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify({ applicationToken: APP, country: "US", language: "en" }),
});
const token = session?.data?.access_token;
if (!token) throw new Error("API не открыл сессию");
const auth = { accept: "application/json", authorization: `Bearer ${token}` };

// ── разделы витрины: товар → разделы (первый — для фазы и домена)
const sections = (await json(`${API}/catalog/sections`, { headers: auth })).data ?? [];
const parentOf = new Map(sections.map((s) => [s.id, s.parent]));
const codeOfId = new Map(sections.map((s) => [s.id, s.code]));
const skipped = (s) => {
  for (let id = s.id; id; id = parentOf.get(id)) if (SKIP_SECTIONS.has(codeOfId.get(id))) return true;
  return false;
};
const listed = new Map(); // артикул → карточка API
const secsOf = new Map(); // артикул → коды разделов
const merch = new Set();
for (const s of sections) {
  let items = [];
  try {
    items = (await json(`${API}/catalog/sections/${encodeURIComponent(s.code)}`, { headers: auth })).data?.products ?? [];
  } catch {
    continue;
  }
  for (const p of items) {
    const code = Number(p.code);
    if (skipped(s)) {
      merch.add(code);
      continue;
    }
    listed.set(code, p);
    secsOf.set(code, [...(secsOf.get(code) ?? []), s.code]);
  }
}
for (const c of merch) if (!secsOf.has(c)) listed.delete(c);
console.log(`витрина США: ${listed.size} продуктов в ${sections.length} разделах`);

// ── акции и подборки главной сайта (GET /home): Promotions, Bestsellers — их товары тоже в каталог
const fromSite = new Set();
try {
  const home = await json(`${API}/home`, { headers: auth });
  for (const b of home.data ?? []) if (b.type === "PRODUCTS_CAROUSEL" || b.type === "PRODUCTS_FIXED") for (const it of b.items ?? []) if (Number(it.code) > 0) fromSite.add(Number(it.code));
} catch (e) {
  console.warn(`! главная сайта не ответила (${e.message})`);
}
const missingHome = [...fromSite].filter((c) => !listed.has(c) && !merch.has(c));
for (let i = 0; i < missingHome.length; i += 40) {
  const part = missingHome.slice(i, i + 40);
  const d = await json(`${API}/catalog/products?${part.map((c) => `products[]=${c}`).join("&")}`, { headers: auth });
  for (const p of d.data ?? []) listed.set(Number(p.code), p);
}

// ── подробности (фасовка, фото, описание)
const detail = new Map();
const queue = [...listed.keys()];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const code = queue.shift();
      try {
        detail.set(code, (await json(`${API}/catalog/product/${code}`, { headers: auth })).data ?? {});
      } catch {
        detail.set(code, {});
      }
    }
  }),
);

// фасовка другого товара (у него в forms несколько артикулов) — не отдельная карточка: главный — первый в наличии
const variantOf = new Map();
for (const [code, d] of detail) {
  const opts = (d.forms ?? []).flatMap((f) => f.options ?? []).map((o) => Number(o.product?.code)).filter(Boolean);
  if (opts.length < 2 || !opts.includes(code)) continue;
  // главный — тот, у кого свои слаг или фото (H-500 60 капсул, а не 120), иначе первый в наличии
  const main =
    opts.find((x) => listed.has(x) && (SLUG[x] || ownByCode.has(x))) ?? opts.find((x) => listed.has(x) && listed.get(x).isAvailable !== false) ?? opts[0];
  for (const x of opts) if (x !== main) variantOf.set(x, main);
}

const canonOf = (code, name) => canonByCode.get(code) ?? canonByEn.get(norm(name)) ?? null;
/** Короткое описание: первые одно-два предложения описания сайта США. */
const leadOf = (d) => {
  const text = clean(String(d.productDescription || d.description || d.components || "").replace(/<[^>]+>/g, " "));
  if (!text) return "";
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text];
  let out = "";
  for (const s of sentences) {
    if ((out + s).length > 260 && out) break;
    out += s;
  }
  return clean(out);
};

const used = new Set();
const products = [];
const codeBySiteSlug = new Map();
for (const [code, d] of detail) if (d.slug) codeBySiteSlug.set(String(d.slug).replace(new RegExp(`-${code}$`), ""), code);
const kitParts = (d) => [...new Set([...String(d.components ?? "").matchAll(/\/shop\/([^/)\s?#]+)\.html/g)].map((m) => codeBySiteSlug.get(m[1])).filter(Boolean))];
const canonCode = new Map(); // id канона → артикул США
for (const [code, item] of listed) {
  const c = canonOf(code, item.name);
  if (c && !canonCode.has(c.id) && !variantOf.has(code)) canonCode.set(c.id, code);
}

for (const [code, item] of listed) {
  if (variantOf.has(code)) continue;
  const d = detail.get(code) ?? {};
  const c = canonOf(code, item.name);
  const secs = secsOf.get(code) ?? [];
  // с главной сайта приходят и мерч (худи), и стартовые пакеты дистрибьютора (EP125H, P125C) — магазину не нужны
  if ((/^E?P\d{3}/.test(String(item.name)) || /hoodie|t-shirt|sweatshirt|\bcap\b|bottle|tumbler|bag\b/i.test(String(item.name)))) continue;
  const isSet = Boolean(c?.set) || /set of products|^pack$/i.test(clean(item.breadCrumbs)) || secs.includes("programms-and-packs");
  // набор сайта (блок «Bundles»): несколько товаров в одной коробке — «… + Coral-Mine», «… & маски»
  const isKit = !c && isSet && /\+|&|bundle/i.test(String(item.name));
  let slug = SLUG[code] ?? ownByCode.get(code) ?? (slugify(String(d.slug ?? "").replace(new RegExp(`-${code}$`), "")) || slugify(item.name) || `p-${code}`);
  if (used.has(slug)) slug = `${slug}-${code}`;
  used.add(slug);
  const own = ownByCode.has(code) ? (ownBySlug.get(ownByCode.get(code)) ?? []) : [];
  const domains = c?.dom?.length ? c.dom : [...new Set(secs.map((s) => SECTION_DOMAIN[s]).filter(Boolean))];
  const phaseFromSec = [...new Set(secs.map((s) => SECTION_PHASE[s]).filter(Boolean))];
  const phase = c?.phase?.length ? c.phase : phaseFromSec.length ? phaseFromSec : domains.length ? ["personalization"] : [];
  const beauty = c?.beauty?.length ? c.beauty : secs.some((s) => BEAUTY_OUT.has(s)) ? ["out"] : [];
  const pictures = [...new Set([...(d.detailPictures ?? []), item.previewPicture].filter(Boolean))];
  const variants = [code, ...[...variantOf].filter(([, m]) => m === code).map(([v]) => v)];
  products.push({
    code,
    slug,
    name: clean(item.name),
    pack: clean(d.forms?.find((f) => (f.options ?? []).some((o) => Number(o.product?.code) === code))?.description) || clean(item.breadCrumbs),
    category: clean(item.breadCrumbs),
    phase,
    domains,
    primary: c?.prim ?? domains[0] ?? "",
    beauty,
    set: isSet,
    ...(isKit ? { kit: 1 } : {}),
    parts: isKit ? kitParts(d) : (c?.parts ?? []).map((id) => canonCode.get(id)).filter(Boolean),
    codes: variants,
    lead: leadOf(d),
    feat: c?.feat ?? [],
    form: clean(c?.form) || (isSet ? "Набор" : beauty.includes("out") ? "Уход и косметика" : ""),
    own: own.slice(0, 2),
    preview: item.previewPicture ?? "",
    pictures,
  });
}
// наборы — по названию, по порядку
let k = 0;
for (const p of [...products].filter((x) => x.kit).sort((a, b) => a.name.localeCompare(b.name, "en"))) p.kit = ++k;
products.sort((a, b) => a.name.localeCompare(b.name, "en"));

const DOMAINS_EN = {
  energy: "Energy",
  metabolism_weight: "Metabolism and healthy weight",
  sleep_stress: "Sleep and stress",
  digestive_gut_health: "Digestion and gut health",
  immunity: "Immunity",
  skin_hair_nails: "Skin, hair and nails",
  bones_joints: "Bones and joints",
  healthy_aging: "Healthy aging",
  hormonal_balance: "Hormonal balance",
  heart_cardiovascular: "Heart and blood vessels",
  brain_focus_memory: "Brain, focus and memory",
  blood_sugar: "Blood sugar balance",
  vision_eye_care: "Vision",
  reproductive_health: "Reproductive health",
};

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify(
    {
      source: { canon: CANON, canonVersion: canon.version, api: API, country: "US", synced: new Date().toISOString().slice(0, 10) },
      domains: DOMAINS_EN,
      products,
    },
    null,
    1,
  ) + "\n",
);
console.log(`записано ${products.length} продуктов (в каноне ${products.filter((p) => canonOf(p.code, p.name)).length}, наборов сайта ${k}) → ${path.relative(ROOT, OUT)}`);

// индекс поиска (content/us/search.json): английское название и вещества состава из канона, описание сайта
const ingredientName = (n) => clean(String(n).replace(/\(.*?\)/g, " ").replace(/,\s*[^,]*$/, ""));
const search = products.map((p) => {
  const c = canonOf(p.code, p.name);
  const d = detail.get(p.code) ?? {};
  const ingredients = [...new Set([...(d.ingredients ?? []), ...(d.ingredientList ?? [])].map((x) => clean(typeof x === "string" ? x : (x?.name ?? x?.title ?? ""))).filter((n) => n && n.length < 60))];
  const terms = (c?.terms ?? []).map(clean).filter((t) => t && /[a-z]/i.test(t) && !/^\d+[a-z]*$/i.test(t));
  return { code: p.code, en: p.name, terms, ingredients: ingredients.map(ingredientName), text: clean([p.lead, d.components].filter(Boolean).join(" ")).slice(0, 700) };
});
writeFileSync(path.join(ROOT, "content/us/search.json"), JSON.stringify(search) + "\n");
process.env.CATALOG_MARKET = "us";
await import("./ru-variants.mjs");
await import("./ru-catalog-index.mjs");
