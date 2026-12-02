/**
 * next/image loader — свои картинки сайта без стороннего CDN.
 *
 * Раньше свои картинки (/images/…) шли через Cloudflare Images (imagedelivery.net, ресайз на лету). Cloudflare из
 * российских мобильных сетей без VPN бывает медленным, поэтому теперь ресайз — при сборке: scripts/img-variants.mjs
 * кладёт рядом с сайтом WebP нескольких ширин (/_img/<ширина>/images/<путь>.webp), их отдаёт GitHub Pages с нашего
 * домена. Загрузчик выбирает ближайшую ширину не меньше нужной.
 *
 * - фото с сайта Coral Club (ru.coral.club и др.) — прямо оттуда, как есть;
 * - локально (npm run dev) и в сборках без нарезки — оригинал из /public;
 * - не растр (svg, gif) — оригинал.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** нарезка есть только в сборке магазина России (scripts/build-ru.mjs) */
const VARIANTS = process.env.NEXT_PUBLIC_IMG_VARIANTS === "1";
/** те же ширины, что режет scripts/img-variants.mjs (VARIANT_WIDTHS) */
const VARIANT_WIDTHS = [384, 640, 960, 1280, 1920];
const RASTER = /\.(png|jpe?g|webp|avif)$/i;

type LoaderArgs = { src: string; width: number; quality?: number };

function local(src: string): string {
  if (/^(https?:)?\/\//.test(src)) return src;
  // already prefixed by asset() — don't prefix twice
  if (BASE && src.startsWith(`${BASE}/`)) return src;
  return `${BASE}${src.startsWith("/") ? "" : "/"}${src}`;
}

export default function imageLoader({ src, width }: LoaderArgs): string {
  if (/^(https?:)?\/\//.test(src)) return src;
  let path = src.split(/[?#]/)[0];
  if (BASE && path.startsWith(`${BASE}/`)) path = path.slice(BASE.length);
  if (!VARIANTS || !path.startsWith("/images/") || !RASTER.test(path)) return local(src);
  const w = VARIANT_WIDTHS.find((x) => x >= width) ?? VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1];
  return `${BASE}/_img/${w}${encodeURI(decodeURI(path))}.webp`;
}
