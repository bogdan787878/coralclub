// Шлюз чек-аута в Яндекс Cloud Functions (Россия): тот же код, что Cloudflare Worker (worker.mjs), — вызов функции
// переводится в обычный Request и обратно. Сессии — зашифрованным ключом у покупателя (sessions.mjs, SESSION_KEY):
// отдельная база не нужна. У прямого адреса функции (functions.yandexcloud.net/<id>) нет путей — путь и параметры
// приходят параметром `u`: ?u=/shop/sv-api/init%3Flanguage%3Dru  (клиент: packages/api gatewayEndpoint).
//
// Переменные окружения функции: ALLOWED_ORIGINS, SESSION_KEY (64 hex), CC4_BASE, GOOGLE_PLACES_KEY.
import gateway from "./worker.mjs";

const env = () => ({
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? "",
  SESSION_KEY: process.env.SESSION_KEY ?? "",
  CC4_BASE: process.env.CC4_BASE ?? "https://api.coral.club",
  GOOGLE_PLACES_KEY: process.env.GOOGLE_PLACES_KEY ?? "",
});

export async function handler(event) {
  const method = String(event.httpMethod ?? "GET").toUpperCase();
  const q = { ...(event.queryStringParameters ?? {}) };
  const route = typeof q.u === "string" && q.u.startsWith("/") ? q.u : "/";
  delete q.u;
  const url = new URL(`https://gateway${route}`);
  for (const [k, v] of Object.entries(q)) if (typeof v === "string") url.searchParams.append(k, v);
  const headers = new Headers();
  for (const [k, v] of Object.entries(event.headers ?? {})) if (typeof v === "string") headers.set(k, v);
  let body;
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && event.body) body = event.isBase64Encoded ? Buffer.from(event.body, "base64") : event.body;
  const r = await gateway.fetch(new Request(url, { method, headers, body }), env());
  return {
    statusCode: r.status,
    headers: Object.fromEntries(r.headers),
    body: await r.text(),
    isBase64Encoded: false,
  };
}
