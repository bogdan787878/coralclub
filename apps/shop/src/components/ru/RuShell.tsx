"use client";

import Script from "next/script";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui";
import { asset } from "@/lib/asset";
import { refreshCart } from "@/lib/cart";
import { forgetGatewaySession, gatewayTransport } from "@/lib/gateway";
import { gatewayUrl } from "@/lib/lk/config";
import { followLayoutCart, loadMemberCart } from "@/lib/lk/memberCart";
import { getToken } from "@/lib/lk/session";
import { setShopTransport } from "@/lib/shopApi";
import { RU_BASE, RU_CART_KEY } from "@/lib/ru/shop";
import { useRuMember } from "@/lib/ru/live";
import menu from "@/components/checkout/CountryMenu.module.css";
import { RuCityButton, RuCitySheet } from "./RuCity";
import { RuHeaderSearch } from "./RuHeaderSearch";
import { RuLogo } from "./RuLogo";
import { RuPhoneHeader } from "./RuPhoneHeader";
import { captureRef } from "@/lib/ru/ref";
import { ruDomainTransport, ruOnDomain } from "@/lib/ru/domain";
import shell from "./RuShell.module.css";
import { L } from "@/lib/ru/market";

/** Верх шапки магазина на телефоне (RuPhoneHeader.module.css, начало градиента) — им же красим полосу со временем. */
const PHONE_HEAD_COLOR = "#0c2527";

/** Телефон и планшет (до 1024px) — там на странице товара своя верхняя полоса вместо шапки магазина. */
const PHONE = "(max-width: 1023px)";
function usePhone(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(PHONE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/**
 * Рамка магазина России: общий Layout продукта (шапка, нижнее меню на телефоне, бейдж корзины) и, когда
 * участник вошёл, запросы магазина через шлюз чек-аута с его токеном. Корзина в Layout — гостевая
 * (в браузере) до входа и корзина участника после него. Личного кабинета нет: «Войти» ведёт на вход.
 */
export function RuShell({ children }: { children: ReactNode }) {
  const member = useRuMember();
  const path = usePathname() ?? "";

  useEffect(() => {
    if (!member) return;
    // на домене Coral Club — напрямую к сайту (сессия участника — в браузере); на тестовом стенде — через шлюз
    setShopTransport(ruOnDomain() ? ruDomainTransport() : gatewayTransport({ baseUrl: gatewayUrl(), getToken }));
    refreshCart();
    const stop = followLayoutCart(); // копия корзины участника для оформления
    void loadMemberCart();
    return () => {
      stop();
      setShopTransport(null);
      forgetGatewaySession();
    };
  }, [member]);

  const links = JSON.stringify({
    home: asset(`${RU_BASE}/`),
    catalog: asset(`${RU_BASE}/catalog/`),
    cart: asset(`${RU_BASE}/cart/`),
    me: asset(`${RU_BASE}/login/`),
  });
  const active = path.startsWith(`${RU_BASE}/catalog`)
    ? "catalog"
    : path.startsWith(`${RU_BASE}/cart`)
    ? "cart"
    : path.startsWith(`${RU_BASE}/login`)
      ? "me"
      : new RegExp(`^${RU_BASE}/?$`).test(path)
        ? "home"
        : "";
  const inSearch = path.startsWith(`${RU_BASE}/search`);
  const router = useRouter();
  // последняя страница перед поиском (рамка живёт между переходами внутри приложения)
  const beforeSearch = useRef("");
  useEffect(() => {
    if (!inSearch) beforeSearch.current = window.location.pathname.replace(process.env.NEXT_PUBLIC_BASE_PATH ?? "", "") + window.location.search;
  }, [path, inSearch]);
  /** Выйти из поиска — туда, откуда пришли (или на главную, если поиск открыли по ссылке). */
  const closeSearch = () => router.push(beforeSearch.current || `${RU_BASE}/`);

  // пригласительная ссылка (?ref=Coral ID) — запомнить, с какой бы страницы магазина ни пришли
  useEffect(() => captureRef(), [path]);

  // метка перезагрузки после выкладки (?_fresh=…, layout.ru.tsx) — убрать из адреса, когда роутер уже на месте
  // (до него адрес возвращается обратно)
  useEffect(() => {
    const u = new URL(window.location.href);
    if (!u.searchParams.has("_fresh")) return;
    u.searchParams.delete("_fresh");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  }, []);

  // вход истёк (API ответил 401 — например, за ночь): токен уже забыт; корзина и цены выбираются один раз за
  // загрузку страницы — перезагружаем её гостем (корзина в браузере, цены гостя). На оформлении — ко входу.
  useEffect(() => {
    const onExpired = () => {
      const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      if (window.location.pathname.includes(`${RU_BASE}/checkout`)) window.location.assign(`${base}${RU_BASE}/login/?next=${encodeURIComponent(`${RU_BASE}/checkout/`)}`);
      else window.location.reload();
    };
    window.addEventListener("cc:auth:expired", onExpired);
    return () => window.removeEventListener("cc:auth:expired", onExpired);
  }, []);

  // ссылки магазина (и в шапке, и в нижнем меню Layout — они в его shadow DOM) открываются внутри приложения, без
  // перезагрузки. Анимации перехода нет: сдвиг с проявлением всей страницы на телефоне рвался (браузеру надо
  // отрисовать страницу целиком, пока она же монтируется и грузит данные). Вместо неё — скорость: страницу
  // (код и данные) начинаем загружать уже при касании или наведении, к отпусканию пальца она обычно готова.
  useEffect(() => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    const inApp = (e: Event): string | null => {
      const a = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement);
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith(`${basePath}${RU_BASE}/`)) return null;
      return url.pathname.slice(basePath.length) + url.search + url.hash;
    };
    const prefetched = new Set<string>();
    const onIntent = (e: Event) => {
      const to = inApp(e);
      if (!to) return;
      const key = to.split("#")[0];
      if (prefetched.has(key)) return;
      prefetched.add(key);
      router.prefetch(key);
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const to = inApp(e);
      if (!to) return;
      // якорь на этой же странице — пусть браузер прокрутит сам
      const url = new URL(to, window.location.href);
      if (url.pathname === window.location.pathname.slice(basePath.length) && url.search === window.location.search && url.hash) return;
      e.preventDefault();
      router.push(to);
    };
    document.addEventListener("pointerdown", onIntent, { passive: true });
    document.addEventListener("mouseover", onIntent, { passive: true });
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onIntent);
      document.removeEventListener("mouseover", onIntent);
      document.removeEventListener("click", onClick);
    };
  }, [router]);
  // страница товара на телефоне: без шапки (кнопки «назад» и «поделиться» — над фото, как у маркетплейсов)
  const phone = usePhone();
  // акция и раздел каталога (/catalog/?sale=…, ?d=…) — так же: своя полоса с «назад» и названием
  // каталог меняет адрес внутри страницы (?d=, ?sale=) и сообщает об этом событием ru:search
  const search = useSyncExternalStore(
    (on) => {
      window.addEventListener("ru:search", on);
      window.addEventListener("popstate", on);
      return () => {
        window.removeEventListener("ru:search", on);
        window.removeEventListener("popstate", on);
      };
    },
    () => window.location.search,
    () => "",
  );
  const salePhone = phone && path.startsWith(`${RU_BASE}/catalog`) && /[?&](sale|d)=/.test(search);
  const pdpPhone = (phone && path.startsWith(`${RU_BASE}/product/`)) || salePhone;
  // как на главной магазина: на главной нижнее меню появляется, когда докрутили до первого раздела после обложки
  const isHome = active === "home";
  // меню прячется до раздела после обложки (#phases): Layout ищет его один раз — когда встаёт на страницу. При переходе
  // на главную внутри сайта меню пересоздавалось раньше, чем появлялся раздел, не находило его и висело на обложке.
  // Поэтому «главная» для меню — только когда раздел уже на странице (до отрисовки кадра — без мигания меню).
  const [phasesAt, setPhasesAt] = useState("");
  useLayoutEffect(() => {
    if (!isHome) return;
    const found = () => Boolean(document.getElementById("phases"));
    if (found()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- раздел виден только в DOM, после отрисовки страницы
      setPhasesAt(path);
      return;
    }
    const mo = new MutationObserver(() => {
      if (!found()) return;
      mo.disconnect();
      setPhasesAt(path);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [isHome, path]);
  const revealHome = isHome && phasesAt === path;

  // телефон (кроме страницы товара и акции — у них своя верхняя полоса): своя шапка магазина — градиент, город,
  // баллы, логотип и строка поиска (в поиске — «назад» и поле ввода); от общей шапки Layout — только нижнее меню
  const phoneHead = phone && !pdpPhone;

  // полоса со временем на телефоне — цветом шапки через тег theme-color (Safari до iOS 18, Chrome на Android); новый
  // Safari его не берёт — там полоса белая, а шапка под ней скруглена сверху (карточкой). Фон страницы не красим:
  // иначе скругления шапки не видно. Закреплённую сверху полосу для Safari 26 пробовали — статус-бар она не
  // красила, а при прокрутке ложилась линией поверх фото. Где своей шапки нет (товар, акция, веб) — белая.
  useEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = phoneHead ? PHONE_HEAD_COLOR : "#ffffff";
  }, [phoneHead]);

  return (
    <>
      <Script src={asset("/layout/layout.js")} strategy="afterInteractive" />
      {/* источник корзины Layout выбирает один раз за загрузку страницы: ждём, пока станет известно, вошёл ли участник */}
      {/* пока не известно, вошёл ли человек, шапки нет — держим её место, чтобы страница не прыгала (CLS) */}
      {member === null && !phoneHead && <div className={`${shell.headStub} ${path.startsWith(`${RU_BASE}/product/`) ? shell.headStubPdp : ""}`} aria-hidden="true" />}
      {member !== null && (
        <cc-layout
          key={`${member ? "member" : "guest"}-${revealHome ? "home" : "page"}`}
          {...(revealHome ? { "reveal-after": "phases" } : {})}
          locale={L("ru", "en")}
          {...(member ? {} : { cart: "local", "cart-key": RU_CART_KEY })}
          tabs="home catalog cart me"
          // нижнее меню — только залитые иконки, без подписей: ниже по высоте (как у маркетплейсов)
          tabbar="icons"
          labels={JSON.stringify({ catalog: L("Каталог", "Catalog"), me: member ? L("Аккаунт", "Account") : L("Войти", "Sign in") })}
          links={links}
          active={active}
          {...(pdpPhone || phoneHead ? { parts: "tabbar" } : {})}
        >
          {/* логотип без «+» вместо общего */}
          <span slot="brand" style={{ display: "inline-flex" }}>
            <RuLogo />
          </span>
          {/* веб: поиск — сразу поле в шапке; на телефоне — иконка в углу */}
          <div slot="search">
            <RuHeaderSearch />
          </div>
          <div slot="corner" style={{ display: "flex", alignItems: "center" }}>
            {/* город — и в оформлении: от него доставка, пункты выдачи и склад */}
            <RuCityButton />
            {inSearch ? (
              // в поиске лупа становится крестиком: выйти из режима поиска
              <button type="button" className={`${menu.flagBtn} ${shell.phoneOnly}`} onClick={closeSearch} aria-label={L("Закрыть поиск", "Close search")} style={{ color: "inherit" }}>
                <Icon name="close" />
              </button>
            ) : (
              // переход внутри приложения, без перезагрузки страницы — поиск появляется плавно
              <Link className={`${menu.flagBtn} ${shell.phoneOnly}`} href={`${RU_BASE}/search/`} aria-label={L("Поиск", "Search")} style={{ color: "inherit" }}>
                <Icon name="search" />
              </Link>
            )}
          </div>
        </cc-layout>
      )}
      {phoneHead && <RuPhoneHeader member={member} searching={inSearch} onCloseSearch={closeSearch} />}
      <div key={path}>{children}</div>
      <RuCitySheet isHome={isHome} />
    </>
  );
}
