import type { Metadata, Viewport } from "next";
import RuLayout from "./ru/layout";
import "./globals.css";
import { FontFaces } from "@/components/app/FontFaces";
import { L, MARKET, US } from "@/lib/ru/market";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// Корневой layout отдельной сборки магазина России (DEPLOY_TARGET=ru): в сборке только страницы *.ru.tsx —
// главная, товар, корзина, вход и оформление — в корне сайта. Сами страницы те же, что /ru в общем сайте.
export const metadata: Metadata = {
  metadataBase: new URL("https://coralclub.pro"),
  title: L("Coral Club — магазин", "Coral Club — shop"),
  description: L("Система здоровья Coral Club: гидратация, красота и баланс.", "The Coral Club health system: hydration, restart and personalization."),
  robots: { index: false, follow: false },
  // превью ссылки в мессенджерах (Telegram, WhatsApp, VK): картинка «Понять себя. Выбрать свой путь.»; заголовок —
  // заголовок страницы (og:title не задаём: у товара — название товара)
  openGraph: {
    type: "website",
    siteName: "Coral Club",
    locale: L("ru_RU", "en_US"),
    images: US
      ? [{ url: `${BASE}/og/coralclub-share-us.jpg`, width: 1200, height: 630, alt: "Coral Club — your morning starts with water" }]
      : [{ url: "/og/coralclub-share.jpg", width: 1200, height: 1500, alt: "Coral Club — понять себя, выбрать свой путь" }],
  },
  twitter: { card: "summary_large_image", images: [US ? `${BASE}/og/coralclub-share-us.jpg` : "/og/coralclub-share.jpg"] },
  // PWA: «На экран Домой» — манифест (public/manifest.webmanifest), иконки (public/pwa, scripts/pwa/make-icons.py),
  // на iPhone — свой заголовок и иконка. Фавиконка — app/favicon.ico (оттуда же)
  applicationName: "Coral Club",
  manifest: `${BASE}/manifest.webmanifest`,
  icons: {
    icon: [{ url: `${BASE}/pwa/icon-192.png`, type: "image/png", sizes: "192x192" }],
    apple: [{ url: `${BASE}/pwa/apple-touch-icon.png`, sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Coral Club", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // по умолчанию белая; на телефоне с тёмной шапкой RuShell перекрашивает её в цвет шапки
  themeColor: "#ffffff",
};

/**
 * Сайт после выкладки: GitHub Pages разрешает браузеру держать страницу до 10 минут (max-age=600), а файлы кода
 * с каждой выкладкой — новые (старых на сервере уже нет). Страница из кэша просит удалённый файл → 404 →
 * «This page couldn't load». Ловим это (ошибка загрузки /_next/static или ChunkLoadError) и один раз перезагружаем
 * страницу в свежей версии — адрес с меткой, мимо кэша; метка потом убирается из адреса. Повторно в течение
 * минуты не перезагружаем (если сломано по-настоящему — без бесконечного цикла).
 */
const STALE_RELOAD = `(function(){var K="cc_stale_reload",P="_fresh";try{var u=new URL(location.href);if(u.searchParams.has(P)){u.searchParams.delete(P);history.replaceState(history.state,"",u.pathname+u.search+u.hash)}}catch(e){}
function go(){try{var t=+sessionStorage.getItem(K)||0;if(Date.now()-t<60000)return;sessionStorage.setItem(K,String(Date.now()));var u=new URL(location.href);u.searchParams.set(P,String(Date.now()));location.replace(u.toString())}catch(e){}}
addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&(t.src||"").indexOf("/_next/static/")>-1)go();else if(e.message&&/ChunkLoadError|Loading chunk|Failed to load chunk/.test(e.message))go()},true);
addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&/ChunkLoadError|Loading chunk|Failed to load chunk/.test((r.name||"")+" "+(r.message||"")))go()})})();`;

export default function RuRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={MARKET.htmlLang}>
      <head>
        {/* первым в странице: должен успеть до загрузки файлов кода */}
        <script dangerouslySetInnerHTML={{ __html: STALE_RELOAD }} />
        <FontFaces />
      </head>
      <body>
        <RuLayout>{children}</RuLayout>
      </body>
    </html>
  );
}
