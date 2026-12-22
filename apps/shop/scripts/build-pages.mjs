#!/usr/bin/env node
/**
 * Боевая выкладка coralclub.pro (GitHub Pages) — запускается из корня репозитория: `npm run build`.
 *
 * На сайте ТОЛЬКО интернет-магазин России, в корне домена: главная, каталог (и акции), поиск, товар, корзина, вход
 * и регистрация, оформление, страница заказа после оплаты. Кабинет (/lk), «Друг клуба» (/friend), гайд по картинкам
 * (/pdp-guide), прототипы и лендинги — в репозитории, работают локально (npm run dev), на сайт не выкладываются.
 *
 *  1. шрифты (fonts.enc + секрет FONTS_KEY; без ключа — запасные шрифты, выкладка не падает);
 *  2. сборка магазина России в корень (scripts/build-ru.mjs, RU_BASE_PATH="") — со своими проверками ссылок и файлов;
 *  3. out/ = эта сборка + перенаправления со старых адресов /ru/… на те же страницы без /ru (с ?параметрами и
 *     #якорем: пригласительные ссылки ?tab=register&ref=… работают);
 *  3a. магазин США — та же сборка на рынке США в out/us (scripts/build-ru.mjs, SHOP_MARKET=us, base path /us);
 *  4. проверка результата: ключевые страницы на месте, лишних разделов нет. Не прошла — выкладка останавливается,
 *     на сайте остаётся прошлая рабочая версия.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SHOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(SHOP, "../..");
const OUT = path.join(REPO, "out");
const run = (cmd, args, env = {}, cwd = REPO) => execFileSync(cmd, args, { stdio: "inherit", cwd, env: { ...process.env, ...env } });

// 1 ── шрифты
run("node", ["scripts/fonts.mjs", "unpack"], {}, SHOP);

// 2 ── магазин России в корень
run("npm", ["run", "build:ru", "-w", "@coral/shop"], { RU_BASE_PATH: "" });
const ru = path.join(SHOP, "dist/ru");
if (!existsSync(path.join(ru, "index.html"))) throw new Error("нет сборки магазина России в apps/shop/dist/ru");

// 3 ── out/ и перенаправления /ru/…
rmSync(OUT, { recursive: true, force: true });
cpSync(ru, OUT, { recursive: true });

function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}
const pages = walk(OUT)
  .filter((f) => f.endsWith("index.html"))
  .map((f) => f.replace(/index\.html$/, "")); // "", "catalog/", "product/abricotab-c/"…

const redirect = (to) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Coral Club</title>
<script>location.replace((location.pathname.replace(/^\\/ru(?=\\/|$)/, "") || "/") + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0;url=${to}">
<link rel="canonical" href="${to}">
</head><body><a href="${to}">Coral Club</a></body></html>
`;
for (const rel of pages) {
  const dir = path.join(OUT, "ru", rel);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "index.html"), redirect(`/${rel}`));
}

// 3a ── магазин США в /us
run("npm", ["run", "build:us", "-w", "@coral/shop"], { RU_BASE_PATH: "/us" });
const us = path.join(SHOP, "dist/us");
if (!existsSync(path.join(us, "index.html"))) throw new Error("нет сборки магазина США в apps/shop/dist/us");
cpSync(us, path.join(OUT, "us"), { recursive: true });

// 4 ── проверка результата
const problems = [];
const must = ["us/index.html", "us/catalog/index.html", "us/checkout/index.html", "us/layout/layout.js", "index.html", "404.html", "catalog/index.html", "search/index.html", "cart/index.html", "login/index.html", "checkout/index.html", "checkout/done/index.html", "ru/index.html", "ru/catalog/index.html", "layout/layout.js"];
for (const f of must) if (!existsSync(path.join(OUT, f))) problems.push(`нет ${f}`);
const products = pages.filter((p) => p.startsWith("product/")).length;
if (products < 100) problems.push(`страниц товаров ${products} — меньше 100`);
if (!existsSync(path.join(OUT, "us/reels"))) problems.push("у магазина США нет роликов /us/reels");
const forbidden = ["lk", "friend", "speed", "pdp-guide", "proto", "lab", "landing", "landings", "quiz", "products", "account", "admin", "reels", "v2"];
for (const d of forbidden) if (existsSync(path.join(OUT, d))) problems.push(`лишний раздел /${d}/`);
// страница магазина без кода приложения — битая сборка
const home = readFileSync(path.join(OUT, "index.html"), "utf8");
if (!/\/_next\/static\/chunks\/[^"]+\.js/.test(home)) problems.push("главная без кода приложения");
if (problems.length) {
  console.error("ВЫКЛАДКА ОСТАНОВЛЕНА:\n  " + problems.join("\n  "));
  process.exit(1);
}
const usProducts = walk(path.join(OUT, "us")).filter((f) => /^product\/[^/]+\/index\.html$/.test(f)).length;
console.log(`Pages: магазин США в /us — товаров ${usProducts}`);
console.log(`Pages: магазин России — ${pages.length} страниц (товаров ${products}), /ru/… → без /ru (${pages.length} перенаправлений)`);
