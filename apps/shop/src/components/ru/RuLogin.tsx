"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { cc4, login, logout } from "@coral/api";
import { Button, FloatInput } from "@/components/ui";
import { track, trackAfterLoad, trackOnce } from "@/lib/analytics";
import { moveGuestCartToMember } from "@/lib/ru/cart";
import { RU_BASE } from "@/lib/ru/shop";
import { useRuMember } from "@/lib/ru/live";
import { RuInvite } from "./RuInvite";
import { RuRegister } from "./RuRegister";
import { PdpSubscribe } from "@/components/friend/PdpSubscribe";
import { RU_PERK_LINES } from "@/lib/ru/perks";
import { RuPerkCards } from "./RuPerks";
import perks from "./RuPerks.module.css";
import styles from "./Ru.module.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Вход магазина России (личного кабинета нет). Логин и пароль уходят только в API Coral Club; после входа
 * корзина гостя переносится в корзину участника, и страница открывается заново уже с его ценами.
 * Вошедшему — кто он и «Выйти».
 */
/** «TEST TEST» → «Test Test»: имя из аккаунта бывает набрано капсом. */
const niceName = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase()) : s);

export function RuLogin() {
  // из корзины (длинная страница) — сразу к полям входа, а не к низу страницы, где стояла прокрутка
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const member = useRuMember();
  const q = useSearchParams();
  const raw = q?.get("next") ?? "";
  const next = raw.startsWith(`${RU_BASE}/`) ? raw : `${RU_BASE}/`;
  // пришли из корзины («Оформить заказ») — это шаг оформления, а не просто вход
  const checkout = next.startsWith(`${RU_BASE}/checkout`);
  // пригласительная ссылка ведёт сразу на регистрацию (?tab=register&ref=…)
  const [tab, setTab] = useState<"login" | "register">(q?.get("tab") === "register" ? "register" : "login");

  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean }>({ text: "", bad: false });
  const [name, setName] = useState("");
  const [memberId, setMemberId] = useState("");
  const [accountFailed, setAccountFailed] = useState(false);
  const [accountWhy, setAccountWhy] = useState("");
  // дистрибьютор регистрирует нового участника под собой; done — Coral ID зарегистрированного
  const [manual, setManual] = useState<{ done: string } | null>(null);
  // вход прошёл — уходим дальше без экрана «Вы вошли» (он мелькал, пока переносится корзина)
  const [leaving, setLeaving] = useState(false);
  const goCheckout = raw !== "" && checkout;

  // экран входа или регистрации показан гостю (из корзины — это шаг оформления)
  useEffect(() => {
    if (member !== false) return;
    trackOnce(`auth_view:${tab}`, () => track(tab === "login" ? "login_view" : "sign_up_view", { auth_context: checkout ? "checkout" : "menu", via_invite: q?.get("ref") ? "yes" : "no" }));
  }, [member, tab, checkout, q]);

  // уже вошёл и пришёл из корзины — сразу в оформление
  useEffect(() => {
    if (member && goCheckout && !leaving) window.location.replace(`${base}${next}`);
  }, [member, goCheckout, leaving, next]);

  useEffect(() => {
    if (!member) return;
    let alive = true;
    cc4<{ data?: Record<string, unknown>; message?: string }>("/account").then((r) => {
      if (!alive) return;
      // поля аккаунта бывают разными: id | memberId | member_id, name | firstName, surname | lastName
      const d = (r.json?.data ?? {}) as Record<string, unknown>;
      const str = (...keys: string[]) => keys.map((k) => d[k]).find((v) => typeof v === "string" || typeof v === "number");
      const id = str("id", "memberId", "member_id", "coralId");
      const full = [str("name", "firstName", "first_name"), str("surname", "lastName", "last_name")].filter(Boolean).join(" ");
      if (id) setMemberId(String(id));
      if (full || id) setName(full || `Coral ID ${id}`);
      if (!id) {
        setAccountFailed(true);
        // что ответил API — без токенов, чтобы было видно причину
        setAccountWhy(r.ok ? "в ответе нет Coral ID" : `API ответил ${r.status || "нет связи"}${r.json?.message ? `: ${r.json.message}` : ""}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [member]);

  /** Куда после входа или регистрации: из корзины — в оформление; из меню с товарами в корзине — тоже в оформление. */
  const dest = (moved: number) => (raw ? next : moved > 0 ? `${RU_BASE}/checkout/` : `${RU_BASE}/`);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setLeaving(true);
    setMsg({ text: "Входим…", bad: false });
    const r = await login({ login: user.trim(), password, country: "RU", language: "ru" });
    setPassword(""); // пароль не остаётся в форме
    if (!r.ok) {
      track("login_error", { method: "coral_id", error_type: r.step === "auth" ? "auth" : "network", auth_context: checkout ? "checkout" : "menu" });
      setBusy(false);
      setLeaving(false);
      setMsg({ text: r.step === "auth" ? `Не удалось войти: ${r.message}` : `Нет связи с Coral Club (${r.message}).`, bad: true });
      return;
    }
    const moved = await moveGuestCartToMember();
    // событие уйдёт со следующей страницы (эта сейчас перезагрузится)
    trackAfterLoad("login", { method: "coral_id", auth_context: checkout ? "checkout" : "menu", cart_moved: moved });
    // новая загрузка: Layout и корзина начинают работать с корзиной участника
    window.location.assign(`${base}${dest(moved)}`);
  };

  const signOut = async () => {
    trackAfterLoad("logout", {});
    setBusy(true);
    await logout();
    window.location.assign(`${base}${RU_BASE}/`);
  };

  if (member === null) return null;

  // идёт вход или переход в оформление — без промежуточного экрана
  if (leaving || (member && goCheckout)) {
    return (
      <main className={styles.auth} aria-busy="true">
        <p className={styles.authText} role="status">
          {checkout ? "Переходим к оформлению заказа…" : "Входим…"}
        </p>
      </main>
    );
  }

  if (member && manual) {
    return (
      <main className={styles.auth}>
        <h1 className={styles.authTitle}>Регистрация участника</h1>
        {manual.done ? (
          <>
            <p className={styles.authText} role="status">
              Участник зарегистрирован{manual.done ? `: Coral ID ${manual.done}` : ""}. Данные для входа придут ему на e-mail.
            </p>
            <Button variant="primary" block onClick={() => setManual({ done: "" })}>
              Зарегистрировать ещё
            </Button>
            <Button variant="secondary" block onClick={() => setManual(null)}>
              Готово
            </Button>
          </>
        ) : (
          <>
            <p className={styles.authText}>Новый участник будет зарегистрирован под вами. Заполните его данные.</p>
            {memberId ? (
              <RuRegister key={manual.done} sponsor={memberId} onDone={(id) => setManual({ done: id || "—" })} />
            ) : (
              <p className={styles.authText}>{accountFailed ? `Не удалось получить ваш Coral ID (${accountWhy}). Обновите страницу или войдите заново.` : "Загружаем ваш Coral ID…"}</p>
            )}
            <Button variant="secondary" block onClick={() => setManual(null)}>
              Назад
            </Button>
          </>
        )}
      </main>
    );
  }

  if (member) {
    return (
      <main className={styles.auth}>
        {/* аккаунт в магазине — только имя и приглашение; остальное — в личном кабинете на сайте */}
        <h1 className={styles.authTitle}>{name ? niceName(name) : "Аккаунт"}</h1>
        {memberId && <p className={styles.authText}>Coral ID {memberId}</p>}
        <RuInvite memberId={memberId} accountWhy={accountFailed ? accountWhy : ""} onManual={() => setManual({ done: "" })} />
        <div className={styles.lkInfo} role="note">
          <p>Заказы, баллы, бонусы, структуру и остальные данные можно посмотреть в личном кабинете на сайте Coral Club.</p>
          <a href="https://coralclub.ru/personal-new/" target="_blank" rel="noopener noreferrer">
            Открыть личный кабинет ↗
          </a>
        </div>
        <Button variant="ghost" block onClick={signOut} disabled={busy}>
          Выйти
        </Button>
      </main>
    );
  }

  const page = (
    <main className={styles.auth}>
      {checkout && <p className={styles.authStep}>Оформление заказа</p>}
      {checkout && <h1 className={styles.authTitle}>{tab === "register" ? "Зарегистрируйтесь, чтобы оформить заказ" : "Войдите, чтобы оформить заказ"}</h1>}

      <div className={styles.authTabs} role="tablist" aria-label="Вход или регистрация">
        <button type="button" role="tab" aria-selected={tab === "login"} className={tab === "login" ? styles.authTabOn : ""} onClick={() => setTab("login")}>
          Вход
        </button>
        <button type="button" role="tab" aria-selected={tab === "register"} className={tab === "register" ? styles.authTabOn : ""} onClick={() => setTab("register")}>
          Регистрация
        </button>
      </div>

      {tab === "login" ? (
        <form className={styles.authForm} onSubmit={submit} autoComplete="on">
          <FloatInput name="login" label="Coral ID" value={user} onChange={setUser} autoComplete="username" />
          <FloatInput name="password" type="password" reveal={{ show: "Показать пароль", hide: "Скрыть пароль" }} label="Пароль" value={password} onChange={setPassword} autoComplete="current-password" />
          <Button variant="primary" block type="submit" disabled={busy || !user.trim() || !password}>
            {checkout ? "Войти и продолжить" : "Войти"}
          </Button>
          <p className={`${styles.authMsg} ${msg.bad ? styles.authBad : ""}`} role="status">
            {msg.text}
          </p>
        </form>
      ) : (
        <>
          {/* что даёт членство: на телефоне — карточки с прокруткой вбок над формой, на вебе — карточкой справа */}
          <RuPerkCards />
          <RuRegister
            dest={dest}
            onLeaving={setLeaving}
            onLogin={(id) => {
              setUser(id);
              setTab("login");
              setMsg({ text: "Аккаунт создан. Войдите с паролем, который вы придумали.", bad: false });
            }}
          />
        </>
      )}
    </main>
  );
  if (tab !== "register") return page;
  return (
    <div className={perks.split}>
      {page}
      <aside>
        <PdpSubscribe title="Преимущества члена клуба" tag="−20% на каждый заказ" perks={RU_PERK_LINES} label="Членство в клубе" cta={null} where="ru_register_perks_web" />
      </aside>
    </div>
  );
}
