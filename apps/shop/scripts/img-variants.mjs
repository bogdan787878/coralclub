/**
 * Свои картинки сайта (/images/…) — нарезка при сборке вместо Cloudflare Images: каждая в WebP нескольких ширин,
 * рядом с сайтом: /_img/<ширина>/images/<путь>.<расширение>.webp. Отдаёт GitHub Pages с нашего домена — без
 * стороннего CDN (Cloudflare из российских мобильных сетей без VPN бывает медленным). Ширины — как у загрузчика
 * next/image (src/lib/cf-image-loader.ts, VARIANT_WIDTHS); больше оригинала не растягиваем.
 */
import { mkdirSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";

export const VARIANT_WIDTHS = [384, 640, 960, 1280, 1920];
const RASTER = /\.(png|jpe?g|webp|avif)$/i;

function walk(dir, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p));
  }
  return out;
}

/** Нарезать картинки <root>/images/** в <root>/_img/<w>/images/**.webp. */
export async function makeVariants(root) {
  const { default: sharp } = await import("sharp");
  sharp.concurrency(4);
  const files = walk(path.join(root, "images")).filter((f) => RASTER.test(f));
  let made = 0;
  const queue = [...files];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const rel = queue.shift();
        const src = path.join(root, "images", rel);
        const meta = await sharp(src).metadata();
        for (const w of VARIANT_WIDTHS) {
          const out = path.join(root, "_img", String(w), "images", `${rel}.webp`);
          mkdirSync(path.dirname(out), { recursive: true });
          await sharp(src)
            .resize({ width: Math.min(w, meta.width ?? w), withoutEnlargement: true })
            .webp({ quality: w <= 640 ? 80 : 82, effort: 4 })
            .toFile(out);
          made++;
        }
      }
    }),
  );
  return { images: files.length, variants: made };
}
