/**
 * <cc-layout> — общий Layout продукта: шапка и нижнее меню с кнопкой корзины и бейджем. Сама корзина — отдельное
 * приложение (<cc-cart>, пакет @coral/cart) на своей странице: кнопка ведёт туда (links.cart).
 *
 * Атрибуты:
 *   active       текущий раздел (подсвечивается): home | catalog | cart | me
 *   parts        что рисовать: без атрибута "header tabbar"; "tabbar"; "header"; "" (ничего)
 *   header       вид шапки: "center" (по умолчанию: слово-логотип по центру, значки на десктопе) | "bar" (меню и
 *                логотип слева, слоты и корзина справа, как в «Друге клуба»)
 *   tabs         разделы нижнего меню и значков шапки, по порядку: по умолчанию "home catalog cart me"
 *   links        JSON с адресами: {"home","catalog","cart","me"}
 *   labels       JSON с подписями поверх языка: {"home","catalog","cart","me"}
 *   locale       язык подписей: ru (по умолчанию) | en
 *   cart         чей бейдж: member (корзина участника в API кабинета, по умолчанию) | local (гостевая в браузере)
 *   cart-key     ключ гостевой корзины в localStorage (по умолчанию coralclub.cart)
 *   reveal-after id элемента: нижнее меню появляется, когда страница до него докрутилась
 *   tabbar       вид нижнего меню: без атрибута — панель во всю ширину, прижата к низу; "glass" — плавающая
 *                скруглённая панель «жидкое стекло» (полупрозрачная, размытие под ней); "icons" — только залитые
 *                иконки без подписей, панель ниже (52 px)
 *   hide-on-scroll  нижнее меню прячется при прокрутке вниз и появляется при прокрутке вверх
 *
 * Слоты (разметка сервиса со своими стилями): corner — справа в шапке на всех ширинах (например, флаг страны);
 * search — поле поиска в шапке на вебе (1024+): логотип (он — на главную), кнопка «Каталог», поиск на всю ширину,
 * справа профиль и корзина с подписями (как у маркетплейсов);
 * menu, brand, actions — в шапке «полосой».
 * Хранилище корзины общее с приложением корзины (@coral/cart/store), бейдж обновляется сам.
 * Внутрь: window.coralLayout.cart.open() — перейти на страницу корзины; .count(), .refresh(), .add(…).
 */
import { PAGES_URL } from "@coral/api";
import { getStore } from "@coral/cart/store";
import { FILLED, ICON } from "./icons";
import { LOGO } from "./logo";
import { CSS, PAGE_CSS } from "./styles";

export type Links = { home: string; catalog: string; cart: string; me: string };
type TabKey = "home" | "catalog" | "cart" | "me";
const cart = getStore();

/** По умолчанию разделы ведут в кабинет на Next. */
export const DEFAULT_LINKS: Links = { home: `${PAGES_URL}/lk/`, catalog: `${PAGES_URL}/lk/catalog/`, cart: `${PAGES_URL}/lk/cart/`, me: `${PAGES_URL}/lk/me/` };

const TEXT = {
  ru: { home: "Главная", catalog: "Каталог", cart: "Корзина", me: "Профиль", menu: "Разделы", cartCount: (n: number) => `Корзина, продуктов: ${n}` },
  en: { home: "Home", catalog: "Catalog", cart: "Cart", me: "Account", menu: "Primary", cartCount: (n: number) => (n ? `Cart, ${n} items` : "Cart") },
};
type Text = (typeof TEXT)["ru"];

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = <T,>(raw: string | null, fallback: T): T => {
  try {
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
};

export class CcLayout extends HTMLElement {
  static observedAttributes = ["active", "parts", "links", "labels", "locale", "tabs", "header", "tabbar"];
  private root: ShadowRoot;
  private stop: (() => void) | null = null;
  private revealed = true;
  private observer: IntersectionObserver | null = null;
  /** hide-on-scroll: меню спрятано, пока страницу листают вниз */
  private scrollHidden = false;
  private offScroll: (() => void) | null = null;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  /** Адреса из атрибута links (не свойство links: React 19 присваивает атрибуты веб-компонента как свойства). */
  get linkMap(): Links {
    return json(this.getAttribute("links"), DEFAULT_LINKS);
  }
  private get labelSet(): Text {
    const base = this.getAttribute("locale") === "en" ? TEXT.en : TEXT.ru;
    return json(this.getAttribute("labels"), base as Text);
  }
  private get partSet() {
    // нет атрибута: всё; пустой атрибут: ничего (внутренние страницы сервиса прячут меню)
    const p = (this.hasAttribute("parts") ? this.getAttribute("parts") ?? "" : "header tabbar").split(/\s+/);
    return { header: p.includes("header"), tabbar: p.includes("tabbar") };
  }
  private get tabList(): TabKey[] {
    const list = (this.getAttribute("tabs") || "home catalog cart me").split(/\s+/);
    return list.filter((t): t is TabKey => ["home", "catalog", "cart", "me"].includes(t));
  }
  connectedCallback() {
    if (!document.getElementById("cc-layout-page")) {
      const st = document.createElement("style");
      st.id = "cc-layout-page";
      st.textContent = PAGE_CSS;
      document.head.appendChild(st);
    }
    this.syncPageClass();
    this.watchReveal();
    this.watchScroll();
    this.stop = cart.subscribe(() => this.render());
    cart.start(this.getAttribute("cart") === "local" ? { kind: "local", key: this.getAttribute("cart-key") || "coralclub.cart" } : { kind: "member" });
  }
  disconnectedCallback() {
    this.stop?.();
    this.observer?.disconnect();
    this.offScroll?.();
    document.documentElement.classList.remove("cc-has-tabbar", "cc-tabbar-glass", "cc-tabbar-icons");
  }
  attributeChangedCallback() {
    if (!this.isConnected) return;
    this.syncPageClass();
    this.render();
  }
  private syncPageClass() {
    document.documentElement.classList.toggle("cc-has-tabbar", this.partSet.tabbar);
    document.documentElement.classList.toggle("cc-tabbar-glass", this.partSet.tabbar && this.glass);
    document.documentElement.classList.toggle("cc-tabbar-icons", this.partSet.tabbar && this.iconsOnly);
  }
  private get glass() {
    return this.getAttribute("tabbar") === "glass";
  }
  /** tabbar="icons": только залитые иконки, без подписей (подпись — для экранного диктора), панель ниже */
  private get iconsOnly() {
    return this.getAttribute("tabbar") === "icons";
  }
  private get tabbarHidden() {
    return !this.revealed || this.scrollHidden;
  }

  /** hide-on-scroll: вниз больше чем на 8px (и ниже первых 80px) — меню уезжает; вверх или в самом верху — возвращается. */
  private watchScroll() {
    if (!this.hasAttribute("hide-on-scroll")) return;
    let last = window.scrollY;
    let frame = 0;
    const check = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const dy = y - last;
      if (Math.abs(dy) < 8 && y > 80) return;
      last = y;
      const next = dy > 0 && y > 80;
      if (next === this.scrollHidden) return;
      this.scrollHidden = next;
      // без перерисовки: только класс панели, чтобы сработал переход
      this.root.querySelector(".tabbar")?.classList.toggle("hide", this.tabbarHidden);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    this.offScroll = () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }

  /** reveal-after: меню появляется, когда якорь дошёл до верхней части экрана или уже прокручен. */
  private watchReveal() {
    const id = this.getAttribute("reveal-after");
    const el = id ? document.getElementById(id) : null;
    if (!el || typeof IntersectionObserver === "undefined") return;
    this.revealed = false;
    this.observer = new IntersectionObserver(
      ([entry]) => {
        const next = entry.isIntersecting || entry.boundingClientRect.top < 0;
        if (next !== this.revealed) {
          this.revealed = next;
          this.render();
        }
      },
      { rootMargin: "0px 0px -85% 0px" },
    );
    this.observer.observe(el);
  }

  private render() {
    const L = this.linkMap;
    const T = this.labelSet;
    const active = this.getAttribute("active") || "";
    const n = cart.count();
    const badge = n ? `<em class="badge">${n > 99 ? "99+" : n}</em>` : "";
    // корзина — отдельная страница (приложение корзины): кнопка просто ведёт туда
    const cartBtn = (cls: string, inner: string) =>
      `<a class="${cls}${active === "cart" ? " on" : ""}" href="${esc(L.cart)}" aria-label="${esc(T.cartCount(n))}"${active === "cart" ? ' aria-current="page"' : ""}>${inner}</a>`;
    const icon = { home: ICON.home, catalog: ICON.catalog, cart: ICON.bag, me: ICON.user };
    const only = this.iconsOnly;
    const tabIcon = only ? { home: FILLED.home, catalog: FILLED.catalog, cart: FILLED.cart, me: FILLED.user } : icon;
    const label = (text: string) => (only ? `<span class="sr">${esc(text)}</span>` : `<span>${esc(text)}</span>`);
    const tab = (key: TabKey) =>
      key === "cart"
        ? cartBtn("tab", `<span class="ico">${tabIcon.cart}${badge}</span>${label(T.cart)}`)
        : `<a class="tab${active === key ? " on" : ""}" href="${esc(L[key])}"${active === key ? ' aria-current="page"' : ""}><span class="ico">${tabIcon[key]}</span>${label(T[key])}</a>`;
    // веб: разделы — иконка с подписью под ней (как у маркетплейсов)
    const desk = (key: TabKey) =>
      key === "cart"
        ? cartBtn("icon", `<span class="ico">${ICON.bag}${badge}</span><span class="lbl">${esc(T.cart)}</span>`)
        : `<a class="icon${active === key ? " on" : ""}" href="${esc(L[key])}" aria-label="${esc(T[key])}"${active === key ? ' aria-current="page"' : ""}><span class="ico">${icon[key]}</span><span class="lbl">${esc(T[key])}</span></a>`;
    const { header, tabbar } = this.partSet;
    const variant = this.getAttribute("header") === "bar" ? "bar" : "center";
    const head =
      variant === "bar"
        ? `<header class="head bar">
            <div class="side"><slot name="menu"></slot><a class="brand" href="${esc(L.home)}"><slot name="brand">${LOGO}</slot></a></div>
            <div class="side"><slot name="actions"></slot>${cartBtn("iconBtn", `${ICON.cart}${badge}`)}</div>
          </header>`
        : `<header class="head">
            <a class="brand" href="${esc(L.home)}"><slot name="brand">${LOGO}</slot></a>
            ${this.tabList.includes("catalog") ? `<a class="catBtn${active === "catalog" ? " on" : ""}" href="${esc(L.catalog)}"${active === "catalog" ? ' aria-current="page"' : ""}>${ICON.catalog}<span>${esc(T.catalog)}</span></a>` : ""}
            <div class="search"><slot name="search"></slot></div>
            <div class="right"><slot name="corner"></slot><nav class="desk" aria-label="${esc(T.menu)}"><slot name="actions"></slot>${this.tabList
              .filter((k) => k !== "home" && k !== "catalog")
              .sort((a, b) => Number(b === "me") - Number(a === "me"))
              .map(desk)
              .join("")}</nav></div>
          </header>`;
    this.root.innerHTML = `<style>${CSS}</style>
      ${header ? head : ""}
      ${tabbar ? `<nav class="tabbar${this.glass ? " glass" : ""}${this.iconsOnly ? " icons" : ""}${this.tabbarHidden ? " hide" : ""}" aria-label="${esc(T.menu)}">${this.tabList.map(tab).join("")}</nav>` : ""}`;
  }
}

/** Страница корзины первого Layout на странице (для window.coralLayout.cart.open и openCart() магазина). */
export function cartPage(): string {
  const el = document.querySelector<CcLayout>("cc-layout");
  return el?.linkMap.cart ?? DEFAULT_LINKS.cart;
}
