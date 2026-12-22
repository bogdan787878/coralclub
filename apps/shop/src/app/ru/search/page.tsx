import type { Metadata } from "next";
import { RuSearch } from "@/components/ru/RuSearch";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = { title: L("Поиск — Coral Club", "Search — Coral Club"), robots: { index: false, follow: false } };

/** Поиск магазина России (см. components/ru/RuSearch, движок — @coral/search). */
export default function Page() {
  return (
    <div className="appShell">
      <RuSearch />
    </div>
  );
}
