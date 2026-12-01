import type { Metadata } from "next";
import { preconnect } from "react-dom";
import { CC4_BASE, GATEWAY_URL } from "@coral/api";
import { RuShell } from "@/components/ru/RuShell";
import { RuFooter } from "@/components/ru/RuFooter";
import { RuAnalytics } from "@/components/ru/RuAnalytics";
import grid from "@/components/ru/RuGrid.module.css";

export const metadata: Metadata = {
  title: "Coral Club — магазин",
  robots: { index: false, follow: false },
};

/**
 * Магазин России: общий Layout (шапка и нижнее меню), вход участника, корзина, оформление.
 * Аналитика — своя (components/ru/RuAnalytics): GA4 как у лендинга Labspace и резервная Яндекс Метрика; аналитика
 * лендингов (components/landing/Analytics) не подключена — она тянет в бандл каталоги «Друга клуба» и лендинга.
 */
export default function RuLayout({ children }: { children: React.ReactNode }) {
  // ранние соединения (не больше четырёх, иначе выгода теряется): свои картинки (Cloudflare Images), фото товаров
  // (ru.coral.club), цены и вход (API кабинета),
  // город и оформление (шлюз). API и шлюз — запросы CORS без cookies, отсюда crossOrigin: "anonymous"
  preconnect("https://imagedelivery.net");
  preconnect("https://ru.coral.club"); // фото товаров — прямо с сайта Coral Club
  preconnect(new URL(CC4_BASE).origin, { crossOrigin: "anonymous" });
  preconnect(GATEWAY_URL, { crossOrigin: "anonymous" });
  return (
    <>
      <div className={`appShell ${grid.ru}`}>
        <RuShell>{children}</RuShell>
        <RuFooter />
      </div>
      <RuAnalytics />
    </>
  );
}
