/**
 * Куда ходят сервисы. Значения по умолчанию: живой бэкенд Coral Club и наш шлюз чек-аута.
 * Для разработки адреса меняются ключами sessionStorage `lk_cc4_base`, `lk_gateway` (сборка для продакшена их не читает).
 */
export const CC4_BASE = "https://api.coral.club/api/v1";
// шлюз чек-аута — Яндекс Cloud Functions (Россия: без замедлений Cloudflare в мобильных сетях, рядом с сайтом магазина);
// запасной — Cloudflare Worker https://coral-lk-checkout.bogdan787878.workers.dev (packages/gateway)
export const GATEWAY_URL = "https://functions.yandexcloud.net/d4ea1l9nn2kdch6g1576";
/** Адрес магазина и кабинета на Next (GitHub Pages). */
export const PAGES_URL = "https://bogdan787878.github.io/coralclub";
/** Вход участника: кабинет на Next (токен общий через sessionStorage, пока сервисы на одном origin). */
export const LOGIN_URL = `${PAGES_URL}/lk/login/`;
/** Кабинет на чистом JS: в нём ещё живут каталог, избранное и структура, пока не перенесены в Next. */
export const LEGACY_LK_URL = "https://bogdan787878.github.io/coralclub-lk/docs/";

type Env = {
  production: boolean;
  /** The checkout gateway this build uses (e.g. the local one, `npm run dev:gateway`); empty = the deployed Worker. */
  gateway?: string;
};
let env: Env = { production: true };
/** Сервис сообщает пакету, собран ли он для продакшена (в Next: process.env.NODE_ENV). */
export function configureApi(next: Partial<Env>): void {
  env = { ...env, ...next };
}

const devOverride = (key: string): string | null => {
  if (env.production || typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
export const cc4Base = (): string => devOverride("lk_cc4_base") ?? CC4_BASE;
export const gatewayUrl = (): string => devOverride("lk_gateway") ?? (env.gateway || GATEWAY_URL);
/**
 * Адрес вызова шлюза: `path` — путь шлюза с параметрами («/shop/sv-api/init?language=ru»). У Cloudflare Worker и
 * локального шлюза — обычный путь; у функции Яндекс Cloud Functions (functions.yandexcloud.net/<id>) путей нет —
 * путь уходит параметром `u` (packages/gateway/src/yandex.mjs).
 */
export function gatewayEndpoint(path: string, base: string = gatewayUrl()): string {
  const b = base.replace(/\/+$/, "");
  return /functions\.yandexcloud\.net/.test(b) ? `${b}?u=${encodeURIComponent(path)}` : `${b}${path}`;
}
/** Шлюз отдал обновлённый ключ сессии (Яндекс: сессия зашифрована в самом ключе) — его и хранить дальше. */
export const nextGatewaySid = (r: Response): string | null => r.headers.get("x-lk-sid");
