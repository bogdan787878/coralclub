// Локальная проверка шлюза в виде функции Яндекса: тот же handler (yandex.mjs), путь — параметром ?u=, как у
// прямого адреса функции. Адрес для магазина (sessionStorage lk_gateway в dev):
//   http://localhost:8788/functions.yandexcloud.net/local   (подстрока functions.yandexcloud.net включает режим ?u=)
import http from "node:http";
import { randomBytes } from "node:crypto";

process.env.SESSION_KEY ??= randomBytes(32).toString("hex");
process.env.ALLOWED_ORIGINS ??= "http://localhost:3100,http://localhost:3400";
const { handler } = await import("./yandex.mjs");
const PORT = Number(process.env.PORT ?? 8788);

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const u = new URL(req.url, `http://localhost:${PORT}`);
    const r = await handler({
      httpMethod: req.method,
      headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v)])),
      queryStringParameters: Object.fromEntries(u.searchParams),
      body: chunks.length ? Buffer.concat(chunks).toString("base64") : "",
      isBase64Encoded: true,
    });
    res.writeHead(r.statusCode, r.headers);
    res.end(r.body);
  })
  .listen(PORT, () => console.log(`шлюз как функция Яндекса (локально): http://localhost:${PORT}/functions.yandexcloud.net/local`));
