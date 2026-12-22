import type { Metadata } from "next";
import { Suspense } from "react";
import { RuCatalog } from "@/components/ru/RuCatalog";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = { title: L("Каталог — Coral Club", "Catalog — Coral Club"), robots: { index: false, follow: false } };

/** Каталог магазина России: плитки разделов, разделы с фильтрами, акции (см. components/ru/RuCatalog). Что показать —
 *  решает адрес (?d=, ?sale=), его читаем в браузере: страница статическая — отсюда Suspense. */
export default function Page() {
  return (
    <div className="appShell">
      <Suspense fallback={null}>
        <RuCatalog />
      </Suspense>
    </div>
  );
}
