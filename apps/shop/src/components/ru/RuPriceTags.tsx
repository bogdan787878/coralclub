"use client";

import { Icon } from "@/components/ui";
import { clubTag, promoTag } from "@/lib/ru/pricing";
import styles from "./RuPriceTags.module.css";

/**
 * Скидки товара строкой под ценой: «Клубная цена −20%» (золотой) и «Акция −10%» (салатовый, как галочки преимуществ).
 * Гостю — обе (если товар в акции), участнику — только акция. `onClubInfo` — клубный тег кнопкой с «?» (страница товара:
 * шторка с преимуществами), `full` — полные подписи («Цена участника клуба −20%»), `dates` — сроки акции серым тегом.
 */
export function RuPriceTags({
  clubOff,
  promoOff,
  size = "s",
  full = false,
  onClubInfo,
  dates,
  stack = false,
  className,
}: {
  clubOff: number;
  promoOff: number;
  size?: "s" | "m";
  full?: boolean;
  onClubInfo?: () => void;
  /** сроки акции («01–31.12») — серым тегом после «Акция −10%» */
  dates?: string;
  /** «+ Акция −10% · сроки» — всегда отдельной строкой под клубным тегом (страница товара); без stack — без «+» */
  stack?: boolean;
  className?: string;
}) {
  if (!clubOff && !promoOff) return null;
  const pill = `${styles.pill} ${size === "m" ? styles.m : ""}`;
  return (
    <span className={`${styles.row} ${className ?? ""}`}>
      {clubOff > 0 &&
        (onClubInfo ? (
          <button type="button" className={`${pill} ${styles.club} ${styles.btn}`} onClick={onClubInfo} aria-haspopup="dialog" data-analytics-id="pdp_member_price_info">
            <Icon name="help" size={14} />
            {clubTag(clubOff, full)}
          </button>
        ) : (
          <span className={`${pill} ${styles.club}`}>{clubTag(clubOff, full)}</span>
        ))}
      {stack && clubOff > 0 && promoOff > 0 && <span className={styles.break} aria-hidden="true" />}
      {/* «+» между тегами — только на странице товара (stack); в карточках (карусели, каталог) теги просто рядом */}
      {stack && clubOff > 0 && promoOff > 0 && (
        <span className={styles.plus} aria-hidden="true">
          +
        </span>
      )}
      {promoOff > 0 && <span className={`${pill} ${styles.promo}`}>{promoTag(promoOff)}</span>}
      {promoOff > 0 && dates && <span className={`${pill} ${styles.dates}`}>{dates}</span>}
    </span>
  );
}
