import styles from "./RuPriceSkeleton.module.css";

/** Цена ещё грузится: серая плашка на месте цены (в размер строки цены), вместо «…». */
export function RuPriceSkeleton() {
  return <span className={styles.skel} role="status" aria-label="Загружаем цену" />;
}
