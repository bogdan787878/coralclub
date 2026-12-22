import type { Metadata } from "next";
import { RuCheckout } from "@/components/ru/RuCheckout";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = { title: L("Оформление заказа — Coral Club", "Checkout — Coral Club"), robots: { index: false, follow: false } };

export default function Page() {
  return <RuCheckout />;
}
