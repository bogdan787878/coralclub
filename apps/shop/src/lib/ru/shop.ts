/**
 * Магазин России: каталог, адреса и цены.
 *
 * Каталог — content/ru/catalog.json (scripts/sync-ru-catalog.mjs): что продаётся на витрине России (API магазина),
 * фазы, домены здоровья и наборы — из канона продуктов (Product Master). Фото — наши пэкшоты (первые два), где они
 * есть, иначе фото с сайта магазина. Цены и наличие — из API на лету, по городу покупателя (см. ./live, ./city).
 */
// в браузер — лёгкий индекс (scripts/ru-catalog-index.mjs): без лида и лишних фото; лид — на странице товара
import { L, MARKET, US, money } from "./market";

/**
 * Каталог рынка (США — content/us, scripts/sync-us-catalog.mjs). Условие — прямо на process.env.NEXT_PUBLIC_MARKET:
 * сборщик подставляет значение и выбрасывает лишнюю ветку, в браузер уходит только каталог своего рынка (с импортом
 * обоих файлов и константой US из другого модуля в сборку США попадал и каталог России).
 */
const catalog = (
  process.env.NEXT_PUBLIC_MARKET === "us"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- выбор файла при сборке
      require("../../../content/us/catalog.index.json")
    : // eslint-disable-next-line @typescript-eslint/no-require-imports -- выбор файла при сборке
      require("../../../content/ru/catalog.index.json")
) as { domains: unknown; products: unknown[] };

/** Корень магазина: «/ru» внутри общего сайта, «» в отдельной сборке магазина России (DEPLOY_TARGET=ru). */
export const RU_BASE = process.env.NEXT_PUBLIC_RU_BASE ?? "/ru";
export const RU_CART_KEY = MARKET.cartKey;
/** Сайт магазина рынка (coralclub.ru, us.coral.club): баннеры акций, ссылки. */
export const RU_SITE = MARKET.site;

/** Запись content/ru/catalog.json. */
type Raw = {
  code: number;
  slug: string;
  name: string;
  pack: string;
  phase: string[];
  domains: string[];
  primary: string;
  beauty: string[];
  set: boolean;
  kit?: number;
  parts: number[];
  codes: number[];
  /** в индексе нет: лид передаётся странице товара при сборке (ruLead) */
  lead?: string;
  feat: string[];
  form: string;
  own: string[];
  /** пэкшот на сером фоне (картинка карточки каталога сайта) */
  preview?: string;
  pictures: string[];
  /** фасовки и вкусы (scripts/ru-variants.mjs): есть, только если выбирать есть из чего */
  variants?: { code: number; pack: string; option: string; name: string; preview: string }[];
};
type Img = { src: string; alt: string };

/** Фасовка товара: выбор на странице товара, отдельная строка в поиске; в каталоге — одной карточкой. */
export type RuVariant = {
  code: number;
  /** подпись фасовки («1 упаковка по 10 флаконов», «3 коробки по 5 саше») */
  pack: string;
  /** вкус, если их несколько («Ваниль»); пусто — нет */
  option: string;
  /** название на сайте (у вкусов — со вкусом) */
  name: string;
  /** пэкшот фасовки (карточка каталога сайта) */
  preview: string;
};

export type RuProduct = {
  slug: string;
  /** артикул витрины России */
  code: number;
  /** все артикулы товара (фасовки): хиты и акции сайта приходят с любым из них */
  codes: number[];
  name: string;
  /** подпись после названия («набор на 30 дней», «3×10 саше»); пусто — только название */
  form: string;
  /** фасовка с сайта («60 капсул») */
  pack: string;
  /** зелёная метка над названием */
  tag: string;
  phase: string[];
  domains: string[];
  beauty: string[];
  set: boolean;
  /** набор сайта (Промарин + маски и т. п.): место в блоке «Наборы» главной, 0 — не набор сайта */
  kit: number;
  /** что входит в набор (артикулы) */
  parts: number[];
  lead: string;
  /** теги страницы товара: «Без сои», «Без глютена», «Халяль» (канон) */
  feat: string[];
  /** форма выпуска: «Капсулы», «Таблетки», «Саше и стики» (канон) */
  release: string;
  /** группа формы для фильтра каталога: форма выпуска, «Набор» или «Уход и косметика» (канон) */
  formGroup: string;
  images: Img[];
  /** фото товара с сайта магазина */
  pictures: string[];
  /** галерея страницы товара по раскадровке гайда (/pdp-guide/): если есть — вместо фото карточки и сайта */
  gallery?: Img[];
  /** фасовки (и вкусы) на выбор; пусто — выбора нет */
  variants: RuVariant[];
};

/** Домены здоровья канона — коротко, для метки карточки и переключателя «Персонализации». */
export const DOMAIN_SHORT: Record<string, string> = {
  energy: L("Энергия", "Energy"),
  metabolism_weight: L("Метаболизм", "Metabolism"),
  sleep_stress: L("Сон и стресс", "Sleep & stress"),
  digestive_gut_health: L("Пищеварение", "Digestion"),
  immunity: L("Иммунитет", "Immunity"),
  skin_hair_nails: L("Кожа и волосы", "Skin & hair"),
  bones_joints: L("Суставы", "Joints"),
  healthy_aging: L("Долголетие", "Longevity"),
  hormonal_balance: L("Гормоны", "Hormones"),
  heart_cardiovascular: L("Сердце", "Heart"),
  brain_focus_memory: L("Мозг и память", "Brain & memory"),
  blood_sugar: L("Сахар", "Blood sugar"),
  vision_eye_care: L("Зрение", "Vision"),
  reproductive_health: L("Женское здоровье", "Women's health"),
};
/**
 * 12 доменов магазина — домены канона с иконками основного сайта (DomainCarousel, domainIcons) и подписями.
 * Гормонов и сахара на основном сайте нет — у них нет иконок, в магазине их нет.
 */
export const RU_DOMAINS: { canon: string; id: string; label: string }[] = [
  { canon: "energy", id: "energy", label: L("Энергия", "Energy") },
  { canon: "sleep_stress", id: "sleep-stress", label: L("Сон и стресс", "Sleep & stress") },
  { canon: "immunity", id: "immunity", label: L("Иммунитет", "Immunity") },
  { canon: "digestive_gut_health", id: "digestion-gut", label: L("Пищеварение", "Digestion") },
  { canon: "skin_hair_nails", id: "skin-hair-nails", label: L("Кожа и волосы", "Skin & hair") },
  { canon: "metabolism_weight", id: "weight-metabolism", label: L("Метаболизм", "Metabolism") },
  { canon: "brain_focus_memory", id: "brain-focus", label: L("Мозг и память", "Brain & memory") },
  { canon: "heart_cardiovascular", id: "heart-vessels", label: L("Сердце и сосуды", "Heart & vessels") },
  { canon: "bones_joints", id: "bones-joints", label: L("Суставы", "Joints") },
  { canon: "healthy_aging", id: "longevity", label: L("Долголетие", "Longevity") },
  { canon: "vision_eye_care", id: "vision-eyes", label: L("Зрение", "Vision") },
  { canon: "reproductive_health", id: "reproductive", label: L("Женское здоровье", "Women's health") },
];

/** Полные названия доменов (канон). */
export const DOMAIN_NAME = catalog.domains as Record<string, string>;

/** Второй пэкшот карточки — квадратная сцена вместо вертикальной (как на главной магазина). */
const SQUARE_SHOT: Record<string, string> = {
  "hydramax-plus": "/images/products/ChatGPT Image Sep 12, 2026 at 01_00_26 AM.png",
  oceanmin: "/images/products/ChatGPT Image Sep 14, 2026 at 12_22_20 AM.png",
  "h-500": "/images/products/ChatGPT Image Sep 14, 2026 at 12_14_21 AM.png",
};

/** Первый кадр (превью на карточках): наш пэкшот бывает другой фасовки — заменяем верной упаковкой на сером. */
const FIRST_SHOT: Record<string, string> = {
  // coral-mine-silver.png — обычный Корал-Майн; Сильвер — упаковка с «Ag» (первый кадр галереи PDP)
  "coral-mine-silver": "/images/products/ru/pdp/coral-mine-silver-1.webp",
};

/** Своё у товаров главной: подпись после названия и метка (остальным — метка по фазе или домену). */
const OWN_COPY_RU: Record<number, { form?: string; tag?: string; name?: string }> = {
  80720: { form: "набор на 30 дней", tag: "Набор на 30 дней" },
  2200: { form: "3×10 саше", tag: "Минерализация", name: "Корал-Майн Сильвер" },
  2220: { form: "3×10 саше", tag: "Минерализация" },
  2141: { form: "20 шипучих таблеток", tag: "Калий и витамин C" },
  225115: { form: "15 стиков", tag: "Магний" },
  91800: { form: "60 капсул", tag: "Антиоксидант" },
  8035007: { form: "набор на 30 дней", tag: "Набор на 30 дней" },
  80320: { tag: "Набор" },
  8036007: { tag: "Набор" },
  80330: { form: "курс на 2 месяца", tag: "Набор" },
  1200: { name: "Коло-Вада Плюс", form: "программа на 14 дней", tag: "Программа" },
  5800: { name: "LIŪMI Полная коллекция", tag: "Набор" },
};
/** США: артикулы витрины США (Гидрамакс Плюс 807201, Корал-Майн 2221, Оушенмин 2251151). */
const OWN_COPY_US: Record<number, { form?: string; tag?: string; name?: string }> = {
  807201: { form: "30-day pack", tag: "30-day pack" },
  803801: { form: "30-day pack", tag: "30-day pack" },
  2221: { form: "10 sachets", tag: "Mineralization" },
  2141: { form: "20 effervescent tablets", tag: "Potassium & vitamin C" },
  2251151: { form: "15 sticks", tag: "Magnesium" },
  91800: { form: "60 capsules", tag: "Antioxidant" },
  803503: { form: "30-day pack", tag: "30-day pack" },
  803601: { form: "30-day pack", tag: "30-day pack" },
  803201: { tag: "Bundle" },
  803301: { form: "2-month course", tag: "Bundle" },
  1210: { form: "14-day program", tag: "Program" },
};
const OWN_COPY = US ? OWN_COPY_US : OWN_COPY_RU;

/** Галереи PDP по раскадровке: упаковка, объём, claims, применение, состав. */
const g = (slug: string, alts: string[]) => alts.map((alt, i) => ({ src: `/images/products/ru/pdp/${slug}-${i + 1}.webp`, alt }));
const GALLERY: Record<string, Img[]> = {
  "coral-mine-silver": g("coral-mine-silver", [
    "Корал-Майн Сильвер — упаковка",
    "Корал-Майн Сильвер в интерьере: пакет, саше и стакан воды",
    "Корал-Майн: природный коралл из Японии; кальций, магний, натрий и калий; серебро и витамин C",
    "Как применять Корал-Майн: 1 саше на 1,5 л воды",
    "Состав Корал-Майн Сильвер на 1 саше",
  ]),
  // без «Как принимать» и составов ПентоКан, Оушенмин, H-500 (на картинках ошибки) — добавить, когда поправят
  "hydramax-plus": g("hydramax-plus", [
    "Гидрамакс Плюс — коробка набора",
    "Гидрамакс Плюс: коробка и всё, что внутри — Корал-Майн, ПентоКан, Оушенмин, H-500",
    "Гидрамакс Плюс — набор на 30 дней",
    "Состав: Корал-Майн Сильвер",
  ]),
};

/**
 * Свои кадры галереи без своего пэкшота: первым — пэкшот товара (наш или сайта), за ним эти (файлы <слаг>-2…5:
 * объём и интерьер, claims, применение, состав).
 */
const m = (slug: string, alts: string[]) => alts.map((alt, i) => ({ src: `/images/products/ru/pdp/${slug}-${i + 2}.webp`, alt }));
const GALLERY_AFTER_PACKSHOT: Record<string, Img[]> = {
  "advanced-collagen-biocellulose-facial-mask": m("advanced-collagen-biocellulose-facial-mask", [
    "Advanced Collagen: коробка и пять саше",
    "Advanced Collagen: биоцеллюлоза повторяет контуры лица, трипептиды коллагена, морские минералы",
    "Как применять маску Advanced Collagen: 15–20 минут, 2–3 раза в неделю",
    "Состав биоцеллюлозной маски Advanced Collagen",
  ]),
  "hydro-boost-biocellulose-facial-mask": m("hydro-boost-biocellulose-facial-mask", [
    "Hydro Boost: коробка и пять саше",
    "Hydro Boost: 3D-гиалуроновая кислота удерживает влагу, морская вода и экстракты водорослей",
    "Как применять маску Hydro Boost: 15–20 минут, 2–3 раза в неделю",
    "Состав биоцеллюлозной маски Hydro Boost",
  ]),
  "skin-harmony-biocellulose-facial-mask": m("skin-harmony-biocellulose-facial-mask", [
    "Skin Harmony: коробка и пять саше",
    "Skin Harmony: успокаивает кожу, метабиотики, церамиды укрепляют барьер",
    "Как применять маску Skin Harmony: 15–20 минут, 2–3 раза в неделю",
    "Состав биоцеллюлозной маски Skin Harmony",
  ]),
  "promarine-collagen": m("promarine-collagen", [
    "Промарин Пептиды Коллагена: коробка и десять флаконов",
    "Промарин: морской коллаген I и III типов, витамины C, B6 и биотин",
    "Как принимать Промарин: 1 флакон в день во время еды, упаковки хватит на 10 дней",
    "Состав Промарин Пептиды Коллагена на 1 флакон",
  ]),
  "promarine-collagen-tripeptides-pack": m("promarine-collagen-tripeptides-pack", [
    "Промарин Трипептиды Коллагена: коробка и десять флаконов",
    "Промарин: рыбный коллаген с трипептидами, витамин C, экстракты гибискуса и белой смородины",
    "Как принимать Промарин Трипептиды: 1 флакон в день во время еды, курс 10–30 дней",
    "Состав Промарин Трипептиды Коллагена на 1 флакон",
  ]),
};

/** «Корал-Майн Cильвер» (латинская C в названии сайта) → кириллица; лишние пробелы. */
const fixName = (s: string) => (US ? s : s.replace(/C(?=[а-яё])/g, "С")).replace(/\s+/g, " ").trim();

/**
 * Название набора сайта — короче, чтобы в карточке было видно, чем наборы отличаются: «Набор Промарин Трипептиды
 * коллагена (курс на 1 месяц) & маски для лица биоцеллюлозные Hydro Boost (5 саше)» → «Трипептиды коллагена + маски
 * Hydro Boost». Что это набор — пишет тег карточки.
 */
const kitName = (s: string) => {
  if (US) return kitNameEn(s);
  const masks = s.match(/^Набор масок для лица:\s*(.+)$/i);
  if (masks) return `Маски для лица: ${masks[1].split(/\s*\+\s*/).join(", ")}`;
  const short = s
    .replace(/^Набор\s+/i, "")
    .replace(/^Промарин\s+/i, "")
    .replace(/\s*\((курс на 1 месяц|5 саше)\)/gi, "")
    .replace(/маски для лица биоцеллюлозные/i, "маски")
    .replace(/HydroBoost/g, "Hydro Boost")
    .replace(/\s*&\s*/g, " + ")
    .trim();
  return short.charAt(0).toUpperCase() + short.slice(1);
};

/** США: «Promarine Collagen Tripeptides Set (1-month course) & HydroBoost biocellulose face masks (5 sachets)» →
 *  «Collagen Tripeptides + Hydro Boost masks». */
const kitNameEn = (s: string) =>
  s
    .replace(/^Promarin[e]?\s+/i, "")
    .replace(/\s*\((1-month course|5 sachets)\)/gi, "")
    .replace(/\bSet\b\s*/i, "")
    // «Bio-cellulose Face Masks Skin Harmony» → «Skin Harmony masks»
    .replace(/(?:bio-?cellulose\s+)?fac(?:e|ial)\s+masks?\s+(Advanced Collagen|Hydro\s?Boost|Skin Harmony)/gi, "$1 masks")
    .replace(/(bio-?cellulose)?\s*(face|facial)\s*masks?\s*(bio-?cellulose)?/gi, " masks")
    .replace(/Biocellulose\s*masks/gi, "masks")
    .replace(/HydroBoost/g, "Hydro Boost")
    .replace(/\s*&\s*/g, " + ")
    .replace(/\s+/g, " ")
    .trim();

/** Подписи фасовок сайта — понятнее («25 мл (5 саше*3)» → «3 коробки по 5 саше»). */
const PACK_LABEL: Record<string, string> = {
  "3x10 саше": "3 упаковки по 10 саше",
  "25 мл (5 саше*3)": "3 коробки по 5 саше",
  "В коробке 5 саше по 25 мл": "1 коробка, 5 саше",
  "1 саше 25 мл": "1 саше",
};
const packLabel = (s: string) => PACK_LABEL[s] ?? s.replace(/(\d)x(\d)/g, "$1×$2");

function tagOf(r: Raw): string {
  if (r.set) return L("Набор", "Bundle");
  if (r.phase.includes("hydration")) return L("Гидратация", "Hydration");
  if (r.phase.includes("reset")) return L("Очищение", "Detox");
  if (r.beauty.includes("out")) return L("Уход", "Skincare");
  return DOMAIN_SHORT[r.primary] ?? DOMAIN_SHORT[r.domains[0] ?? ""] ?? "";
}

/** Наборы перезагрузки: наши пэкшоты — коробки США (Go Detox, Parashield Plus), в России упаковка другая — фото сайта. */
const SITE_PHOTOS = new Set(US ? [] : [8035007, 80320, 1200]);

function fromRaw(r: Raw): RuProduct {
  const own = OWN_COPY[r.code] ?? {};
  const name = own.name ?? (r.kit ? kitName(fixName(r.name)) : fixName(r.name));
  // наши пэкшоты: первый — квадрат на сером, второй — сцена (как на главной магазина); иначе фото сайта
  const mine = (SITE_PHOTOS.has(r.code) ? [] : r.own).map((src, i) => (i === 0 && FIRST_SHOT[r.slug] ? FIRST_SHOT[r.slug] : i === 1 && SQUARE_SHOT[r.slug] ? SQUARE_SHOT[r.slug] : src));
  // первым всегда пэкшот на сером: свой или карточка каталога сайта, за ним сцена
  const site = r.preview ? [r.preview, ...r.pictures.filter((x) => x !== r.preview)] : r.pictures;
  const images = (mine.length ? mine : site.slice(0, 2)).map((src) => ({ src, alt: name }));
  const variants = (r.variants ?? []).map((v) => ({ ...v, pack: packLabel(v.pack), name: fixName(v.name) }));
  return {
    slug: r.slug,
    code: r.code,
    codes: r.codes.includes(r.code) ? r.codes : [r.code, ...r.codes],
    name,
    form: own.form ?? "",
    // фасовка главного артикула (у маски первая фасовка сайта — одно саше, а продаётся коробка)
    pack: variants.find((v) => v.code === r.code)?.pack ?? r.pack,
    tag: own.tag ?? tagOf(r),
    phase: r.phase,
    domains: r.domains,
    beauty: r.beauty,
    set: r.set,
    kit: r.kit ?? 0,
    parts: r.parts,
    lead: r.lead ?? "",
    feat: r.feat ?? [],
    release: r.form === "Набор" || r.form === "Уход и косметика" ? "" : (r.form ?? ""),
    formGroup: r.form || (r.set ? "Набор" : ""),
    images,
    // превью и запасной кадр сайта (полные фото — на странице товара из API)
    pictures: r.preview ? [r.preview, ...r.pictures.filter((x) => x !== r.preview)] : r.pictures,
    // раскадровки галерей — с русскими надписями на кадрах: у США их нет (фото сайта США)
    gallery: US ? undefined : (GALLERY[r.slug] ?? (GALLERY_AFTER_PACKSHOT[r.slug] && images[0] ? [images[0], ...GALLERY_AFTER_PACKSHOT[r.slug]] : undefined)),
    variants,
  };
}

export const RU_PRODUCTS: RuProduct[] = (catalog.products as Raw[]).map(fromRaw);

const bySlug = new Map(RU_PRODUCTS.map((p) => [p.slug, p]));
const byCode = new Map<number, RuProduct>();
for (const p of RU_PRODUCTS) byCode.set(p.code, p);
for (const p of RU_PRODUCTS) for (const c of p.codes) if (!byCode.has(c)) byCode.set(c, p);

export const ruProduct = (slug: string) => bySlug.get(slug);
/** Товар по любому из его артикулов (фасовки). */
export const ruProductByCode = (code: number | string) => byCode.get(Number(code));
/** Товары по артикулам, в том же порядке; тех, что нет на витрине, — нет. */
export const ruProducts = (codes: readonly number[]) => codes.map((c) => byCode.get(c)).filter((p): p is RuProduct => Boolean(p));

/** Наши фото (пэкшоты, галерея PDP) сняты с другой фасовки, чем главная: слаг → её артикул. Остальным фасовкам — фото сайта. */
const OWN_PHOTOS_AT: Record<string, number> = {
  // наша галерея — пакет 10 саше; «3×10 саше» (главный артикул) — фото сайта
  "coral-mine-silver": 2201,
};

/**
 * Товар в выбранной фасовке: свой артикул (цена, наличие, корзина), подпись фасовки после названия. Наши фото — у той
 * фасовки, с которой они сняты (обычно главной), у других — пэкшот фасовки с сайта (и её фото из API на странице).
 */
export function ruVariant(p: RuProduct, code: number): RuProduct {
  const v = p.variants.find((x) => x.code === code);
  if (!v) return p;
  const name = v.option ? v.name : p.name;
  const form = v.pack;
  if (code === (OWN_PHOTOS_AT[p.slug] ?? p.code)) return { ...p, code, name, form, pack: v.pack };
  const images = v.preview ? [{ src: v.preview, alt: name }] : p.images;
  return { ...p, code, name, form, images, pictures: v.preview ? [v.preview] : [], gallery: undefined, pack: v.pack };
}

/** Название товара без подписи фасовки (на странице товара фасовку выбирают отдельно); у вкуса — со вкусом. */
export const ruName = (p: RuProduct, code = p.code) => {
  const v = p.variants.find((x) => x.code === code);
  return v?.option ? v.name : p.variants.length ? p.name : ruTitle(p);
};

export const ruTitle = (p: Pick<RuProduct, "name" | "form">) => (p.form ? `${p.name} — ${p.form}` : p.name);
export const ruHref = (slug: string) => `${RU_BASE}/product/${slug}/`;
/** Ссылка на товар в его фасовке: другая фасовка — с ?v=артикул (страница товара откроет её выбранной). */
export const ruHrefOf = (p: Pick<RuProduct, "slug" | "code">) => {
  const base = bySlug.get(p.slug);
  return base && base.code !== p.code ? `${ruHref(p.slug)}?v=${p.code}` : ruHref(p.slug);
};
/** Цена рынка, везде в магазине: Россия — рубли без копеек («10 062 ₽»), США — доллары с центами («$117.00»). */
export const rub = money;
