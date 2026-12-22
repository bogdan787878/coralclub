#!/usr/bin/env node
/**
 * Лёгкий индекс каталога России для браузера: content/ru/catalog.json → content/ru/catalog.index.json.
 * В индексе — то, что нужно карточкам, каталогу, главной и корзине. Без лида (он — только на странице товара,
 * передаётся туда при сборке страницы) и без лишних фото сайта (страница товара берёт фото из API): из фото —
 * превью и одно следующее (запасные кадры карточки). Каталог грузится на каждой странице — так он вдвое легче.
 * Фото сайта в индексе заменяются обрезанными превью (content/ru/thumbs.json, scripts/crop-ru-thumbs.py): на сайте
 * продукт — маленький в центре горизонтального кадра, в вертикальной плитке карточки он выходил крошечным.
 * Запускается в `npm run gen` и после scripts/sync-ru-catalog.mjs.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// и каталог США (content/us, scripts/sync-us-catalog.mjs) — тем же способом; CATALOG_MARKET=us — только его
for (const market of process.env.CATALOG_MARKET === "us" ? ["us"] : ["ru", "us"]) {
const src = join(root, `content/${market}/catalog.json`);
const out = join(root, `content/${market}/catalog.index.json`);
if (!existsSync(src)) continue;

const full = JSON.parse(readFileSync(src, "utf8"));
const thumbsFile = join(root, `content/${market}/thumbs.json`);
const thumbs = existsSync(thumbsFile) ? JSON.parse(readFileSync(thumbsFile, "utf8")) : {};
const t = (url) => (url && thumbs[url]) || url;
const products = full.products.map((p) => {
  const { lead: _lead, category: _category, pictures = [], ...rest } = p;
  const extra = pictures.find((x) => x !== p.preview);
  const variants = rest.variants?.map((v) => ({ ...v, preview: t(v.preview) }));
  return { ...rest, preview: t(p.preview), pictures: extra ? [t(extra)] : [], ...(variants ? { variants } : {}) };
});
const json = JSON.stringify({ ...full, products }) + "\n";
writeFileSync(out, json);
console.log(`${market}/catalog.index.json: ${products.length} товаров, ${Math.round(json.length / 1024)} КБ (полный — ${Math.round(readFileSync(src).length / 1024)} КБ)`);
}
