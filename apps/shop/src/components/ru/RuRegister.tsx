"use client";

import { nb } from "@/lib/ru/typo";
import { useEffect, useState, type FormEvent } from "react";
import { login } from "@coral/api";
import { Button, Checkbox, FloatInput } from "@/components/ui";
import { moveGuestCartToMember } from "@/lib/ru/cart";
import { savedRef } from "@/lib/ru/ref";
import { track, trackAfterLoad } from "@/lib/analytics";
import { EMAIL_RX, checkEmail, findConsultant, registerAuto, registerSimple, validPassword, type Consultant } from "@/lib/ru/registration";
import { DEFAULT_CITY, useRuCity } from "@/lib/ru/city";
import styles from "./Ru.module.css";
import { US } from "@/lib/ru/market";
import { RuRegisterUs } from "./RuRegisterUs";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** 10 цифр номера → «+7 (900) 000-00-00», по мере ввода. */
function formatRuPhone(d: string): string {
  if (!d) return "";
  let s = `+7 (${d.slice(0, 3)}`;
  if (d.length > 3) s += `) ${d.slice(3, 6)}`;
  if (d.length > 6) s += `-${d.slice(6, 8)}`;
  if (d.length > 8) s += `-${d.slice(8, 10)}`;
  return s;
}

/**
 * Маска российского номера: +7 (XXX) XXX-XX-XX. Первая 8 или 7 — код страны («8 900…» и «+7 900…» дают одно и
 * то же), вставка номера целиком — тоже; стирание сквозь скобки и дефисы убирает цифру.
 */
function maskRuPhone(next: string, prev: string): string {
  let d = next.replace(/\D/g, "");
  if (next.trim().startsWith("+7")) d = d.slice(1);
  else if (d.length >= 11 && /^[78]/.test(d)) d = d.slice(1);
  else if (!prev && (d === "7" || d === "8")) return "+7 (";
  d = d.slice(0, 10);
  const had = prev.replace(/\D/g, "").replace(/^7/, "");
  // стёрли скобку, пробел или дефис — цифры те же: убираем последнюю цифру
  if (next.length < prev.length && d === had) d = d.slice(0, -1);
  return formatRuPhone(d);
}

/**
 * Регистрация магазина России — упрощённая, как на coralclub.ru для России: имя, фамилия, телефон, e-mail, пароль,
 * согласие (и подписка по желанию). Консультант: по пригласительной ссылке он уже известен, без ссылки — не вводят,
 * Coral Club подбирает его сам (автораспределение). Поиск по Coral ID — только запасной путь: если автораспределение
 * не прошло. Аккаунт — POST /account/register API кабинета (lib/ru/registration: registerSimple),
 * создаётся только по нажатию. После регистрации — сразу вход, перенос корзины и переход дальше, без экрана «готово».
 */
function RuRegisterRu({
  dest,
  onLeaving,
  onLogin,
  sponsor,
  onDone,
}: {
  dest?: (moved: number) => string;
  onLeaving?: (v: boolean) => void;
  onLogin?: (login: string) => void;
  /** Регистрация вручную дистрибьютором: его Coral ID — консультант, после регистрации входа нет. */
  sponsor?: string;
  /** зарегистрирован (вручную) — Coral ID нового участника */
  onDone?: (memberId: string) => void;
}) {
  // имя и фамилия — одно поле; в базу уходят отдельно: первое слово — имя, остальное — фамилия
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [emailTaken, setEmailTaken] = useState("");
  const [password, setPassword] = useState("");

  const [sponsorQuery, setSponsorQuery] = useState("");
  const [consultant, setConsultant] = useState<Consultant | null>(null);
  const [sponsorMsg, setSponsorMsg] = useState("");
  // консультант пришёл по ссылке или это ручная регистрация — поиск не показываем
  const [fixedSponsor, setFixedSponsor] = useState(Boolean(sponsor));
  // поиск консультанта по Coral ID — только если автораспределение не прошло (запасной путь, не тупик)
  const [askSponsor, setAskSponsor] = useState(false);
  // Coral ID пригласившего из ссылки (?ref=) или ручной регистрации: анкета уходит с ним сразу, не дожидаясь
  // поиска — поиск только подтягивает имя и фото для карточки (его ответа на телефоне можно и не дождаться)
  const [refId, setRefId] = useState("");

  const [subscribe, setSubscribe] = useState(false);
  // город магазина (шапка) — для автораспределения без пригласительной ссылки
  const shopCity = useRuCity();

  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad: boolean }>({ text: "", bad: false });

  // консультант по ссылке (?ref=) или ручная регистрация (сам дистрибьютор)
  useEffect(() => {
    const id = sponsor || savedRef();
    if (!id) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ref известен только в браузере
    setSponsorQuery(id);
    setRefId(id);
    setFixedSponsor(true);
    findConsultant({ memberId: id }).then(
      (c) => {
        if (!alive) return;
        if (!sponsor) track("consultant_prefilled", { source: "invite", result: c ? "found" : "not_found" });
        setConsultant(c);
        // такого Coral ID нет — ссылка битая: без пригласившего (автораспределение)
        if (!c && !sponsor) {
          setRefId("");
          setFixedSponsor(false);
        }
      },
      // нет ответа (сеть, таймаут) — оставляем Coral ID из ссылки: карточка без имени, анкета уйдёт с ним
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [sponsor]);

  const phoneDigits = phone.replace(/\D/g, "").replace(/^[78](?=\d{10}$)/, "");
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const name = words[0] ?? "";
  const surname = words.slice(1).join(" ");
  const errors = {
    fullName: (!fullName.trim() && "Укажите имя и фамилию") || (words.length < 2 && "Добавьте фамилию, например: Анна Иванова"),
    phone: phoneDigits.length !== 10 && "Введите номер полностью: +7 (900) 000-00-00",
    email: (!EMAIL_RX.test(email.trim()) && "Проверьте адрес почты") || emailTaken,
    password: !validPassword(password) && "Не короче 6 символов, хотя бы одна цифра или символ",
    // консультант обязателен только при ручной регистрации и в запасном пути (автораспределение не прошло)
    consultant: (Boolean(sponsor) || askSponsor) && !consultant && !refId && "Найдите консультанта по Coral ID",
  };
  const bad = (k: keyof typeof errors) => tried && Boolean(errors[k]);
  const hint = (k: keyof typeof errors) => (bad(k) ? String(errors[k]) : undefined);

  const lookUp = async () => {
    const q = sponsorQuery.trim();
    if (!q) return;
    setBusy("sponsor");
    setConsultant(null);
    setSponsorMsg("");
    // консультанта ищем только по Coral ID (по телефону участника не ищем)
    const c = await findConsultant({ memberId: q }).catch(() => null);
    track("consultant_search", { result: c ? "found" : "not_found" });
    setBusy("");
    if (c) setConsultant(c);
    else setSponsorMsg("Консультант не найден. Проверьте Coral ID.");
  };

  // свободен ли e-mail — через полсекунды после ввода (проверка сайта магазина)
  useEffect(() => {
    const v = email.trim();
    if (!EMAIL_RX.test(v)) return;
    let alive = true;
    const t = setTimeout(() => {
      checkEmail(v)
        .then((why) => alive && setEmailTaken(why && !/не удалось/i.test(why) ? why : ""))
        .catch(() => undefined);
    }, 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [email]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy === "create") return;
    setTried(true);
    if (Object.values(errors).some(Boolean)) {
      const fields = Object.entries(errors).filter(([, v]) => v).map(([k]) => k);
      track("sign_up_error", { error_type: "validation", fields: fields.join(","), registration_type: sponsor ? "by_distributor" : "self" });
      setMsg({ text: "Проверьте поля, отмеченные красным", bad: true });
      // первое поле с ошибкой — на экран (сообщение внизу формы на телефоне легко не заметить)
      requestAnimationFrame(() => {
        const first = (e.target as HTMLFormElement).querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.scrollIntoView({ block: "center", behavior: "smooth" });
        first?.focus({ preventScroll: true });
      });
      return;
    }
    // нажатие видно сразу: кнопка «Оформляем…», даже пока ждём консультанта по ссылке
    setBusy("create");
    setMsg({ text: "Оформляем…", bad: false });
    try {
      await create();
    } catch {
      setBusy("");
      onLeaving?.(false);
      setMsg({ text: "Не получилось отправить анкету. Проверьте интернет и нажмите ещё раз.", bad: true });
    }
  };

  const create = async () => {
    // консультант: найденный поиском, иначе Coral ID из ссылки (без ожидания поиска), иначе автораспределение
    const chosenId = consultant?.id ?? refId;
    const chosen = Boolean(chosenId);
    // консультант известен — упрощённая регистрация с ним; нет — автораспределение по городу магазина
    const r = chosen
      ? await registerSimple({ name, surname, email, phone: phoneDigits, password, consultant: chosenId, subscribe })
      : await registerAuto({ name, surname, email, phone: phoneDigits, password, subscribe }, shopCity ?? DEFAULT_CITY);
    const kind = { method: "coral_id", registration_type: sponsor ? "by_distributor" : "self", consultant_source: refId ? "invite" : consultant ? "search" : "auto", subscribe: subscribe ? "yes" : "no" };
    if (!r.ok) {
      track("sign_up_error", { ...kind, error_type: r.exists ? "exists" : "server" });
      setBusy("");
      if (r.exists && !sponsor) {
        setMsg({ text: r.error, bad: true });
        onLogin?.(r.memberId || email.trim());
        return;
      }
      // автораспределение не прошло — не тупик: открываем поиск консультанта по Coral ID
      if (!chosen) {
        setAskSponsor(true);
        setMsg({ text: `Не удалось подобрать консультанта автоматически (${r.error}). Укажите Coral ID консультанта, если он у вас есть, и нажмите ещё раз.`, bad: true });
        return;
      }
      setMsg({ text: r.error, bad: true });
      return;
    }
    // регистрация вручную: новый участник создан, дистрибьютор остаётся в своём аккаунте
    if (sponsor) {
      track("sign_up", kind);
      setBusy("");
      setMsg({ text: "", bad: false });
      setPassword("");
      onDone?.(r.memberId);
      return;
    }
    // аккаунт создан — сразу входим и идём дальше, без экрана «готово»
    track("sign_up", kind);
    onLeaving?.(true);
    const signed = await login({ login: r.memberId || email.trim(), password, country: "RU", language: "ru" });
    setPassword("");
    if (!signed.ok) {
      // вход сразу не прошёл (например, нужно подтвердить e-mail) — вход по Coral ID
      onLeaving?.(false);
      setBusy("");
      onLogin?.(r.memberId || email.trim());
      return;
    }
    const moved = await moveGuestCartToMember();
    trackAfterLoad("login", { method: "coral_id", auth_context: "after_sign_up", cart_moved: moved });
    window.location.assign(`${base}${dest ? dest(moved) : "/"}`);
  };

  return (
    <form className={styles.authForm} onSubmit={submit} noValidate autoComplete="on">
      {/* по приглашению — над полями: сразу видно, чей это клуб; иначе консультанта ищут ниже, после полей */}
      {fixedSponsor && refId && (
        <div className={`${styles.regSponsor} ${styles.regInvite}`}>
          {consultant?.avatar && (
            // eslint-disable-next-line @next/next/no-img-element -- аватар с сайта магазина
            <img src={consultant.avatar} alt="" width={40} height={40} />
          )}
          <span>
            <small>{sponsor ? "Консультант — вы" : "По приглашению"}</small>
            {/* имя — когда ответит поиск; до тех пор (или если не ответит) — Coral ID из ссылки */}
            <strong>{consultant ? `${consultant.name} ${consultant.id}` : `Coral ID ${refId}`}</strong>
          </span>
        </div>
      )}
      <FloatInput name="name" label="Имя и фамилия" value={fullName} onChange={setFullName} autoComplete="name" error={bad("fullName")} hint={hint("fullName")} />
      <FloatInput
        name="tel"
        type="tel"
        label="Телефон"
        placeholder="+7 (900) 000-00-00"
        value={phone}
        onChange={(v) => setPhone((prev) => maskRuPhone(v, prev))}
        inputMode="tel"
        autoComplete="tel"
        error={bad("phone")}
        hint={hint("phone")}
      />
      <FloatInput
        name="email"
        type="email"
        label="Почта"
        value={email}
        onChange={(v) => {
          setEmail(v);
          setEmailTaken("");
        }}
        inputMode="email"
        autoComplete="email"
        error={bad("email") || Boolean(emailTaken)}
        hint={emailTaken || hint("email")}
      />
      <FloatInput
        name="new-password"
        type="password"
        reveal={{ show: "Показать пароль", hide: "Скрыть пароль" }}
        label="Придумайте пароль"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        error={bad("password")}
        hint={hint("password") ?? "Не менее 6 символов, хотя бы одна цифра или символ"}
      />

      {!(fixedSponsor && refId) && (Boolean(sponsor) || askSponsor) && (
        // консультант — серым блоком, как сводка заказа; «Найти» — внутри поля (и по Enter)
        <div className={`${styles.regBox} ${styles.regGap}`}>
          <p className={styles.regBoxText}>{nb("Консультант — член клуба, который вас пригласил")}</p>
          <FloatInput
            name="sponsor"
            label="Coral ID консультанта"
            inputMode="numeric"
            value={sponsorQuery}
            onChange={(v) => {
              setSponsorQuery(v);
              setConsultant(null);
              setSponsorMsg("");
            }}
            onEnter={() => sponsorQuery.trim() && busy !== "sponsor" && lookUp()}
            error={bad("consultant") && !sponsorMsg}
            hint={sponsorMsg || hint("consultant")}
            trailing={
              <button type="button" onClick={lookUp} disabled={busy === "sponsor" || !sponsorQuery.trim()}>
                {busy === "sponsor" ? "…" : "Найти"}
              </button>
            }
          />
          {consultant && (
            <div className={styles.regSponsor}>
              {consultant.avatar && (
                // eslint-disable-next-line @next/next/no-img-element -- аватар с сайта магазина
                <img src={consultant.avatar} alt="" width={40} height={40} />
              )}
              <span>
                <strong>{consultant.name}</strong>
                <small>Coral ID {consultant.id}</small>
              </span>
            </div>
          )}
        </div>
      )}

      {/* воздух между частями формы: поля → приглашение → подписка → кнопка и согласие */}
      <div className={styles.regGapS}>
        <Checkbox name="subscribe" checked={subscribe} onChange={setSubscribe}>
          {nb("Я хочу получать новости, специальные предложения и другую информацию о продуктах и услугах Coral Club по электронной почте, в смс и через мессенджеры")}
        </Checkbox>
      </div>

      {/* сообщение формы — над кнопкой: под согласием внизу на телефоне его закрывало нижнее меню */}
      {msg.text && (
        <p className={`${styles.authMsg} ${msg.bad ? styles.authBad : ""}`} role="status">
          {msg.text}
        </p>
      )}
      <Button className={styles.regGap} variant="primary" block type="submit" disabled={busy === "create"}>
        {busy === "create" ? "Оформляем…" : sponsor ? "Принять в клуб" : "Стать членом клуба"}
      </Button>
      {/* согласие — как на сайте магазина: нажатием кнопки, текстом под ней */}
      <p className={styles.regConsent}>
        Нажимая «{sponsor ? "Принять в клуб" : "Стать членом клуба"}», {sponsor ? "новый член клуба даёт" : "я даю"}{" "}
        <a href="https://coralclub.ru/faq/privacy/" target="_blank" rel="noopener noreferrer">
          согласие на обработку персональных данных
        </a>{" "}
        в соответствии с{" "}
        <a href="https://coralclub.ru/faq/privacy/" target="_blank" rel="noopener noreferrer">
          Политикой конфиденциальности
        </a>
        , {sponsor ? "принимает" : "принимаю"}{" "}
        <a href="https://coralclub.ru/faq/terms/" target="_blank" rel="noopener noreferrer">
          Условия регистрации
        </a>{" "}
        и {sponsor ? "подтверждает" : "подтверждаю"}, что {sponsor ? "ему" : "мне"} исполнилось 18 лет
      </p>
    </form>
  );
}

type RegProps = Parameters<typeof RuRegisterRu>[0];

/** США: упрощённой регистрации через API нет (registration/simplified-countries: KG, DE, LV, RU, CZ, SK) — полная анкета сайта США. */
export function RuRegister(props: RegProps) {
  return US ? <RuRegisterUs dest={props.dest} onLeaving={props.onLeaving} onLogin={props.onLogin} /> : <RuRegisterRu {...props} />;
}
