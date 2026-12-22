"use client";

import { Icon, Sheet } from "@/components/ui";
import { RU_PERKS } from "@/lib/ru/perks";
import { nb } from "@/lib/ru/typo";
import styles from "./RuPerks.module.css";
import { L } from "@/lib/ru/market";

/** Преимущества карточками с прокруткой вбок (регистрация на телефоне). */
export function RuPerkCards({ className }: { className?: string }) {
  return (
    <ul className={`${styles.cards} ${className ?? ""}`} aria-label={L("Преимущества члена клуба", "Member benefits")} data-analytics-section="ru_register_perks">
      {RU_PERKS.map((p) => (
        <li key={p.title} className={styles.card}>
          <span className={styles.check}>
            <Icon name="check" size={12} />
          </span>
          <strong>{p.title}</strong>
          <span>{p.text}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Шторка по «?» у клубной цены: что это за цена, что вступить можно при оформлении заказа, и что ещё даёт
 * членство. Без кнопки регистрации: человек продолжает покупки, регистрация — следующим шагом после корзины.
 */
export function RuMemberSheet({ open, onClose, off }: { open: boolean; onClose: () => void; off?: number }) {
  return (
    <Sheet open={open} onClose={onClose} title={L("Клубная цена", "Member price")} closeLabel={L("Закрыть", "Close")}>
      <div className={styles.sheet}>
        <p className={styles.lead}>
          {L(
            nb(`Это цена для членов Coral Club — ${off ? `на ${off}% ниже обычной` : "до 20% ниже обычной"}. Вступать заранее не нужно: собирайте корзину как обычно.`),
            `This is the price for Coral Club members — ${off ? `${off}% below the regular price` : "up to 20% below the regular price"}. No need to join first: fill your cart as usual.`,
          )}
        </p>
        <p className={styles.step}>
          <Icon name="userPlus" size={20} />
          <span>
            {L(nb("Вступить в клуб можно бесплатно при оформлении заказа — за пару минут, и заказ сразу пойдёт по клубной цене"), "Join the club for free at checkout — it takes a couple of minutes, and your order gets the member price right away")}
          </span>
        </p>
        <h3 className={styles.h}>{L("Что ещё даёт членство", "What else membership gives you")}</h3>
        <ul className={styles.list}>
          {RU_PERKS.map((p) => (
            <li key={p.title}>
              <span className={styles.check}>
                <Icon name="check" size={12} />
              </span>
              <span>
                <strong>{p.title}</strong>
                {p.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
