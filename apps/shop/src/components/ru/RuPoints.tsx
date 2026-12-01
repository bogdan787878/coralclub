"use client";

import { Icon } from "@/components/ui";
import styles from "./RuPoints.module.css";

const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

/** «балл / балла / баллов» по числу. */
export function pointsWord(n: number): string {
  if (!Number.isInteger(n)) return "балла"; // 4,8 балла
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return "баллов";
  if (b === 1) return "балл";
  if (b >= 2 && b <= 4) return "балла";
  return "баллов";
}

/**
 * Баллы за товар — вошедшему члену клуба вместо тега скидки (цена у него и так своя): под ценой, без плашки,
 * алмаз в салатовом кружке (как галочки преимуществ членства) и число без слова «баллов» (слово — только для экранного диктора и во всплывающей подсказке).
 * Баллы — `bonuses` товара из API кабинета; вид тега задаёт место (className), здесь — алмаз и текст.
 */
export function RuPoints({ n, className }: { n: number; className?: string }) {
  return (
    <span className={`${styles.points} ${className ?? ""}`} aria-label={`${fmt(n)} ${pointsWord(n)} за покупку`} title={`${fmt(n)} ${pointsWord(n)} за покупку`}>
      <span className={styles.icon}>
        <Icon name="gem" size={12} />
      </span>
      {fmt(n)}
    </span>
  );
}

/** Баллы показываем, только если API их дал и их больше нуля. */
export const hasPoints = (n: number | null | undefined): n is number => typeof n === "number" && n > 0;
