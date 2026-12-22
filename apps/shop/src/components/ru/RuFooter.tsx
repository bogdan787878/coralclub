/* eslint-disable @next/next/no-img-element -- значки и логотип — маленькие SVG сайта магазина, без ресайза */
import { Icon } from "@/components/ui";
import { asset } from "@/lib/asset";
import styles from "./RuFooter.module.css";
import { L, MARKET, US } from "@/lib/ru/market";

/**
 * Подвал магазина России — как на сайте магазина: разделы со ссылками, логотип, телефон, «Где купить», соцсети
 * и приложения. Ссылки — с сайта магазина (относительные — на coralclub.ru).
 * Подписки на рассылку и значков оплаты нет.
 */
const SITE = MARKET.site;
const abs = (to: string) => (/^https?:/.test(to) ? to : `${SITE}${to}`);

type Link = { label: string; to: string };
const COLUMNS_RU: { title: string; links: Link[] }[] = [
  {
    title: "Интернет-магазин",
    links: [
      { label: "Продукты", to: "/shop/" },
      { label: "Оплата заказов", to: "https://ru.coral.club/help/post/6806" },
      { label: "Способы доставки", to: "https://ru.coral.club/help/post/6803" },
      { label: "Возврат", to: "https://ru.coral.club/help/post/7593" },
      { label: "Калькулятор доставки", to: "/delivery-calc" },
      { label: "Карта сайта", to: "/sitemap/" },
    ],
  },
  {
    title: "Поддержка",
    links: [
      { label: "Контакты", to: "/support/list.php" },
      { label: "Часто задаваемые вопросы", to: "https://ru.coral.club/help/" },
      { label: "Где купить", to: "/support/list.php#offices" },
      { label: "Онлайн-аккредитация", to: "/smi/" },
    ],
  },
  {
    title: "Наши сайты",
    links: [
      { label: "Мероприятия", to: "/events/?setLang=ru" },
      { label: "Академия Бизнеса Coral Club", to: "https://cba.coral.club/welcome" },
      { label: "Мобильное приложение Coral Club", to: "https://ru.coral.club/app/" },
      { label: "Новости", to: "/news/" },
    ],
  },
  {
    title: "",
    links: [
      { label: "Условия продажи", to: "/faq/terms/" },
      { label: "Условия регистрации", to: "/faq/conditionofregistration/" },
      { label: "Условия участия в бонусной программе", to: "/faq/bonus_program/" },
      { label: "Политика конфиденциальности", to: "/faq/privacy/" },
      { label: "Согласие на обработку персональных данных", to: "/faq/personalinformation/" },
    ],
  },
];

/** США — разделы подвала coralclub.us. */
const COLUMNS_US: { title: string; links: Link[] }[] = [
  {
    title: "Internet store",
    links: [
      { label: "Products", to: "/shop/" },
      { label: "Payment options", to: "/support/question.php?q=payment" },
      { label: "Shipping & Tracking", to: "/support/question.php?q=delivery" },
      { label: "Return Policy", to: "/support/question.php?q=return" },
      { label: "Delivery calculator", to: "/delivery-calc" },
      { label: "Sitemap", to: "/sitemap/" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Contact Us", to: "/support/list.php" },
      { label: "FAQ", to: "/help/" },
      { label: "Where to buy", to: "/support/list.php#offices" },
      { label: "Disclaimer", to: "/faq/disclaimer/" },
    ],
  },
  {
    title: "Our websites",
    links: [
      { label: "Events", to: "/events/?setLang=us" },
      { label: "Coral Business Academy", to: "https://cba.coral-club.com/en/?LANG_CODE=EN" },
      { label: "Select a market site", to: "https://coralclubglobal.com/country-selector/?from=us" },
      { label: "Direct Selling Association", to: "https://www.dsa.org/about/direct-selling" },
    ],
  },
  {
    title: "",
    links: [
      { label: "Terms and conditions", to: "/faq/terms/" },
      { label: "Privacy policy", to: "/faq/privacy/" },
      { label: "DSA Code of Ethics", to: "https://www.dsa.org/consumerprotection/code-of-ethics" },
    ],
  },
];
const COLUMNS = US ? COLUMNS_US : COLUMNS_RU;

const SOCIALS_RU = [
  { label: "Telegram", icon: "telegram-icon.svg", url: "https://t.me/healthynewsforyou" },
  { label: "VK", icon: "vk-icon.svg", url: "https://vk.com/coralclub" },
  { label: "TikTok", icon: "tiktok-icon.svg", url: "https://www.tiktok.com/@coralclub" },
];
// США: значков соцсетей сайта США у нас нет — ряд пустой
const SOCIALS: typeof SOCIALS_RU = US ? [] : SOCIALS_RU;

const APPS_RU = [
  { label: "App Store", icon: "apple-icon.svg", url: "https://apps.apple.com/ru/app/coral-club-distribution/id1437262333" },
  { label: "Google Play", icon: "google-play-icon.svg", url: "https://play.google.com/store/apps/details?id=com.coralclub.distribution.app&hl=ru" },
  { label: "RuStore", icon: "rustore-logo.svg", url: "https://apps.rustore.ru/app/com.coralclub.distribution.app" },
];

const APPS = US
  ? [
      { label: "App Store", icon: "apple-icon.svg", url: "https://apps.apple.com/us/app/coral-club-distribution/id1437262333" },
      { label: "Google Play", icon: "google-play-icon.svg", url: "https://play.google.com/store/apps/details?id=com.coralclub.distribution.app&hl=en" },
    ]
  : APPS_RU;

const PHONE = L("8 800 100-05-77", "+1 (844) 224-9987");
const icon = (file: string) => asset(`/images/ru/footer/${file}`);

export function RuFooter() {
  return (
    <footer className={styles.footer} data-analytics-location="footer">
      <div className={styles.inner}>
        <nav className={styles.columns} aria-label={L("Разделы сайта Coral Club", "Coral Club site sections")}>
          {COLUMNS.map((c, i) => (
            <div key={i} className={styles.column}>
              {c.title && <p className={styles.title}>{c.title}</p>}
              <ul className={`${styles.links} ${c.title ? "" : styles.linksNoTitle}`}>
                {c.links.map((l) => (
                  <li key={l.label}>
                    <a href={abs(l.to)} target="_blank" rel="noopener noreferrer">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className={styles.bottom}>
          <div className={styles.brand}>
            <img className={styles.logo} src={icon("coralclub-icon.svg")} alt="Coral Club" width={129} height={29} loading="lazy" decoding="async" />
            <p className={styles.copy}>1999 - {new Date().getFullYear()} © Coral Club. {L("Все права защищены", "All rights reserved")}</p>
            <a className={styles.phone} href={`tel:${PHONE.replace(/\s|-/g, "")}`}>
              {PHONE}
            </a>
            <a className={styles.where} href={abs("/support/list.php#offices")} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" size={22} />
              {L("Где купить", "Where to buy")}
            </a>
          </div>

          <div className={styles.side}>
            <ul className={styles.socials} aria-label={L("Coral Club в соцсетях", "Coral Club on social media")}>
              {SOCIALS.map((s) => (
                <li key={s.label}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label}>
                    <img src={icon(s.icon)} alt="" width={32} height={32} loading="lazy" decoding="async" />
                  </a>
                </li>
              ))}
            </ul>
            <div className={styles.apps}>
              <a className={styles.appsLink} href={L("https://ru.coral.club/app/", "https://coralclub.us/app/")} target="_blank" rel="noopener noreferrer">
                {L("Скачать наше мобильное приложение", "Download our mobile app")}
              </a>
              <ul className={styles.appsList}>
                {APPS.map((a) => (
                  <li key={a.label}>
                    <a className={styles.app} href={a.url} target="_blank" rel="noopener noreferrer" aria-label={a.label}>
                      <img src={icon(a.icon)} alt="" width={32} height={32} loading="lazy" decoding="async" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* обязательное предупреждение о БАД — внизу каждой страницы */}
        <p className={styles.note}>
          {L(
            "Биологически активные добавки не являются лекарственным средством. Не заменяют разнообразное и сбалансированное питание и здоровый образ жизни. Перед применением проконсультируйтесь со специалистом.",
            "These statements have not been evaluated by the Food and Drug Administration. These products are not intended to diagnose, treat, cure, or prevent any disease.",
          )}
        </p>
      </div>
    </footer>
  );
}
