"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { cc4 } from "@coral/api";
import { Icon, Loader } from "@/components/ui";
import { openBank } from "@/lib/lk/pay";
import { pendingOrder } from "@/lib/lk/useMemberCheckout";
import { track, trackOnce } from "@/lib/analytics";
import { RU_BASE } from "@/lib/ru/shop";
import { useRuMember } from "@/lib/ru/live";
import styles from "@/components/checkout/CheckoutPage.module.css";
import own from "@/components/lk/LkCheckout.module.css";
import { L, MARKET } from "@/lib/ru/market";

type Status = "PAID" | "UNPAID" | "PARTIALLY_PAID" | "CANCELED" | "CANCELLED" | string;
/** Сколько ждём подтверждения оплаты: банк сообщает магазину об оплате не мгновенно. */
const WAIT_MS = 90_000;
const STEP_MS = 3_000;

/**
 * Заказ после страницы банка (/checkout/done/?order=<номер>): «оформлен» — когда магазин отметил оплату. Сюда ведёт
 * возврат «назад» со страницы банка (оформление помнит заказ во вкладке) и адрес возврата после оплаты. Статус —
 * API кабинета (`/personal-new/shop/orders/<номер>`, сессия участника): пока не оплачен — ждём до 1,5 минуты,
 * потом «Оплата не завершена» с переходом к оплате ещё раз.
 */
export function RuOrderDone() {
  const member = useRuMember();
  const router = useRouter();
  const q = useSearchParams();
  const fromUrl = (q?.get("order") ?? "").replace(/\D/g, "");
  const [id, setId] = useState(fromUrl);
  const [status, setStatus] = useState<Status | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [paying, setPaying] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });

  // номер — из адреса; без него — заказ, с которым ушли к банку в этой вкладке
  useEffect(() => {
    const p = pendingOrder(RU_BASE, true);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- известно только в браузере
    if (!fromUrl && p) setId(p.id);
  }, [fromUrl]);

  useEffect(() => {
    if (member === false) router.replace(`${RU_BASE}/login/?next=${encodeURIComponent(`${RU_BASE}/checkout/done/?order=${id}`)}`);
  }, [member, router, id]);

  // статус заказа: до оплаты (или отмены) — раз в 3 секунды, не дольше WAIT_MS
  useEffect(() => {
    if (!member || !id) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const poll = async () => {
      const r = await cc4<{ data?: { status?: Status } }>(`/personal-new/shop/orders/${id}`).catch(() => null);
      if (!alive) return;
      const s = r?.json?.data?.status ?? null;
      if (s) setStatus(s);
      if (s === "PAID" || s === "CANCELED" || s === "CANCELLED") return;
      if (Date.now() - started > WAIT_MS) return setTimedOut(true);
      timer = setTimeout(poll, STEP_MS);
    };
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [member, id]);

  // вернулись «назад» со страницы банка на эту страницу из памяти (bfcache) — статус заново
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    if (status === "PAID") trackOnce(`payment_success:${id}`, () => track("payment_success", { order_id: id }));
  }, [status, id]);

  const toShop = (
    <Link href={`${RU_BASE}/`} className={own.link}>
      {L("Вернуться в магазин", "Back to the shop")}
    </Link>
  );

  if (!id) {
    return (
      <main className={styles.page}>
        <div className={styles.empty}>
          <h1 className={styles.title}>{L("Заказ не найден", "Order not found")}</h1>
          <p className={styles.host}>{L("Откройте страницу по ссылке из письма о заказе или проверьте заказ в личном кабинете.", "Open this page from the link in your order email, or check the order in your account.")}</p>
          {toShop}
        </div>
      </main>
    );
  }

  if (status === "PAID") {
    return (
      <main className={styles.page} data-analytics-location="checkout">
        <div className={styles.empty}>
          <span aria-hidden="true" style={{ display: "inline-flex", width: 56, height: 56, borderRadius: "50%", alignItems: "center", justifyContent: "center", background: "#c9f27a", color: "var(--color-text)" }}>
            <Icon name="check" size={28} />
          </span>
          <h1 className={styles.title}>{L(`Заказ № ${id} оформлен`, `Order #${id} is placed`)}</h1>
          <p className={styles.host}>{L("Оплата прошла. Подтверждение и статус доставки придут на почту, указанную в заказе.", "Payment received. The confirmation and shipping updates will come to the email in your order.")}</p>
          {toShop}
        </div>
      </main>
    );
  }

  if (status === "CANCELED" || status === "CANCELLED") {
    return (
      <main className={styles.page}>
        <div className={styles.empty}>
          <h1 className={styles.title}>{L(`Заказ № ${id} отменён`, `Order #${id} was canceled`)}</h1>
          <p className={styles.host}>{L("Если это ошибка, оформите заказ заново из корзины.", "If this is a mistake, place the order again from your cart.")}</p>
          {toShop}
        </div>
      </main>
    );
  }

  // не оплачен: ещё ждём подтверждения банка — или ждать перестали
  if (!timedOut) {
    return (
      <main className={styles.page}>
        <div className={styles.empty} role="status" aria-live="polite">
          <h1 className={styles.title}>{L("Проверяем оплату", "Checking your payment")}</h1>
          <Loader lines={3}>{L("Ждём подтверждения от банка, это может занять до минуты", "Waiting for the bank to confirm — this can take up to a minute")}</Loader>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.empty}>
        <h1 className={styles.title}>{L("Оплата не завершена", "Payment not completed")}</h1>
        <p className={styles.host}>
          {L(
            `Заказ № ${id} создан и ждёт оплаты${status === "PARTIALLY_PAID" ? " (оплачен частично)" : ""}. Если вы уже оплатили, подтверждение может прийти чуть позже — обновите страницу.`,
            `Order #${id} is created and waiting for payment${status === "PARTIALLY_PAID" ? " (partly paid)" : ""}. If you’ve already paid, the confirmation may come a bit later — refresh the page.`,
          )}
        </p>
        <button
          type="button"
          className={styles.pay}
          disabled={paying.busy}
          onClick={async () => {
            setPaying({ busy: true, error: "" });
            const failed = await openBank(id, { country: MARKET.country });
            if (failed) setPaying({ busy: false, error: failed });
          }}
        >
          {paying.busy ? L("Переходим к оплате…", "Opening payment…") : L("Перейти к оплате", "Go to payment")}
        </button>
        {paying.error && <p className={styles.host}>{L("Не удалось открыть оплату:", "Couldn’t open payment:")} {paying.error}.</p>}
        {toShop}
      </div>
    </main>
  );
}
