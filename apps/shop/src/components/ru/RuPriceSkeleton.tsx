import styles from "./RuPriceSkeleton.module.css";
import { L } from "@/lib/ru/market";

/** Цена ещё грузится: серая плашка на месте цены (в размер строки цены), вместо «…». */
export function RuPriceSkeleton() {
  return <span className={styles.skel} role="status" aria-label={L("Загружаем цену", "Loading price")} />;
}
