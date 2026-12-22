/**
 * Цена товара магазина России для показа: одна логика для карточек, большой карточки набора и страницы товара.
 *
 * Из API кабинета: `club` — цена участника (у товара в акции — уже со скидкой акции), `retail` — обычная цена
 * (≈ club × 1,25, тоже с акцией), `original` — цена участника до акции (нет акции — null).
 *
 * Скидки разводим явно: клубная (обычная → цена участника, −20%) и акции (цена участника до акции → по акции, −10%).
 * Пример, Супер-Флора: обычная без акции 2 150 ₽ → клубная 1 720 ₽ (−20%) → по акции 1 548 ₽ (ещё −10%).
 *
 * - гость: цена, зачёркнутая обычная (в акции — обычная до акции), теги «клубная −20%» и «акция −10%»;
 * - вошедший участник: одна своя цена; в акции — зачёркнутая своя цена до акции и тег «акция −10%».
 */
import { L } from "./market";
export type RuPriceView = {
  price: number;
  /** зачёркнутая цена; null — не зачёркиваем */
  was: number | null;
  /** клубная скидка, % (только гостю; 0 — не показываем) */
  clubOff: number;
  /** скидка акции, % (0 — товар не в акции) */
  promoOff: number;
};

const pct = (from: number, to: number) => Math.round((1 - to / from) * 100);
const round2 = (n: number) => Math.round(n * 100) / 100;

export function ruPriceView(p: { club: number; retail: number | null; original?: number | null }, member: boolean): RuPriceView {
  const { club, retail } = p;
  const original = p.original && p.original > club ? p.original : null;
  const promoOff = original ? pct(original, club) : 0;
  const clubOff = !member && retail && retail > club ? pct(retail, club) : 0;
  if (member) return { price: club, was: original, clubOff: 0, promoOff };
  // обычная цена до акции: та же наценка к цене участника, что и сейчас (retail / club), от цены до акции
  const was = original && retail && retail > club ? round2(original * (retail / club)) : retail && retail > club ? retail : null;
  return { price: club, was, clubOff, promoOff };
}

/** Подписи тегов: короткие в карточках, полные на странице товара. */
export const clubTag = (off: number, full = false) => `${full ? L("Цена для членов клуба", "Member price") : L("Клубная цена", "Member price")} −${off}%`;
export const promoTag = (off: number) => `${L("Акция", "Sale")} −${off}%`;
