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
  COUNTRY_RU,
  PICKUP_RU,
  PickupSheet,
} from "@/components/checkout";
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
const payIcon = (src: string) => (/^https?:\/\//.test(src) ? src : `https://coralclub.ru${src.startsWith("/") ? "" : "/"}${src}`);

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
      {["Доставка", "Контакты", "Способ доставки", "Способ оплаты"].map((t, i) => (
        <section key={t} className={styles.section}>
          <h2 className={styles.h2}>{t}</h2>
          <Loader lines={i === 0 ? 3 : 2}>{i === 0 ? "Готовим заказ…" : ""}</Loader>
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
  const payLabel = CASHLIKE.test(payName) ? "Оформить заказ" : "Перейти к оплате";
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
            <dt>Клубная скидка</dt>
            <dd>−{money(c.memberSaving)}</dd>
          </div>
        )}
        <div>
          <dt>Продукты</dt>
          <dd>{money(c.goodsSum)}</dd>
        </div>
        {pr.promo && c.promoOff > 0 && (
          <div className={styles.rowGood}>
            <dt>Промокод {pr.promo}</dt>
            <dd>−{money(c.promoOff)}</dd>
          </div>
        )}
        <div>
          <dt>Доставка</dt>
          <dd>{c.deliveryPrice === null ? "Считается дальше" : c.deliveryPrice > 0 ? money(c.deliveryPrice) : "Бесплатно"}</dd>
        </div>
        <div className={styles.rowTotal}>
          <dt>Итого</dt>
          <dd>{c.shownTotal !== null ? money(c.shownTotal) : "—"}</dd>
        </div>
      </dl>
      {c.totalSaving > 0 && <p className={styles.saved}>Вы экономите {money(c.totalSaving)}</p>}
    </div>
  );
  const barTotal = c.shownTotal ?? c.goodsSum;

  if (c.order) {
    // переход к банку: только загрузка — заказ «оформлен», когда оплачен (страница заказа после банка), а не сейчас
    if (c.sending) {
      return (
        <main className={styles.page}>
          <div className={styles.empty} role="status" aria-live="polite">
            <h1 className={styles.title}>Переходим к оплате</h1>
            <Loader lines={3}>Открываем страницу оплаты, не закрывайте вкладку</Loader>
          </div>
        </main>
      );
    }
    return (
      <main className={styles.page}>
        <div className={styles.empty}>
          {c.order.failed ? (
            <>
              <h1 className={styles.title}>Не удалось открыть оплату</h1>
              <p className={styles.host}>Заказ № {c.order.id} создан и ждёт оплаты ({c.order.failed}). Попробуйте перейти к оплате ещё раз.</p>
              <button type="button" className={styles.pay} onClick={() => void c.retryPayment()}>
                Перейти к оплате
              </button>
            </>
          ) : (
            <>
              {/* оплата при получении: заказ оформлен сразу */}
              <h1 className={styles.title}>Заказ № {c.order.id} оформлен</h1>
              <p className={styles.host}>Оплата при получении.</p>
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
            ← Корзина
          </Link>
          <CountryMenu countries={c.countries} value={c.country} onChange={c.changeCountry} labels={COUNTRY_RU} />
        </div>
      )}
      {lines.length === 0 ? (
        <div className={styles.empty}>
          <h1 className={styles.title}>Оформление заказа</h1>
          <p className={styles.host}>В корзине пусто.</p>
          <Link href={`${base}/cart/`} className={own.link}>
            Вернуться в корзину
          </Link>
        </div>
      ) : (
        <div className={styles.layout}>
          <details className={styles.sumMobile}>
            <summary className={styles.sumHead}>
              <span>
                Состав заказа <Chevron />
              </span>
              <span className={styles.sumHeadPrice}>
                <strong>{money(barTotal)}</strong>
              </span>
            </summary>
            <div className={styles.sumBodyMobile}>{summary}</div>
          </details>

          <div className={styles.main}>
            <h1 className={extra.visuallyHidden}>Оформление заказа</h1>

            {vpn && (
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
                labels={{ courier: "Доставка", pickup: "Самовывоз" }}
                label="Как получить заказ"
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
                Курьером в {form.city || "этот город"} магазин сейчас не доставляет — только самовывоз из пункта выдачи.
              </p>
            )}

            <section className={styles.section}>
              <div className={own.headRow}>
                <h2 className={styles.h2}>Доставка</h2>
                {!d.pickup && addressAsText && (
                  <button type="button" className={own.ghost} onClick={() => setEditAddress(true)}>
                    <EditIcon />
                    Изменить
                  </button>
                )}
              </div>
              {d.pickup && d.pickupItems.length === 0 && place ? (
                <p className={styles.hint}>
                  {d.deliveryFor === d.deliveryKey ? `Пунктов выдачи в стране «${c.countryName}» пока нет. Выберите доставку.` : "Ищем пункты выдачи…"}
                </p>
              ) : !d.pickup && c.addressLoading ? (
                <Loader lines={1}>Загружаем адрес…</Loader>
              ) : !d.pickup && addressAsText && c.savedAddress ? (
                <div className={own.contacts}>
                  <p>{c.savedAddress.text}</p>
                  <p>{c.savedAddress.place}</p>
                </div>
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
                      <p className={styles.hint}>Введите город, чтобы найти пункты выдачи рядом.</p>
                    ) : d.pointsLoading ? (
                      <Loader>Ищем пункты выдачи…</Loader>
                    ) : d.points.length === 0 ? (
                      <p className={styles.hint}>Пунктов выдачи рядом с «{form.city}» нет. Попробуйте соседний город или выберите доставку по адресу.</p>
                    ) : (
                      <>
                        <PickupPointButton
                          error={attempted && !d.point}
                          onClick={() => d.setSheetOpen(true)}
                          title={d.point ? (d.pickupItems.find((i) => i.ID === d.point?.TYPE)?.NAME ?? d.point.NAME) : undefined}
                          address={d.point ? [d.point.ADDRESS, d.point.CITY].filter(Boolean).join(", ") : undefined}
                          emptyTitle="Выбрать пункт выдачи"
                          action={d.point ? "Изменить" : `${d.points.length} рядом`}
                        />
                        {attempted && !d.point && (
                          <p className={`${styles.floatHint} ${styles.floatHintError}`} role="alert">
                            Выберите пункт выдачи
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
                    <h2 className={styles.h2}>Получатель</h2>
                    <button type="button" className={own.ghost} onClick={() => form.setForOther(false)} data-analytics-id="checkout_for_other_cancel">
                      Заказать себе
                    </button>
                  </div>
                  <p className={styles.hint}>
                    {d.pickup ? "Заказ заберёт получатель — укажите пункт выдачи рядом с ним." : "Укажите адрес получателя выше."} Курьер или пункт выдачи свяжутся с получателем, а подтверждение заказа придёт вам.
                  </p>
                  <FloatInput
                    {...field("otherName")}
                    label="Имя и фамилия получателя"
                    placeholder="Анна Иванова"
                    value={form.otherName}
                    onChange={form.setOtherName}
                    error={otherNameGap}
                    hint={otherNameGap ? "Добавьте фамилию" : undefined}
                    autoComplete="off"
                  />
                  <FloatInput {...field("otherPhone")} label="Телефон получателя" placeholder="+7 900 000-00-00" value={form.otherPhone} onChange={form.setOtherPhone} inputMode="tel" autoComplete="off" />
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
                  Заказать другому
                </Button>
              ))}

            <section className={styles.section}>
              <div className={own.headRow}>
                <h2 className={styles.h2}>Контакты</h2>
                {contactsAsText && (
                  <button type="button" className={own.ghost} onClick={() => setEditContacts(true)}>
                    <EditIcon />
                    Изменить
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
                hint={nonLatinEmail ? "Только латинские буквы (похожая буква из другого алфавита не подойдёт)" : undefined}
                label="Почта"
                placeholder="name@example.com"
                value={form.email}
                onChange={form.setEmail}
                inputMode="email"
                autoComplete="email"
              />
              <FloatInput
                {...field("first")}
                label="Имя и фамилия"
                placeholder="Иван Петров"
                value={form.fullName}
                onChange={form.setFullName}
                error={nameGap}
                hint={nameGap ? "Добавьте фамилию" : undefined}
                autoComplete="name"
              />
              <FloatInput {...field("phone")} label="Телефон" placeholder="+7 900 000-00-00" value={form.phone} onChange={form.setPhone} inputMode="tel" autoComplete="tel" />
              </>
              )}
            </section>

            {/* при самовывозе служба — по пункту, выбранному на карте: отдельного выбора нет */}
            {!d.pickup && (
            <section className={styles.section} data-field="delivery">
              <h2 className={styles.h2}>Способ доставки</h2>
              {!place ? (
                <p className={styles.hint}>Укажите адрес, чтобы увидеть способы доставки.</p>
              ) : d.deliveryLoading ? (
                <Loader>Загружаем способы доставки…</Loader>
              ) : d.items.length > 0 ? (
                d.items.length === 1 ? (
                  <OptionInfo
                    title={d.items[0].NAME}
                    detail={d.items[0].TRANSIT || undefined}
                    asideNote={d.items[0].FREE_DELIVERY && d.items[0].PRICE ? `бесплатно от ${money(d.items[0].FREE_DELIVERY)}` : undefined}
                    aside={d.items[0].PRICE ? money(d.items[0].PRICE) : "Бесплатно"}
                    good={!d.items[0].PRICE}
                  />
                ) : (
                  <OptionCards label="Способ доставки" compact>
                    {d.items.map((it) => (
                      <OptionCard
                        key={it.ID}
                        name="delivery"
                        checked={d.deliveryId === it.ID}
                        onChange={() => d.setDeliveryChoice(it.ID)}
                        title={it.NAME}
                        lines={it.TRANSIT ? <span>{transitText(it.TRANSIT)}</span> : null}
                        price={it.PRICE ? money(it.PRICE) : "Бесплатно"}
                        priceNote={it.FREE_DELIVERY && it.PRICE ? `бесплатно от ${money(it.FREE_DELIVERY)}` : undefined}
                        priceGood={!it.PRICE}
                      />
                    ))}
                  </OptionCards>
                )
              ) : (
                <p className={styles.hint}>{d.deliveryErr || "Для этого адреса нет способов доставки."}</p>
              )}
              {d.slotDay && d.slotHours && (
                <CourierSlots days={d.slotDays} day={d.slotDay} hours={d.slotHours} onDay={d.setSlotDate} onHours={d.setSlotTime} title="Дата и время доставки" dayLabel="День доставки" hoursLabel="Часы доставки" />
              )}
            </section>
            )}

            <section className={styles.section} id="payment-method" data-field="payment">
              <h2 className={styles.h2}>Оплата</h2>
              {!place ? (
                <p className={styles.hint}>Способы оплаты появятся после выбора адреса.</p>
              ) : p.paymentsLoading ? (
                <Loader>Загружаем способы оплаты…</Loader>
              ) : p.payments.length === 1 ? (
                <OptionInfo title={p.payments[0].NAME} />
              ) : (
                // способы оплаты: на телефоне — карточки каруселью вбок (как доставка), на вебе — друг под другом в одном
                // блоке: логотип, название, радиокнопка справа
                <OptionCards label="Способ оплаты" layout={phone ? "row" : "group"} tiles>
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
                  Добавить промокод
                </button>
              ) : (
                <>
                  <div className={styles.discountRow}>
                    <input value={pr.promoDraft || pr.promo} onChange={(e) => pr.setPromoDraft(e.target.value)} placeholder="Промокод" aria-label="Промокод" autoCapitalize="characters" />
                    <button type="button" className={styles.apply} onClick={() => void pr.applyPromo()} disabled={!pr.promoDraft.trim() || !d.deliveryId}>
                      Применить
                    </button>
                  </div>
                  {pr.promoMsg && <p className={styles.fieldHint}>{pr.promoMsg}</p>}
                  {pr.promo && <p className={styles.fieldHint}>Промокод {pr.promo} применён.</p>}
                </>
              )}
            </div>

            {b.walletHave > 0 && (
              <div className={styles.discount}>
                {!b.bonusOpen && !b.bonus ? (
                  <button type="button" className={styles.discountToggle} onClick={() => b.setBonusOpen(true)}>
                    Списать бонусы (доступно {money(b.walletHave)})
                  </button>
                ) : (
                  <>
                    <div className={styles.discountRow}>
                      <input
                        value={b.bonusDraft}
                        onChange={(e) => b.setBonusDraft(e.target.value)}
                        inputMode="numeric"
                        placeholder={`До ${b.walletLimit}`}
                        aria-label="Сколько бонусов списать"
                      />
                      <button type="button" className={styles.apply} onClick={() => b.setBonusTo(Number(b.bonusDraft.replace(/\D/g, "")) || 0)}>
                        Списать
                      </button>
                    </div>
                    <p className={styles.fieldHint}>
                      {b.bonus ? `Списывается ${money(b.bonus)}. ` : ""}Можно списать до {money(b.walletLimit)} из {money(b.walletHave)}.{" "}
                      <button type="button" className={styles.addLine} onClick={() => b.setBonusTo(b.walletLimit)}>
                        Максимум
                      </button>
                      {b.bonus > 0 && (
                        <>
                          {" "}
                          <button type="button" className={styles.addLine} onClick={() => b.setBonusTo(0)}>
                            Не списывать
                          </button>
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>
            )}

            <section className={styles.totalCard}>
              <h2 className={styles.h2}>Итого</h2>
              {c.totalsLoading && <Loader>Считаем…</Loader>}
              <div className={c.totalsLoading ? styles.dim : undefined}>
                <dl className={styles.rows}>
                  {c.memberSaving > 0 && (
                    <div className={styles.rowGood}>
                      <dt>Клубная скидка</dt>
                      <dd>−{money(c.memberSaving)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Продукты</dt>
                    <dd>{money(c.goodsSum)}</dd>
                  </div>
                  <div>
                    <dt>Доставка</dt>
                    <dd>{c.deliveryPrice === null ? "—" : c.deliveryPrice > 0 ? money(c.deliveryPrice) : "Бесплатно"}</dd>
                  </div>
                  <div className={styles.rowTotal}>
                    <dt>Итого</dt>
                    <dd>{c.shownTotal !== null ? money(c.shownTotal) : "—"}</dd>
                  </div>
                </dl>
              </div>
              {taxNote && <p className={styles.host}>Цены включают налоги. Доставка указана выше.</p>}
              {c.totalSaving > 0 && <p className={styles.saved}>Общая экономия {money(c.totalSaving)}</p>}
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
                <span>{c.sending ? "Оформляем заказ…" : payLabel}</span>
                <b className={own.payTotal}>{money(barTotal)}</b>
              </button>
            </div>
            {consentByButton && (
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

          <aside className={styles.sumDesktop} aria-label="Состав заказа">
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
          labels={PICKUP_RU}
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
          labels={MAP_RU}
        />
      )}
    </main>
  );
}
