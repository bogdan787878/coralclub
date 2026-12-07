"use client";

import { Icon, Sheet } from "@/components/ui";
import { RU_PERKS } from "@/lib/ru/perks";
import { nb } from "@/lib/ru/typo";
import styles from "./RuPerks.module.css";

/** Преимущества карточками с прокруткой вбок (регистрация на телефоне). */
export function RuPerkCards({ className }: { className?: string }) {
  return (
    <ul className={`${styles.cards} ${className ?? ""}`} aria-label="Преимущества члена клуба" data-analytics-section="ru_register_perks">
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
    <Sheet open={open} onClose={onClose} title="Клубная цена" closeLabel="Закрыть">
      <div className={styles.sheet}>
        <p className={styles.lead}>
          {nb(`Это цена для членов Coral Club — ${off ? `на ${off}% ниже обычной` : "до 20% ниже обычной"}. Вступать заранее не нужно: собирайте корзину как обычно.`)}
        </p>
        <p className={styles.step}>
          <Icon name="userPlus" size={20} />
          <span>
            {nb("При оформлении заказа вы бесплатно зарегистрируетесь за пару минут, и заказ сразу оформится по клубной цене")}
          </span>
        </p>
        <h3 className={styles.h}>Что ещё даёт членство</h3>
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
