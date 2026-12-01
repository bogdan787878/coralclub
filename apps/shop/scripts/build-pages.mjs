#!/usr/bin/env node
/**
 * Сборка сайта для GitHub Pages (свой домен coralclub.pro) — запускается из корня репозитория: `npm run build`.
 *
 * Основной проект на домене — магазин России, в корне: coralclub.pro/, /catalog/, /product/<slug>/, /cart/,
 * /login/, /checkout/, /search/. Остальное — на своих адресах из общей сборки: ЛК (/lk/), гайд по картинкам
 * (/pdp-guide/), прототипы. «Друг клуба» (/friend/) на сайт не выкладывается — только локально (npm run dev).
 *
 *  1. общая сборка (next build, все страницы) → out/;
 *  2. сборка магазина России в корень (scripts/build-ru.mjs, RU_BASE_PATH="") → dist/ru — поверх out/: её страницы
 *     заменяют страницы старой витрины с теми же адресами (главная, каталог, корзина, вход, оформление, поиск, 404);
 *  3. «Друг клуба» — убрать из выкладки (папка friend/);
 *  4. старые адреса /ru/… — перенаправления на те же страницы без /ru (с ?параметрами и #якорем: пригласительные
 *     ссылки ?tab=register&ref=… продолжают работать).
 *
 * Чанки двух сборок лежат в одной папке _next/static: имена файлов — хэши содержимого, а служебные файлы каждой
 * сборки — в папке её buildId, поэтому друг друга они не затирают.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SHOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(SHOP, "../..");
const OUT = path.join(REPO, "out");
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { stdio: "inherit", cwd: REPO, env: { ...process.env, ...env } });

// 1 ── общая сборка
run("npm", ["run", "build", "-w", "@coral/shop"]);
rmSync(OUT, { recursive: true, force: true });
cpSync(path.join(SHOP, "out"), OUT, { recursive: true });

// 2 ── магазин России в корень, поверх
run("npm", ["run", "build:ru", "-w", "@coral/shop"], { RU_BASE_PATH: "" });
const ru = path.join(SHOP, "dist/ru");
if (!existsSync(path.join(ru, "index.html"))) throw new Error("нет сборки магазина России в apps/shop/dist/ru");
cpSync(ru, OUT, { recursive: true, force: true });

// 3 ── «Друг клуба» — только локально
rmSync(path.join(OUT, "friend"), { recursive: true, force: true });

// 4 ── /ru/… → те же страницы без /ru
const redirect = (to) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Coral Club</title>
<script>location.replace((location.pathname.replace(/^\\/ru(?=\\/|$)/, "") || "/") + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0;url=${to}">
<link rel="canonical" href="${to}">
</head><body><a href="${to}">Coral Club</a></body></html>
`;
const ruOld = path.join(OUT, "ru");
let stubs = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name === "index.html") {
      const rel = path.relative(ruOld, path.dirname(p)).split(path.sep).filter(Boolean).join("/");
      writeFileSync(p, redirect(rel ? `/${rel}/` : "/"));
      stubs++;
    } else rmSync(p); // данные страниц старой сборки (.txt) — больше не нужны
  }
}
if (existsSync(ruOld)) walk(ruOld);
console.log(`Pages: магазин России — в корне, /ru/… → без /ru (${stubs} перенаправлений)`);
