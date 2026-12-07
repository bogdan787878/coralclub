/**
 * Главная магазина России — та же главная, что у основного магазина (HeroCarousel, PhaseSwitcherPills,
 * SeriesFeature, DomainCarousel, те же картинки хиро), на русском и на каталоге России. Три фазы:
 * Гидратация, Перезагрузка, Персонализация (триада компании). Сториз и инфоблоков нет.
 *
 * Набор всегда — крупная карточка (SeriesFeature), под ней что в него входит. Состав наборов — как на витрине
 * магазина (поле «Состав» в API), а не как в каноне: у Парашилда в магазине есть МСМ, у Коло-Вада — комплекты.
 */
import { asset } from "@/lib/asset";
import heroImages from "../../../content/hero-images.json";
import hydramaxSeries from "../../../content/series/hydramax-plus.json";
import { RU_DOMAINS, RU_PRODUCTS, type RuProduct } from "./shop";
import { nb } from "./typo";

/** Разделы главной под обложкой: фундамент (водный баланс) и системы от него — как схема Карины; id старых фаз
 *  (hydration, detox, balance) оставлены, чтобы работали прежние ссылки ?phase=. */
export type RuPhaseId = "hydration" | "beauty" | "detox" | "sport" | "balance";

export type RuHero = {
  title: { lead: string[]; accent: string };
  cta: string;
  image: { desktopSrc: string; mobileSrc: string; alt: string };
  /** веб: кадрирование фото на всю ширину (object-position) */
  widePosition?: string;
};

/** Набор: крупная карточка и что в него входит. */
export type RuPack = {
  code: number;
  title?: { lead: string; accent: string };
  blurb?: string;
  /** фото крупной карточки (сцены серии основного сайта); нет — фото товара */
  images?: string[];
  parts: number[];
};

/** Картинка хиро основного сайта (content/hero-images.json), как в content/home.tsx. */
function heroImage(id: string, alt: string, wide?: string): RuHero["image"] {
  const e = heroImages.items.find((i) => i.id === id);
  // веб и планшет: широкий кадр (16:9) той же сцены, что на телефоне, — слева пустая стена под текст
  const desktop = wide ?? e?.desktop ?? "";
  const mobile = e?.mobile || desktop;
  return { desktopSrc: desktop ? `${asset(desktop)}?v=3` : "", mobileSrc: mobile ? `${asset(mobile)}?v=3` : "", alt };
}

/** Обложка: система здоровья начинается с обогащения воды; от водного баланса — системы (карточки ниже). */
export const RU_HERO: RuHero = {
  title: { lead: ["Система здоровья начинается"], accent: "с обогащения воды" },
  cta: "К покупкам",
  image: heroImage("hydration", "Саше Корал-Майн Сильвер и стакан минерализованной воды", "/images/hero/hero-hydration-wide.webp"),
};

/** Карточки разделов: название, подпись и мятная 3D-иконка (как плитки каталога). */
export const RU_PHASES: { id: RuPhaseId; name: string; sub?: string; icon: string }[] = [
  { id: "hydration", name: "Водный баланс", sub: "Фундамент здоровья", icon: "/images/ru/phases/water.webp" },
  { id: "beauty", name: "Красота и стройность", icon: "/catalog-icons/skin-hair-nails.webp" },
  { id: "detox", name: "Комплексное очищение", icon: "/catalog-icons/digestion-gut.webp" },
  { id: "sport", name: "Спорт", icon: "/catalog-icons/energy.webp" },
  { id: "balance", name: "Подбор по здоровью", icon: "/catalog-icons/heart-vessels.webp" },
];

/* ---------------------------- Водный баланс ---------------------------- */

export const HYDRATION_PACK: RuPack = {
  code: 80720,
  title: { lead: "Одной воды мало", accent: "Нужны минералы" },
  blurb: nb("Обычная вода быстро уходит из организма — удерживают её минералы и электролиты"),
  images: hydramaxSeries.images,
  // Корал-Майн Сильвер, ПентоКан, Оушенмин, H-500
  parts: [2200, 2141, 225115, 91800],
};

/* ------------------------- Комплексное очищение ------------------------- */

/** Три ключевых набора раздела «Очищение» сайта, по шагам программы. */
export const DETOX_PACKS: RuPack[] = [
  {
    code: 8035007,
    title: { lead: "Четыре продукта, одна задача", accent: "Снизить внутреннюю нагрузку" },
    blurb: nb("Корал Детокс — ферменты, антиоксиданты, минералы и лецитин: набор на 30 дней, с которого начинается очищение"),
    // Ассимилятор, H-500, Лецитин подсолнечный, Корал-Майн
    parts: [91118, 91800, 2307, 2220],
  },
  {
    code: 80320,
    title: { lead: "Парашилд", accent: "Защита кишечника" },
    blurb: nb("Растительные экстракты, пробиотики и минералы — второй шаг очищения"),
    // ПараФайт, Корал Бурдок Рут, МСМ, Супер-Флора, Корал-Майн
    parts: [2124, 91860, 2152, 2150, 2220],
  },
  {
    code: 1200,
    title: { lead: "Что внутри коробки", accent: "Три этапа, одна последовательность" },
    blurb: nb("Коло-Вада Плюс — программа на 14 дней: три комплекта по этапам, порошок Коло-Вада Микс и пробиотик на весь курс"),
    // комплект №1, №2, Коло-Вада Микс, комплект №3, Супер-Флора
    parts: [91302, 91303, 91305, 91304, 2150],
  },
];

/* -------------------------- Подбор по здоровью -------------------------- */

export type RuDomain = { id: string; label: string; packs: RuProduct[]; products: RuProduct[] };

export const BALANCE_DOMAINS: RuDomain[] = RU_DOMAINS.map(({ canon, id, label }) => {
  const inDomain = RU_PRODUCTS.filter((p) => p.domains.includes(canon) && p.phase.includes("personalization"));
  return { id, label, packs: inDomain.filter((p) => p.set), products: inDomain.filter((p) => !p.set) };
}).filter((d) => d.packs.length + d.products.length > 0);

/* ------------------------ Системы: красота, спорт ------------------------ */

/** Ряд системы — продукты домена здоровья (наши домены, канон), с заголовком. */
export type RuSystemRow = { id: string; title: { lead: string; accent: string }; products: RuProduct[] };

function domainRow(domainId: string, lead: string, accent: string, keep: (p: RuProduct) => boolean = () => true): RuSystemRow | null {
  const d = BALANCE_DOMAINS.find((x) => x.id === domainId);
  if (!d) return null;
  // наборы — после продуктов
  const products = [...d.products, ...d.packs].filter(keep);
  return products.length ? { id: domainId, title: { lead, accent }, products } : null;
}
const rows = (r: (RuSystemRow | null)[]) => r.filter((x): x is RuSystemRow => x !== null);

export const SYSTEMS: Record<"beauty" | "sport", RuSystemRow[]> = {
  beauty: rows([
    // красота изнутри — БАДы; уходовая косметика — в каталоге
    domainRow("skin-hair-nails", "Красота", "кожи, волос и ногтей", (p) => !p.beauty.includes("out")),
    domainRow("weight-metabolism", "Стройность", "и обмен веществ"),
  ]),
  sport: rows([
    domainRow("energy", "Энергия", "и выносливость"),
    domainRow("bones-joints", "Суставы", "и связки"),
  ]),
};
