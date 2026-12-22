/**
 * Рынок магазина: Россия (coralclub.pro) или США (coralclub.pro/us). Код магазина один — страницы, корзина,
 * оформление; рынок выбирается при сборке (`NEXT_PUBLIC_MARKET=us`, scripts/build-us.mjs) и подставляется в код
 * константой, поэтому в сборку каждого рынка попадают только его тексты и каталог.
 *
 * США: витрина us.coral.club (API: country US, language en), цены в долларах, английский язык, место покупателя —
 * штат и город, оформление через шлюз на Cloudflare (Яндекс — для России), американская форма адреса.
 */
export const US = process.env.NEXT_PUBLIC_MARKET === "us";

/** Текст рынка: русский или английский. */
export function L<T>(ru: T, en: T): T {
  return US ? en : ru;
}

export const MARKET = US
  ? {
      code: "us" as const,
      country: "US",
      language: "en",
      /** сайт магазина: ссылки, баннеры, фото */
      site: "https://coralclub.us",
      siteHost: "us.coral.club",
      currency: "USD",
      locale: "en-US",
      htmlLang: "en",
      cartKey: "coralclub.cart.us",
    }
  : {
      code: "ru" as const,
      country: "RU",
      language: "ru",
      site: "https://coralclub.ru",
      siteHost: "coralclub.ru",
      currency: "RUB",
      locale: "ru-RU",
      htmlLang: "ru",
      cartKey: "coralclub.cart.ru",
    };

/** Шлюз оформления США — Cloudflare Worker (packages/gateway): работает из США и пускает coralclub.pro. */
export const US_GATEWAY = "https://coral-lk-checkout.bogdan787878.workers.dev";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rubFmt = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", minimumFractionDigits: 0, maximumFractionDigits: 0 });
/** Цена рынка: «10 062 ₽» (без копеек) или «$117.00». */
export const money = (n: number) => (US ? usd.format(n) : rubFmt.format(n));

/* -------------------- подписи ключей канона (форма выпуска, теги) -------------------- */

/** Форма выпуска канона → английская подпись. */
export const FORM_EN: Record<string, string> = {
  Капсулы: "Capsules",
  Таблетки: "Tablets",
  "Саше и стики": "Sachets and sticks",
  Жидкость: "Liquid",
  Порошок: "Powder",
  Спрей: "Spray",
  Пастилки: "Chewables",
  Набор: "Bundle",
  "Уход и косметика": "Skincare",
};
/** Теги канона (значки страницы товара) → английская подпись. */
export const FEAT_EN: Record<string, string> = {
  "Без сои": "Soy-free",
  "Без глютена": "Gluten-free",
  "Для вегетарианцев": "Vegetarian",
  "Без ГМО": "Non-GMO",
  "Капсулы из говяжьего желатина": "Bovine gelatin capsules",
  "Растительные капсулы": "Vegetable capsules",
  Халяль: "Halal",
  "Для пескетарианцев": "Pescatarian",
  "Содержит лактозу": "Contains lactose",
  "Без лактозы": "Lactose-free",
};
/** Подпись ключа канона на языке рынка. */
export const formLabel = (s: string) => (US ? (FORM_EN[s] ?? s) : s);
export const featLabel = (s: string) => (US ? (FEAT_EN[s] ?? s) : s);
