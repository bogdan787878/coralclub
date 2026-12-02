#!/usr/bin/env node
/**
 * Каталог магазина России → content/ru/catalog.json
 *
 *   node scripts/sync-ru-catalog.mjs
 *
 * Источники:
 *  - канон продуктов (Product Master, lucidos.ru/assembler/pm/core.json): какие продукты есть, их фазы, домены
 *    здоровья, «красота изнутри / снаружи», наборы и коды фасовок;
 *  - API магазина России (гость, витрина RUSSIA): что реально продаётся, русские названия, фасовка, фото;
 *  - наши картинки (content/products/*.json → carouselImages): первые две, где они есть.
 *
 * Цены и наличие сюда не пишутся — их страница берёт из API на лету (по городу покупателя).
 * Новые товары акций и подборок главной сайта (GET /home), которых ещё нет в каноне, добавляются сами (кроме мерча).
 * Запускается при каждой сборке сайта (scripts/build-ru.mjs; не ответило — остаётся закоммиченный каталог) и вручную.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CANON = "https://lucidos.ru/assembler/pm/core.json";
const API = "https://api.coral.club/api/v1";
const APP = "1ec82603-8332-6dd2-9af6-4309c012a93e"; // идентификатор приложения (публичный, как у сайта)
const OUT = path.join(ROOT, "content/ru/catalog.json");

/** Коды, которых нет в каноне, но они входят в наборы на витрине (комплекты Коло-Вада, МСМ, ПараФайт…). */
const EXTRA = [91302, 91303, 91304, 91305, 2152, 2124, 2307, 2220, 2200];

/** Свои слаги, которые уже есть у страниц (галереи PDP, ссылки): код → слаг. */
const SLUG = {
  80720: "hydramax-plus",
  80380: "hydramax",
  2200: "coral-mine-silver",
  2220: "coral-mine",
  2141: "pentokan",
  225115: "oceanmin",
  91800: "h-500",
  8035007: "coral-detox",
  8036007: "coral-detox-plus",
  80320: "parashield",
  80330: "parashield-plus",
  1200: "colo-vada-plus",
  91302: "colo-vada-plus-kit-1",
  91303: "colo-vada-plus-kit-2",
  91304: "colo-vada-plus-kit-3",
};

/** Наши картинки у товаров, чей код в магазине США другой: код России → слаг content/products. */
const OWN = {
  80720: "hydramax-plus",
  2200: "coral-mine-silver",
  8035007: "coral-detox-plus", // коробка «Coral Detox» — состав российского Корал Детокса
  80320: "parashield",
  1200: "colo-vada-plus",
  8039009: "immunity-pack",
  80730: "womens-balance",
};
/** Наших картинок не брать: другой товар под тем же кодом США (Корал-Майн без серебра); у Гидрамакса наш кадр —
 *  коробка Гидрамакс Плюс (берём фото сайта). */
const NO_OWN = new Set([2220, 80380]);

const json = async (url, init) => {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
};

// ── канон
const canon = await json(CANON);
const byCode = new Map();
for (const p of canon.products) for (const c of p.codes ?? [p.code]) byCode.set(Number(c), p);
const canonById = new Map(canon.products.map((p) => [p.id, p]));

// ── наши картинки: coralId → слаг
const ownBySlug = new Map();
const ownByCode = new Map();
for (const f of readdirSync(path.join(ROOT, "content/products"))) {
  if (!f.endsWith(".json")) continue;
  const d = JSON.parse(readFileSync(path.join(ROOT, "content/products", f), "utf8"));
  const slug = f.slice(0, -5);
  ownBySlug.set(slug, d.carouselImages ?? []);
  if (d.coralId) ownByCode.set(Number(d.coralId), slug);
}

// ── API России, гость
const session = await json(`${API}/auth/session`, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify({ applicationToken: APP, country: "RU", language: "ru" }),
});
const token = session?.data?.access_token;
if (!token) throw new Error("API не открыл сессию");
const auth = { accept: "application/json", authorization: `Bearer ${token}` };

// ── акции и подборки главной сайта (GET /home): товары баннеров (/shop/<слаг>.html?offer=<артикул>) и блоков
//    «Акции», «Хиты продаж». Новый акционный товар, которого ещё нет в каноне (например, «Парашилд К»), попадает в
//    каталог сам — без ручного списка: страница акции и карусели показывают его, у него есть страница товара.
const fromSite = new Map(); // артикул → слаг страницы сайта (если известен)
try {
  const home = await json(`${API}/home`, { headers: auth });
  for (const b of home.data ?? []) {
    for (const it of b.items ?? []) {
      if (b.type === "BANNER_CAROUSEL") {
        const m = String(it.buttonLink ?? "").match(/\/shop\/([^/?#]+)\.html(?:\?([^#]*))?/);
        const offer = Number(new URLSearchParams(m?.[2] ?? "").get("offer"));
        if (m && offer) fromSite.set(offer, m[1]);
      } else if (b.type === "PRODUCTS_CAROUSEL" && Number(it.code) > 0 && !fromSite.has(Number(it.code))) fromSite.set(Number(it.code), "");
    }
  }
  console.log(`с главной сайта (акции, подборки): ${fromSite.size} артикулов`);
} catch (e) {
  console.warn(`! главная сайта не ответила (${e.message}) — каталог без новых акционных товаров`);
}

// ── наборы сайта (поиск API по «Набор»): Промарин + маски, Коло-Вада + Корал-Майн и т. п. Их нет в каноне — в каталог
//    сами, в порядке сайта (блок «Наборы» на главной). Нет в продаже — не берём: появятся при следующей синхронизации.
const kits = new Map(); // артикул → слаг страницы сайта (без хвоста «-<артикул>»)
try {
  const found = await json(`${API}/catalog/search?q=${encodeURIComponent("Набор")}`, { headers: auth });
  for (const it of found.data ?? []) {
    const code = Number(it.code);
    if (code > 0 && it.isAvailable !== false) kits.set(code, String(it.slug ?? "").replace(new RegExp(`-${code}$`), ""));
  }
  console.log(`наборы сайта (поиск «Набор»): ${kits.size} в продаже`);
} catch (e) {
  console.warn(`! поиск наборов не ответил (${e.message}) — каталог без новых наборов`);
}

// все фасовки канона: у товара главная та, что продаётся (маска — коробка 5 саше, а не одно саше)
const codes = [...new Set([...canon.products.flatMap((p) => [p.code, ...(p.codes ?? [])].map(Number)), ...EXTRA, ...fromSite.keys(), ...kits.keys()])];
const listed = new Map();
for (let i = 0; i < codes.length; i += 40) {
  const part = codes.slice(i, i + 40);
  const d = await json(`${API}/catalog/products?${part.map((c) => `products[]=${c}`).join("&")}`, { headers: auth });
  for (const p of d.data ?? []) listed.set(Number(p.code), p);
}
console.log(`канон: ${canon.products.length}, на витрине России: ${listed.size} из ${codes.length}`);

/** Главный артикул товара: свой код канона, если продаётся и есть в наличии; иначе первая фасовка в наличии. */
const entries = new Map(); // главный код → запись канона (или null для EXTRA)
for (const c of canon.products) {
  const all = [...new Set([c.code, ...(c.codes ?? [])].map(Number))].filter((x) => listed.has(x));
  if (!all.length) continue;
  const main = all.find((x) => listed.get(x).isAvailable !== false) ?? all[0];
  entries.set(main, c);
}
// артикулы не из канона (EXTRA и новые с главной сайта): отдельным товаром, если это не фасовка товара канона
const inCanon = (x) => [...entries.entries()].some(([main, c]) => main === x || (c?.codes ?? []).map(Number).includes(x)) || byCode.has(x);
for (const x of [...EXTRA, ...fromSite.keys(), ...kits.keys()]) if (listed.has(x) && !inCanon(x) && !entries.has(x)) entries.set(x, null);

const detail = new Map();
const queue = [...entries.keys()];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const code = queue.shift();
      try {
        const d = await json(`${API}/catalog/product/${code}`, { headers: auth });
        detail.set(code, d.data ?? {});
      } catch {
        detail.set(code, {});
      }
    }
  }),
);

const slugOf = (code, c) => {
  if (SLUG[code]) return SLUG[code];
  const own = ownByCode.get(code);
  if (own && !NO_OWN.has(code)) return own;
  const site = c?.site ? path.basename(new URL(c.site).pathname, ".html") : "";
  // новый товар с главной сайта — слаг его страницы на сайте («parashield-k»)
  return site || fromSite.get(code) || kits.get(code) || `p-${code}`;
};

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const used = new Set();
const products = [];
const MERCH = /одежд|аксессуар|сувенир|мерч|канцел|брендированн|юбилейн/i;
// состав набора — ссылки на товары в описании (components: «[Promarine Collagen Tripeptides](…/shop/<слаг>.html)»)
const codeBySite = new Map();
for (const [main, c] of entries) {
  if (c?.site) codeBySite.set(path.basename(new URL(c.site).pathname, ".html"), main);
  // и страница товара на сайте по API («promarine-collagen-tripeptides-2270» → без хвоста артикула)
  const site = String(detail.get(main)?.slug ?? "").replace(new RegExp(`-${main}$`), "");
  if (site && !codeBySite.has(site)) codeBySite.set(site, main);
}
const kitOrder = [...kits.keys()];
const kitParts = (d) =>
  [...new Set([...String(d.components ?? "").matchAll(/\/shop\/([^/)\s?#]+)\.html/g)].map((m) => codeBySite.get(m[1])).filter(Boolean))];
for (const [code, c0] of entries) {
  const item = listed.get(code);
  const c = c0 ?? byCode.get(code);
  const d = detail.get(code) ?? {};
  // новые с главной сайта — только товары здоровья: мерч из блока «Акции» (одежда, аксессуары) магазину не нужен
  if (!c && (fromSite.has(code) || kits.has(code)) && MERCH.test(String(d.breadCrumbs ?? ""))) continue;
  // набор сайта — товар из нескольких (в описании ссылки на товары), «… & Корал-Майн», «Пэк» или из «Комплексных
  // решений»; остальное, что нашлось по слову «набор» (косметичка, «Набор трав» в капсулах, комплекты Коло-Вада), — нет
  const found = !c && kits.has(code) && !EXTRA.includes(code);
  const isKit = found && (kitParts(d).length > 0 || /&|\+|пэк/i.test(String(item.name)) || /комплексн/i.test(String(d.breadCrumbs ?? "")));
  if (found && !isKit && !fromSite.has(code)) continue;
  const kit = isKit ? kitOrder.indexOf(code) + 1 : 0;
  let slug = slugOf(code, c);
  if (used.has(slug)) slug = `${slug}-${code}`;
  used.add(slug);
  const variants = [code, ...(c?.codes ?? []).map(Number)];
  const ownSlug = NO_OWN.has(code) ? null : (OWN[code] ?? variants.map((x) => ownByCode.get(x)).find(Boolean));
  const own = (ownSlug ? ownBySlug.get(ownSlug) : null) ?? [];
  const pictures = [...new Set([...(d.detailPictures ?? []), item.previewPicture].filter(Boolean))];
  products.push({
    code,
    slug,
    name: clean(item.name),
    pack: clean(d.forms?.[0]?.description),
    category: clean(item.breadCrumbs),
    phase: c?.phase ?? [],
    domains: c?.dom ?? [],
    primary: c?.prim ?? "",
    beauty: c?.beauty ?? [],
    set: Boolean(c?.set) || kit > 0,
    // набор сайта: место в блоке «Наборы» (по порядку сайта), 0 — не набор сайта
    ...(kit ? { kit } : {}),
    parts: kit ? kitParts(d) : (c?.parts ?? []).map((id) => Number(canonById.get(id)?.code)).filter(Boolean),
    codes: [...new Set(variants)],
    lead: clean(c?.lead),
    // теги страницы товара («Без сои», «Халяль») и форма выпуска («Капсулы») — из канона
    feat: c?.feat ?? [],
    form: clean(c?.form),
    own: own.slice(0, 2),
    // пэкшот на сером фоне — карточка каталога сайта; первым в каруселях
    preview: item.previewPicture ?? "",
    pictures,
  });
}
products.sort((a, b) => a.name.localeCompare(b.name, "ru"));

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify(
    {
      source: { canon: CANON, canonVersion: canon.version, api: API, synced: new Date().toISOString().slice(0, 10) },
      domains: canon.facets.domain,
      products,
    },
    null,
    1,
  ) + "\n",
);
console.log(`записано ${products.length} товаров → ${path.relative(ROOT, OUT)}`);

// ── индекс поиска (content/ru/search.json): что ещё знает канон — английское название, служебные названия,
//    вещества состава, короткое описание. Грузится только страницей поиска.
const ingredientName = (n) => clean(String(n).replace(/\(.*?\)/g, " ").replace(/,\s*[^,]*$/, ""));
const search = products.map((p) => {
  const c = entries.get(p.code) ?? byCode.get(p.code);
  const ingredients = [
    ...new Set(
      (c?.comp ?? []).flatMap((block) => (block.tables ?? []).flatMap((t) => (t.rows ?? []).map((r) => ingredientName(r.n)))).filter((n) => n && n.length < 60),
    ),
  ];
  const text = clean([c?.lead, c?.purpose, ...(c?.desc ?? []).slice(0, 3)].filter(Boolean).join(" ")).slice(0, 700);
  return { code: p.code, en: clean(c?.en), terms: (c?.terms ?? []).map(clean).filter((t) => t && !/^\d+[a-z]*$/i.test(t)), ingredients, text };
});
const SEARCH_OUT = path.join(ROOT, "content/ru/search.json");
writeFileSync(SEARCH_OUT, JSON.stringify(search) + "\n");
// фасовки и вкусы (выбор на странице товара), затем лёгкий индекс для браузера (без лида и лишних фото)
await import("./ru-variants.mjs");
await import("./ru-catalog-index.mjs");
console.log(`индекс поиска → ${path.relative(ROOT, SEARCH_OUT)}`);
const missing = canon.products.filter((c) => ![c.code, ...(c.codes ?? [])].some((x) => listed.has(Number(x))));
if (missing.length) console.log(`нет на витрине России: ${missing.map((c) => `${c.code} ${c.name}`).join("; ")}`);
// маркировка рекламы акций главной (рекламодатель, ИНН, erid) — с coralclub.ru; не ответило — остаётся прежняя
await import("./sync-ru-ads.mjs");
