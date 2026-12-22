import { nb } from "./typo";
import { L } from "./market";

/**
 * Что даёт членство в клубе — из блока «Быть членом клуба» сайта Coral Club. Один список для всего магазина России:
 * карточка под ценой и шторка «?» на странице товара, карточки на регистрации.
 */
export const RU_PERKS: readonly { title: string; text: string }[] = [
  { title: L("Клубные цены", "Member prices"), text: L("До 20% ниже обычных на продукцию Coral Club", "Up to 20% off regular prices on Coral Club products") },
  { title: L("Бонусы и награды", "Bonuses and rewards"), text: L("За крупные покупки и рекомендации", "For larger orders and referrals") },
  { title: L("Ранний доступ", "Early access"), text: L("Первыми узнавайте о новинках", "Be the first to hear about new products") },
  { title: L("Закрытые акции", "Members-only offers"), text: L("Предложения только для членов клуба", "Deals just for club members") },
  { title: L("VIP-мероприятия", "VIP events"), text: L("Закрытые мастер-классы и вебинары", "Private workshops and webinars") },
  { title: L("Награды за приглашения", "Referral rewards"), text: L("Приглашайте в клуб друзей и близких", "Invite friends and family to the club") },
].map((p) => ({ title: nb(p.title), text: nb(p.text) }));

/** Те же преимущества строками «Заголовок: текст» — для списка в карточке (PdpSubscribe). */
export const RU_PERK_LINES = RU_PERKS.map((p) => `${p.title}: ${p.text.charAt(0).toLowerCase()}${p.text.slice(1)}`);
