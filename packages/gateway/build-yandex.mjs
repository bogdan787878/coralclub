// Сборка шлюза для Яндекс Cloud Functions: один файл dist/yandex/index.js (CommonJS, точка входа index.handler)
// и архив dist/yandex.zip для `yc serverless function version create --source-path`.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, "dist/yandex");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
await build({
  entryPoints: [resolve(here, "src/yandex.mjs")],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  outfile: resolve(dir, "index.js"),
  legalComments: "none",
});
rmSync(resolve(here, "dist/yandex.zip"), { force: true });
execFileSync("zip", ["-qj", resolve(here, "dist/yandex.zip"), resolve(dir, "index.js")]);
console.log("шлюз для Яндекса → packages/gateway/dist/yandex.zip (точка входа index.handler)");
