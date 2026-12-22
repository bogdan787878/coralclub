import type { Metadata } from "next";
import { RuCart } from "@/components/ru/RuCart";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = { title: L("Корзина — Coral Club", "Cart — Coral Club"), robots: { index: false, follow: false } };

export default function Page() {
  return <RuCart />;
}
