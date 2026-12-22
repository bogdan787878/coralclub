"use client";

import { useEffect, useState, type FormEvent } from "react";
import { login } from "@coral/api";
import { Button, Checkbox, FloatInput, OptionCard, OptionCards } from "@/components/ui";
import { StateCombobox } from "@/components/checkout";
import { moveGuestCartToMember } from "@/lib/ru/cart";
import { savedRef } from "@/lib/ru/ref";
import { track, trackAfterLoad } from "@/lib/analytics";
import { EMAIL_RX, checkEmail, findAutoConsultant, findConsultant, registerFull, validPassword, type Consultant } from "@/lib/ru/registration";
import { DEFAULT_CITY, cityCoords, useRuCity } from "@/lib/ru/city";
import { MARKET } from "@/lib/ru/market";
import { US_STATES, US_STATE_CODES } from "@/lib/usStates";
import styles from "./Ru.module.css";

const isState = (s: string) => (US_STATES as readonly string[]).includes(s);
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SITE = MARKET.site;

/** 10 цифр → «(212) 555-0100». */
function maskUsPhone(next: string): string {
  let d = next.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  if (!d) return "";
  let s = `(${d.slice(0, 3)}`;
  if (d.length > 3) s += `) ${d.slice(3, 6)}`;
  if (d.length > 6) s += `-${d.slice(6, 10)}`;
  return s;
}

/** «MMDDYYYY» по мере ввода → «MM/DD/YYYY». */
function maskBirthday(next: string): string {
  const d = next.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join("/");
}

/** Дата рождения как на coralclub.us: настоящая дата, не в будущем, возраст 13–99. */
function validBirthday(s: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (!m) return false;
  const [mm, dd, yyyy] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(yyyy, mm - 1, dd);
  if (d.getFullYear() !== yyyy || d.getMonth() !== mm - 1 || d.getDate() !== dd) return false;
  const now = new Date();
  const age = now.getFullYear() - yyyy - (now.getMonth() + 1 < mm || (now.getMonth() + 1 === mm && now.getDate() < dd) ? 1 : 0);
  return age >= 13 && age <= 99;
}

/** Имя — латиницей (как форма сайта США): буквы, пробел, дефис, апостроф. */
const LATIN = /^[A-Za-z][A-Za-z '-]*$/;

const LANGS = [
  { id: "us", label: "English" },
  { id: "es", label: "Spanish" },
  { id: "ru", label: "Russian" },
];

/**
 * Регистрация США — полная анкета, как на coralclub.us (не упрощённая: у США её нет): имя, фамилия, отчество,
 * дата рождения, пол, почта, телефон, город и штат, пароль, консультант, язык общения, согласия.
 * Консультант: по приглашению (?ref=) — он; введён Coral ID — он; иначе сайт подбирает его по городу и штату
 * (как форма сайта без приглашения). Аккаунт — POST /restApi/registration/new/ сайта США через шлюз, только по
 * нажатию. После регистрации — вход по Coral ID, перенос корзины и переход дальше.
 */
export function RuRegisterUs({
  dest,
  onLeaving,
  onLogin,
}: {
  dest?: (moved: number) => string;
  onLeaving?: (v: boolean) => void;
  onLogin?: (login: string) => void;
}) {
  const shopCity = useRuCity() ?? DEFAULT_CITY;
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [middle, setMiddle] = useState("");
  const [birthday, setBirthday] = useState("");
  const [gender, setGender] = useState<"M" | "F" | "">("");
  const [email, setEmail] = useState("");
  const [emailTaken, setEmailTaken] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState(shopCity.city);
  const [state, setState] = useState(isState(shopCity.area) ? shopCity.area : "");
  const [password, setPassword] = useState("");
  const [language, setLanguage] = useState("us");
  const [subscribe, setSubscribe] = useState(false);
  const [agree, setAgree] = useState(false);

  // консультант: из приглашения или найденный по Coral ID; пусто — подберёт сайт
  const [refId, setRefId] = useState("");
  const [sponsorQuery, setSponsorQuery] = useState("");
  const [consultant, setConsultant] = useState<Consultant | null>(null);
  const [sponsorMsg, setSponsorMsg] = useState("");
  const [needSponsor, setNeedSponsor] = useState(false);

  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad: boolean }>({ text: "", bad: false });

  // город шапки выбрали позже, чем открыли форму — подставим, если поля ещё не трогали
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- город известен только в браузере
    setCity((c) => c || shopCity.city);
    setState((s) => s || (isState(shopCity.area) ? shopCity.area : ""));
  }, [shopCity.city, shopCity.area]);

  // приглашение (?ref=): консультант известен
  useEffect(() => {
    const id = savedRef();
    if (!id) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ref известен только в браузере
    setRefId(id);
    findConsultant({ memberId: id }).then(
      (c) => {
        if (!alive) return;
        track("consultant_prefilled", { source: "invite", result: c ? "found" : "not_found" });
        setConsultant(c);
        if (!c) setRefId("");
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);

  // свободен ли e-mail
  useEffect(() => {
    const v = email.trim();
    if (!EMAIL_RX.test(v)) return;
    let alive = true;
    const t = setTimeout(() => {
      checkEmail(v)
        .then((why) => alive && setEmailTaken(why && !/couldn’t/i.test(why) ? why : ""))
        .catch(() => undefined);
    }, 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [email]);

  const phoneDigits = phone.replace(/\D/g, "");
  const errors = {
    name: (!name.trim() && "Enter your first name") || (!LATIN.test(name.trim()) && "Use Latin letters"),
    surname: (!surname.trim() && "Enter your last name") || (!LATIN.test(surname.trim()) && "Use Latin letters"),
    middle: Boolean(middle.trim()) && !LATIN.test(middle.trim()) && "Use Latin letters",
    birthday: !validBirthday(birthday) && "Enter a real date as MM/DD/YYYY (age 13 or over)",
    gender: !gender && "Choose one",
    email: (!EMAIL_RX.test(email.trim()) && "Check the email address") || emailTaken,
    phone: (phoneDigits.length !== 10 && "Enter all 10 digits: (212) 555-0100") || (phoneDigits.startsWith("1") && "Don’t start with the country code 1"),
    city: !city.trim() && "Enter your city",
    state: !state && "Choose your state",
    password: !validPassword(password) && "At least 6 characters, with a number or symbol",
    consultant: needSponsor && !consultant && !refId && "Find your consultant by Coral ID",
    agree: !agree && "Accept the terms to join",
  };
  const bad = (k: keyof typeof errors) => tried && Boolean(errors[k]);
  const hint = (k: keyof typeof errors) => (bad(k) ? String(errors[k]) : undefined);

  const lookUp = async () => {
    const q = sponsorQuery.trim();
    if (!q) return;
    setBusy("sponsor");
    setConsultant(null);
    setSponsorMsg("");
    const c = await findConsultant(/^\d{5,9}$/.test(q) ? { memberId: q } : { phone: q.replace(/\D/g, "") }).catch(() => null);
    track("consultant_search", { result: c ? "found" : "not_found" });
    setBusy("");
    if (c) setConsultant(c);
    else setSponsorMsg("No consultant found. Check the Coral ID or phone number.");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy === "create") return;
    setTried(true);
    if (Object.values(errors).some(Boolean)) {
      const fields = Object.entries(errors).filter(([, v]) => v).map(([k]) => k);
      track("sign_up_error", { error_type: "validation", fields: fields.join(","), registration_type: "self" });
      setMsg({ text: "Check the fields marked in red", bad: true });
      requestAnimationFrame(() => {
        const first = (e.target as HTMLFormElement).querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.scrollIntoView({ block: "center", behavior: "smooth" });
        first?.focus({ preventScroll: true });
      });
      return;
    }
    setBusy("create");
    setMsg({ text: "Creating your account…", bad: false });
    try {
      await create();
    } catch {
      setBusy("");
      onLeaving?.(false);
      setMsg({ text: "Couldn’t send the form. Check your connection and try again.", bad: true });
    }
  };

  const create = async () => {
    const stateCode = US_STATE_CODES[state] ?? state;
    const place = { city: city.trim(), area: state };
    const coords = cityCoords(place);
    // консультант: найденный по Coral ID → из приглашения → подобранный сайтом по городу и штату
    let chosen = consultant?.id ?? refId;
    let autofit = false;
    if (!chosen) {
      const auto = await findAutoConsultant({ city: place.city, state: stateCode, lang: language, coords }).catch(() => null);
      if (auto) {
        chosen = auto.id;
        autofit = true;
      }
    }
    if (!chosen) {
      // подобрать не вышло — не тупик: просим Coral ID консультанта
      setNeedSponsor(true);
      setBusy("");
      setMsg({ text: "We couldn’t match you with a consultant automatically. Enter your consultant’s Coral ID or phone number and try again.", bad: true });
      return;
    }
    const r = await registerFull({
      name,
      surname,
      middleName: middle,
      birthday,
      gender: gender as "M" | "F",
      email,
      phone: phoneDigits,
      phoneCode: "1",
      city: place.city,
      state: stateCode,
      password,
      consultant: chosen,
      autofit,
      coords: coords ? `${coords[0]}, ${coords[1]}` : "",
      language,
      subscribe,
    });
    const kind = { method: "coral_id", registration_type: "self", consultant_source: refId ? "invite" : consultant ? "search" : "auto", subscribe: subscribe ? "yes" : "no" };
    if (!r.ok) {
      track("sign_up_error", { ...kind, error_type: r.exists ? "exists" : "server" });
      setBusy("");
      setMsg({ text: r.error, bad: true });
      if (r.exists) onLogin?.(r.memberId || email.trim());
      return;
    }
    track("sign_up", kind);
    onLeaving?.(true);
    const signed = await login({ login: r.memberId || email.trim(), password, country: MARKET.country, language: MARKET.language });
    setPassword("");
    if (!signed.ok) {
      // сразу войти не вышло (например, нужно подтвердить e-mail) — вход по Coral ID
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
      {refId && (
        <div className={`${styles.regSponsor} ${styles.regInvite}`}>
          {consultant?.avatar && (
            // eslint-disable-next-line @next/next/no-img-element -- аватар с сайта магазина
            <img src={consultant.avatar} alt="" width={40} height={40} />
          )}
          <span>
            <small>Invited by</small>
            <strong>{consultant ? `${consultant.name} ${consultant.id}` : `Coral ID ${refId}`}</strong>
          </span>
        </div>
      )}

      <div className={styles.regRow}>
        <FloatInput name="given-name" label="First name" value={name} onChange={setName} autoComplete="given-name" error={bad("name")} hint={hint("name")} />
        <FloatInput name="family-name" label="Last name" value={surname} onChange={setSurname} autoComplete="family-name" error={bad("surname")} hint={hint("surname")} />
      </div>
      <FloatInput name="additional-name" label="Middle name (optional)" value={middle} onChange={setMiddle} autoComplete="additional-name" error={bad("middle")} hint={hint("middle")} />
      <FloatInput
        name="bday"
        label="Date of birth"
        placeholder="MM/DD/YYYY"
        inputMode="numeric"
        value={birthday}
        onChange={(v) => setBirthday(maskBirthday(v))}
        autoComplete="bday"
        error={bad("birthday")}
        hint={hint("birthday")}
      />
      <div className={styles.regField} aria-invalid={bad("gender") || undefined}>
        <p className={styles.regLabel}>Sex</p>
        <OptionCards label="Sex" layout="group">
          <OptionCard name="gender" checked={gender === "F"} onChange={() => setGender("F")} title="Female" />
          <OptionCard name="gender" checked={gender === "M"} onChange={() => setGender("M")} title="Male" />
        </OptionCards>
        {bad("gender") && <p className={`${styles.authMsg} ${styles.authBad}`}>Choose your sex</p>}
      </div>
      <FloatInput
        name="email"
        type="email"
        label="Email"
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
        name="tel-national"
        type="tel"
        label="Phone (US, +1)"
        placeholder="(212) 555-0100"
        value={phone}
        onChange={(v) => setPhone(maskUsPhone(v))}
        inputMode="tel"
        autoComplete="tel-national"
        error={bad("phone")}
        hint={hint("phone")}
      />
      <div className={styles.regRow}>
        <FloatInput name="address-level2" label="City" value={city} onChange={setCity} autoComplete="address-level2" error={bad("city")} hint={hint("city")} />
        <StateCombobox options={US_STATES} name="address-level1" value={state} onChange={setState} error={bad("state")} hint={hint("state")} />
      </div>
      <FloatInput
        name="new-password"
        type="password"
        reveal={{ show: "Show password", hide: "Hide password" }}
        label="Create a password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        error={bad("password")}
        hint={hint("password") ?? "At least 6 characters, with a number or symbol"}
      />

      {/* консультант: без приглашения — по желанию (иначе подберёт сайт); не подобрал — обязателен */}
      {!refId && (
        <div className={`${styles.regBox} ${styles.regGap}`}>
          <p className={styles.regBoxText}>
            {needSponsor
              ? "Enter the Coral ID or phone number of the consultant who referred you."
              : "Were you referred by a club member? Enter their Coral ID — or leave it empty and we’ll match you with a consultant near you."}
          </p>
          {
            <FloatInput
              name="sponsor"
              label="Consultant’s Coral ID or phone (optional)"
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
                  {busy === "sponsor" ? "…" : "Find"}
                </button>
              }
            />
          }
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

      <div className={`${styles.regField} ${styles.regGapS}`}>
        <p className={styles.regLabel}>Language to talk with your consultant</p>
        <OptionCards label="Language of communication" layout="group">
          {LANGS.map((l) => (
            <OptionCard key={l.id} name="language" checked={language === l.id} onChange={() => setLanguage(l.id)} title={l.label} />
          ))}
        </OptionCards>
      </div>

      <div className={styles.regGapS}>
        <Checkbox name="subscribe" checked={subscribe} onChange={setSubscribe}>
          I agree to receive emails and texts about new products, special offers, events and services
        </Checkbox>
      </div>
      <Checkbox name="agree" checked={agree} onChange={setAgree} attention={bad("agree")}>
        <span>
          I accept the{" "}
          <a href={`${SITE}/faq/terms/`} target="_blank" rel="noopener noreferrer">
            Terms of Registration and Use
          </a>{" "}
          and the{" "}
          <a href={`${SITE}/faq/privacy/`} target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </a>
        </span>
      </Checkbox>

      {msg.text && (
        <p className={`${styles.authMsg} ${msg.bad ? styles.authBad : ""}`} role="status">
          {msg.text}
        </p>
      )}
      <Button className={styles.regGap} variant="primary" block type="submit" disabled={busy === "create"}>
        {busy === "create" ? "Creating your account…" : "Join the Club"}
      </Button>
    </form>
  );
}
