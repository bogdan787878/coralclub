// Cloudflare Worker: посредник между статичным ЛК (GitHub Pages) и чек-аутом магазина.
// Магазин принимает методы чек-аута (/sv-api/*) только по своей сессии (cookie PHPSESSID), которую браузер с другого
// домена не может ни получить, ни передать. Worker держит эту сессию вместо браузера. Пароль не нужен: сессия участника
// открывается по токену API кабинета (ссылка web_views + заголовок x-access-token), см. bootstrap.mjs.
//
//   POST /session          Authorization: Bearer <токен API кабинета>  →  { sid }   (сессия магазина лежит в KV)
//   POST /session/guest    { site: "de.coral.club" }                    →  { sid }   (гость «Друга клуба»: без входа)
//   GET|POST /shop/<путь>  X-Lk-Sid: <sid>                              →  ответ магазина (только разрешённые пути;
//                          гостю ещё регистрация: /restApi/registration/{init,consultant,new}, /restApi/validEmail)
//
//   GET /config            →  { placesKey }   (секрет GOOGLE_PLACES_KEY, если задан)
//   GET /geo               →  { country, lat, lng }   (примерное место посетителя по IP, из request.cf; не логируется)
//
// Где хранится сессия магазина — sessions.mjs: Cloudflare — KV (SESSIONS), Яндекс Cloud Functions — без хранилища,
// зашифрованным ключом у покупателя (SESSION_KEY); обновлённый ключ — в заголовке ответа x-lk-sid.
// Привязки: SESSIONS (KV), ALLOWED_ORIGINS (через запятую, например https://bogdan787878.github.io), CC4_BASE (по умолчанию
// https://api.coral.club). Токены, ссылки и значения кук нигде не логируются.
import { cookieHeader, follow, openShopSession, storeCookies } from "./bootstrap.mjs";
import { isPaymentLink, resolveFrom, resolvePayment } from "./payment.mjs";
import { sessionsFor, TTL } from "./sessions.mjs";

const GET_OK = [
  /^\/sv-api\/(init|delivery|payments|pickpoints|profiles|receivers|promo|getOrder|order|checkLocality|getProfilePrice)$/,
  /^\/shop\/shop_basket\.php$/,
  /^\/basket\/?$/,
  /^\/restApi\/v4\/location\/getLocation$/,
  /^\/order\/payment\/\d+(\/[^/]+)?\/?$/,
];
const POST_OK = [/^\/sv-api\/order$/]; // создание заказа — только по нажатию участника на странице
// очистить корзину сайта в сессии участника перед оформлением: в ней могли остаться строки прошлого визита или
// товары на других участников, и сайт считал бы заказ не по корзине магазина (затрагивает только эту сессию)
const MEMBER_POST_OK = [...POST_OK, /^\/ajax\/deleteBasketItems\.php$/];
// регистрация на сайте магазина (магазин России): настройки формы, поиск консультанта, проверка e-mail и создание
// аккаунта — только для гостевой сессии; создаёт аккаунт лишь отправка формы человеком
const REG_GET = [/^\/restApi\/registration\/init\/?$/, /^\/restApi\/registration\/consultant\/?$/];
const REG_POST = [/^\/restApi\/validEmail\/?$/, /^\/restApi\/registration\/new\/?$/];
// гостю «Друга клуба» ещё можно очистить корзину своей сессии перед заполнением (иначе позиции удваиваются)
const GUEST_POST_OK = [...POST_OK, /^\/ajax\/deleteBasketItems\.php$/, ...REG_POST];
const GUEST_GET_OK = [...GET_OK, ...REG_GET];
// сайты магазина, на которых открывается гостевая сессия
const GUEST_SITE = /^([a-z]{2,3}\.)?coral\.club$|^(www\.)?coralclub\.(ru|us)$/;

// через запятую, точку с запятой или пробел (в Яндексе запятая разделяет сами переменные окружения)
const origins = (env) => String(env.ALLOWED_ORIGINS ?? "").split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
function cors(request, env) {
  const o = request.headers.get("origin");
  const h = { vary: "Origin", "cache-control": "no-store" };
  if (o && origins(env).includes(o)) {
    h["access-control-allow-origin"] = o;
    h["access-control-allow-headers"] = "authorization, content-type, x-lk-sid, x-lk-token";
    h["access-control-allow-methods"] = "GET, POST, OPTIONS";
    h["access-control-expose-headers"] = "x-lk-sid";
    h["access-control-max-age"] = "86400";
  }
  return h;
}
const reply = (request, env, status, data, extra = {}) =>
  new Response(typeof data === "string" ? data : JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors(request, env), ...extra } });

/** Магазин иногда дописывает перед JSON скрипт часового пояса: оставляем один JSON. */
function stripScript(text) {
  if (!text.startsWith("<script>")) return text;
  const end = text.indexOf("</script>");
  const rest = end === -1 ? "" : text.slice(end + 9).trimStart();
  return rest.startsWith("{") || rest.startsWith("[") ? rest : text;
}

async function createSession(request, env) {
  // токен кабинета — в x-lk-token (Яндекс Cloud Functions считает Authorization своим ключом вызова и отвечает 403
  // сам); Authorization — для старых страниц и Cloudflare
  const lk = request.headers.get("x-lk-token") ?? "";
  const auth = lk ? `Bearer ${lk}` : (request.headers.get("authorization") ?? "");
  if (!/^Bearer \S{10,}$/.test(auth)) return reply(request, env, 401, { error: "Нужен токен API кабинета" });
  const base = env.CC4_BASE ?? "https://api.coral.club";
  const r = await fetch(`${base}/api/v1/web_views/checkout_new`, { headers: { authorization: auth, accept: "application/json" } });
  // журнал (wrangler tail): только статусы и хосты, без токенов и ссылок
  if (r.status === 401) {
    console.log("session ✗ API кабинета: 401 (токен не принят)");
    return reply(request, env, 401, { error: "Токен не принят, войдите заново" });
  }
  const data = (await r.json().catch(() => null))?.data;
  const opened = await openShopSession(data);
  console.log(`session ${opened.jar ? `→ ${opened.host}` : `✗ ${opened.error ?? "магазин не открыл сессию"}`} · web_views ${r.status}`);
  if (!opened.jar) return reply(request, env, 502, { error: opened.error ?? "Магазин не открыл сессию" });
  const sid = await sessionsFor(env).create({ jar: [...opened.jar], host: opened.host });
  return reply(request, env, 200, { sid, expiresIn: TTL });
}

async function createGuestSession(request, env) {
  const body = await request.json().catch(() => null);
  const site = String(body?.site ?? "").toLowerCase();
  if (!GUEST_SITE.test(site)) return reply(request, env, 400, { error: "Неизвестный сайт магазина" });
  const jar = new Map();
  const { res, finalUrl } = await follow(`https://${site}/`, jar);
  // сайт страны может жить на своём домене (ru.coral.club → coralclub.ru): сессия — на том, куда пришли
  const final = new URL(finalUrl);
  const host = GUEST_SITE.test(final.hostname) ? final.origin : `https://${site}`;
  console.log(`guest → ${site}${host.endsWith(site) ? "" : ` (${final.hostname})`} · ${res?.status ?? "нет ответа"} · ${jar.has("PHPSESSID") ? "сессия есть" : "без PHPSESSID"}`);
  if (!res) return reply(request, env, 502, { error: "Магазин не ответил" });
  const sid = await sessionsFor(env).create({ jar: [...jar], host, guest: true });
  return reply(request, env, 200, { sid, expiresIn: TTL });
}

async function shopCall(request, env, rest, url) {
  const sid = request.headers.get("x-lk-sid") ?? "";
  const store = sessionsFor(env);
  const stored = await store.read(sid);
  if (!stored) return reply(request, env, 401, { error: "session" });
  const { jar: pairs, host, guest = false } = stored;
  const jar = new Map(pairs);
  // сессия изменилась (куки магазина) или пора продлить — сохранить; хранилище без памяти отдаёт новый ключ
  const keep = async () => {
    const next = await store.write(sid, { ...stored, jar: [...jar], host, guest }, JSON.stringify(pairs) !== JSON.stringify([...jar]));
    return next ? { "x-lk-sid": next } : {};
  };
  // ссылка оплаты заказа из API кабинета (paymentLink): проходим её до банка и отдаём адрес банка
  if (request.method === "POST" && rest === "/pay") {
    const body = await request.json().catch(() => null);
    const link = body?.link;
    if (!isPaymentLink(link)) return reply(request, env, 400, { error: "Это не ссылка оплаты магазина" });
    // method: способ оплаты из чек-аута (например 160:bank_card); на странице заказа выбирается такой же
    const method = typeof body?.method === "string" ? body.method.slice(0, 40) : "";
    const started = Date.now();
    const r = await resolveFrom({ jar: new Map(), url: new URL(link), method });
    // журнал (wrangler tail): только статусы, хосты и пути, без сессий, ссылок и параметров
    console.log(`pay ${r.target ? `→ ${new URL(r.target.url).host}` : `✗ ${r.error}`} · ${Date.now() - started} мс · ${(r.hops ?? []).join(" › ")}`);
    return r.target ? reply(request, env, 200, { target: r.target }) : reply(request, env, 502, { error: r.error, hops: r.hops });
  }
  const allowed = request.method === "POST" ? (guest ? GUEST_POST_OK : MEMBER_POST_OK) : request.method === "GET" ? (guest ? GUEST_GET_OK : GET_OK) : [];
  if (!allowed.some((re) => re.test(rest))) return reply(request, env, 403, { error: "Этот путь чек-аута не пропускается", path: rest });
  // страница оплаты отвечает редиректом на банк: проходим его здесь и отдаём готовый адрес банка
  if (request.method === "GET" && /^\/order\/payment\//.test(rest)) {
    // /order/payment/<заказ>/<способ>: способ оплаты из пути — его же и выбираем на странице заказа
    let method = rest.split("/")[4] ?? "";
    try {
      method = decodeURIComponent(method);
    } catch {
      /* как есть */
    }
    const r = await resolvePayment({ jar, origin: host, path: rest + url.search, method });
    const extra = await keep();
    return r.target ? reply(request, env, 200, { target: r.target }, extra) : reply(request, env, 502, { error: r.error, hops: r.hops }, extra);
  }
  const init = { method: request.method, redirect: "manual", headers: { accept: "application/json, text/html, */*", cookie: cookieHeader(jar) } };
  if (request.method === "POST") {
    init.body = await request.text();
    const ct = request.headers.get("content-type");
    if (ct) init.headers["content-type"] = ct;
  }
  const up = await fetch(`${host}${rest}${url.search}`, init);
  storeCookies(jar, up);
  const extra = await keep();
  const text = stripScript(await up.text());
  // переход магазина (например, после наполнения корзины) браузеру не отдаём: fetch на чужой 302 без адреса обрывается
  const status = up.status >= 300 && up.status < 400 ? 200 : up.status;
  return new Response(text, { status, headers: { "content-type": up.headers.get("content-type") ?? "text/plain", ...cors(request, env), ...extra } });
}

const gateway = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request, env) });
    const o = request.headers.get("origin");
    if (o && !origins(env).includes(o)) return reply(request, env, 403, { error: "Источник не разрешён" });
    try {
      // ключ поиска адреса Google: браузерный (с ограничением по HTTP-референту), хранится секретом Worker, а не в репозитории
      if (url.pathname === "/config" && request.method === "GET") return reply(request, env, 200, { placesKey: env.GOOGLE_PLACES_KEY ?? "" });
      if (url.pathname === "/geo" && request.method === "GET") {
        // город магазина России по IP: страна и координаты города, которые Cloudflare знает о запросе
        // (в Яндекс Cloud Functions этих данных нет: пустой ответ — магазин ставит Москву и спрашивает город)
        const cf = request.cf ?? {};
        const lat = Number(cf.latitude);
        const lng = Number(cf.longitude);
        return reply(request, env, 200, { country: String(cf.country ?? ""), ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {}) });
      }
      if (url.pathname === "/session" && request.method === "POST") return await createSession(request, env);
      if (url.pathname === "/session/guest" && request.method === "POST") return await createGuestSession(request, env);
      if (url.pathname.startsWith("/shop/")) return await shopCall(request, env, url.pathname.slice("/shop".length), url);
      return reply(request, env, 404, { error: "not found" });
    } catch (e) {
      console.log(`✗ ${url.pathname}: ${e?.message ?? e}`);
      return reply(request, env, 502, { error: "Посредник не смог ответить" });
    }
  },
};

export default gateway;
