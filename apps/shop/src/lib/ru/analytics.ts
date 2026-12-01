"use client";

/**
 * Аналитика магазина России: товары витрины → `items` GA4 (артикул, название с фасовкой, категория, цена участника),
 * корзина и итоги. Сами события уходят через lib/analytics (track): GA4 G-MLKGZ6XHY5 + резервная Яндекс Метрика.
 * Рантайм (клики, показы, корзина) — components/ru/RuAnalytics.tsx; список событий — handoff/analytics-events-ru.md.
 */
import { getStore, type ViewLine } from "@coral/cart/store";
import { track, trackOnce, type Params } from "@/lib/analytics";
import type { CheckoutStep } from "@/lib/lk/useMemberCheckout";
import { ruPriceNow } from "./live";
import { DOMAIN_NAME, ruName, ruProductByCode, ruVariant } from "./shop";

export const RU_CURRENCY = "RUB";
/** Яндекс Метрика: счётчик Coral Club (coralclub.ru, доступ на просмотр) и свой счётчик coralclub.pro (полные права). */
export const RU_METRIKA_ID = 76261912;
export const RU_METRIKA_OWN = 114808382;
/** Вебвизор — только в своём счётчике: два Вебвизора — двойная запись страницы в браузере. */
export const RU_METRIKA_WEBVISOR = RU_METRIKA_OWN;

export type RuItem = {
  item_id: string;
  item_name: string;
  item_brand: string;
  item_category: string;
  item_category2?: string;
  /** фаза системы: «Гидратация», «Очищение», «Персонализация» — для отчётов по товарам гидратации */
  item_category3?: string;
  item_variant?: string;
  price: number;
  quantity?: number;
  index?: number;
  item_list_id?: string;
  item_list_name?: string;
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Фаза системы у товара (каталог: phase) — первая из hydration / reset / personalization. */
const PHASE_NAME: Record<string, string> = { hydration: "Гидратация", reset: "Очищение", personalization: "Персонализация" };
export function ruPhase(code: number | string): string | undefined {
  const base = ruProductByCode(Number(code));
  return base?.phase.find((x) => x in PHASE_NAME);
}
/** Параметр события `product_phase` (hydration / reset / personalization) — фильтр воронок по фазе в GA4 и цели Метрики. */
export const phaseParam = (code: number | string): Params => {
  const ph = ruPhase(code);
  return ph ? { product_phase: ph } : {};
};

/** Товар по артикулу (любой фасовке). `price` — если известна (строка корзины), иначе цена участника из загруженных. */
export function ruItem(code: number | string, price?: number | null): RuItem | null {
  const n = Number(code);
  const base = ruProductByCode(n);
  if (!base) return null;
  const p = ruVariant(base, n);
  const live = ruPriceNow(n);
  const domain = base.domains[0];
  return {
    item_id: String(n),
    item_name: ruName(base, n),
    item_brand: "Coral Club",
    item_category: base.set ? "Наборы" : (domain && (DOMAIN_NAME[domain] ?? domain)) || "Каталог",
    ...(base.release || base.formGroup ? { item_category2: base.release || base.formGroup } : {}),
    ...(ruPhase(n) ? { item_category3: PHASE_NAME[ruPhase(n) as string] } : {}),
    ...(p.form ? { item_variant: p.form } : {}),
    price: round(price ?? live?.club ?? 0),
  };
}

/** Строки корзины (гостя или участника) → items, сумма товаров. */
export function ruCartSummary(lines: ViewLine[] = getStore().cartState().lines) {
  const items: RuItem[] = [];
  let value = 0;
  lines.forEach((l, i) => {
    const it = ruItem(l.id, l.now);
    if (!it) return;
    items.push({ ...it, quantity: l.qty, index: i + 1 });
    value += it.price * l.qty;
  });
  return { items, value: round(value), quantity: lines.reduce((n, l) => n + l.qty, 0) };
}

/** Строки оформления ({coralId, qty, price-строка}) → items, сумма. */
export function ruLinesSummary(lines: { coralId: string; qty: number; price?: string }[]) {
  const items: RuItem[] = [];
  let value = 0;
  lines.forEach((l, i) => {
    const fromLine = l.price ? Number(l.price.replace(/[^\d,.]/g, "").replace(",", ".")) : NaN;
    const it = ruItem(l.coralId, Number.isFinite(fromLine) && fromLine > 0 ? fromLine : undefined);
    if (!it) return;
    items.push({ ...it, quantity: l.qty, index: i + 1 });
    value += it.price * l.qty;
  });
  return { items, value: round(value) };
}

/** e-commerce событие с одним товаром. */
export function trackRuItem(event: string, code: number | string, params: Params = {}, qty?: number): void {
  const it = ruItem(code);
  if (!it) return;
  const items = [{ ...it, ...(qty ? { quantity: qty } : {}) }];
  track(event, { ...phaseParam(code), ...params }, { currency: RU_CURRENCY, value: round(it.price * (qty || 1)), items });
}

/** `purchase` — один раз на заказ, даже если страницу перезагрузят. */
export function trackRuPurchaseOnce(order: { id: string; value: number; shipping: number | null; items: RuItem[]; coupon?: string; params?: Params }): void {
  const key = `coralclub.ru.purchase.${order.id}`;
  try {
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, "1");
  } catch {
    /* без хранилища: лучше дубль, чем потерянная покупка */
  }
  trackOnce(key, () =>
    track("purchase", order.params ?? {}, {
      transaction_id: order.id,
      currency: RU_CURRENCY,
      value: order.value,
      ...(order.shipping !== null ? { shipping: order.shipping } : {}),
      ...(order.coupon ? { coupon: order.coupon } : {}),
      items: order.items,
    }),
  );
}

/** Тип страницы магазина по адресу — в каждое событие (`page_type`), чтобы строить воронки. */
export function ruPageType(path: string): string {
  if (/\/checkout(\/|$)/.test(path)) return "checkout";
  if (/\/cart(\/|$)/.test(path)) return "cart";
  if (/\/login(\/|$)/.test(path)) return /tab=register/.test(window.location.search) ? "registration" : "login";
  if (/\/product\//.test(path)) return "product";
  if (/\/search(\/|$)/.test(path)) return "search";
  if (/\/catalog(\/|$)/.test(path)) return /[?&]sale=/.test(window.location.search) ? "catalog_sale" : "catalog";
  return "home";
}

/** Способ оплаты коротким кодом: card / sbp / sberpay / … (полное название — в payment_method_name). */
const payCode = (name: string) =>
  /сбп|sbp|быстрых плат/i.test(name) ? "sbp" : /sber ?pay|сберпэй/i.test(name) ? "sberpay" : /карт|card/i.test(name) ? "card" : /долями|сплит|split|рассроч/i.test(name) ? "installments" : name.toLowerCase().slice(0, 40);

/**
 * Шаги оформления (lib/lk/useMemberCheckout) → события: стандартная воронка GA4 (add_shipping_info, add_payment_info,
 * purchase) и события ТЗ лендинга (delivery_method_selected, payment_method_selected, payment_start).
 */
export function trackRuCheckout(e: CheckoutStep): void {
  const cart = (lines: { coralId: string; qty: number; price?: string }[]) => {
    const s = ruLinesSummary(lines);
    return { currency: RU_CURRENCY, value: s.value, items: s.items };
  };
  const now = () => cart(getStore().cartState().lines.map((l) => ({ coralId: l.id, qty: l.qty, price: l.nowText })));
  switch (e.step) {
    case "view":
      return track("checkout_view", {}, cart(e.lines));
    case "load_error":
      return track("checkout_error", { stage: "cart_sync", error_message: e.message.slice(0, 100) });
    case "delivery_mode":
      return track("delivery_method_selected", { delivery_type_code: e.mode });
    case "delivery":
      return track("add_shipping_info", { delivery_type_code: e.pickup ? "pickup" : "courier", delivery_id: e.id, delivery_service_type: e.type }, { ...now(), shipping_tier: e.name });
    case "pickup_point":
      return track("pickup_point_selected", { point_id: e.code });
    case "slot":
      return track("delivery_slot_selected", { slot_date: e.date, slot_time: e.time });
    case "payment":
      track("payment_method_selected", { payment_type_code: payCode(e.name), payment_method_name: e.name });
      return track("add_payment_info", { payment_type_code: payCode(e.name) }, { ...now(), payment_type: e.name });
    case "promo":
      return track("promo_code_apply", { promo_code: e.code, success: e.ok ? "yes" : "no" });
    case "bonus":
      return track("bonus_apply", { bonus_value: e.value });
    case "invalid":
      return track("checkout_validation_error", { fields: e.fields.join(",") });
    case "order": {
      const c = cart(e.lines);
      const value = e.total ?? c.value;
      track("payment_start", {
        order_id: e.id,
        payment_type_code: payCode(e.paymentName),
        payment_method_name: e.paymentName,
        payment_gateway: "shop_payment_page",
        delivery_type_code: e.deliveryType,
        order_total: value,
        currency: RU_CURRENCY,
      });
      // заказ создан (оплата — уже на странице банка, вернуться к нам она не может): purchase здесь, один раз
      return trackRuPurchaseOnce({
        id: e.id,
        value,
        shipping: e.delivery,
        items: c.items,
        coupon: e.promo,
        params: { payment_type_code: payCode(e.paymentName), delivery_type_code: e.deliveryType, shipping_tier: e.deliveryName, bonus_used: e.bonus, order_stage: "created" },
      });
    }
    case "order_error":
      return track("checkout_error", { stage: "order", error_message: e.message.slice(0, 100) });
    case "pay_error":
      return track("payment_redirect_error", { order_id: e.id, error_message: e.message.slice(0, 100) });
  }
}
