/**
 * Analytics for the /landing pages — GA4 through gtag.js plus a GTM-style
 * dataLayer, following the "Комплексная разметка аналитики GA4 / DataLayer"
 * spec (task 327840).
 *
 * Every event goes two ways:
 *  1. `dataLayer.push({ event, … })` — the exact contract of the spec, ready
 *     for a GTM container the day one is added;
 *  2. `gtag('event', name, params)` — so the GA4 tag on the page (the plain
 *     gtag.js snippet) receives it now. When GTM takes over the GA4 tag, set
 *     FORWARD_TO_GTAG to false to avoid double counting.
 *
 * Nothing is sent from localhost or from pages outside /landing: there the
 * event is only printed to the console (and kept in dataLayer) so tests do
 * not pollute the real GA4 property. `?ga=on` forces sending (GA4 DebugView),
 * `?ga=off` mutes everything.
 */

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "G-MLKGZ6XHY5";

/** Forward every event to gtag(); turn off once GTM owns the GA4 tag. */
export const FORWARD_TO_GTAG = true;

/** Extra parameters added to every event (e.g. the referring distributor). */
let context: Params = {};
export function setTrackingContext(next: Params): void {
  context = { ...context, ...next };
}

export type Params = Record<string, unknown>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    ym?: ((...args: unknown[]) => void) & { a?: unknown[]; l?: number };
    ymDataLayer?: unknown[];
  }
}

const inBrowser = () => typeof window !== "undefined";

/**
 * Pages outside /landing and /friend that turn tracking on themselves (the Russian shop /ru mounts its own
 * runtime and calls enableTracking). `metrika` — a Yandex Metrica counter that receives every event too.
 */
let forced = false;
/** Счётчики Метрики: каждое событие уходит во все (общий tag.js — второй счётчик скрипт не догружает). */
let metrikaIds: number[] = [];
/** Parameters computed at the moment of each event (page type, signed in or not). */
let dynamic: (() => Params) | null = null;
export function enableTracking(opts: { metrika?: number | number[]; context?: () => Params } = {}): void {
  forced = true;
  if (opts.metrika) metrikaIds = (Array.isArray(opts.metrika) ? opts.metrika : [opts.metrika]).filter(Boolean);
  if (opts.context) dynamic = opts.context;
}
export const METRIKA_ID = () => metrikaIds[0] ?? 0;
export const METRIKA_IDS = () => metrikaIds;

/** Which project the page belongs to — added to every event for filtering. */
export const landingId = () =>
  inBrowser() && /\/friend(\/|$)/.test(window.location.pathname)
    ? "friend_club"
    : "labspace";

/** Landing routes only (the English prototype is not tracked): /landing/…
 *  and /friend/… on GitHub Pages, /landings/<name>/… on coralclub.ru. */
export const isLandingPage = () =>
  inBrowser() &&
  (forced || /\/(landings?|friend)(\/|$)/.test(window.location.pathname)) &&
  !isCardPage();

/** The page where the card number is typed: no analytics, no third-party
 *  scripts of ours (the checkout leads here by a full page load). */
export const isCardPage = () =>
  inBrowser() && /\/friend\/checkout\/pay(\/|$)/.test(window.location.pathname);

const isLocalHost = () => {
  if (!inBrowser()) return true;
  const h = window.location.hostname;
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "[::1]" ||
    h.endsWith(".localhost") ||
    h.endsWith(".test")
  );
};

const gaFlag = () =>
  inBrowser() ? new URLSearchParams(window.location.search).get("ga") : null;

/** Real sending (gtag.js is loaded and events are forwarded)? */
export const gaLive = () => {
  const flag = gaFlag();
  if (flag === "off") return false;
  if (flag === "on") return true;
  return !isLocalHost();
};

/** 'yes' inside the mobile app's WebView, 'no' in a normal browser. */
export function webViewFlag(): "yes" | "no" {
  if (!inBrowser()) return "no";
  const q = new URLSearchParams(window.location.search).get("webview");
  try {
    if (q === "yes" || q === "no") {
      window.sessionStorage.setItem("coralclub.webview", q);
      return q;
    }
    const kept = window.sessionStorage.getItem("coralclub.webview");
    if (kept === "yes" || kept === "no") return kept;
  } catch {
    /* storage unavailable */
  }
  const w = window as unknown as Record<string, unknown>;
  const ua = navigator.userAgent;
  const embedded =
    Boolean(w.ReactNativeWebView) ||
    /; wv\)/.test(ua) || // Android WebView
    (/(iPhone|iPod|iPad)/.test(ua) &&
      /AppleWebKit/.test(ua) &&
      !/Safari/.test(ua));
  return embedded ? "yes" : "no";
}

/** Makes sure `dataLayer` and `gtag()` exist (same shape as Google's snippet). */
export function ensureGtag() {
  if (!inBrowser()) return;
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    // gtag.js only understands the `arguments` object, not an array
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  }
}

/**
 * Sends one event.
 * @param ecommerce the spec's `ecommerce` object (items, value, currency …);
 *                  pushed after `{ ecommerce: null }` as the spec requires.
 */
export function track(
  event: string,
  params: Params = {},
  ecommerce?: Params,
): void {
  if (!isLandingPage()) return;
  ensureGtag();
  const base: Params = {
    webView: webViewFlag(),
    landing: landingId(),
    ...(dynamic ? dynamic() : {}),
    ...context,
    ...params,
  };

  if (ecommerce) window.dataLayer!.push({ ecommerce: null });
  window.dataLayer!.push({
    event,
    ...base,
    ...(ecommerce ? { ecommerce } : {}),
  });

  // товар фазы (гидратация, очищение): ещё отдельное событие `view_item_hydration`, `add_to_cart_hydration` — его
  // видно в отчёте событий GA4 без регистрации параметра product_phase (нужны права редактора), и из таких событий
  // строится воронка по товарам фазы. Без items — e-commerce метрики не задваиваются.
  const phaseEvent = phaseEventName(event, base);
  const phaseFields: Params = phaseEvent && ecommerce ? { value: ecommerce.value, currency: ecommerce.currency } : {};

  if (gaFlag() === "off") return;
  if (gaLive()) {
    if (FORWARD_TO_GTAG && window.gtag) {
      // GA4 wants the e-commerce fields at the top level of the event
      window.gtag("event", event, {
        ...base,
        ...(ecommerce ?? {}),
        ...(gaFlag() === "on" ? { debug_mode: true } : {}),
      });
      if (phaseEvent) window.gtag("event", phaseEvent, { ...base, ...phaseFields, ...(gaFlag() === "on" ? { debug_mode: true } : {}) });
    }
    toMetrika(event, base, ecommerce);
  } else {
    console.info(`[analytics] ${event}`, {
      ...base,
      ...(ecommerce ? { ecommerce } : {}),
    });
    if (phaseEvent) console.info(`[analytics] ${phaseEvent}`, { ...base, ...phaseFields });
  }
}

const PHASE_GOALS = new Set(["view_item", "add_to_cart", "select_item"]);
/** `view_item_hydration` и т. п. — для товара гидратации или очищения (параметр product_phase), иначе null. */
function phaseEventName(event: string, params: Params): string | null {
  const ph = params.product_phase;
  return typeof ph === "string" && ph !== "personalization" && PHASE_GOALS.has(event) ? `${event}_${ph}` : null;
}

/** Ties the session to the club number (spec 1.2: user_ID → user_id). */
export function identify(clubId: string): void {
  if (!isLandingPage() || !clubId) return;
  ensureGtag();
  if (gaLive() && window.gtag) {
    // `set` — every later hit carries it; `config` without a second page_view
    window.gtag("set", { user_id: clubId });
    window.gtag("config", GA_ID, { user_id: clubId, send_page_view: false });
  }
  if (gaLive() && metrikaIds.length && window.ym) {
    for (const id of metrikaIds) {
      window.ym(id, "setUserID", clubId);
      window.ym(id, "userParams", { UserID: clubId });
    }
  }
}

/* ------------------------------ Yandex Metrica ------------------------------ */

/** Clicks and "seen" blocks: Metrica's own click map and Webvisor cover them, goals would only add noise. */
const METRIKA_SKIP = new Set(["link_click", "button_click", "section_view"]);

type GaItem = Record<string, unknown>;
const toProduct = (it: GaItem, list?: unknown) => ({
  id: it.item_id,
  name: it.item_name,
  price: it.price,
  brand: it.item_brand,
  category: [it.item_category, it.item_category2].filter(Boolean).join("/"),
  variant: it.item_variant,
  ...(it.quantity !== undefined ? { quantity: it.quantity } : {}),
  ...(it.index !== undefined ? { position: it.index } : {}),
  ...(list ? { list } : {}),
});

/** The GA4 e-commerce object in Metrica's own format (ymDataLayer, counter option `ecommerce: "ymDataLayer"`). */
function metrikaEcommerce(event: string, e: Params): Params | null {
  const items = (Array.isArray(e.items) ? e.items : []) as GaItem[];
  const products = items.map((it) => toProduct(it, e.item_list_name || e.item_list_id));
  const promo = [{ id: e.promotion_id, name: e.promotion_name, creative: e.creative_name, position: e.creative_slot }];
  switch (event) {
    case "view_item":
      return { detail: { products } };
    case "add_to_cart":
      return { add: { products } };
    case "remove_from_cart":
      return { remove: { products } };
    case "view_item_list":
      return { impressions: products };
    case "select_item":
      return { click: { products } };
    case "view_promotion":
      return { promoView: { promotions: promo } };
    case "select_promotion":
      return { promoClick: { promotions: promo } };
    case "purchase":
      return { purchase: { actionField: { id: e.transaction_id, revenue: e.value, ...(e.shipping !== undefined ? { shipping: e.shipping } : {}) }, products } };
    default:
      return null;
  }
}

function toMetrika(event: string, params: Params, ecommerce?: Params): void {
  if (!metrikaIds.length || !inBrowser()) return;
  if (ecommerce) {
    const ec = metrikaEcommerce(event, ecommerce);
    if (ec) {
      window.ymDataLayer = window.ymDataLayer || [];
      window.ymDataLayer.push({ ecommerce: { currencyCode: ecommerce.currency ?? "RUB", ...ec } });
    }
  }
  if (METRIKA_SKIP.has(event) || !window.ym) return;
  const flat: Params = { ...params };
  if (ecommerce) {
    if (ecommerce.value !== undefined) flat.value = ecommerce.value;
    if (ecommerce.transaction_id !== undefined) flat.order_id = ecommerce.transaction_id;
    if (Array.isArray(ecommerce.items)) flat.items_count = ecommerce.items.length;
  }
  const ym = window.ym;
  const each = (...args: unknown[]) => metrikaIds.forEach((id) => ym(id, ...args));
  each("reachGoal", event, flat);
  // товар фазы (гидратация, очищение): ещё цель с фазой — `view_item_hydration`, `add_to_cart_hydration`; из них
  // в Метрике собирается воронка по товарам гидратации (параметры целей в воронке не фильтруются)
  const phaseEvent = phaseEventName(event, params);
  if (phaseEvent) each("reachGoal", phaseEvent, flat);
  // то же событие — параметром визита: отчёт «Параметры визитов» не требует ни целей, ни сегментов (их заводит только
  // редактор счётчика), в нём видно, в скольких визитах было событие. Дерево: «Магазин России» → домен (coralclub.pro,
  // coralclub.ru…) → имя события → фаза товара / тип страницы; у поиска — сам запрос (view_search_results — нашлось,
  // search_no_results — не нашлось, search_suggestion_click — чип «Часто ищут»)
  const term = typeof params.search_term === "string" ? params.search_term.trim().toLowerCase().slice(0, 100) : "";
  const leaf = term || (typeof params.product_phase === "string" ? params.product_phase : typeof params.page_type === "string" ? params.page_type : "—");
  each("params", { "Магазин России": { [window.location.hostname]: { [event]: { [leaf]: 1 } } } });
}

/* ------------------------- events across a page load ------------------------- */

const PENDING = "coralclub.analytics.pending";

/**
 * For an event right before a full page load (sign-in, registration): kept in the tab's storage and sent by the
 * next page (flushPending), so it is not lost with the old page.
 */
export function trackAfterLoad(event: string, params: Params = {}, ecommerce?: Params): void {
  if (!isLandingPage()) return;
  try {
    const list = JSON.parse(window.sessionStorage.getItem(PENDING) ?? "[]") as unknown[];
    list.push({ event, params, ecommerce, at: Date.now() });
    window.sessionStorage.setItem(PENDING, JSON.stringify(list.slice(-10)));
  } catch {
    track(event, params, ecommerce); // no storage: try now
  }
}

/** Sends the events the previous page left (fresh ones only: older than 10 minutes are dropped). */
export function flushPending(): void {
  if (!inBrowser()) return;
  let list: { event: string; params: Params; ecommerce?: Params; at: number }[] = [];
  try {
    list = JSON.parse(window.sessionStorage.getItem(PENDING) ?? "[]");
    window.sessionStorage.removeItem(PENDING);
  } catch {
    return;
  }
  for (const x of list) if (Date.now() - x.at < 600_000) track(x.event, x.params, x.ecommerce);
}

/** Runs `fn` once per `key` for the lifetime of the page. */
const once = new Set<string>();
export function trackOnce(key: string, fn: () => void): void {
  if (once.has(key)) return;
  once.add(key);
  fn();
}
