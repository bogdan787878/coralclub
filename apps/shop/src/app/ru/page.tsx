import type { Metadata } from "next";
import { RuHome } from "@/components/ru/RuHome";
import styles from "@/components/ru/Ru.module.css";
import { L } from "@/lib/ru/market";

export const metadata: Metadata = {
  title: L("Система здоровья начинается с обогащения воды — Coral Club", "Coral Club — health starts with water"),
  robots: { index: false, follow: false },
};

/** Главная магазина России: водный баланс — фундамент здоровья, от него системы (см. components/ru/RuHome). */
export default function RuHomePage() {
  return (
    <div className={`appShell ${styles.home}`}>
      <RuHome />
    </div>
  );
}
