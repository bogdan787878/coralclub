import type { Metadata } from "next";
import { Suspense } from "react";
import { RuOrderDone } from "@/components/ru/RuOrderDone";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = { title: L("Заказ — Coral Club", "Order — Coral Club"), robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <RuOrderDone />
    </Suspense>
  );
}
