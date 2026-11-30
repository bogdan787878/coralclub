import type { Metadata } from "next";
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
