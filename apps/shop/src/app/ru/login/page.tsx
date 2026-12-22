import type { Metadata } from "next";
import { Suspense } from "react";
import { RuLogin } from "@/components/ru/RuLogin";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = { title: L("Вход — Coral Club", "Sign in — Coral Club"), robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <RuLogin />
    </Suspense>
  );
}
