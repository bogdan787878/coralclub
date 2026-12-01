"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { ensureMember, getToken } from "@coral/api";
import { getStore } from "@coral/cart/store";
import { GA_ID, METRIKA_ID, METRIKA_IDS, enableTracking, ensureGtag, flushPending, gaLive, identify, track, trackOnce, webViewFlag } from "@/lib/analytics";
import { RU_CURRENCY, RU_METRIKA_ID, RU_METRIKA_OWN, RU_METRIKA_WEBVISOR, phaseParam, ruCartSummary, ruItem, ruPageType } from "@/lib/ru/analytics";
import { savedRef } from "@/lib/ru/ref";

/**
 * Аналитика магазина России (подключена в app/ru/layout.tsx). Счётчики: GA4 G-MLKGZ6XHY5 (тот же, что у лендинга
 * Labspace, события отличаются `landing: "ru_shop"`) и резервная Яндекс Метрика 76261912 (цели = имена событий,
 * электронная коммерция — ymDataLayer). С localhost ничего не уходит: события в консоли, `?ga=on` — настоящая отправка.
 *
 * Здесь — всё, что не привязано к одному экрану:
 *  - просмотры страниц (GA4 — сам по истории браузера, Метрика — hit на каждый переход);
 *  - клики (`link_click` / `button_click`), в том числе внутри shadow DOM шапки (cc-layout) и корзины (cc-cart);
 *  - показы (≥ 50% на 1 с): акции, ряды товаров, разделы — и у того, что появилось позже (фильтры, поиск);
 *  - `select_item`, `select_promotion`, корзина: `add_to_cart` / `remove_from_cart`, `view_cart`, `begin_checkout`, `share`;
 *  - кто покупатель: `user_status` (guest / member), `user_id` (Coral ID), `invited` (пришёл по приглашению).
 * События экранов (товар, поиск, каталог, город, вход, регистрация, оформление) — в самих экранах.
 */

const ZONES = ["header", "tabbar", "footer", "home", "catalog", "catalog_sale", "product_card", "search", "cart", "checkout", "login", "city"];

// включаем до первого рендера: события экранов (их эффекты идут раньше эффектов этого компонента) не теряются
if (typeof window !== "undefined") {
  enableTracking({
    metrika: [RU_METRIKA_OWN, RU_METRIKA_ID],
    context: () => ({
      landing: "ru_shop",
      page_type: ruPageType(window.location.pathname),
      user_status: getToken() ? "member" : "guest",
      invited: savedRef() ? "yes" : "no",
    }),
  });
}

/* ---------------------------------- клики ---------------------------------- */

/** Что нажали: ссылка или кнопка. Путь события — сквозь shadow DOM (шапка и корзина — веб-компоненты). */
function controlOf(path: EventTarget[]): { el: Element; link: boolean } | null {
  for (const n of path) {
    if (!(n instanceof Element)) continue;
    if (n instanceof HTMLAnchorElement && n.hasAttribute("href")) return { el: n, link: true };
    if (n.matches('button, [role="button"], [role="tab"], [role="radio"], [role="switch"], summary, input[type="checkbox"], input[type="radio"]')) return { el: n, link: false };
    if (n.tagName === "LABEL") {
      const input = n.querySelector('input[type="checkbox"], input[type="radio"]');
      if (input) return { el: input, link: false };
    }
  }
  return null;
}

/** Ближайший по пути предок с атрибутом (через границы shadow DOM). */
function upPath(path: EventTarget[], from: Element, attr: string): Element | null {
  const i = path.indexOf(from);
  for (const n of path.slice(Math.max(0, i))) if (n instanceof Element && n.hasAttribute(attr)) return n;
  return null;
}

function zoneOf(path: EventTarget[], el: Element): string {
  const own = upPath(path, el, "data-analytics-location")?.getAttribute("data-analytics-location");
  if (own) return own;
  const i = path.indexOf(el);
  for (const n of path.slice(Math.max(0, i))) {
    if (!(n instanceof Element)) continue;
    if (n.tagName === "CC-CART") return "cart";
    if (n.tagName === "CC-LAYOUT") return n.matches("[slot]") ? "header" : el.closest("nav, [part~='tabbar'], .tabbar") ? "tabbar" : "header";
  }
  const t = ruPageType(window.location.pathname);
  return t === "product" ? "product_card" : t === "registration" ? "login" : t;
}

/** Видимый текст (innerText разделяет блоки пробелом: «10 саше 688 ₽», а не «10 саше688 ₽»). */
const text = (el: Element | null | undefined) => ((el instanceof HTMLElement ? el.innerText : el?.textContent) ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

function idOf(el: Element): string {
  const act = el.getAttribute("data-act");
  // переключатель или галочка: подпись — в label вокруг (у радио фасовки — «10 саше 688 ₽»)
  const input = el instanceof HTMLInputElement ? `${el.name ? `${el.name}: ` : ""}${text(el.closest("label")) || el.value}` : "";
  return el.getAttribute("data-analytics-id") || (act ? `cart_${act}` : "") || el.getAttribute("aria-label") || input || el.id || text(el);
}

const listOf = (box: Element | null) => ({
  item_list_id: box?.getAttribute("data-analytics-list") ?? "",
  item_list_name: box?.getAttribute("data-analytics-list-name") ?? box?.getAttribute("data-analytics-list") ?? "",
});

const promoOf = (box: Element) => ({
  promotion_id: box.getAttribute("data-analytics-promo") ?? "",
  promotion_name: box.getAttribute("data-analytics-promo-name") ?? "",
  creative_name: box.getAttribute("data-analytics-creative") ?? "",
  creative_slot: box.getAttribute("data-analytics-slot") ?? "",
});

/** Откуда положили в корзину: последний клик (зона и ряд товаров) — для `add_to_cart`. */
let lastClick = { at: 0, location: "", list: "" };

/** Клик по label браузер повторяет кликом по его input — второй не считаем. */
let prev: { el: Element | null; at: number } = { el: null, at: 0 };

function onClick(e: MouseEvent) {
  const path = e.composedPath();
  const hit = controlOf(path);
  if (!hit) return;
  const { el, link } = hit;
  const now = Date.now();
  if (prev.el === el && now - prev.at < 300) return;
  prev = { el, at: now };
  const element_id = idOf(el);
  const element_location = zoneOf(path, el);
  if (!ZONES.includes(element_location)) console.warn(`[analytics] element_location "${element_location}" нет в справочнике`, el);
  const list = upPath(path, el, "data-analytics-list");
  lastClick = { at: Date.now(), location: element_location, list: list?.getAttribute("data-analytics-list") ?? "" };

  if (link) {
    const a = el as HTMLAnchorElement;
    let link_type = "internal";
    try {
      if ((a.getAttribute("href") ?? "").startsWith("#")) link_type = "anchor";
      else if (new URL(a.href).host !== window.location.host) link_type = "external";
    } catch {
      /* относительная ссылка */
    }
    track("link_click", { element_id, element_location, link_type, link_url: a.href, link_text: (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80) });
  } else {
    track("button_click", { element_id, element_location });
  }

  // карточка товара: фото или название открывают страницу товара
  const card = upPath(path, el, "data-analytics-item");
  if (link && card) {
    const it = ruItem(card.getAttribute("data-analytics-item") ?? "");
    if (it) {
      const index = Number(card.getAttribute("data-analytics-index")) || undefined;
      const l = listOf(list);
      track("select_item", phaseParam(it.item_id), { ...l, items: [{ ...it, ...l, index }] });
    }
  }

  const promo = upPath(path, el, "data-analytics-promo");
  if (promo) track("select_promotion", {}, promoOf(promo));

  if (element_id === "cart_share") {
    const s = ruCartSummary();
    track("share", { content_type: "cart", method: typeof navigator.share === "function" ? "system" : "copy", item_id: s.items.map((i) => i.item_id).join(",") });
  }
}

/* --------------------------------- корзина --------------------------------- */

function onCartChange(e: Event) {
  const { type, coralId, qty } = (e as CustomEvent<{ type: "add" | "remove"; coralId: string; qty: number }>).detail;
  const line = getStore().cartState().lines.find((l) => l.id === coralId);
  const it = ruItem(coralId, line?.now);
  if (!it) return;
  const recent = Date.now() - lastClick.at < 15_000;
  track(
    type === "add" ? "add_to_cart" : "remove_from_cart",
    { ...phaseParam(coralId), ...(recent ? { cart_source: lastClick.location, ...(lastClick.list ? { item_list_id: lastClick.list } : {}) } : {}) },
    { currency: RU_CURRENCY, value: Math.round(it.price * qty * 100) / 100, items: [{ ...it, quantity: qty }] },
  );
}

/** «Оформить заказ» в корзине (событие cc-cart). Гость дальше идёт на вход — это тоже шаг оформления. */
function onCheckout() {
  const s = ruCartSummary();
  if (!s.items.length) return;
  track("begin_checkout", { cart_quantity: s.quantity, next_step: getToken() ? "checkout" : "login" }, { currency: RU_CURRENCY, value: s.value, items: s.items });
}

/** Страница корзины: `view_cart` (или пустая корзина), когда корзина загружена. */
function watchCartPage(): () => void {
  const store = getStore();
  let done = false;
  const check = () => {
    const st = store.cartState();
    if (done || st.status === "loading" || st.busy) return;
    done = true;
    const s = ruCartSummary(st.lines);
    if (s.items.length) track("view_cart", { cart_quantity: s.quantity }, { currency: RU_CURRENCY, value: s.value, items: s.items });
    else track("view_cart_empty", {});
  };
  const stop = store.subscribe(check);
  return () => stop();
}

/* --------------------------------- показы --------------------------------- */

/** Виден: половина блока на экране — или блок (длинная сетка каталога, выдача поиска) занимает половину экрана. */
const visible = (en: IntersectionObserverEntry) =>
  en.isIntersecting && en.intersectionRect.height >= Math.min(en.boundingClientRect.height, window.innerHeight) * 0.5;

/** Виден 1 секунду → `fire`; следит и за блоками, которые появятся позже (фильтры, выдача поиска). */
function watchSeen(selector: string, fire: (el: Element) => void): () => void {
  const timers = new Map<Element, number>();
  const seen = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (visible(en)) {
          if (!timers.has(en.target))
            timers.set(
              en.target,
              window.setTimeout(() => {
                timers.delete(en.target);
                fire(en.target);
              }, 1000),
            );
        } else {
          const t = timers.get(en.target);
          if (t) window.clearTimeout(t);
          timers.delete(en.target);
        }
      }
    },
    { threshold: [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1] },
  );
  const scan = () =>
    document.querySelectorAll(selector).forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      io.observe(el);
    });
  scan();
  let pending = 0;
  const mo = new MutationObserver(() => {
    if (pending) return;
    pending = window.setTimeout(() => {
      pending = 0;
      scan();
    }, 300);
  });
  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    mo.disconnect();
    io.disconnect();
    window.clearTimeout(pending);
    timers.forEach((t) => window.clearTimeout(t));
  };
}

/** В `view_item_list` — не больше 50 товаров (каталог целиком слишком велик для одного события). */
const LIST_MAX = 50;

/* --------------------------------- рантайм --------------------------------- */

/** Прошлая страница внутри приложения — referer для просмотра в Метрике (и защита от повторного hit). */
let prevHref = "";
let started = false;

export function RuAnalytics() {
  const pathname = usePathname() ?? "";
  const [live, setLive] = useState(false);

  // счётчики: GA4 (gtag.js) и Метрика (tag.js) — только при настоящей отправке
  useEffect(() => {
    if (!gaLive()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- известно только после загрузки
    setLive(true);
    if (started) return; // один раз на загрузку страницы (повторный эффект — без второго page_view)
    started = true;
    ensureGtag();
    window.gtag!("js", new Date());
    window.gtag!("set", { webView: webViewFlag(), landing: "ru_shop" });
    window.gtag!("config", GA_ID);
    if (METRIKA_IDS().length) {
      window.ym =
        window.ym ||
        Object.assign(
          function ym(...args: unknown[]) {
            (window.ym!.a = window.ym!.a || []).push(args);
          },
          { l: Date.now() },
        );
      window.ymDataLayer = window.ymDataLayer || [];
      // defer: просмотры страниц отправляем сами (приложение меняет страницы без перезагрузки)
      // электронная коммерция обоих счётчиков — из ymDataLayer (в dataLayer — формат GA4); Вебвизор — в одном
      for (const mid of METRIKA_IDS())
        window.ym(mid, "init", { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: mid === RU_METRIKA_WEBVISOR, ecommerce: "ymDataLayer" });
    }
  }, []);

  // события прошлой страницы (вход, регистрация — перед полной перезагрузкой) и кто покупатель
  useEffect(() => {
    flushPending();
    // пришли по пригласительной ссылке дистрибьютора (?ref=Coral ID)
    if (new URLSearchParams(window.location.search).get("ref")) trackOnce("invite_link_open", () => track("invite_link_open", { landing_page: ruPageType(window.location.pathname) }));
    if (!getToken()) return;
    ensureMember()
      .then((id) => id && identify(String(id)))
      .catch(() => undefined);
  }, []);

  // клики и корзина — на всё время визита
  useEffect(() => {
    document.addEventListener("click", onClick, true);
    window.addEventListener("coralclub:cart:change", onCartChange);
    document.addEventListener("cc:cart:checkout", onCheckout);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("coralclub:cart:change", onCartChange);
      document.removeEventListener("cc:cart:checkout", onCheckout);
    };
  }, []);

  // просмотр страницы в Метрике (GA4 считает переходы по истории сам) и корзина
  useEffect(() => {
    const href = window.location.href;
    if (gaLive() && window.ym && href !== prevHref) for (const mid of METRIKA_IDS()) window.ym(mid, "hit", href, { title: document.title, referer: prevHref || document.referrer });
    prevHref = href;
    if (/\/cart(\/|$)/.test(pathname)) return watchCartPage();
  }, [pathname]);

  // показы — заново на каждой странице
  useEffect(() => {
    const stops = [
      watchSeen("[data-analytics-promo]", (el) => {
        const p = promoOf(el);
        trackOnce(`promo:${pathname}:${p.promotion_id}:${p.creative_slot}`, () => track("view_promotion", {}, p));
      }),
      watchSeen("[data-analytics-list]", (el) => {
        const l = listOf(el);
        const codes = (el.getAttribute("data-analytics-list-items") ?? "").split(",").filter(Boolean);
        trackOnce(`list:${pathname}:${l.item_list_id}:${codes.slice(0, 12).join(",")}`, () => {
          const items = codes.slice(0, LIST_MAX).flatMap((c, i) => {
            const it = ruItem(c);
            return it ? [{ ...it, ...l, index: i + 1 }] : [];
          });
          if (items.length) track("view_item_list", { items_total: codes.length }, { ...l, items });
        });
      }),
      watchSeen("[data-analytics-section]", (el) => {
        const id = el.getAttribute("data-analytics-section") ?? "";
        trackOnce(`section:${pathname}:${id}`, () => track("section_view", { section_id: id }));
      }),
    ];
    return () => stops.forEach((s) => s());
  }, [pathname]);

  return live ? (
    <>
      {/* счётчики — после полной загрузки страницы (lazyOnload): ~100 КБ кода не спорят на телефоне с картинками и
          кодом магазина; события до этого копятся в очереди (dataLayer, ym.a) и уходят, когда счётчики загрузятся */}
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="lazyOnload" />
      {METRIKA_ID() ? <Script src="https://mc.yandex.ru/metrika/tag.js" strategy="lazyOnload" /> : null}
    </>
  ) : null;
}
