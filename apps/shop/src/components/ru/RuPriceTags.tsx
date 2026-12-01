"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui";
import { clubTag, promoTag } from "@/lib/ru/pricing";
import styles from "./RuPriceTags.module.css";

/**
 * Скидки товара строкой под ценой: «Клубная −20%» (золотой) + «Акция −10%» (салатовый, как галочки преимуществ).
 * Гостю — обе (если товар в акции), участнику — только акция. `onClubInfo` — клубный тег кнопкой с «?» (страница товара:
 * шторка с преимуществами), `full` — полные подписи («Цена участника клуба −20%»), `after` — после тегов (сроки акции).
 */
export function RuPriceTags({
  clubOff,
  promoOff,
  size = "s",
  full = false,
  onClubInfo,
  after,
  className,
}: {
  clubOff: number;
  promoOff: number;
  size?: "s" | "m";
  full?: boolean;
  onClubInfo?: () => void;
  after?: ReactNode;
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
      {clubOff > 0 && promoOff > 0 && (
        <span className={styles.plus} aria-hidden="true">
          +
        </span>
      )}
      {promoOff > 0 && <span className={`${pill} ${styles.promo}`}>{promoTag(promoOff)}</span>}
      {after}
    </span>
  );
}
