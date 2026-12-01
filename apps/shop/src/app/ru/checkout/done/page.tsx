import type { Metadata } from "next";
import { Suspense } from "react";
import { RuOrderDone } from "@/components/ru/RuOrderDone";

export const metadata: Metadata = { title: "Заказ — Coral Club", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <RuOrderDone />
    </Suspense>
  );
}
