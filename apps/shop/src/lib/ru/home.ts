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

/** Заголовок «основа + акцент» без висячих предлогов и союзов на телефоне. */
const t = (lead: string, accent: string) => ({ lead: nb(lead), accent: nb(accent) });

/** Фазы главной. beauty и sport — системы по схеме Карины (метка git home-systems-v1), сейчас в переключателе их нет. */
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

/** Обложка фазы «Гидратация»: система здоровья начинается с обогащения воды. */
export const RU_HERO: RuHero = {
  title: { lead: [nb("Система здоровья начинается")], accent: nb("с обогащения воды") },
  cta: "К покупкам",
  // набор Гидрамакс Плюс на кухне и саше Корал-Майна в бутылку (Weave, Nano Banana 2.1, по коллажу и фото коробки)
  image: {
    desktopSrc: asset("/images/hero/hero-hydramax-wide.webp"),
    mobileSrc: asset("/images/hero/hero-hydramax-mobile.webp"),
    alt: "Набор Гидрамакс Плюс и бутылка воды, в которую добавляют саше Корал-Майн",
  },
};

/** Картинка хиро основного сайта (content/hero-images.json), как в content/home.tsx. */
function heroImage(id: string, alt: string, wide?: string): RuHero["image"] {
  const e = heroImages.items.find((i) => i.id === id);
  // веб и планшет: широкий кадр (16:9) той же сцены, что на телефоне, — слева пустая стена под текст
  const desktop = wide ?? e?.desktop ?? "";
  const mobile = e?.mobile || desktop;
  return { desktopSrc: desktop ? `${asset(desktop)}?v=3` : "", mobileSrc: mobile ? `${asset(mobile)}?v=3` : "", alt };
}

/** Три фазы — триада компании, переключатель пилюлями; у каждой своя обложка (у гидратации — набор Гидрамакс Плюс). */
export const RU_PHASES: { id: RuPhaseId; name: string; hero: RuHero }[] = [
  { id: "hydration", name: "Гидратация", hero: RU_HERO },
  {
    id: "detox",
    name: "Перезагрузка",
    hero: {
      title: { lead: [nb("Легче, спокойнее,")], accent: "яснее" },
      cta: "К покупкам",
      image: heroImage("restart", "Парашилд, Корал Детокс и Го Детокс", "/images/hero/hero-detox-wide.webp"),
    },
  },
  {
    id: "balance",
    name: "Персонализация",
    hero: {
      title: { lead: [nb("Понять себя"), nb("Выбрать свой путь")], accent: nb("Чувствовать себя лучше") },
      cta: "К покупкам",
      image: heroImage("personalization", "Промарин Коллаген Трипептиды и маска Hydro Boost", "/images/hero/hero-balance-wide.webp"),
    },
  },
];

/* ---------------------------- Водный баланс ---------------------------- */

export const HYDRATION_PACK: RuPack = {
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
export const DETOX_PACKS: RuPack[] = [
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
