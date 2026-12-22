"use client";

/** Магазин России на клиенте: вошёл ли участник, живые цены витрины, баннеры акций (см. ./shop). */
import "@/lib/lk/config";
import { useEffect, useSyncExternalStore } from "react";
import { cc4Base, fetchProducts, getToken, guestProducts, guestToken, type Product } from "@coral/api";
import { RU_PRODUCTS, RU_SITE, ruProductByCode, ruVariant } from "./shop";
import { cityKey, useRuCity, type RuCity } from "./city";
import { L, MARKET } from "./market";

const MK = { country: MARKET.country, language: MARKET.language };

/* ---------------------------------- вход ---------------------------------- */

const onAuth = (cb: () => void) => {
  window.addEventListener("cc:auth:changed", cb);
  return () => window.removeEventListener("cc:auth:changed", cb);
};

/** Вошёл ли участник: `null` при сборке на сервере (sessionStorage там нет), затем да/нет. */
export function useRuMember(): boolean | null {
  return useSyncExternalStore<boolean | null>(onAuth, () => Boolean(getToken()), () => null);
}

/* ---------------------------------- цены ---------------------------------- */

type Prices = ReadonlyMap<number, Product>;
const EMPTY: Prices = new Map();
/** цены и наличие — по входу и городу (склад города): «guest:Москва|Москва» */
const cache = new Map<string, Prices>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load(mode: "guest" | "member", city: RuCity, attempt = 0) {
  const key = `${mode}:${cityKey(city)}`;
  if (cache.has(key) || (attempt === 0 && loading.has(key))) return;
  loading.add(key);
  // и фасовки (цены в выборе фасовки и в поиске)
  const codes = [...new Set(RU_PRODUCTS.flatMap((p) => [p.code, ...p.variants.map((v) => v.code)]))];
  const ask =
    mode === "member"
      ? // цены участника — его сессия (город в неё не пишем: в той же сессии его корзина), наличие — склад города
        Promise.all([fetchProducts(codes), guestProducts(codes.map(String), { ...MK, location: city })]).then(([mine, stock]) => {
          const avail = new Map(stock.map((g) => [g.code, g.available]));
          return mine.map((p) => (avail.has(p.code) ? { ...p, available: avail.get(p.code) as boolean } : p));
        })
      : guestProducts(codes.map(String), { ...MK, location: city });
  ask.then((list) => {
    if (list.length) {
      cache.set(key, new Map(list.map((p) => [p.code, p])));
      loading.delete(key);
      emit();
      return;
    }
    // API не ответил (сбой сессии, сеть): ещё пара попыток с паузой
    if (attempt < 2) setTimeout(() => load(mode, city, attempt + 1), 1200 * (attempt + 1));
    else loading.delete(key);
  });
}

/** Цены и наличие товаров главной для города магазина: по сессии участника, если он вошёл, иначе — гостя России. */
export function useRuPrices(): Prices {
  const member = useRuMember();
  const city = useRuCity();
  const mode = member ? "member" : "guest";
  const key = city ? `${mode}:${cityKey(city)}` : "";
  useEffect(() => {
    if (member !== null && city) load(mode, city);
    // city — новый объект на каждый рендер: следим за ключом
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member, mode, key]);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => (member === null || !key ? EMPTY : (cache.get(key) ?? EMPTY)),
    () => EMPTY,
  );
}

/**
 * Цена и наличие артикула вне React (аналитика): из последних загруженных цен по текущему входу (гость или участник).
 * Пока цены не загружены — undefined.
 */
export function ruPriceNow(code: number): Product | undefined {
  const mode = getToken() ? "member:" : "guest:";
  const keys = [...cache.keys()].filter((k) => k.startsWith(mode));
  for (let i = keys.length - 1; i >= 0; i--) {
    const p = cache.get(keys[i])?.get(code);
    if (p) return p;
  }
  return undefined;
}

/* ------------------------- главная сайта: акции и хиты ------------------------- */

/** Значок акции из баннера: скидка («−10%»), сроки («16.11 – 15.12»), пометка («Годен до: 03.27»). */
export type RuBannerBadge = { text: string; kind: "off" | "dates" | "note" };
const BADGE_ORDER: Record<RuBannerBadge["kind"], number> = { off: 0, dates: 1, note: 2 };
export type RuBanner = { image: string; title: string; button: string; href: string; logo?: string; badges: RuBannerBadge[] };

/** Акция по ссылке баннера: последняя часть адреса («…/promo/healthy-friday/» → «healthy-friday»). */
export const promoSlug = (href: string) => href.replace(/[?#].*$/, "").split("/").filter(Boolean).pop() ?? "";

/** Пустые подписи баннеров сайта: заголовок и логотип, которые сайт рисует поверх картинки сам. */
const KNOWN: { test: RegExp; title: string; logo?: string }[] = [
  { test: /healthy-friday/, title: "Healthy Friday", logo: `${RU_SITE}/images/hf_center_ru.svg` },
];

type HomeBlock = {
  type?: string;
  title?: string;
  items?: {
    imageUrl?: string;
    text?: string;
    buttonText?: string;
    buttonLink?: string;
    badges?: { text?: string; type?: string }[];
    code?: number;
    clubAmount?: number;
    originalAmount?: number;
  }[];
};

let homeLoad: Promise<HomeBlock[]> | null = null;
/** Блоки главной сайта России (API 2.0 GET /home) — один запрос на страницу. */
function loadHome(): Promise<HomeBlock[]> {
  homeLoad ??= (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await guestToken(MARKET.country, MARKET.language);
      if (!token) return [];
      try {
        const r = await fetch(`${cc4Base()}/home`, { headers: { accept: "application/json", authorization: `Bearer ${token}` } });
        if (r.status === 401) {
          try {
            window.sessionStorage.removeItem(`cc_guest:${MARKET.country}:${MARKET.language}`);
          } catch {
            /* без хранилища */
          }
          continue;
        }
        const j = (await r.json().catch(() => null)) as { data?: HomeBlock[] } | null;
        return j?.data ?? [];
      } catch {
        return [];
      }
    }
    return [];
  })().then((blocks) => {
    if (!blocks.length) homeLoad = null; // не ответил — в следующий раз спросим снова
    return blocks;
  });
  return homeLoad;
}

/** Баннеры главной сайта России (блок BANNER_CAROUSEL — то же, что в слайдере coralclub.ru). */
export async function loadRuBanners(): Promise<RuBanner[]> {
  const block = (await loadHome()).find((b) => b.type === "BANNER_CAROUSEL");
  return (block?.items ?? [])
    .filter((it) => it.imageUrl)
    .map((it) => {
      const link = it.buttonLink ?? "";
      const known = KNOWN.find((k) => k.test.test(link));
      return {
        image: it.imageUrl as string,
        // заголовок сайта с переносами строк («…обновленная \nсхема…») — одной строкой, целиком
        title: it.text?.replace(/\s+/g, " ").trim() || known?.title || L("Акция", "Promotion"),
        button: it.buttonText?.trim() || L("Подробнее", "Learn more"),
        href: /^https?:/.test(link) ? link : `${RU_SITE}${link.startsWith("/") ? link : `/${link}`}`,
        logo: it.text?.trim() ? undefined : known?.logo,
        badges: (it.badges ?? [])
          .map((b): RuBannerBadge | null => {
            const text = b.text?.trim().replace(/^-(?=\d)/, "−").replace(/\s*-\s*/g, " – ");
            if (!text) return null;
            if (/%/.test(text)) return { text, kind: "off" };
            if (b.type === "badgeExp") return { text, kind: "note" };
            return { text, kind: "dates" };
          })
          .filter((b): b is RuBannerBadge => b !== null)
          // всегда в одном порядке: скидка, сроки, пометки
          .sort((x, y) => BADGE_ORDER[x.kind] - BADGE_ORDER[y.kind]),
      };
    });
}

/**
 * Куда ведёт баннер акции (кнопка на сайте Coral Club): на товар магазина (/shop/<slug>.html?offer=<артикул>) — его и
 * показываем в разделе акции; на другую страницу (лендинг челленджа) — товаров нет, кнопка ведёт туда; товара нет в
 * нашем каталоге — все акционные товары (блок «Акции» главной).
 */
export type RuBannerTarget = { kind: "product"; slug: string; code: number } | { kind: "external"; url: string } | { kind: "all" };
export function ruBannerTarget(b: RuBanner): RuBannerTarget {
  let u: URL;
  try {
    u = new URL(b.href);
  } catch {
    return { kind: "all" };
  }
  const shop = u.pathname.match(/^\/shop\/([^/]+)\.html$/);
  if (!shop) return { kind: "external", url: u.href };
  const offer = Number(u.searchParams.get("offer"));
  const p = (offer && ruProductByCode(offer)) || RU_PRODUCTS.find((x) => x.slug === shop[1]);
  // акция — на конкретную фасовку (offer = её артикул): её и показываем, не основную
  return p ? { kind: "product", slug: p.slug, code: offer && p.variants.some((v) => v.code === offer) ? offer : p.code } : { kind: "all" };
}

/** Артикул из подборки сайта → товар в этой фасовке (акция бывает на одну фасовку: цена, теги и ссылка — её). */
export function ruProductAt(code: number): import("./shop").RuProduct | null {
  const base = ruProductByCode(code);
  return base ? ruVariant(base, code) : null;
}

/** Подборка товаров главной сайта России по названию блока: артикулы по порядку сайта. */
async function loadRuCarousel(title: RegExp): Promise<number[]> {
  const block = (await loadHome()).find((b) => b.type === "PRODUCTS_CAROUSEL" && title.test(b.title ?? ""));
  return (block?.items ?? []).map((it) => Number(it.code)).filter((c) => Number.isFinite(c) && c > 0);
}
/** Хиты продаж (блок «Хиты продаж» главной сайта). */
export const loadRuHits = () => loadRuCarousel(/хит|bestseller/i);
/** Акционные товары (блок «Акции» главной сайта). */
export const loadRuSale = () => loadRuCarousel(/акци|promotion/i);

/** Цена акции: цена по акции, цена до акции, скидка акции («−25%»), сроки («13–30.11»). */
export type RuSaleInfo = { price: number; was: number; tag: string; dates: string };

let saleInfo: Map<number, RuSaleInfo> | null = null;
let saleInfoLoad: Promise<void> | null = null;
const saleListeners = new Set<() => void>();
const EMPTY_SALE = new Map<number, RuSaleInfo>();

/** Цены акции по артикулу — из блока «Акции» главной сайта (clubAmount, originalAmount, значки). */
function loadRuSaleInfo(): Promise<void> {
  saleInfoLoad ??= (async () => {
    const block = (await loadHome()).find((b) => b.type === "PRODUCTS_CAROUSEL" && /акци|promotion/i.test(b.title ?? ""));
    const map = new Map<number, RuSaleInfo>();
    for (const it of block?.items ?? []) {
      const code = Number(it.code);
      if (!Number.isFinite(code) || typeof it.clubAmount !== "number" || typeof it.originalAmount !== "number") continue;
      if (it.originalAmount <= it.clubAmount) continue;
      const texts = (it.badges ?? []).map((b) => String(b.text ?? "").trim()).filter(Boolean);
      const pct = texts.find((t) => /%/.test(t));
      const off = Math.round((1 - it.clubAmount / it.originalAmount) * 100);
      map.set(code, {
        price: it.clubAmount,
        was: it.originalAmount,
        tag: pct ? pct.replace(/^[-–]/, "−") : `−${off}%`,
        // сроки акции — «23 - 30.11»; значок «Годен до: 02.27» — срок годности, не акция
        dates: (texts.find((t) => !/%/.test(t) && /\d/.test(t) && !/годен|exp/i.test(t)) ?? "").replace(/\s*-\s*/, "–"),
      });
    }
    saleInfo = map;
    saleListeners.forEach((l) => l());
  })();
  return saleInfoLoad;
}

/** Цены акции по артикулу (пусто, пока не загрузились или акций нет). */
export function useRuSaleInfo(): ReadonlyMap<number, RuSaleInfo> {
  useEffect(() => {
    void loadRuSaleInfo();
  }, []);
  return useSyncExternalStore(
    (cb) => {
      saleListeners.add(cb);
      return () => saleListeners.delete(cb);
    },
    () => saleInfo ?? EMPTY_SALE,
    () => EMPTY_SALE,
  );
}
