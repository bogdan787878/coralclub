"use client";

/**
 * The member area's checkout, without any markup: the same steps as the friend
 * project's checkout (basket in the shop → delivery → payment → totals → order),
 * but on the member's own shop session (through the checkout gateway), with the
 * cabinet basket as the cart and online payment only. The screen
 * (components/lk/LkCheckout) only draws what this returns.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { PickPoint } from "@/components/checkout";
import { refreshCart, useCart, type CartLine } from "@/lib/cart";
import { addressSearchEnabled, splitStreet, streetLine, type ResolvedAddress } from "@/lib/addressSearch";
import { deliverySlots, isMoscow, slotRegion, type DeliveryTimes } from "@/lib/deliverySlots";
import { api, GatewayError, resetShopSession, shopFetch } from "@/lib/shopApi";
import { forgetGatewaySession } from "@/lib/gateway";
import {
  CASHLIKE,
  num,
  onlineOnly,
  type DeliveryGroup,
  type PayMethod,
  type Totals,
} from "@/lib/checkout/types";
import { cc4 } from "./session";
import { rub } from "./catalog";
import { announceCartChanged } from "./memberCart";
import { openBank } from "./pay";
import { rememberLkCountries, setLkCountry, useLkCountries, useLkCountry } from "./country";
import { L, US } from "@/lib/ru/market";

const SHAKE_MS = 600;

type Ready = "idle" | "ok" | "error";

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s-])(\S)/g, (_, a: string, b: string) => a + b.toUpperCase());

const CITY_REGIONS = /^(москва|санкт-петербург|севастополь)$/i;

/**
 * Последний профиль доставки участника в магазине: `PROFILE_LAST` из /init (массив, первый — последний заказ; так его
 * читает чек-аут coralclub.ru). Поля адреса — ADDRESS_INFO_FIELDS, последний выбор доставки и оплаты — LAST_CHOICES.
 */
type LastProfile = {
  PROFILE_ID?: string | number;
  ADDRESS_INFO_FIELDS?: Record<string, unknown>;
  LAST_CHOICES?: { LAST_PAYMENT_TYPE?: { ID?: string }; LAST_DELIVERY_TYPE?: { ID?: string } };
};

/** Сохранённый адрес курьера: улица и дом — как в профиле магазина (не разбираем строку заново: «7к2», «12 стр. 1»). */
export type SavedAddress = {
  street: string;
  build: string;
  /** «улица дом» — значение поля адреса, пока его не меняли */
  line: string;
  /** для показа: «ул. Тверская, д. 7, корп. 2, кв. 5» и «125009 Москва» */
  text: string;
  place: string;
  /** корпус, подъезд, этаж, домофон — как были в профиле */
  extra: Record<string, string>;
  /** есть всё для доставки (и индекс) — показываем текстом; нет — подставляем в поля, человек дописывает */
  complete: boolean;
};

const normCity = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/^(г\.?|город)\s+/, "").trim();
const profileField = (f: Record<string, unknown>, k: string) => {
  const v = String(f[k] ?? "").replace(/<\/?[^>]+(>|$)/g, "").trim();
  return v === "0" || v === "null" ? "" : v;
};
const EXTRA_FIELDS: [string, string][] = [
  ["CORPUS", "корп."],
  ["ENTRANCE", "подъезд"],
  ["FLOOR", "этаж"],
  ["INTERCOM", "домофон"],
];

/** Адрес курьера из профиля (улица, дом, город); без них — null: поиск адреса. */
export function savedAddressOf(f: Record<string, unknown>): (SavedAddress & { apartment: string; zip: string; city: string; area: string }) | null {
  const street = profileField(f, "STREET");
  const build = profileField(f, "BUILD");
  const zip = profileField(f, "POSTINDEX");
  const city = profileField(f, "CITY");
  if (!street || !build || !city) return null;
  const complete = zip.replace(/\D/g, "").length >= 5;
  const apartment = profileField(f, "APARTMENT");
  const extra = Object.fromEntries(EXTRA_FIELDS.map(([k]) => [k, profileField(f, k)]).filter(([, v]) => v));
  const text = [
    street,
    /^\d/.test(build) && !US ? `д. ${build}` : build,
    ...EXTRA_FIELDS.filter(([k]) => extra[k]).map(([k, label]) => `${label} ${extra[k]}`),
    apartment ? L(`кв. ${apartment}`, `Apt ${apartment}`) : "",
  ]
    .filter(Boolean)
    .join(", ");
  return { street, build, line: `${street} ${build}`, text, place: [zip, city].filter(Boolean).join(" "), extra, complete, apartment, zip, city, area: profileField(f, "AREA") };
}

/** `base`: the service the checkout lives in ("/lk" — the cabinet, "/ru" — the Russian shop): its sign-in page. */
/** Строка корзины сайта магазина (страница /basket/): артикул, количество, название, для какого участника. */
type SiteLine = { code: string; qty: number; name: string; basketId: string; member: string };

/** Корзина сайта по его странице /basket/ — у API заказа (/sv-api/order) есть только общее количество. */
async function readSiteBasket(): Promise<SiteLine[]> {
  const html = await (await shopFetch("/basket/")).text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const seen = new Set<string>();
  const out: SiteLine[] = [];
  for (const el of doc.querySelectorAll<HTMLElement>(".basket-member__basic-item[data-code]")) {
    const code = el.dataset.code ?? "";
    const basketId = el.dataset.basket_id ?? "";
    if (!code || seen.has(basketId)) continue;
    seen.add(basketId);
    const input = el.querySelector<HTMLInputElement>("input.product-quantity");
    const qty = Number(input?.value ?? input?.getAttribute("value") ?? 1) || 1;
    const name = (el.querySelector(".basket-member__basic-item__name")?.textContent ?? "").replace(/\s+/g, " ").trim();
    out.push({ code, qty, name, basketId, member: el.dataset.member ?? "" });
  }
  return out;
}

/** Очистить корзину сайта (в сессии этого участника) — тем же запросом, что кнопка «удалить» на сайте. */
async function clearSiteBasket(items: SiteLine[]): Promise<boolean> {
  if (!items.length) return true;
  const body = new URLSearchParams();
  items.forEach((it, i) => {
    body.append(`basket_products[${i}][basket_id]`, it.basketId);
    body.append(`basket_products[${i}][member_id]`, it.member);
    body.append(`basket_products[${i}][vendor_code]`, it.code);
  });
  body.append("basket_count", String(items.length));
  body.append("basket_member_count", String(new Set(items.map((i) => i.member)).size || 1));
  try {
    const r = await shopFetch("/ajax/deleteBasketItems.php", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body,
    });
    return r.ok;
  } catch {
    return false; // шлюз ещё не разрешает (старая версия) — останется понятное предупреждение
  }
}

/** Чем корзина сайта отличается от списка покупателя: «лишнее» и «не хватает» по артикулам. */
function basketDiff(site: SiteLine[], want: Map<string, number>, names: Map<string, string>): string {
  const have = new Map<string, number>();
  const label = new Map<string, string>();
  for (const l of site) {
    have.set(l.code, (have.get(l.code) ?? 0) + l.qty);
    if (l.name) label.set(l.code, l.name);
  }
  const extra: string[] = [];
  const missing: string[] = [];
  for (const [code, q] of have) {
    const w = want.get(code) ?? 0;
    if (q > w) extra.push(`${label.get(code) || names.get(code) || code} ×${q - w}`);
  }
  for (const [code, w] of want) {
    const q = have.get(code) ?? 0;
    if (w > q) missing.push(`${names.get(code) || label.get(code) || code} ×${w - q}`);
  }
  return [extra.length ? `в корзине сайта лишнее: ${extra.join(", ")}` : "", missing.length ? `не хватает: ${missing.join(", ")}` : ""].filter(Boolean).join("; ");
}

/** Заказ, по которому покупатель ушёл на страницу банка (для возврата «назад»): номер, раздел, время. */
export const PENDING_ORDER_KEY = "coralclub.pendingOrder";
export type PendingOrder = { id: string; base: string; at: number };
function rememberPendingOrder(id: string, base: string): void {
  try {
    window.sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify({ id, base, at: Date.now() } satisfies PendingOrder));
  } catch {
    /* без хранилища — просто без возврата на страницу заказа */
  }
}
/** Заказ, с которым ушли к банку в этой вкладке за последние 2 часа (и забыть его, если `take`). */
export function pendingOrder(base: string, take = false): PendingOrder | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_ORDER_KEY);
    const p = raw ? (JSON.parse(raw) as PendingOrder) : null;
    if (take) window.sessionStorage.removeItem(PENDING_ORDER_KEY);
    return p && p.base === base && Date.now() - p.at < 2 * 3600_000 ? p : null;
  } catch {
    return null;
  }
}

/**
 * Шаги оформления для аналитики (её подключает тот, кто показывает оформление: магазин России). Только действия
 * человека и результаты — автовыбор доставки и оплаты не сообщается.
 */
export type CheckoutStep =
  | { step: "view"; lines: CartLine[] }
  | { step: "load_error"; message: string }
  | { step: "delivery_mode"; mode: "courier" | "pickup" }
  | { step: "delivery"; id: string; name: string; type: string; pickup: boolean }
  | { step: "pickup_point"; code: string }
  | { step: "slot"; date: string; time: string }
  | { step: "payment"; id: string; name: string }
  | { step: "promo"; code: string; ok: boolean }
  | { step: "bonus"; value: number }
  | { step: "invalid"; fields: string[] }
  | { step: "order"; id: string; paymentName: string; deliveryName: string; deliveryType: string; lines: CartLine[]; total: number | null; goods: number; delivery: number | null; promo: string; bonus: number }
  | { step: "order_error"; message: string }
  | { step: "pay_error"; id: string; message: string };

/**
 * consentByButton — согласия даются нажатием кнопки оплаты (текстом под ней, как на сайте магазина России), без
 * галочек: оферта и обработка персональных данных приняты сразу.
 */
export function useMemberCheckout(base = "/lk", shopCity?: { city: string; area: string }, consentByButton = false, onStep?: (e: CheckoutStep) => void) {
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  });
  const emit = (e: CheckoutStep) => {
    try {
      stepRef.current?.(e);
    } catch {
      /* аналитика не мешает заказу */
    }
  };
  const cart = useCart();
  // a render can run on a stale snapshot: re-read the cart once on mount
  useEffect(() => refreshCart(), []);

  const lines = useMemo(() => cart.filter((l) => l.qty > 0), [cart]);
  const cartKey = lines.map((l) => `${l.coralId}:${l.qty}`).join(",");

  const country = useLkCountry();
  const countries = useLkCountries();
  const countryName = countries[country] ?? country;

  const [ready, setReady] = useState<Ready>("idle");
  const [error, setError] = useState("");
  const [warn, setWarn] = useState("");

  /* ---- the form ---- */
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  // «Заказать другому»: получатель — другой человек; доставка (профиль) — на его имя и телефон, контакты заказа и
  // почта — покупателя
  const [forOther, setForOther] = useState(false);
  const [otherName, setOtherName] = useState("");
  const [otherPhone, setOtherPhone] = useState("");
  const [address, setAddress] = useState(""); // street and house number
  const [apartment, setApartment] = useState("");
  const [zip, setZip] = useState("");
  const [cityDraft, setCityDraft] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [manual, setManual] = useState(false);
  const [picked, setPicked] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(consentByButton);
  const [agreeData, setAgreeData] = useState(consentByButton);
  // адрес из прошлого заказа (профиль магазина): пока его не меняли, улица и дом — ровно как в профиле
  const [saved, setSaved] = useState<SavedAddress | null>(null);
  const [initDone, setInitDone] = useState(false);
  const usingSaved = saved !== null && address === saved.line;
  const { street, build } = usingSaved ? saved : splitStreet(address);

  /* ---- delivery, pick-up, payment ---- */
  const [groups, setGroups] = useState<DeliveryGroup[]>([]);
  const [mode, setMode] = useState<"courier" | "pickup">("courier");
  const [deliveryChoice, setDeliveryChoice] = useState("");
  /** способ получения из последнего заказа (служба доставки, пункт выдачи) — применяется, когда магазин отдал
   *  способы доставки по городу (см. эффект ниже); покупатель сам переключил способ — не вмешиваемся */
  const lastWay = useRef<{ id: string; pickup: boolean; point: string } | null>(null);
  const modeTouched = useRef(false);
  const [lastWayAt, setLastWayAt] = useState(0); // профиль пришёл позже способов доставки — применить ещё раз
  const [points, setPoints] = useState<PickPoint[]>([]);
  const [pointsFor, setPointsFor] = useState("");
  const [pointCode, setPointCode] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [deliveryErr, setDeliveryErr] = useState("");
  const [payments, setPayments] = useState<PayMethod[]>([]);
  const [paymentChoice, setPaymentChoice] = useState("");
  const [lastPayment, setLastPayment] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [deliveryFor, setDeliveryFor] = useState("");
  const [paymentsFor, setPaymentsFor] = useState("");
  const [totalsFor, setTotalsFor] = useState("");
  const [slotCfg, setSlotCfg] = useState<{ moscow?: DeliveryTimes; spb?: DeliveryTimes }>({});
  const [slotDate, setSlotDate] = useState("");
  const [slotTime, setSlotTime] = useState("");

  /* ---- code and bonuses ---- */
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoDraft, setPromoDraft] = useState("");
  const [promo, setPromo] = useState("");
  const [promoMsg, setPromoMsg] = useState("");
  const [bonusOpen, setBonusOpen] = useState(false);
  const [bonusDraft, setBonusDraft] = useState("");
  const [bonus, setBonus] = useState(0);

  /* ---- sending ---- */
  const [attempted, setAttempted] = useState(false);
  const [shaking, setShaking] = useState("");
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sending, setSending] = useState(false);
  const [memberId, setMemberId] = useState<number | null>(null);
  /** заказ создан: `cash` — оплата при получении (банка нет), `failed` — страницу банка открыть не удалось */
  const [order, setOrder] = useState<{ id: string; paymentName: string; failed: string; cash: boolean } | null>(null);

  // город магазина (магазин России: город из шапки, от него склад) — он и город доставки и пунктов выдачи
  const shopCityKey = shopCity ? `${shopCity.city}|${shopCity.area}` : "";
  useEffect(() => {
    if (!shopCity) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- город магазина приходит снаружи (выбор в шапке)
    setCityDraft(shopCity.city);
    setCity(shopCity.city);
    setRegion(shopCity.area);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopCityKey]);

  // the city is read after the member stops typing
  useEffect(() => {
    const t = setTimeout(() => setCity(cityDraft.trim()), 450);
    return () => clearTimeout(t);
  }, [cityDraft]);

  // the member's own data fills the form: name, phone, e-mail, city
  useEffect(() => {
    let alive = true;
    cc4<{
      data?: { id?: number; name?: string; surname?: string; patronymic?: string; phone?: string; email?: string; address?: { city?: string } };
    }>("/account").then((r) => {
      const d = r.json?.data;
      if (!alive || !d) return;
      if (typeof d.id === "number") setMemberId(d.id);
      const name = [d.surname, d.name, d.patronymic].filter(Boolean).join(" ");
      if (name) setFullName((v) => v || titleCase(name));
      if (d.phone) setPhone((v) => v || d.phone!);
      if (d.email) setEmail((v) => v || d.email!);
      if (d.address?.city && !shopCity) {
        setCityDraft((v) => v || d.address!.city!);
        setCity((v) => v || d.address!.city!);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // 1 ─ the basket in the shop: for a member it is the cabinet basket; when the shop's copy is empty, fill it
  useEffect(() => {
    if (!cartKey) return;
    let cancelled = false;
    const read = () => api<{ result?: { QUANTITY?: number | string }; error?: string }>("/order");
    const run = async (attempt: number): Promise<void> => {
      try {
        let o = await read();
        if (cancelled) return;
        if (!Number(o.result?.QUANTITY ?? 0)) {
          const pairs = cartKey
            .split(",")
            .map((p) => p.split(":"))
            .map(([id, q]) => `${encodeURIComponent(id)}=${q}`)
            .join("&");
          await shopFetch(`/shop/shop_basket.php?${pairs}`);
          o = await read();
          if (cancelled) return;
        }
        const got = Number(o.result?.QUANTITY ?? 0);
        if (!got) {
          setReady("error");
          setError(o.error || L("Магазин не принял корзину.", "The shop didn’t accept the cart."));
          return;
        }
        const wantMap = new Map(cartKey.split(",").map((p) => [p.split(":")[0], Number(p.split(":")[1] ?? 0)] as [string, number]));
        const want = [...wantMap.values()].reduce((n, q) => n + q, 0);
        let have = got;
        if (have !== want) {
          // в корзине сайта осталось своё (прошлый визит, товары на других участников) — собираем её заново по
          // списку покупателя: очистить и положить ровно то, что в корзине магазина
          const site = await readSiteBasket().catch(() => [] as SiteLine[]);
          if (cancelled) return;
          if (await clearSiteBasket(site)) {
            const pairs = [...wantMap].map(([id, q]) => `${encodeURIComponent(id)}=${q}`).join("&");
            await shopFetch(`/shop/shop_basket.php?${pairs}`);
            o = await read();
            if (cancelled) return;
            have = Number(o.result?.QUANTITY ?? 0);
          }
          if (have !== want) {
            const now = await readSiteBasket().catch(() => site);
            if (cancelled) return;
            const names = new Map(cartKey ? lines.map((l) => [l.coralId, l.name] as [string, string]) : []);
            const diff = basketDiff(now, wantMap, names);
            setWarn(L(`Корзина на сайте магазина не совпадает с вашей (${have} шт. против ${want})${diff ? `: ${diff}` : ""}. Проверьте состав перед оформлением.`, `The shop’s cart doesn’t match yours (${have} vs ${want} items). Check the order before you continue.`));
          } else setWarn("");
        } else setWarn("");
        setReady("ok");
      } catch (e) {
        if (cancelled) return;
        // вход истёк (токен кабинета не принят): на вход и обратно сюда
        if (e instanceof GatewayError && e.status === 401) {
          window.location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${base}/login/?next=${encodeURIComponent(`${base}/checkout/`)}`);
          return;
        }
        // первый сбой (запрос не дождался ответа, сессия сайта протухла за ночь) — ещё раз с новой сессией
        if (attempt === 0) {
          forgetGatewaySession();
          resetShopSession(); // на домене магазина — своя сессия сайта в браузере
          return run(1);
        }
        setReady("error");
        const timedOut = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
        const why = timedOut ? L("магазин не ответил", "the shop didn’t answer") : e instanceof GatewayError ? e.message : e instanceof TypeError ? L("нет связи со шлюзом", "no connection to the gateway") : (e as Error)?.message || L("неизвестная ошибка", "unknown error");
        setError(L(`Не удалось связаться с магазином (${why}). Обновите страницу и попробуйте снова.`, `Couldn’t reach the shop (${why}). Refresh the page and try again.`));
      }
    };
    void run(0);
    return () => {
      cancelled = true;
    };
    // lines — тот же состав, что cartKey (из них и собран): перезапуск по cartKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, base]);

  /**
   * Участник уже заказывал: адрес и способ получения из прошлого заказа (как на сайте магазина) — показываем
   * заполненными. Только если это тот же город (город магазина в шапке — склад и доставка) и та же страна, и если
   * человек ещё ничего не ввёл сам.
   */
  // ответ /init приходит позже: что человек успел ввести — по последнему рендеру, а не по замыканию эффекта
  const now = useRef({ address, picked, manual, city });
  useEffect(() => {
    now.current = { address, picked, manual, city };
  });
  function applyLastProfile(last: LastProfile | undefined) {
    const f = last?.ADDRESS_INFO_FIELDS;
    if (!f) return;
    const { address, picked, manual, city } = now.current;
    const from = profileField(f, "COUNTRY_CODE") || profileField(f, "COUNTRY");
    if (/^[A-Z]{2}$/.test(from) && from !== country) return;
    const profileCity = profileField(f, "CITY");
    const here = shopCity?.city || city;
    if (here && profileCity && normCity(here) !== normCity(profileCity)) return;
    // контакты — если в аккаунте их нет
    const fio = profileField(f, "FIO");
    if (fio) setFullName((v) => v || titleCase(fio));
    const ph = profileField(f, "PHONE");
    if (ph) setPhone((v) => v || ph);
    const em = profileField(f, "EMAIL");
    if (em) setEmail((v) => v || em);

    const type = profileField(f, "DELIVERY_TYPE");
    const pointCodeLast = profileField(f, "PICK_POINT_CODE");
    lastWay.current = { id: String(last?.LAST_CHOICES?.LAST_DELIVERY_TYPE?.ID ?? ""), pickup: /PICK|PVZ/i.test(type), point: pointCodeLast };
    setLastWayAt(Date.now());
    if (type === "PICK_POINT" && pointCodeLast) {
      setMode("pickup");
      setPointCode((v) => v || pointCodeLast);
      return;
    }
    const a = savedAddressOf(f);
    if (!a || address || picked || manual) return;
    setSaved(a);
    setAddress(a.line);
    setApartment(a.apartment);
    setZip(a.zip);
    if (!shopCity) {
      setCityDraft(a.city);
      setCity(a.city);
    }
    if (a.area) setRegion((v) => v || a.area);
    if (a.complete) {
      setSearchText(`${a.line}, ${a.place}`);
      setPicked(true);
    } else setManual(true); // нет индекса — поля адреса открыты, остальное уже заполнено
    const lastDelivery = last?.LAST_CHOICES?.LAST_DELIVERY_TYPE?.ID;
    if (lastDelivery) setDeliveryChoice((v) => v || lastDelivery);
  }

  // the shop's own data: countries, courier schedules, how the member paid last time, a city to start from. Не ждёт
  // корзину: /init от неё не зависит — идёт параллельно с синхронизацией корзины (на телефоне минус один круг
  // «телефон → шлюз → сайт» перед показом адреса и способа доставки)
  useEffect(() => {
    if (!cartKey) return;
    let alive = true;
    api<{
      result?: {
        COUNTRIES_FILTERED?: Record<string, string>;
        CHECKOUT_OPTIONS?: { countries?: Record<string, string>; moscowDeliveryTimes?: DeliveryTimes; spbDeliveryTimes?: DeliveryTimes };
        PROFILE_LAST?: LastProfile[] | LastProfile;
      };
    }>("/init")
      .then((d) => {
        if (!alive) return;
        setSlotCfg({ moscow: d.result?.CHECKOUT_OPTIONS?.moscowDeliveryTimes, spb: d.result?.CHECKOUT_OPTIONS?.spbDeliveryTimes });
        const list = Object.entries(d.result?.COUNTRIES_FILTERED ?? d.result?.CHECKOUT_OPTIONS?.countries ?? {}).filter(([c]) => /^[A-Z]{2}$/.test(c));
        if (list.length) rememberLkCountries(Object.fromEntries(list));
        const raw = d.result?.PROFILE_LAST;
        const last = Array.isArray(raw) ? raw[0] : raw;
        setLastPayment(last?.LAST_CHOICES?.LAST_PAYMENT_TYPE?.ID ?? "");
        applyLastProfile(last);
      })
      .catch(() => undefined)
      .finally(() => alive && setInitDone(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as soon as there is a basket (a session); the form is read through `now`
  }, [Boolean(cartKey)]);

  /* ---- what the choices give (pure derivations) ---- */
  const place = city ? `${country}|${city}|${region}` : "";
  const deliveryKey = `${cartKey}|${place}`;
  const expressOff = country === "RU" && isMoscow(city) && !!slotCfg.moscow && deliverySlots(slotCfg.moscow, { express: true, mkad: true }).length === 0;
  const courierItems = groups
    .filter((g) => g.ID !== "PICK_POINT")
    .flatMap((g) => g.ITEMS)
    .filter((i) => !(expressOff && i.ID === "I_COURIER_1DAY"))
    .sort((a, b) => (a.PRICE ?? 0) - (b.PRICE ?? 0));
  const pickupItems = groups.filter((g) => g.ID === "PICK_POINT").flatMap((g) => g.ITEMS);
  const pickupNone = deliveryFor === deliveryKey && pickupItems.length === 0;
  // магазин не возит курьером сюда (или не с онлайн-оплатой): только самовывоз — «Доставка» неактивна
  const courierNone = deliveryFor === deliveryKey && courierItems.length === 0 && pickupItems.length > 0;
  const pickup = !pickupNone && (mode === "pickup" || (courierItems.length === 0 && pickupItems.length > 0));
  const items = pickup ? pickupItems : courierItems;
  const chosenPoint = pickup ? points.find((p) => p.CODE === pointCode) : undefined;
  const deliveryId = pickup
    ? pickupItems.some((i) => i.ID === chosenPoint?.TYPE)
      ? (chosenPoint?.TYPE ?? "")
      : (pickupItems[0]?.ID ?? "")
    : courierItems.some((i) => i.ID === deliveryChoice)
      ? deliveryChoice
      : (courierItems[0]?.ID ?? "");
  const activeItem = items.find((i) => i.ID === deliveryId);

  // способ получения из последнего заказа — когда способы доставки по городу пришли: служба доставки прошлого заказа
  // есть среди самовывоза (или в профиле — пункт выдачи) → самовывоз и тот же пункт; есть среди курьеров → курьер и
  // та же служба; иначе — курьер (если возят). Один раз и только пока покупатель сам не выбрал способ.
  const deliveryReady = deliveryFor === deliveryKey && (courierItems.length > 0 || pickupItems.length > 0);
  useEffect(() => {
    const w = lastWay.current;
    if (!w || modeTouched.current || !deliveryReady) return;
    lastWay.current = null;
    const inPickup = pickupItems.some((i) => i.ID === w.id);
    const inCourier = courierItems.some((i) => i.ID === w.id);
    if ((inPickup || (w.pickup && !inCourier)) && pickupItems.length) {
      setMode("pickup");
      if (w.point) setPointCode((v) => v || w.point);
    } else if (courierItems.length) {
      setMode("courier");
      if (inCourier) setDeliveryChoice(w.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- списки способов пересчитываются каждый рендер; важен момент «пришли»
  }, [deliveryReady, deliveryKey, lastWayAt]);
  const point = chosenPoint;
  const pickPointParam = point ? point.CODE : false;
  const slotArea = country === "RU" && !pickup ? slotRegion(city, deliveryId) : null;
  const slotDays = slotArea ? deliverySlots(slotArea === "moscow" ? slotCfg.moscow : slotCfg.spb, { express: deliveryId === "I_COURIER_1DAY", mkad: true, lang: "ru" }) : [];
  const slotDay = slotDays.find((d) => d.date === slotDate) ?? slotDays[0];
  const slotHours = slotDay?.times.includes(slotTime) ? slotTime : slotDay?.times[0];
  const paymentId = payments.some((p) => p.ID === paymentChoice)
    ? paymentChoice
    : (payments.find((p) => p.ID === lastPayment)?.ID ?? payments[0]?.ID ?? "");
  const paymentsKey = `${deliveryKey}|${deliveryId}`;
  const totalsKey = `${paymentsKey}|${paymentId}|${promo}|${bonus}|${pickup ? pointCode : ""}`;

  // регион, как его пишет справочник магазина («Республика Татарстан»): без него доставка в РФ не считается
  // («Ошибка получения доступных методов доставки»); город вместо региона годится только для городов-регионов
  const area = region || (country !== "RU" || CITY_REGIONS.test(city) ? city : "");
  // США: штат обязателен (доставка считается по нему); Россия — регион, если город его не называет
  const needsRegion = (country === "RU" && Boolean(city) && !area) || (country === "US" && Boolean(city) && !region);

  const fio = fullName.trim();
  const recipientName = forOther ? otherName.trim() : fio;
  const recipientPhone = (forOther ? otherPhone : phone).replace(/[^0-9+]/g, "");
  const profile = pickup
    ? {
        COUNTRY: country,
        COUNTRY_NAME: countryName,
        CITY: city,
        AREA: area,
        STREET: point?.ADDRESS ?? "",
        DELIVERY_TYPE: activeItem?.TYPE ?? "PICK_POINT",
        PICK_POINT_SERVICE: point?.TYPE ?? "",
        PICK_POINT_CODE: point?.CODE ?? "",
        EMAIL: email.trim(),
        FIO: recipientName,
        PHONE: recipientPhone,
      }
    : {
        COUNTRY: country,
        COUNTRY_NAME: countryName,
        CITY: city,
        AREA: area,
        ...(usingSaved ? saved.extra : {}),
        STREET: street,
        BUILD: build,
        APARTMENT: apartment.trim(),
        POSTINDEX: zip.trim(),
        DELIVERY_TYPE: activeItem?.TYPE ?? "COURIER",
        EMAIL: email.trim(),
        FIO: recipientName,
        PHONE: recipientPhone,
      };
  const profileKey = JSON.stringify(profile);

  /* ---- 2 ─ delivery ---- */
  useEffect(() => {
    if (ready !== "ok" || !place) return;
    if (needsRegion) {
      const t = setTimeout(() => {
        setGroups([]);
        setDeliveryFor(deliveryKey);
        setDeliveryErr(L("Укажите регион, например «Республика Татарстан» или «Московская область».", "Choose your state."));
      }, 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    api<{ result?: DeliveryGroup[]; error?: string }>("/delivery", { COUNTRY: country, CITY: city, AREA: area }).then((d) => {
      if (cancelled) return;
      // все службы, что дал магазин, — и те, где оплата только наличными курьеру (как на сайте магазина)
      const list = (Array.isArray(d.result) ? d.result : [])
        .map((g) => ({ ...g, ITEMS: Array.isArray(g.ITEMS) ? g.ITEMS : [] }))
        .filter((g) => g.ITEMS.length);
      setGroups(list);
      setDeliveryFor(deliveryKey);
      setDeliveryErr(list.length ? "" : d.error || L("Для этого адреса нет способов доставки.", "No shipping options for this address."));
      if (!list.length) {
        setPayments([]);
        setTotals(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [ready, place, country, city, region, area, needsRegion, deliveryKey]);

  /* ---- 3 ─ payments of the chosen delivery: all the shop offers, cash to the courier included ---- */
  useEffect(() => {
    if (ready !== "ok" || !deliveryId || !place) return;
    let cancelled = false;
    api<{ result?: PayMethod[] }>("/payments", { deliveryId, COUNTRY: country, CITY: city, AREA: area }).then((p) => {
      if (cancelled) return;
      // онлайн — первыми, наличные курьеру — после (раньше наличные убирались: «только онлайн»)
      const all = Array.isArray(p.result) ? p.result : [];
      const online = onlineOnly(all);
      // SberPay — вторым (сразу за первым способом магазина, обычно СБП)
      const sber = online.findIndex((m) => /sber|сбер/i.test(m.NAME));
      if (sber > 1) online.splice(1, 0, ...online.splice(sber, 1));
      setPayments([...online, ...all.filter((m) => CASHLIKE.test(m.NAME))]);
      setPaymentsFor(paymentsKey);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, deliveryId, place, country, city, region, area, paymentsKey]);

  /* ---- 3b ─ pick-up points of the city ---- */
  const pointsKey = `${region}|${city}`;
  useEffect(() => {
    if (ready !== "ok" || !pickup || !city) return;
    let cancelled = false;
    api<{ result?: PickPoint[] }>("/pickpoints", { COUNTRY: country, CITY: city, AREA: area }).then((d) => {
      if (cancelled) return;
      setPoints(Array.isArray(d.result) ? d.result : []);
      setPointsFor(pointsKey);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, pickup, country, region, area, city, pointsKey]);
  const pointsLoading = pickup && !!city && pointsFor !== pointsKey;

  /* ---- 4 ─ totals, re-read on every change ---- */
  useEffect(() => {
    if (ready !== "ok" || !deliveryId || !paymentId || !place) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api<{ result?: Totals }>("/order", {
        bonusUseValue: bonus,
        promo,
        deliveryId,
        paymentId,
        pickPoint: pickPointParam,
        COUNTRY: country,
        CITY: city,
        AREA: area,
        PROFILE: JSON.parse(profileKey),
        dutyEnabled: true,
      }).then((r) => {
        if (cancelled) return;
        if (r.result) setTotals(r.result);
        setTotalsFor(totalsKey);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [ready, deliveryId, paymentId, place, country, city, region, area, promo, bonus, profileKey, pickPointParam, totalsKey]);

  /* ---- analytics: the page with the cart, a cart the shop did not take ---- */
  const viewed = useRef(false);
  useEffect(() => {
    if (ready === "ok" && lines.length && !viewed.current) {
      viewed.current = true;
      emit({ step: "view", lines });
    }
    if (ready === "error") emit({ step: "load_error", message: error });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per state change
  }, [ready]);

  /* ---- actions ---- */
  function applyAddress(a: ResolvedAddress) {
    const line = streetLine(country, a.street, a.houseNumber);
    setAddress(line);
    setApartment(a.unit);
    setCityDraft(a.city);
    setCity(a.city);
    setRegion(a.state);
    setZip(a.zip);
    if (a.street && a.houseNumber && a.zip && a.city) {
      setSearchText(`${line}, ${a.zip} ${a.city}`);
      setPicked(true);
    } else {
      setManual(true); // something is missing: let the member complete it
    }
  }

  /** Another country: the address was for the old one, the shop recounts delivery and payment. */
  function changeCountry(code: string) {
    if (!code || code === country) return;
    setLkCountry(code);
    setGroups([]);
    setPayments([]);
    setPaymentChoice("");
    setDeliveryChoice("");
    setTotals(null);
    setPoints([]);
    setPointsFor("");
    setPointCode("");
    setSheetOpen(false);
    setAddress("");
    setSearchText("");
    setPicked(false);
    setApartment("");
    setZip("");
    setCityDraft("");
    setCity("");
    setRegion("");
  }

  async function applyPromo() {
    const code = promoDraft.trim();
    if (!code || !deliveryId) return;
    setPromoMsg("");
    // the order calculation answers 500 for an unknown code, so ask first
    const r = await api<{ result?: { DISCOUNT?: number | string } | number }>("/promo", { promo: code, deliveryId, COUNTRY: country, CITY: city, AREA: area });
    const discount = typeof r.result === "object" && r.result ? num(r.result.DISCOUNT) : 0;
    emit({ step: "promo", code, ok: discount > 0 });
    if (discount > 0) {
      setPromo(code);
    } else {
      setPromo("");
      setPromoMsg(L("Этот промокод не подходит.", "This promo code doesn’t apply."));
    }
  }

  const walletHave = num(totals?.CW_VALUE);
  const walletLimit = Math.floor(num(totals?.CW_VALUE_LIMIT) || walletHave);
  function setBonusTo(v: number) {
    const next = Math.max(0, Math.min(walletLimit, Math.floor(v)));
    if (next !== bonus) emit({ step: "bonus", value: next });
    setBonus(next);
    setBonusDraft(next ? String(next) : "");
    if (!next) setBonusOpen(false);
  }

  const required: { key: string; bad: boolean }[] = [
    ...(pickup
      ? [
          { key: "city", bad: !city },
          { key: "region", bad: needsRegion },
          { key: "point", bad: !point },
        ]
      : [
          { key: "address", bad: manual || !addressSearchEnabled() ? street === "" || build === "" : !picked },
          { key: "zip", bad: zip.trim().length < 5 },
          { key: "city", bad: !city },
          { key: "region", bad: needsRegion },
        ]),
    { key: "first", bad: fio.split(/\s+/).filter(Boolean).length < 2 },
    { key: "phone", bad: phone.replace(/\D/g, "").length < 10 },
    { key: "email", bad: !/^\S+@\S+\.\S+$/.test(email.trim()) },
    ...(forOther
      ? [
          { key: "otherName", bad: otherName.trim().split(/\s+/).filter(Boolean).length < 2 },
          { key: "otherPhone", bad: otherPhone.replace(/\D/g, "").length < 10 },
        ]
      : []),
    { key: "terms", bad: !acceptTerms },
    { key: "data", bad: !agreeData },
  ];
  const canOrder = deliveryId !== "" && paymentId !== "";

  /** Scroll to a field, shake it and put the cursor in it. */
  function pointAt(key: string) {
    const el = document.querySelector<HTMLElement>(`[data-field="${key}"]`);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    setShaking("");
    el.removeAttribute("data-shake");
    if (shakeTimer.current) clearTimeout(shakeTimer.current);
    shakeTimer.current = setTimeout(() => {
      setShaking(key);
      // блок без своей тряски (способ доставки, оплаты) — подёргивается сам (globals.css [data-shake])
      el.setAttribute("data-shake", "");
      shakeTimer.current = setTimeout(() => {
        setShaking("");
        el.removeAttribute("data-shake");
      }, SHAKE_MS);
    }, 30);
    el.querySelector<HTMLElement>("input:not([type=checkbox]), select")?.focus({ preventScroll: true });
  }

  /**
   * After the order: online payment opens the gateway the shop picks for the country. The cabinet API gives the order's
   * payment link (the member's session sits in it); the gateway walks the shop's order page like the shop does (picks the
   * payment method via orderSelectPaysystem) and hands back the bank address. If no bank is found we stay on the done
   * screen with a retry: opening the shop in the browser would land on its sign-in page (no session there).
   */
  async function goToPayment(id: string, paymentName: string): Promise<string> {
    if (CASHLIKE.test(paymentName)) return "";
    try {
      return await findBank(id);
    } catch (e) {
      console.error(e);
      return L("не удалось найти страницу банка", "couldn’t find the payment page");
    }
  }
  async function findBank(id: string): Promise<string> {
    return openBank(id, { country, paymentId });
  }

  // the only place that creates a real order: runs on the member's click
  async function submit() {
    if (sending) return;
    // кнопка не блокируется: чего не хватает — туда и подёргиваем (способ доставки, оплата, поля формы)
    const gaps = [
      ...(deliveryId === "" ? [{ key: "delivery", bad: true }] : []),
      ...(paymentId === "" ? [{ key: "payment", bad: true }] : []),
      ...required.filter((f) => f.bad),
    ];
    if (gaps.length) {
      emit({ step: "invalid", fields: gaps.map((g) => g.key) });
      setAttempted(true);
      pointAt(gaps[0].key);
      return;
    }
    // итоги ещё считаются (сменили доставку, промокод) — заказ уйдёт по ним, нажмут ещё раз через мгновение
    if (ready !== "ok" || totalsLoading) return;
    setSending(true);
    setError("");
    try {
      const body = {
        deliveryId,
        paymentId,
        EMAIL: email.trim(),
        FIO: fio,
        PHONE: phone.replace(/[^0-9+]/g, ""),
        PROFILE: { ...profile, MANUAL: 1 },
        memberId,
        bonusUse: !(bonus > 0), // the shop's own checkout sends it this way round
        bonusUseValue: bonus,
        promo,
        additionalOrderInfo: {
          orderComment: [
            forOther ? L(`Заказ для другого человека. Получатель: ${recipientName}, ${recipientPhone}`, `Order for someone else. Recipient: ${recipientName}, ${recipientPhone}`) : "",
            slotDay && slotHours ? `${L("Доставка", "Delivery")}: ${slotDay.label}, ${slotHours}` : "",
          ]
            .filter(Boolean)
            .join(". "),
          needToContact: false,
          contactMethod: "",
          chosenMessenger: "",
          receiveEmails: false,
          acceptTerms,
          acceptTerms2: false,
          agreePersonalData: agreeData,
        },
        dutyEnabled: true,
        ...(slotDay && slotHours ? { DELIVERY_DATE: slotDay.date, DELIVERY_FROM: slotHours.split("-")[0], DELIVERY_TO: slotHours.split("-")[1] } : {}),
      };
      const r = await shopFetch(`/sv-api/order?language=${L("ru", "us")}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await r.json()) as { result?: string | number; error?: string };
      if (data.result) {
        const name = payments.find((x) => x.ID === paymentId)?.NAME ?? "";
        const id = String(data.result);
        announceCartChanged(); // корзина после заказа пуста: Layout перечитает её в общем меню
        const cash = CASHLIKE.test(name);
        setOrder({ id, paymentName: name, failed: "", cash });
        emit({
          step: "order",
          id,
          paymentName: name,
          deliveryName: activeItem?.NAME ?? "",
          deliveryType: pickup ? "pickup" : "courier",
          lines,
          total: shownTotal,
          goods: goodsSum,
          delivery: deliveryPrice,
          promo,
          bonus,
        });
        if (cash) {
          setSending(false);
          return;
        }
        // заказ ждёт оплаты: вернувшись со страницы банка (назад), покупатель попадёт на страницу заказа, а не в
        // пустое оформление
        rememberPendingOrder(id, base);
        const failed = await goToPayment(id, name);
        if (failed) {
          emit({ step: "pay_error", id, message: failed });
          setOrder({ id, paymentName: name, failed, cash });
          setSending(false);
        }
        // переход к банку начат: экран остаётся «Переходим к оплате…», пока браузер не уйдёт со страницы
        return;
      }
      setError(data.error || L("Магазин не принял заказ. Проверьте данные.", "The shop didn’t accept the order. Check your details."));
      emit({ step: "order_error", message: data.error || "order_rejected" });
    } catch (e) {
      console.error(e);
      setError(L("Не удалось отправить заказ. Попробуйте ещё раз.", "Couldn’t send the order. Please try again."));
      emit({ step: "order_error", message: "network" });
    }
    setSending(false);
  }

  /* ---- loaders and money ---- */
  const deliveryLoading = ready === "idle" || (ready === "ok" && place !== "" && deliveryFor !== deliveryKey);
  const paymentsLoading = deliveryLoading || (ready === "ok" && deliveryId !== "" && paymentsFor !== paymentsKey);
  const totalsLoading = paymentsLoading || (ready === "ok" && deliveryId !== "" && paymentId !== "" && totalsFor !== totalsKey);
  const currency = String(totals?.CURRENCY ?? "RUB");
  const money = (n: number) => rub(n, currency);
  const goodsFromLines = lines.reduce((sum, l) => sum + priceOf(l), 0);
  const goodsSum = totals ? num(totals.PRICE) : goodsFromLines;
  const deliveryPrice = totals && totals.TOTAL_PRICE !== undefined && totals.PRICE !== undefined ? num(totals.TOTAL_PRICE) - num(totals.PRICE) : null;
  const grand = totals ? (promo && totals.TOTAL_PRICE_WITH_PROMO !== undefined ? totals.TOTAL_PRICE_WITH_PROMO : totals.TOTAL_PRICE) : null;
  const promoOff = totals ? Math.max(0, num(totals.TOTAL_PRICE) - num(totals.TOTAL_PRICE_WITH_PROMO)) : 0;
  const memberSaving = lines.reduce((sum, l) => sum + savingOf(l), 0);
  const totalSaving = memberSaving + (promo ? promoOff : 0);
  const shownTotal = grand !== null ? num(grand) : null;

  const field = (key: string) => ({
    name: key,
    shake: shaking === key,
    attention: attempted && required.find((f) => f.key === key)?.bad,
  });

  return {
    // cart and place
    lines, country, countries, countryName, changeCountry,
    // state of the page
    ready, error, warn, order, sending, attempted,
    // form
    // адрес из прошлого заказа, пока его не меняли (показывается текстом); пока /init не ответил — адрес ещё неизвестен
    savedAddress: usingSaved && saved.complete ? saved : null,
    addressLoading: ready === "ok" && !initDone,
    form: { email, setEmail, fullName, setFullName, phone, setPhone, forOther, setForOther, otherName, setOtherName, otherPhone, setOtherPhone, address, setAddress, apartment, setApartment, zip, setZip, cityDraft, setCityDraft, city, region, setRegion, needsRegion, manual, setManual, picked, setPicked, searchText, setSearchText, street, build, acceptTerms, setAcceptTerms, agreeData, setAgreeData },
    applyAddress, field, required,
    // delivery
    delivery: {
      pickup, pickupNone, courierNone, mode, items, activeItem, deliveryId, deliveryErr, deliveryLoading, deliveryFor, deliveryKey, point, pickupItems, points, pointsLoading, sheetOpen, setSheetOpen, mapOpen, setMapOpen, slotDays, slotDay, slotHours, setSlotDate,
      // the member's choices (also reported to analytics)
      setMode: (m: "courier" | "pickup") => {
        modeTouched.current = true;
        if (m !== mode) emit({ step: "delivery_mode", mode: m });
        setMode(m);
      },
      setDeliveryChoice: (id: string) => {
        const it = [...courierItems, ...pickupItems].find((i) => i.ID === id);
        if (id !== deliveryId) emit({ step: "delivery", id, name: it?.NAME ?? "", type: it?.TYPE ?? "", pickup });
        setDeliveryChoice(id);
      },
      setPointCode: (code: string) => {
        if (code && code !== pointCode) emit({ step: "pickup_point", code });
        setPointCode(code);
      },
      setSlotTime: (t: string) => {
        if (t && t !== slotTime) emit({ step: "slot", date: slotDate, time: t });
        setSlotTime(t);
      },
    },
    // payment
    payment: {
      payments, paymentId, paymentsLoading,
      setPaymentChoice: (id: string) => {
        if (id !== paymentId) emit({ step: "payment", id, name: payments.find((x) => x.ID === id)?.NAME ?? "" });
        setPaymentChoice(id);
      },
    },
    // code and bonuses
    promoState: { promoOpen, setPromoOpen, promoDraft, setPromoDraft, promo, promoMsg, applyPromo },
    bonusState: { walletHave, walletLimit, bonus, bonusOpen, setBonusOpen, bonusDraft, setBonusDraft, setBonusTo },
    // money
    money, goodsSum, deliveryPrice, memberSaving, totalSaving, promoOff, shownTotal, totals, totalsLoading,
    canOrder,
    submit,
    retryPayment: () => {
      if (!order) return undefined;
      setSending(true);
      return goToPayment(order.id, order.paymentName).then((failed) => {
        setOrder({ ...order, failed });
        if (failed) setSending(false);
      });
    },
  };
}

/** A line's total in numbers (the cart keeps display strings). */
function priceOf(l: CartLine): number {
  return num(l.price.replace(/[^\d.,\s ]/g, "").replace(/[ ]/g, "")) * l.qty;
}
function savingOf(l: CartLine): number {
  const was = l.was ? num(l.was.replace(/[^\d.,\s ]/g, "").replace(/[ ]/g, "")) : 0;
  const now = num(l.price.replace(/[^\d.,\s ]/g, "").replace(/[ ]/g, ""));
  return was > now ? (was - now) * l.qty : 0;
}

/** Go to the bank: a plain visit, or the form the shop would have posted. */
