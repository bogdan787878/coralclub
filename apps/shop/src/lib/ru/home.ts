/**
 * Главная магазина России — та же главная, что у основного магазина (HeroCarousel, PhaseSwitcherPills,
 * SeriesFeature, DomainCarousel, те же картинки хиро), на русском и на каталоге России. Три фазы:
 * Гидратация, Перезагрузка, Персонализация (триада компании). Сториз и инфоблоков нет.
 *
 * Набор всегда — крупная карточка (SeriesFeature), под ней что в него входит. Состав наборов — как на витрине
 * магазина (поле «Состав» в API), а не как в каноне: у Парашилда в магазине есть МСМ, у Коло-Вада — комплекты.
 */
import { asset } from "@/lib/asset";
import hydramaxSeries from "../../../content/series/hydramax-plus.json";
import { RU_DOMAINS, RU_PRODUCTS, type RuProduct } from "./shop";
import { nb } from "./typo";
import { US } from "./market";
import heroImages from "../../../content/hero-images.json";

/** Заголовок «основа + акцент» без висячих предлогов и союзов на телефоне. */
const t = (lead: string, accent: string) => ({ lead: nb(lead), accent: nb(accent) });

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
  /** заголовок ряда под карточкой; нет — «Что входит в набор» */
  partsTitle?: string;
};

/** Обложка: система здоровья начинается с обогащения воды; от водного баланса — системы (карточки ниже). */
export const RU_HERO: RuHero = {
  title: { lead: [nb("Система здоровья начинается")], accent: nb("с обогащения воды") },
  cta: "К покупкам",
  // набор Гидрамакс Плюс и всё, что в него входит (ПентоКан, Корал-Майн, Оушенмин, H-500), на столешнице; телефон — квадратный
  // кадр со стеной, дорисованной сверху под заголовок
  image: {
    desktopSrc: asset("/images/hero/hero-hydramax-wide.webp"),
    mobileSrc: asset("/images/hero/hero-hydramax-mobile.webp"),
    alt: "Набор Гидрамакс Плюс и его состав: ПентоКан, Корал-Майн, Оушенмин и H-500",
  },
};

/** Подпись карточки в две строки: «Система для» и назначение (перенос — \n, в карточке white-space: pre-line). */
const two = (first: string, second: string) => `${nb(first)}\n${nb(second)}`;

/** Карточки разделов: мятная 3D-иконка и подпись под ней (как плитки каталога). */
export const RU_PHASES: { id: RuPhaseId; name: string; sub?: string; icon: string }[] = [
  { id: "hydration", name: two("Система для", "водного баланса"), icon: "/images/ru/phases/water.webp" },
  { id: "beauty", name: two("Система для", "красоты и стройности"), icon: "/catalog-icons/skin-hair-nails.webp" },
  { id: "detox", name: two("Система для", "очищения"), icon: "/catalog-icons/digestion-gut.webp" },
  { id: "sport", name: two("Система для", "спорта"), icon: "/catalog-icons/energy.webp" },
  { id: "balance", name: nb("Подбор по целям"), icon: "/catalog-icons/heart-vessels.webp" },
];

/* ---------------------------- Водный баланс ---------------------------- */

const HYDRATION_PACK_RU: RuPack = {
  code: 80720,
  title: t("Одной воды мало", "Нужны минералы"),
  blurb: nb("Обычная вода быстро уходит из организма — удерживают её минералы и электролиты"),
  images: hydramaxSeries.images,
  // Корал-Майн Сильвер, ПентоКан, Оушенмин, H-500
  parts: [2200, 2141, 225115, 91800],
};

/* ------------------------- Красота и стройность ------------------------- */

/** Широкие карточки системы красоты (по схеме Карины), как Гидрамакс Плюс; под ними — ряды по доменам. */
export const BEAUTY_PACKS: RuPack[] = [
  {
    // Промарин Трипептиды коллагена; рядом — Пептиды и наборы с биоцеллюлозными масками
    code: 2270,
    title: t("С возрастом коллагена меньше", "Морские пептиды восполняют"),
    blurb: nb("Жидкий морской коллаген для красоты кожи, волос и ногтей — курс на месяц, а с биоцеллюлозными масками ещё и уход снаружи"),
    // только Трипептиды: сцена с коробкой и флаконом, затем фото сайта России (флакон в воде, приём)
    images: [
      "/images/products/ChatGPT Image Sep 13, 2026 at 06_54_33 PM.png",
      "https://ru.coral.club/upload/iblock/00b/0cyroqirut9qwicg7lt81m4ys3ks5sx6.webp",
      "https://ru.coral.club/upload/iblock/e2c/6x86d2pzsl9bygmtbf3t8emrgf2w5xfm.webp",
    ],
    parts: [2260, 2270335, 2270325, 2270315, 22600302, 22600303],
    partsTitle: nb("Пептиды и наборы с масками"),
  },
  {
    code: 91814,
    title: t("Гиалуроновая кислота и хондроитин", "Для суставов и связок"),
    blurb: nb("Би-Лурон — жидкий комплекс с гиалуроновой кислотой, хондроитином и витамином E: два флакона по 500 мл"),
    parts: [],
  },
];

/* ------------------------- Комплексное очищение ------------------------- */

/** Три ключевых набора раздела «Очищение» сайта, по шагам программы, — везде версии Плюс. */
const DETOX_PACKS_RU: RuPack[] = [
  {
    code: 8036007,
    title: t("Шесть продуктов, одна задача", "Снизить внутреннюю нагрузку"),
    blurb: nb("Корал Детокс Плюс — расширенная версия Корал Детокса: ферменты, антиоксиданты, минералы, лецитин, люцерна и ПентоКан. С него начинается очищение"),
    // Ассимилятор, H-500, Корал Люцерна, Лецитин подсолнечный, ПентоКан, Корал-Майн
    parts: [91118, 91800, 2102, 2307, 2141, 2220],
  },
  {
    code: 80330,
    title: t("Парашилд Плюс", "Защита кишечника"),
    blurb: nb("Растительные экстракты, ферменты, пробиотики и минералы — второй шаг очищения, курс на 2 месяца"),
    // ПараФайт, Корал Черный Орех, Корал Бурдок Рут, Ассимилятор, Кора муравьиного дерева с селеном, Супер-Флора, Корал-Майн
    parts: [2124, 91643, 91860, 91118, 2153, 2150, 2220],
  },
  {
    code: 1200,
    title: t("Что внутри коробки", "Три этапа, одна последовательность"),
    blurb: nb("Коло-Вада Плюс — программа на 14 дней: три комплекта по этапам, порошок Коло-Вада Микс и пробиотик на весь курс"),
    // комплект №1, №2, Коло-Вада Микс, комплект №3, Супер-Флора
    parts: [91302, 91303, 91305, 91304, 2150],
  },
];

/* -------------------------- Подбор по целям -------------------------- */

export type RuDomain = { id: string; label: string; packs: RuProduct[]; products: RuProduct[] };

export const BALANCE_DOMAINS: RuDomain[] = RU_DOMAINS.map(({ canon, id, label }) => {
  const inDomain = RU_PRODUCTS.filter((p) => p.domains.includes(canon) && p.phase.includes("personalization"));
  return { id, label: nb(label), packs: inDomain.filter((p) => p.set), products: inDomain.filter((p) => !p.set) };
}).filter((d) => d.packs.length + d.products.length > 0);

/* ------------------------ Системы: красота, спорт ------------------------ */

/** Ряд системы — продукты домена здоровья (наши домены, канон), с заголовком. */
export type RuSystemRow = { id: string; title: { lead: string; accent: string }; products: RuProduct[] };

function domainRow(domainId: string, lead: string, accent: string, keep: (p: RuProduct) => boolean = () => true): RuSystemRow | null {
  const d = BALANCE_DOMAINS.find((x) => x.id === domainId);
  if (!d) return null;
  // наборы — после продуктов
  const products = [...d.products, ...d.packs].filter(keep);
  return products.length ? { id: domainId, title: t(lead, accent), products } : null;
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

/* ------------------------------------ США ------------------------------------ */

/** Обложка фазы США: широкий кадр (веб) той же сцены, что на телефоне, — коробки США (английские упаковки). */
function heroImage(id: string, alt: string, wide: string, mobile?: string): RuHero["image"] {
  const e = heroImages.items.find((i) => i.id === id);
  const m = mobile ?? e?.mobile ?? wide;
  return { desktopSrc: asset(wide), mobileSrc: asset(m), alt };
}

/** Фаза главной США: обложка (слайд) и пилюля переключателя. Тексты — американской главной (content/home.tsx). */
export type UsPhase = { id: RuPhaseId; name: string; hero: RuHero & { body: string } };

/** Три фазы США — триада компании: Hydration · Restart · Personalization (id — как у старых фаз России). */
export const US_PHASES: UsPhase[] = [
  {
    id: "hydration",
    name: "Hydration",
    hero: {
      title: { lead: ["Your morning starts"], accent: "with water" },
      body: "Mineralized water, electrolytes and antioxidants — the base every other supplement builds on.",
      cta: "Shop hydration",
      image: heroImage("hydration", "Hydramax Plus pack with Coral-Mine, PentoKan, Oceanmin and H-500", "/images/hero/hero-hydramax-wide.webp", "/images/hero/hero-hydramax-mobile.webp"),
    },
  },
  {
    id: "detox",
    name: "Restart",
    hero: {
      title: { lead: ["Come out lighter,"], accent: "calmer, clearer" },
      body: "A gentle, step-by-step reset: Coral Detox, Parashield and Go Detox, one after another.",
      cta: "Start the reset",
      image: heroImage("restart", "Parashield, Coral Detox and Go Detox packs", "/images/hero/hero-detox-wide.webp"),
    },
  },
  {
    id: "balance",
    name: "Personalization",
    hero: {
      title: { lead: ["Understand yourself.", "Choose your path."], accent: "Feel better." },
      body: "Hydration and reset are behind you — now pick from 12 health domains and build your own route.",
      cta: "Find my route",
      image: heroImage("personalization", "Promarine Collagen Tripeptides and Hydro Boost mask", "/images/hero/hero-balance-wide.webp"),
    },
  },
];

const HYDRATION_PACK_US: RuPack = {
  code: 807201,
  title: { lead: "Water alone isn’t enough", accent: "You need minerals" },
  blurb: "Plain water leaves the body fast — minerals and electrolytes are what keep it in",
  images: hydramaxSeries.images,
  // Coral-Mine, PentoKan, Oceanmin, H-500
  parts: [2221, 2141, 2251151, 91800],
};

/** Restart США — три шага программы, коды витрины США. */
const DETOX_PACKS_US: RuPack[] = [
  {
    code: 803601,
    title: { lead: "Six products, one goal", accent: "Lower the load inside" },
    blurb: "Coral Detox Plus — the extended Coral Detox: enzymes, antioxidants, minerals, lecithin, alfalfa and PentoKan. The reset starts here",
    parts: [91118, 91800, 2102, 2141, 2221],
  },
  {
    code: 803301,
    title: { lead: "Parashield Plus", accent: "Gut protection" },
    blurb: "Plant extracts, enzymes, probiotics and minerals — the second step of the reset, a 2-month course",
    parts: [2124, 91643, 91860, 91118, 2153, 2152, 2150, 2221],
  },
  {
    code: 1210,
    title: { lead: "What’s in the box", accent: "Three stages, one sequence" },
    blurb: "Go Detox — a 14-day program: three packet sets by stage, Go Detox Mix powder and a probiotic for the whole course",
    parts: [913020, 913030, 913050, 913040, 2150],
  },
];

export const HYDRATION_PACK = US ? HYDRATION_PACK_US : HYDRATION_PACK_RU;
export const DETOX_PACKS = US ? DETOX_PACKS_US : DETOX_PACKS_RU;
