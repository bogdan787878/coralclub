import type { Metadata, Viewport } from "next";
import RuLayout from "./ru/layout";
import "./globals.css";
import { FontFaces } from "@/components/app/FontFaces";

// Корневой layout отдельной сборки магазина России (DEPLOY_TARGET=ru): в сборке только страницы *.ru.tsx —
// главная, товар, корзина, вход и оформление — в корне сайта. Сами страницы те же, что /ru в общем сайте.
export const metadata: Metadata = {
  title: "Coral Club — магазин",
  description: "Система здоровья Coral Club: гидратация, красота и баланс.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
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
addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&/\/_next\/static\//.test(t.src||""))go();else if(e.message&&/ChunkLoadError|Loading chunk|Failed to load chunk/.test(e.message))go()},true);
addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&/ChunkLoadError|Loading chunk|Failed to load chunk/.test((r.name||"")+" "+(r.message||"")))go()})})();`;

export default function RuRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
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
