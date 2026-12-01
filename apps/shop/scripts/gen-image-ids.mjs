#!/usr/bin/env node
/**
 * Облегчённая таблица картинок для браузера: из src/lib/image-manifest.json (её ведёт scripts/sync-images.mjs) —
 * только accountHash и ids. Контрольные суммы (digests) нужны лишь скрипту загрузки, а в коде сайта весили ~40%
 * таблицы (~300 строк sha1). Запускается в `npm run gen` (перед dev и сборкой — после загрузки картинок в CI).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = `${root}src/lib/image-manifest.json`;
const out = `${root}src/lib/image-ids.generated.json`;
const m = JSON.parse(readFileSync(src, "utf8"));
// фото сайта Coral Club (ключи-адреса https://…) браузер берёт прямо с ru.coral.club — в таблицу для браузера не нужны
const ids = Object.fromEntries(Object.entries(m.ids ?? {}).filter(([k]) => k.startsWith("/")));
const slim = { accountHash: m.accountHash ?? "", ids };
const text = JSON.stringify(slim) + "\n";
let prev = "";
try {
  prev = readFileSync(out, "utf8");
} catch {
  /* первый запуск */
}
if (prev !== text) writeFileSync(out, text);
console.log(`image-ids: ${Object.keys(slim.ids).length} картинок, ${Math.round(text.length / 1024)} КБ (таблица целиком — ${Math.round(readFileSync(src).length / 1024)} КБ)`);
