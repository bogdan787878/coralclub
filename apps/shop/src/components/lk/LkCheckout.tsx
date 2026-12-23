"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AddressSearch,
  CountryMenu,
  CourierSlots,
  DeliveryModeSwitch,
  MapPicker,
  PickupPointButton,
  MAP_RU,
  MAP_EN,
  COUNTRY_RU,
  COUNTRY_EN,
  PICKUP_RU,
  PICKUP_EN,
  PickupSheet,
  StateCombobox,
} from "@/components/checkout";
import { US_STATES } from "@/lib/usStates";
import { L, MARKET, US } from "@/lib/ru/market";
import { Button, Consent, FloatInput, Loader, OptionCard, OptionCards, OptionInfo, Icon } from "@/components/ui";
import { useAddressSearchEnabled } from "@/lib/useAddressSearch";
import { useMemberCheckout, type CheckoutStep } from "@/lib/lk/useMemberCheckout";
import styles from "@/components/checkout/CheckoutPage.module.css";
import extra from "@/components/checkout/CheckoutExtras.module.css";
import own from "./LkCheckout.module.css";
import { useVpnSuspected } from "@/lib/ru/vpn";
import { CASHLIKE } from "@/lib/shopApi";

const Chevron = () => (
  <Icon name="down" size={16} />
);

/**
 * The member area's checkout: the friend project's checkout screen (same
 * sections, same styles and parts) in Russian, on the member's own session. All
 * the logic is in lib/lk/useMemberCheckout; this file only draws it.
 */
/** Логотип способа оплаты: сайт магазина отдаёт путь от своего корня («/upload/uf/…»). */
const payIcon = (src: string) => (/^https?:\/\//.test(src) ? src : `${MARKET.site}${src.startsWith("/") ? "" : "/"}${src}`);

/** Карандаш «Изменить». */
function EditIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

/** Скелетон всего оформления, пока магазин готовит заказ. */
function CheckoutSkeleton() {
  return (
    <div className={own.skeleton} aria-busy="true">
      {L(["Доставка", "Контакты", "Способ доставки", "Способ оплаты"], ["Shipping", "Contact", "Shipping method", "Payment"]).map((t, i) => (
        <section key={t} className={styles.section}>
          <h2 className={styles.h2}>{t}</h2>
          <Loader lines={i === 0 ? 3 : 2}>{i === 0 ? L("Готовим заказ…", "Preparing your order…") : ""}</Loader>
        </section>
      ))}
    </div>
  );
}

/** Срок доставки магазина («1-2», «3») → «1–2 дня», «3 дня»; другой текст — как есть. */
function transitText(t: string): string {
  const m = String(t).trim().match(/^(\d+)\s*[-–]\s*(\d+)$|^(\d+)$/);
  if (!m) return t;
  const last = Number(m[2] ?? m[3]);
  const a = last % 100;
  const b = last % 10;
  if (US) return `${m[3] ?? `${m[1]}–${m[2]}`} ${last === 1 ? "day" : "days"}`;
  const word = a > 10 && a < 20 ? "дней" : b === 1 ? "день" : b >= 2 && b <= 4 ? "дня" : "дней";
  return `${m[3] ?? `${m[1]}–${m[2]}`} ${word}`;
}

/** Телефон и планшет (до 1024 px): способы оплаты — каруселью вбок. */
const PHONE_MQ = "(max-width: 1023px)";
function usePhone(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(PHONE_MQ);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(PHONE_MQ).matches,
    () => false,
  );
}

export function LkCheckout({
  base = "/lk",
  doneLink = { href: "/lk/", label: "В личный кабинет" },
  bar = true,
  taxNote = true,
  shopCity,
  consentByButton = false,
  onStep,
  orderForOther = false,
}: {
  base?: string;
  doneLink?: { href: string; label: string };
  /** верхняя полоса: «← Корзина» и страна (магазину России не нужна) */
  bar?: boolean;
  /** «Цены включают налоги» в итоге */
  taxNote?: boolean;
  /** город магазина (магазин России: город из шапки) — город доставки; при самовывозе полей города нет */
  shopCity?: { city: string; area: string };
  /** согласия — текстом под кнопкой оплаты («Нажимая…, вы принимаете…»), без галочек (магазин России) */
  consentByButton?: boolean;
  /** шаги оформления — для аналитики (магазин России) */
  onStep?: (e: CheckoutStep) => void;
  /** кнопка «Заказать другому» под адресом: имя и телефон получателя (магазин России) */
  orderForOther?: boolean;
} = {}) {
  const c = useMemberCheckout(base, shopCity, consentByButton, onStep);
  // VPN у покупателя из России — предупреждение вверху оформления (lib/ru/vpn)
  const vpn = useVpnSuspected();
  const phone = usePhone();
  // наличные курьеру — банка нет: «Оформить заказ», а не «Перейти к оплате»
  const payName = c.payment.payments.find((m) => m.ID === c.payment.paymentId)?.NAME ?? "";
  const payLabel = CASHLIKE.test(payName) ? L("Оформить заказ", "Place order") : L("Перейти к оплате", "Continue to payment");
  // шторка с кнопкой над нижним меню: меню без своей рамки и тени — шторка и меню одной панелью
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--cc-tabbar-border", "0");
    root.setProperty("--cc-tabbar-shadow", "none");
    return () => {
      root.removeProperty("--cc-tabbar-border");
      root.removeProperty("--cc-tabbar-shadow");
    };
  }, []);
  // заказ создан — экран «Переходим к оплате» (или результат) короткий: показываем его с начала страницы, а не там,
  // где была кнопка оплаты внизу формы
  const orderId = c.order?.id ?? "";
  useEffect(() => {
    if (orderId) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [orderId]);
  const searchOn = useAddressSearchEnabled();
  const { form, delivery: d, payment: p, promoState: pr, bonusState: b, lines, money, field, attempted } = c;
  const place = Boolean(form.city);
  const nonLatinEmail = form.email.trim() !== "" && !/^[\x21-\x7E]+@[\x21-\x7E]+\.[\x21-\x7E]+$/.test(form.email.trim());
  const nameGap = attempted && form.fullName.trim() !== "" && form.fullName.trim().split(/\s+/).length < 2;
  const addressGap = attempted && !form.picked && form.searchText.trim() !== "";
  const otherNameGap = attempted && form.otherName.trim() !== "" && form.otherName.trim().split(/\s+/).length < 2;
  // контакты из аккаунта уже заполнены — показываем текстом, «Изменить» открывает поля
  const [editContacts, setEditContacts] = useState(false);
  const contactsFilled =
    form.email.trim() !== "" && !nonLatinEmail && form.fullName.trim().split(/\s+/).length >= 2 && form.phone.replace(/\D/g, "").length >= 10;
  const contactsAsText = contactsFilled && !editContacts;
  // адрес из прошлого заказа — тоже текстом; поиск адреса одной строкой — только для тех, у кого адреса нет (или «Изменить»)
  const [editAddress, setEditAddress] = useState(false);
  const addressAsText = Boolean(c.savedAddress) && !editAddress;

  const summary = (
    <div className={styles.sum}>
      <ul className={styles.sumLines}>
        {lines.map((l) => (
          <li key={l.coralId} className={styles.sumLine}>
            <span className={styles.thumb}>
              <span className={styles.thumbImg}>
                {/* eslint-disable-next-line @next/next/no-img-element -- the shop's own picture, an absolute address */}
                {l.image && <img src={l.image} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
              </span>
              <span className={styles.badge}>{l.qty}</span>
            </span>
            <span className={styles.lineName}>{l.name}</span>
            <span className={styles.lineSum}>{l.price}</span>
          </li>
        ))}
      </ul>
      <dl className={styles.rows}>
        {c.memberSaving > 0 && (
          <div className={styles.rowGood}>
            <dt>{L("Клубная скидка", "Member discount")}</dt>
            <dd>−{money(c.memberSaving)}</dd>
          </div>
        )}
        <div>
          <dt>{L("Продукты", "Products")}</dt>
          <dd>{money(c.goodsSum)}</dd>
        </div>
        {pr.promo && c.promoOff > 0 && (
          <div className={styles.rowGood}>
            <dt>{L("Промокод", "Promo code")} {pr.promo}</dt>
            <dd>−{money(c.promoOff)}</dd>
          </div>
        )}
        <div>
          <dt>{L("Доставка", "Shipping")}</dt>
          <dd>{c.deliveryPrice === null ? L("Считается дальше", "Calculated next") : c.deliveryPrice > 0 ? money(c.deliveryPrice) : L("Бесплатно", "Free")}</dd>
        </div>
        <div className={styles.rowTotal}>
          <dt>{L("Итого", "Total")}</dt>
          <dd>{c.shownTotal !== null ? money(c.shownTotal) : "—"}</dd>
        </div>
      </dl>
      {c.totalSaving > 0 && <p className={styles.saved}>{L("Вы экономите", "You save")} {money(c.totalSaving)}</p>}
    </div>
  );
  const barTotal = c.shownTotal ?? c.goodsSum;

  if (c.order) {
    // переход к банку: только загрузка — заказ «оформлен», когда оплачен (страница заказа после банка), а не сейчас
    if (c.sending) {
      return (
        <main className={styles.page}>
          <div className={styles.empty} role="status" aria-live="polite">
            <h1 className={styles.title}>{L("Переходим к оплате", "Opening payment")}</h1>
            <Loader lines={3}>{L("Открываем страницу оплаты, не закрывайте вкладку", "Opening the payment page — please keep this tab open")}</Loader>
          </div>
        </main>
      );
    }
    return (
      <main className={styles.page}>
        <div className={styles.empty}>
          {c.order.failed ? (
            <>
              <h1 className={styles.title}>{L("Не удалось открыть оплату", "Couldn’t open payment")}</h1>
              <p className={styles.host}>{L(`Заказ № ${c.order.id} создан и ждёт оплаты (${c.order.failed}). Попробуйте перейти к оплате ещё раз.`, `Order #${c.order.id} is created and waiting for payment (${c.order.failed}). Please try again.`)}</p>
              <button type="button" className={styles.pay} onClick={() => void c.retryPayment()}>
                {L("Перейти к оплате", "Continue to payment")}
              </button>
            </>
          ) : (
            <>
              {/* оплата при получении: заказ оформлен сразу */}
              <h1 className={styles.title}>{L(`Заказ № ${c.order.id} оформлен`, `Order #${c.order.id} is placed`)}</h1>
              <p className={styles.host}>{L("Оплата при получении.", "Pay on delivery.")}</p>
            </>
          )}
          <Link href={doneLink.href} className={own.link}>
            {doneLink.label}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page} data-analytics-location="checkout">
      {bar && (
        <div className={own.bar}>
          <Link href={`${base}/cart/`} className={own.back}>
            {L("← Корзина", "← Cart")}
          </Link>
          <CountryMenu countries={c.countries} value={c.country} onChange={c.changeCountry} labels={US ? COUNTRY_EN : COUNTRY_RU} />
        </div>
      )}
      {lines.length === 0 ? (
        <div className={styles.empty}>
          <h1 className={styles.title}>{L("Оформление заказа", "Checkout")}</h1>
          <p className={styles.host}>{L("В корзине пусто.", "Your cart is empty.")}</p>
          <Link href={`${base}/cart/`} className={own.link}>
            {L("Вернуться в корзину", "Back to cart")}
          </Link>
        </div>
      ) : (
        <div className={styles.layout}>
          <details className={styles.sumMobile}>
            <summary className={styles.sumHead}>
              <span>
                {L("Состав заказа", "Order summary")} <Chevron />
              </span>
              <span className={styles.sumHeadPrice}>
                <strong>{money(barTotal)}</strong>
              </span>
            </summary>
            <div className={styles.sumBodyMobile}>{summary}</div>
          </details>

          <div className={styles.main}>
            <h1 className={extra.visuallyHidden}>{L("Оформление заказа", "Checkout")}</h1>

            {vpn && !US && (
              <p className={own.vpn} role="status">
                <strong>Похоже, у вас включён VPN.</strong> Выключите его, чтобы магазин работал корректно: с VPN
                доставка, оплата и наличие могут загружаться долго или с ошибками.
              </p>
            )}

            {c.ready === "idle" && <CheckoutSkeleton />}
            {c.error && (
              <p className={styles.error} role="alert">
                {c.error}
              </p>
            )}
            {c.warn && <p className={styles.error}>{c.warn}</p>}

            {c.ready !== "idle" && (
              <>
            {!d.pickupNone && (
              <DeliveryModeSwitch
                value={d.pickup ? "pickup" : "courier"}
                labels={{ courier: L("Доставка", "Delivery"), pickup: L("Самовывоз", "Pickup") }}
                label={L("Как получить заказ", "How to get your order")}
                unavailable={d.courierNone ? "courier" : undefined}
                onChange={(id) => {
                  d.setMode(id);
                  // самовывоз — сразу карта (пункты ищутся, пока она открывается)
                  if (id === "pickup" && form.city) d.setSheetOpen(true);
                }}
              />
            )}

            {d.courierNone && (
              <p className={styles.hint}>
                {L(`Курьером в ${form.city || "этот город"} магазин сейчас не доставляет — только самовывоз из пункта выдачи.`, `No courier delivery to ${form.city || "this city"} right now — pickup only.`)}
              </p>
            )}

            <section className={styles.section}>
              <div className={own.headRow}>
                <h2 className={styles.h2}>{L("Доставка", "Shipping address")}</h2>
                {!d.pickup && addressAsText && (
                  <button type="button" className={own.ghost} onClick={() => setEditAddress(true)}>
                    <EditIcon />
                    {L("Изменить", "Edit")}
                  </button>
                )}
              </div>
              {d.pickup && d.pickupItems.length === 0 && place ? (
                <p className={styles.hint}>
                  {d.deliveryFor === d.deliveryKey ? L(`Пунктов выдачи в стране «${c.countryName}» пока нет. Выберите доставку.`, `No pickup points in ${c.countryName} yet. Choose delivery.`) : L("Ищем пункты выдачи…", "Looking for pickup points…")}
                </p>
              ) : !d.pickup && c.addressLoading ? (
                <Loader lines={1}>{L("Загружаем адрес…", "Loading your address…")}</Loader>
              ) : !d.pickup && addressAsText && c.savedAddress ? (
                <div className={own.contacts}>
                  <p>{c.savedAddress.text}</p>
                  <p>{c.savedAddress.place}</p>
                </div>
              ) : !d.pickup && US ? (
                // США — как привычно в американских магазинах: сначала поиск адреса одной строкой; выбрали — поля
                // адреса раскрываются (улица и дом, квартира/офис, город, штат, ZIP), их можно поправить
                <>
                  {searchOn && !form.manual ? (
                    <AddressSearch
                      {...field("address")}
                      country={c.country}
                      label="Find your address"
                      placeholder="Start typing your street address"
                      value={form.searchText}
                      onChange={(v) => {
                        form.setSearchText(v);
                        if (form.picked) form.setPicked(false);
                      }}
                      error={addressGap}
                      hint={addressGap ? "Choose an address from the list or on the map" : undefined}
                      onPick={(a) => {
                        c.applyAddress(a);
                        // поля адреса раскрыты: проверяем их, а не выбор из списка
                        form.setManual(true);
                        (document.activeElement as HTMLElement | null)?.blur();
                      }}
                    />
                  ) : (
                    <>
                      <FloatInput
                        {...field("address")}
                        label="Street address"
                        placeholder="350 5th Ave"
                        value={form.address}
                        onChange={form.setAddress}
                        error={attempted && form.street !== "" && form.build === ""}
                        hint={attempted && form.street !== "" && form.build === "" ? "Add the house number, e.g. 350 5th Ave" : undefined}
                        autoComplete="address-line1"
                      />
                      <FloatInput label="Apt, suite, unit (optional)" placeholder="Apt 4B" value={form.apartment} onChange={form.setApartment} autoComplete="address-line2" />
                      <div className={styles.rowEven}>
                        <FloatInput {...field("city")} label="City" value={form.cityDraft} onChange={form.setCityDraft} autoComplete="address-level2" />
                        <div data-field="region">
                          <StateCombobox options={US_STATES} name="address-level1" value={form.region} onChange={form.setRegion} error={attempted && !form.region} hint={attempted && !form.region ? "Choose a state" : undefined} />
                        </div>
                      </div>
                      <FloatInput
                        {...field("zip")}
                        label="ZIP code"
                        placeholder="10118"
                        value={form.zip}
                        onChange={(v) => form.setZip(v.replace(/[^\d-]/g, "").slice(0, 10))}
                        inputMode="numeric"
                        autoComplete="postal-code"
                      />
                    </>
                  )}
                  {searchOn && (
                    <div className={styles.addLines}>
                      {form.manual ? (
                        <button
                          type="button"
                          className={styles.addLine}
                          onClick={() => {
                            form.setManual(false);
                            form.setPicked(false);
                            form.setSearchText("");
                          }}
                        >
                          Search for another address
                        </button>
                      ) : (
                        <>
                          <button type="button" className={styles.addLine} onClick={() => d.setMapOpen(true)}>
                            Choose on the map
                          </button>
                          <button type="button" className={styles.addLine} onClick={() => form.setManual(true)}>
                            Enter address manually
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              ) : !d.pickup ? (
                <>
                  {form.manual || !searchOn ? (
                    <FloatInput
                      {...field("address")}
                      label="Улица и дом"
                      placeholder="Тверская 7"
                      value={form.address}
                      onChange={form.setAddress}
                      error={attempted && form.street !== "" && form.build === ""}
                      hint={attempted && form.street !== "" && form.build === "" ? "Добавьте номер дома, например Тверская 7" : undefined}
                      autoComplete="address-line1"
                    />
                  ) : (
                    <AddressSearch
                      {...field("address")}
                      country={c.country}
                      label="Найти адрес"
                      placeholder="Улица, дом, город"
                      value={form.searchText}
                      onChange={(v) => {
                        form.setSearchText(v);
                        if (form.picked) {
                          // typing again drops the earlier pick
                          form.setPicked(false);
                          form.setAddress("");
                          form.setZip("");
                          form.setCityDraft("");
                        }
                      }}
                      error={addressGap}
                      hint={addressGap ? "Выберите адрес из списка или на карте" : undefined}
                      onPick={(a) => {
                        c.applyAddress(a);
                        // адрес выбран — клавиатура телефона больше не нужна
                        (document.activeElement as HTMLElement | null)?.blur();
                      }}
                    />
                  )}
                  {searchOn && (
                    <div className={styles.addLines}>
                      <button type="button" className={styles.addLine} onClick={() => d.setMapOpen(true)}>
                        Выбрать на карте
                      </button>
                      {form.manual && (
                        <button
                          type="button"
                          className={styles.addLine}
                          onClick={() => {
                            form.setPicked(Boolean(form.street && form.build && form.zip.trim() && form.city));
                            form.setSearchText(form.street && form.build && form.zip.trim() && form.city ? `${form.address}, ${form.zip.trim()} ${form.city}` : "");
                            form.setManual(false);
                          }}
                        >
                          Искать адрес
                        </button>
                      )}
                    </div>
                  )}
                  {(form.manual || form.apartment) && (
                    <FloatInput label="Квартира, подъезд (необязательно)" placeholder="кв. 5, подъезд 2" value={form.apartment} onChange={form.setApartment} autoComplete="address-line2" />
                  )}
                  {(form.manual || !searchOn) && (
                    <>
                      <div className={styles.row}>
                        <FloatInput {...field("zip")} label="Индекс" placeholder="125009" value={form.zip} onChange={form.setZip} inputMode="numeric" autoComplete="postal-code" />
                        <FloatInput {...field("city")} label="Город" value={form.cityDraft} onChange={form.setCityDraft} autoComplete="address-level2" />
                      </div>
                      {(form.needsRegion || form.region) && (
                        <FloatInput {...field("region")} label="Регион, например Республика Татарстан" value={form.region} onChange={form.setRegion} autoComplete="address-level1" />
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  {/* город известен (город магазина) — полей нет: пункт выбирается на карте */}
                  {!shopCity && (
                    <>
                      <FloatInput {...field("city")} label="Город" value={form.cityDraft} onChange={form.setCityDraft} autoComplete="address-level2" />
                      {(form.needsRegion || form.region) && (
                        <FloatInput {...field("region")} label="Регион, например Республика Татарстан" value={form.region} onChange={form.setRegion} autoComplete="address-level1" />
                      )}
                    </>
                  )}
                  <div className={`${styles.pickup} ${c.field("point").shake ? styles.shake : ""}`} data-field="point">
                    {!form.city ? (
                      <p className={styles.hint}>{L("Введите город, чтобы найти пункты выдачи рядом.", "Enter a city to find pickup points nearby.")}</p>
                    ) : d.pointsLoading ? (
                      <Loader>{L("Ищем пункты выдачи…", "Looking for pickup points…")}</Loader>
                    ) : d.points.length === 0 ? (
                      <p className={styles.hint}>{L(`Пунктов выдачи рядом с «${form.city}» нет. Попробуйте соседний город или выберите доставку по адресу.`, `No pickup points near ${form.city}. Try a nearby city or choose delivery.`)}</p>
                    ) : (
                      <>
                        <PickupPointButton
                          error={attempted && !d.point}
                          onClick={() => d.setSheetOpen(true)}
                          title={d.point ? (d.pickupItems.find((i) => i.ID === d.point?.TYPE)?.NAME ?? d.point.NAME) : undefined}
                          address={d.point ? [d.point.ADDRESS, d.point.CITY].filter(Boolean).join(", ") : undefined}
                          emptyTitle={L("Выбрать пункт выдачи", "Choose a pickup point")}
                          action={d.point ? L("Изменить", "Change") : L(`${d.points.length} рядом`, `${d.points.length} nearby`)}
                        />
                        {attempted && !d.point && (
                          <p className={`${styles.floatHint} ${styles.floatHintError}`} role="alert">
                            {L("Выберите пункт выдачи", "Choose a pickup point")}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
            </section>

            {/* «Заказать другому»: получатель — другой человек; доставка на его имя и телефон, адрес — его */}
            {orderForOther &&
              (form.forOther ? (
                <section className={styles.section}>
                  <div className={own.headRow}>
                    <h2 className={styles.h2}>{L("Получатель", "Recipient")}</h2>
                    <button type="button" className={own.ghost} onClick={() => form.setForOther(false)} data-analytics-id="checkout_for_other_cancel">
                      {L("Заказать себе", "Order for myself")}
                    </button>
                  </div>
                  <p className={styles.hint}>
                    {d.pickup ? L("Заказ заберёт получатель — укажите пункт выдачи рядом с ним.", "The recipient picks up the order — choose a pickup point near them.") : L("Укажите адрес получателя выше.", "Enter the recipient’s address above.")}{" "}
                    {L("Курьер или пункт выдачи свяжутся с получателем, а подтверждение заказа придёт вам.", "The carrier will contact the recipient; the order confirmation comes to you.")}
                  </p>
                  <FloatInput
                    {...field("otherName")}
                    label={L("Имя и фамилия получателя", "Recipient’s full name")}
                    placeholder={L("Анна Иванова", "Jane Smith")}
                    value={form.otherName}
                    onChange={form.setOtherName}
                    error={otherNameGap}
                    hint={otherNameGap ? L("Добавьте фамилию", "Add the last name") : undefined}
                    autoComplete="off"
                  />
                  <FloatInput {...field("otherPhone")} label={L("Телефон получателя", "Recipient’s phone")} placeholder={L("+7 900 000-00-00", "(212) 555-0100")} value={form.otherPhone} onChange={form.setOtherPhone} inputMode="tel" autoComplete="off" />
                </section>
              ) : (
                <Button
                  variant="secondary"
                  block
                  onClick={() => {
                    form.setForOther(true);
                    // адрес прошлого заказа — свой: открываем поля, чтобы указать адрес получателя
                    if (!d.pickup) setEditAddress(true);
                  }}
                  data-analytics-id="checkout_for_other"
                >
                  {L("Заказать другому", "Send to someone else")}
                </Button>
              ))}

            <section className={styles.section}>
              <div className={own.headRow}>
                <h2 className={styles.h2}>{L("Контакты", "Contact")}</h2>
                {contactsAsText && (
                  <button type="button" className={own.ghost} onClick={() => setEditContacts(true)}>
                    <EditIcon />
                    {L("Изменить", "Edit")}
                  </button>
                )}
              </div>
              {contactsAsText ? (
                <div className={own.contacts}>
                  <p>{form.fullName}</p>
                  <p>{form.email}</p>
                  <p>{form.phone}</p>
                </div>
              ) : (
              <>
              <FloatInput
                {...field("email")}
                error={nonLatinEmail}
                hint={nonLatinEmail ? L("Только латинские буквы (похожая буква из другого алфавита не подойдёт)", "Latin letters only") : undefined}
                label={L("Почта", "Email")}
                placeholder="name@example.com"
                value={form.email}
                onChange={form.setEmail}
                inputMode="email"
                autoComplete="email"
              />
              <FloatInput
                {...field("first")}
                label={L("Имя и фамилия", "Full name")}
                placeholder={L("Иван Петров", "John Smith")}
                value={form.fullName}
                onChange={form.setFullName}
                error={nameGap}
                hint={nameGap ? L("Добавьте фамилию", "Add your last name") : undefined}
                autoComplete="name"
              />
              <FloatInput {...field("phone")} label={L("Телефон", "Phone")} placeholder={L("+7 900 000-00-00", "(212) 555-0100")} value={form.phone} onChange={form.setPhone} inputMode="tel" autoComplete="tel" />
              </>
              )}
            </section>

            {/* при самовывозе служба — по пункту, выбранному на карте: отдельного выбора нет */}
            {!d.pickup && (
            <section className={styles.section} data-field="delivery">
              <h2 className={styles.h2}>{L("Способ доставки", "Shipping method")}</h2>
              {!place ? (
                <p className={styles.hint}>{L("Укажите адрес, чтобы увидеть способы доставки.", "Enter your address to see shipping options.")}</p>
              ) : d.deliveryLoading ? (
                <Loader>{L("Загружаем способы доставки…", "Loading shipping options…")}</Loader>
              ) : d.items.length > 0 ? (
                d.items.length === 1 ? (
                  <OptionInfo
                    title={d.items[0].NAME}
                    detail={d.items[0].TRANSIT || undefined}
                    asideNote={d.items[0].FREE_DELIVERY && d.items[0].PRICE ? `${L("бесплатно от", "free over")} ${money(d.items[0].FREE_DELIVERY)}` : undefined}
                    aside={d.items[0].PRICE ? money(d.items[0].PRICE) : L("Бесплатно", "Free")}
                    good={!d.items[0].PRICE}
                  />
                ) : (
                  <OptionCards label={L("Способ доставки", "Shipping method")} compact>
                    {d.items.map((it) => (
                      <OptionCard
                        key={it.ID}
                        name="delivery"
                        checked={d.deliveryId === it.ID}
                        onChange={() => d.setDeliveryChoice(it.ID)}
                        title={it.NAME}
                        lines={it.TRANSIT ? <span>{transitText(it.TRANSIT)}</span> : null}
                        price={it.PRICE ? money(it.PRICE) : L("Бесплатно", "Free")}
                        priceNote={it.FREE_DELIVERY && it.PRICE ? `${L("бесплатно от", "free over")} ${money(it.FREE_DELIVERY)}` : undefined}
                        priceGood={!it.PRICE}
                      />
                    ))}
                  </OptionCards>
                )
              ) : (
                <p className={styles.hint}>{d.deliveryErr || L("Для этого адреса нет способов доставки.", "No shipping options for this address.")}</p>
              )}
              {d.slotDay && d.slotHours && (
                <CourierSlots days={d.slotDays} day={d.slotDay} hours={d.slotHours} onDay={d.setSlotDate} onHours={d.setSlotTime} title={L("Дата и время доставки", "Delivery date and time")} dayLabel={L("День доставки", "Delivery day")} hoursLabel={L("Часы доставки", "Delivery hours")} />
              )}
            </section>
            )}

            <section className={styles.section} id="payment-method" data-field="payment">
              <h2 className={styles.h2}>{L("Оплата", "Payment")}</h2>
              {!place ? (
                <p className={styles.hint}>{L("Способы оплаты появятся после выбора адреса.", "Payment options appear once you enter your address.")}</p>
              ) : p.paymentsLoading ? (
                <Loader>{L("Загружаем способы оплаты…", "Loading payment options…")}</Loader>
              ) : p.payments.length === 1 ? (
                <OptionInfo title={p.payments[0].NAME} />
              ) : (
                // способы оплаты: на телефоне — карточки каруселью вбок (как доставка), на вебе — друг под другом в одном
                // блоке: логотип, название, радиокнопка справа
                <OptionCards label={L("Способ оплаты", "Payment method")} layout={phone ? "row" : "group"} tiles>
                  {p.payments.map((m) => (
                    <OptionCard
                      key={m.ID}
                      name="payment"
                      checked={p.paymentId === m.ID}
                      onChange={() => p.setPaymentChoice(m.ID)}
                      title={m.NAME}
                      icon={
                        m.IMAGE ? (
                          // eslint-disable-next-line @next/next/no-img-element -- the shop's own method logo
                          <img src={payIcon(m.IMAGE)} alt="" />
                        ) : undefined
                      }
                    />
                  ))}
                </OptionCards>
              )}
            </section>

            <div className={styles.discount}>
              {!pr.promoOpen && !pr.promo ? (
                <button type="button" className={styles.discountToggle} onClick={() => pr.setPromoOpen(true)} disabled={!d.deliveryId}>
                  {L("Добавить промокод", "Add a promo code")}
                </button>
              ) : (
                <>
                  <div className={styles.discountRow}>
                    <input value={pr.promoDraft || pr.promo} onChange={(e) => pr.setPromoDraft(e.target.value)} placeholder={L("Промокод", "Promo code")} aria-label={L("Промокод", "Promo code")} autoCapitalize="characters" />
                    <button type="button" className={styles.apply} onClick={() => void pr.applyPromo()} disabled={!pr.promoDraft.trim() || !d.deliveryId}>
                      {L("Применить", "Apply")}
                    </button>
                  </div>
                  {pr.promoMsg && <p className={styles.fieldHint}>{pr.promoMsg}</p>}
                  {pr.promo && <p className={styles.fieldHint}>{L(`Промокод ${pr.promo} применён.`, `Promo code ${pr.promo} applied.`)}</p>}
                </>
              )}
            </div>

            {b.walletHave > 0 && (
              <div className={styles.discount}>
                {!b.bonusOpen && !b.bonus ? (
                  <button type="button" className={styles.discountToggle} onClick={() => b.setBonusOpen(true)}>
                    {L("Списать бонусы", "Use bonuses")} ({L("доступно", "available")} {money(b.walletHave)})
                  </button>
                ) : (
                  <>
                    <div className={styles.discountRow}>
                      <input
                        value={b.bonusDraft}
                        onChange={(e) => b.setBonusDraft(e.target.value)}
                        inputMode="numeric"
                        placeholder={L(`До ${b.walletLimit}`, `Up to ${b.walletLimit}`)}
                        aria-label={L("Сколько бонусов списать", "Bonuses to use")}
                      />
                      <button type="button" className={styles.apply} onClick={() => b.setBonusTo(Number(b.bonusDraft.replace(/\D/g, "")) || 0)}>
                        {L("Списать", "Use")}
                      </button>
                    </div>
                    <p className={styles.fieldHint}>
                      {b.bonus ? L(`Списывается ${money(b.bonus)}. `, `Using ${money(b.bonus)}. `) : ""}
                      {L(`Можно списать до ${money(b.walletLimit)} из ${money(b.walletHave)}.`, `You can use up to ${money(b.walletLimit)} of ${money(b.walletHave)}.`)}{" "}
                      <button type="button" className={styles.addLine} onClick={() => b.setBonusTo(b.walletLimit)}>
                        {L("Максимум", "Max")}
                      </button>
                      {b.bonus > 0 && (
                        <>
                          {" "}
                          <button type="button" className={styles.addLine} onClick={() => b.setBonusTo(0)}>
                            {L("Не списывать", "Don’t use")}
                          </button>
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>
            )}

            <section className={styles.totalCard}>
              <h2 className={styles.h2}>{L("Итого", "Total")}</h2>
              {c.totalsLoading && <Loader>{L("Считаем…", "Calculating…")}</Loader>}
              <div className={c.totalsLoading ? styles.dim : undefined}>
                <dl className={styles.rows}>
                  {c.memberSaving > 0 && (
                    <div className={styles.rowGood}>
                      <dt>{L("Клубная скидка", "Member discount")}</dt>
                      <dd>−{money(c.memberSaving)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>{L("Продукты", "Products")}</dt>
                    <dd>{money(c.goodsSum)}</dd>
                  </div>
                  <div>
                    <dt>{L("Доставка", "Shipping")}</dt>
                    <dd>{c.deliveryPrice === null ? "—" : c.deliveryPrice > 0 ? money(c.deliveryPrice) : L("Бесплатно", "Free")}</dd>
                  </div>
                  <div className={styles.rowTotal}>
                    <dt>{L("Итого", "Total")}</dt>
                    <dd>{c.shownTotal !== null ? money(c.shownTotal) : "—"}</dd>
                  </div>
                </dl>
              </div>
              {taxNote && <p className={styles.host}>{L("Цены включают налоги. Доставка указана выше.", "Prices include taxes. Shipping is shown above.")}</p>}
              {c.totalSaving > 0 && <p className={styles.saved}>{L("Общая экономия", "Total savings")} {money(c.totalSaving)}</p>}
            </section>

            {!consentByButton && (
            <div className={styles.consents}>
              <Consent name="terms" checked={form.acceptTerms} onChange={form.setAcceptTerms} shake={c.field("terms").shake} attention={attempted && !form.acceptTerms}>
                Принимаю{" "}
                <a href="https://coralclub.ru/faq/terms/" target="_blank" rel="noopener noreferrer">
                  условия оферты
                </a>{" "}
                и{" "}
                <a href="https://coralclub.ru/faq/privacy/" target="_blank" rel="noopener noreferrer">
                  политику конфиденциальности
                </a>
              </Consent>
              <Consent name="data" checked={form.agreeData} onChange={form.setAgreeData} shake={c.field("data").shake} attention={attempted && !form.agreeData}>
                Согласен на обработку персональных данных
              </Consent>
            </div>
            )}

            {/* телефон: кнопка — всегда внизу экрана, в белой шторке со скруглением сверху над нижним меню; справа итог */}
            <div className={own.payDock}>
              <button type="button" className={`${styles.pay} ${own.payBtn}`} disabled={c.sending} onClick={() => void c.submit()}>
                <span>{c.sending ? L("Оформляем заказ…", "Placing your order…") : payLabel}</span>
                <b className={own.payTotal}>{money(barTotal)}</b>
              </button>
            </div>
            {consentByButton && US && (
              <p className={styles.consentNote}>
                By clicking «{payLabel}», you accept the{" "}
                <a href={`${MARKET.site}/faq/terms/`} target="_blank" rel="noopener noreferrer">
                  Terms and Conditions
                </a>{" "}
                and the{" "}
                <a href={`${MARKET.site}/faq/privacy/`} target="_blank" rel="noopener noreferrer">
                  Privacy Policy
                </a>
              </p>
            )}
            {consentByButton && !US && (
              <p className={styles.consentNote}>
                Нажимая «{payLabel}», вы принимаете{" "}
                <a href="https://coralclub.ru/faq/terms/" target="_blank" rel="noopener noreferrer">
                  условия оферты
                </a>{" "}
                и{" "}
                <a href="https://coralclub.ru/faq/privacy/" target="_blank" rel="noopener noreferrer">
                  политику конфиденциальности
                </a>{" "}
                и соглашаетесь на{" "}
                <a href="https://coralclub.ru/faq/personalinformation/" target="_blank" rel="noopener noreferrer">
                  обработку персональных данных
                </a>
              </p>
            )}
            <div className={own.dockSpace} aria-hidden="true" />
              </>
            )}
          </div>

          <aside className={styles.sumDesktop} aria-label={L("Состав заказа", "Order summary")}>
            {summary}
          </aside>
        </div>
      )}
      {/* карта — сразу, даже пока ищутся пункты выдачи */}
      {d.sheetOpen && d.pickup && Boolean(form.city) && (
        <PickupSheet
          loading={d.pointsLoading}
          country={c.country}
          countryName={c.countryName}
          city={form.city}
          points={d.points}
          services={d.pickupItems}
          selected={d.point?.CODE ?? ""}
          money={money}
          onSelect={(code) => {
            d.setPointCode(code);
            d.setSheetOpen(false);
          }}
          onClose={() => d.setSheetOpen(false)}
          labels={US ? PICKUP_EN : PICKUP_RU}
        />
      )}
      {d.mapOpen && searchOn && (
        <MapPicker
          country={c.country}
          countryName={c.countryName}
          nearby={form.city || undefined}
          onSelect={(a) => {
            c.applyAddress(a);
            d.setMapOpen(false);
          }}
          onClose={() => d.setMapOpen(false)}
          labels={US ? MAP_EN : MAP_RU}
        />
      )}
    </main>
  );
}
