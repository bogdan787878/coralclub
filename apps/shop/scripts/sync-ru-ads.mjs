#!/usr/bin/env node
/**
 * Маркировка рекламы акций главной (content/ru/ads.json): рекламодатель, ИНН и токен (erid) каждого баннера.
 *
 * API баннеров (GET /home, BANNER_CAROUSEL) поле `advertisement` не заполняет — маркировка есть только в HTML главной
 * coralclub.ru: у каждого баннера слайдера (`article[data-href]`) подсказка «Реклама» с текстом
 * «ООО "…" ИНН: … Токен: …». Берём её оттуда; баннер — по пути ссылки (без домена и параметров), как у нас в RuPromo.
 *
 *   node scripts/sync-ru-ads.mjs     (запускается и из sync-ru-catalog.mjs)
 *
 * Не ответило или не разобралось — файл не трогаем (остаётся закоммиченный).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "content/ru/ads.json");
const SITE = "https://coralclub.ru";

const unescape = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&laquo;/g, "«")
    .replace(/&raquo;/g, "»")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
/** Путь ссылки баннера без домена и параметров: «/shop/super-flora.html», «/landings/liumi-challenge/». */
export const adKey = (href) => {
  try {
    return new URL(href, SITE).pathname;
  } catch {
    return "";
  }
};

try {
  const r = await fetch(`${SITE}/`, { headers: { "user-agent": "Mozilla/5.0 (compatible; coralclub-shop-sync)", accept: "text/html" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const html = await r.text();
  const banners = {};
  for (const m of html.matchAll(/<article[^>]*data-href="([^"]*)"[^>]*class="sliderMain__item[\s\S]*?(?=<article|<\/section)/g)) {
    const balloon = m[0].match(/class="balloon">([\s\S]*?)<\/div>/)?.[1];
    if (!balloon) continue;
    const text = unescape(balloon);
    const inn = text.match(/ИНН:?\s*(\d{10,12})/)?.[1] ?? "";
    const erid = text.match(/Токен:?\s*([0-9A-Za-z]+)/)?.[1] ?? "";
    const advertiser = text.replace(/ИНН[\s\S]*$/, "").trim();
    const key = adKey(m[1]);
    if (key && advertiser) banners[key] = { advertiser, inn, erid };
  }
  const list = Object.values(banners);
  if (!list.length) throw new Error("на главной нет баннеров с маркировкой");
  // рекламодатель по умолчанию — самый частый (для новой акции, которой ещё нет в файле)
  const count = new Map();
  for (const b of list) count.set(`${b.advertiser}|${b.inn}`, (count.get(`${b.advertiser}|${b.inn}`) ?? 0) + 1);
  const [advertiser, inn] = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0].split("|");
  writeFileSync(OUT, JSON.stringify({ source: SITE, advertiser, inn, banners }, null, 1) + "\n");
  console.log(`маркировка рекламы: ${list.length} баннеров → ${path.relative(ROOT, OUT)}`);
} catch (e) {
  console.warn(`! маркировка рекламы не обновилась (${e instanceof Error ? e.message : e}) — остаётся ${path.relative(ROOT, OUT)}`);
}
