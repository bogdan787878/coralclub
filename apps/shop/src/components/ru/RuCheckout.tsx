"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader } from "@/components/ui";
import { LkCheckout } from "@/components/lk/LkCheckout";
import { loadMemberCart } from "@/lib/lk/memberCart";
import { RU_BASE } from "@/lib/ru/shop";
import { useRuMember } from "@/lib/ru/live";
import { useRuCity } from "@/lib/ru/city";
import { trackRuCheckout } from "@/lib/ru/analytics";
import { pendingOrder } from "@/lib/lk/useMemberCheckout";
import { L } from "@/lib/ru/market";

/**
 * Оформление магазина России — только для участника (механика регистрации): гостя отправляем на вход, а после
 * него обратно сюда. Сам экран — оформление участника (как в «Друге клуба», на сессии участника через шлюз):
 * доставка и пункты выдачи по стране, данные аккаунта, способы оплаты, промокод, итог, заказ и переход к банку.
 */
export function RuCheckout() {
  const member = useRuMember();
  const router = useRouter();
  const city = useRuCity();
  const [ready, setReady] = useState(false);
  // из корзины или со входа — с начала страницы, а не с той прокрутки, что была
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  // вернулись «назад» со страницы банка (заказ уже создан) — на страницу заказа, а не в пустое оформление
  useEffect(() => {
    const p = pendingOrder(RU_BASE);
    if (p) router.replace(`${RU_BASE}/checkout/done/?order=${p.id}`);
  }, [router]);
  // Safari на iPhone утром отдаёт вкладку из памяти (bfcache) вместе с запросами, которые уже не ответят, —
  // такую страницу оформления загружаем заново (а после банка — страницу заказа)
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      const p = pendingOrder(RU_BASE);
      if (p) window.location.replace(`${RU_BASE}/checkout/done/?order=${p.id}`);
      else window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    if (member === false) router.replace(`${RU_BASE}/login/?next=${encodeURIComponent(`${RU_BASE}/checkout/`)}`);
    if (!member) return;
    let alive = true;
    // оформление считает итог по копии корзины участника: сначала читаем её с сервера
    loadMemberCart().then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [member, router]);

  if (!member || !ready || !city) {
    return (
      <div style={{ padding: "48px 16px" }}>
        <Loader>{member ? L("Загружаем корзину…", "Loading your cart…") : L("Переходим ко входу…", "Going to sign in…")}</Loader>
      </div>
    );
  }
  return <LkCheckout base={RU_BASE} doneLink={{ href: `${RU_BASE}/`, label: L("Вернуться в магазин", "Back to the shop") }} bar={false} taxNote={false} shopCity={city} consentByButton onStep={trackRuCheckout} orderForOther />;
}
