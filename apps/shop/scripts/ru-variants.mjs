#!/usr/bin/env node
/**
 * Фасовки товаров России → поле `variants` в content/ru/catalog.json
 *
 *   node scripts/ru-variants.mjs
 *
 * У части товаров на сайте магазина есть выбор количества («1 упаковка по 10 флаконов» / «курс на 1 месяц,
 * 3 упаковки…», маска: 1 саше / коробка / 3 коробки) и вкуса (шейк). Это поле `forms` ответа API по товару:
 * группа = фасовка, варианты внутри группы = вкусы. В каталоге товар — одной карточкой (главный артикул), на
 * странице товара — выбор фасовки, в поиске — каждая фасовка отдельно.
 *
 * Запускается в конце scripts/sync-ru-catalog.mjs; можно отдельно — тогда обновляет только фасовки.
 * Цены сюда не пишутся (только порядок: от дешёвой фасовки к дорогой).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// CATALOG_MARKET=us — каталог США (scripts/sync-us-catalog.mjs): своя витрина и язык
const US = process.env.CATALOG_MARKET === "us";
const FILE = join(root, US ? "content/us/catalog.json" : "content/ru/catalog.json");
const API = "https://api.coral.club/api/v1";
const APP = "1ec82603-8332-6dd2-9af6-4309c012a93e"; // идентификатор приложения (публичный, как у сайта)

const json = async (url, init) => {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
};
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/** Общее начало названий («Дейли Делишес Бьюти Шейк Малина / Ваниль» → «Дейли Делишес Бьюти Шейк »). */
function commonPrefix(names) {
  if (names.length < 2) return "";
  let pre = names[0];
  for (const n of names) while (!n.startsWith(pre)) pre = pre.slice(0, -1);
  return pre.slice(0, pre.lastIndexOf(" ") + 1);
}

const session = await json(`${API}/auth/session`, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify({ applicationToken: APP, country: US ? "US" : "RU", language: US ? "en" : "ru" }),
});
const token = session?.data?.access_token;
if (!token) throw new Error("API не открыл сессию");
const auth = { accept: "application/json", authorization: `Bearer ${token}` };

const catalog = JSON.parse(readFileSync(FILE, "utf8"));
const queue = [...catalog.products];
const found = new Map(); // главный артикул → фасовки
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const p = queue.shift();
      let forms = [];
      try {
        forms = (await json(`${API}/catalog/product/${p.code}`, { headers: auth })).data?.forms ?? [];
      } catch {
        continue;
      }
      const list = [];
      for (const f of forms) {
        const opts = (f.options ?? []).filter((o) => o.product?.code);
        const pre = commonPrefix(opts.map((o) => clean(o.product.name)));
        for (const o of opts) {
          const name = clean(o.product.name);
          list.push({
            code: Number(o.product.code),
            pack: clean(f.description),
            // вкус — только если в фасовке их несколько
            option: opts.length > 1 ? name.slice(pre.length) : "",
            name,
            preview: o.product.previewPicture ?? "",
            price: Number(o.product.clubAmount ?? o.product.retailAmount ?? 0),
          });
        }
      }
      if (list.length > 1) found.set(p.code, list);
    }
  }),
);

let n = 0;
for (const p of catalog.products) {
  const list = found.get(p.code);
  if (!list) {
    delete p.variants;
    continue;
  }
  // фасовки — от меньшей к большей (по цене), вкусы — в порядке сайта
  const packPrice = new Map();
  for (const v of list) packPrice.set(v.pack, Math.min(packPrice.get(v.pack) ?? Infinity, v.price));
  const order = [...packPrice.keys()].sort((a, b) => packPrice.get(a) - packPrice.get(b));
  p.variants = list
    .map((v, i) => ({ v, i }))
    .sort((a, b) => order.indexOf(a.v.pack) - order.indexOf(b.v.pack) || a.i - b.i)
    .map(({ v: { price: _price, ...v } }) => v);
  p.codes = [...new Set([...p.codes, ...p.variants.map((v) => v.code)])];
  n++;
}
writeFileSync(FILE, JSON.stringify(catalog, null, 1) + "\n");
console.log(`фасовки: ${n} товаров с выбором → ${FILE.slice(root.length + 1)}`);

// фасовка, которая в каталоге ещё и отдельным товаром, — подсказка: такую запись лучше убрать из синхронизации
const variantOf = new Map();
for (const p of catalog.products) for (const v of p.variants ?? []) if (v.code !== p.code) variantOf.set(v.code, p);
const dup = catalog.products.filter((p) => variantOf.has(p.code));
if (dup.length) console.log(`отдельной карточкой и фасовкой другого товара: ${dup.map((p) => `${p.code} ${p.name} (← ${variantOf.get(p.code).code})`).join("; ")}`);
