import type { Metadata } from "next";
import { RuHome } from "@/components/ru/RuHome";
import styles from "@/components/ru/Ru.module.css";

export const metadata: Metadata = {
  title: "Система здоровья начинается с обогащения воды — Coral Club",
  robots: { index: false, follow: false },
};

/** Главная магазина России: три фазы — Гидратация, Перезагрузка, Персонализация (см. components/ru/RuHome). */
export default function RuHomePage() {
  return (
    <div className={`appShell ${styles.home}`}>
      <RuHome />
    </div>
  );
}
