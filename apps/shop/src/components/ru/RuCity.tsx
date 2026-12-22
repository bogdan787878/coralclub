"use client";

import { nb } from "@/lib/ru/typo";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, FloatInput, Icon, Sheet } from "@/components/ui";
import type { CitySuggestion } from "@/lib/addressSearch";
import { track } from "@/lib/analytics";

/** Поиск городов Google — по требованию (открыли выбор города), не в общем JS страницы. */
const loadPlaces = () => import("@/lib/addressSearch");
import {
  POPULAR,
  autoGeolocateRuCity,
  chooseRuCity,
  cityByGeolocation,
  cityFromComponents,
  detectRuCity,
  placesReady,
  sameCity,
  searchLocalCities,
  useRuCity,
  useRuCityState,
  type RuCity,
} from "@/lib/ru/city";
import styles from "./Ru.module.css";
import { L, MARKET } from "@/lib/ru/market";

const OPEN = "cc:ru:city:open";
const ASKED = "ru_city_asked";

/** Открыть выбор города (из шапки, из шторки наличия на странице товара). */
export const openRuCity = () => window.dispatchEvent(new Event(OPEN));

/** Кнопка города в шапке: открывает выбор. */
export function RuCityButton() {
  const city = useRuCity();
  return (
    <button
      type="button"
      className={styles.cityBtn}
      onClick={openRuCity}
      aria-label={city ? L(`Город: ${city.city}. Изменить`, `Location: ${city.city}. Change`) : L("Выбрать город", "Choose location")}
    >
      <Icon name="pin" size={18} />
      <span>{city?.city ?? L("Город", "Location")}</span>
    </button>
  );
}

type Row = {
  key: string;
  city: string;
  area: string;
  pick: () => Promise<RuCity | null>;
};

/**
 * Город магазина — шторка снизу (на вебе панель справа). На главной при первом заходе: «Ваш город — X?»
 * (X — по IP), «Да, верно» / «Выбрать другой». Выбор: поиск города (Google Places, без ключа — по списку),
 * «Определить по геолокации», частые города. От города зависят наличие и доставка.
 */
export function RuCitySheet({ isHome }: { isHome: boolean }) {
  const state = useRuCityState();
  const city = useRuCity();
  // "auto": пока человек ничего не нажал — спросить на главной, если город не подтверждён и в этой вкладке не спрашивали
  const [mode, setMode] = useState<"auto" | "closed" | "confirm" | "pick">(
    "auto",
  );
  const [askedBefore] = useState(() => {
    try {
      return (
        typeof window !== "undefined" &&
        Boolean(window.sessionStorage.getItem(ASKED))
      );
    } catch {
      return false;
    }
  });
  // геолокация при первом заходе: пока браузер спрашивает разрешение — шторку «Ваш город?» не показываем
  const [geo, setGeo] = useState<"wait" | "done">("wait");
  const shownMode =
    mode === "auto"
      ? isHome && state && !state.chosen && !askedBefore && geo === "done"
        ? "confirm"
        : "closed"
      : mode;

  const [query, setQuery] = useState("");
  const [google, setGoogle] = useState<{ q: string; rows: Row[] } | null>(null);
  const [places, setPlaces] = useState<boolean | null>(null);
  const session = useRef<unknown>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  // догадка по IP — один раз, если город ещё не известен; сразу — геолокация (нативный баннер разрешения браузера):
  // разрешили — город выбран, не спрашиваем; отказ — остаётся догадка по IP и «Ваш город — …?»
  useEffect(() => {
    void detectRuCity();
    let alive = true;
    // на баннер могут не ответить — через 8 с показываем вопрос; разрешат позже — город выберется, шторка закроется
    const auto = autoGeolocateRuCity()
      .then((c) => {
        if (c) track("city_select", { city: c.city, area: c.area, method: "auto_geo" });
        return c;
      })
      .catch(() => null);
    Promise.race([auto, new Promise((r) => setTimeout(r, 8000))]).finally(
      () => alive && setGeo("done"),
    );
    return () => {
      alive = false;
    };
  }, []);

  // спросили — больше в этой вкладке не спрашивать
  useEffect(() => {
    if (shownMode !== "confirm" || mode !== "auto") return;
    try {
      window.sessionStorage.setItem(ASKED, "1");
    } catch {
      /* без хранилища */
    }
  }, [shownMode, mode]);

  useEffect(() => {
    const open = () => {
      track("city_picker_open", {});
      setMode("pick");
    };
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);

  const close = useCallback(() => {
    setMode("closed");
    setQuery("");
    setMsg("");
    session.current = null;
  }, []);

  const choose = useCallback(
    (c: RuCity, method: string) => {
      track("city_select", { city: c.city, area: c.area, method, changed: city && sameCity(city, c) ? "no" : "yes" });
      chooseRuCity(c);
      close();
    },
    [close, city],
  );

  // поиск: Google Places по сессии ввода, без ключа (или если Google отказал) — список городов
  const q = query.trim();
  useEffect(() => {
    if (shownMode !== "pick") return;
    let alive = true;
    if (places === null)
      void placesReady().then((ok) => alive && setPlaces(ok));
    if (!q || !places) {
      return () => {
        alive = false;
      };
    }
    const t = setTimeout(async () => {
      try {
        const g = await loadPlaces();
        session.current ??= await g.newSession();
        const found = await g.suggestCities(q, session.current, MARKET.country, MARKET.language);
        if (!alive) return;
        setGoogle({
          q,
          rows: found.map((s: CitySuggestion, i) => ({
            key: `g:${i}:${s.main}|${s.secondary}`,
            city: s.main,
            area: s.secondary.replace(/,?\s*(Россия|USA)$/, ""),
            pick: async () => {
              const c = cityFromComponents(await (await loadPlaces()).cityComponents(s));
              session.current = null; // выбор закрывает сессию ввода Google
              return c;
            },
          })),
        });
      } catch {
        if (alive) setPlaces(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [shownMode, q, places]);

  const localRows = (text: string): Row[] =>
    searchLocalCities(text).map((c) => ({
      key: `l:${c.city}|${c.area}`,
      city: c.city,
      area: c.area,
      pick: async () => c,
    }));
  // Google — пока ждём ответа на новый запрос, остаются прежние подсказки
  const rows = !q || !places ? localRows(q) : (google?.rows ?? []);

  const pickRow = async (r: Row) => {
    setBusy(r.key);
    setMsg("");
    const c = await r.pick().catch(() => null);
    setBusy("");
    if (c) choose(c, q ? "search" : "list");
    else setMsg(L("Этот город не в России — выберите город России.", "This city isn’t in the US — choose a US city."));
  };

  const locate = async () => {
    setBusy("geo");
    setMsg("");
    try {
      const c = await cityByGeolocation();
      if (c) choose(c, "geo_button");
      else setMsg(L("Похоже, вы не в России. Выберите город из списка.", "Looks like you’re outside the US. Choose a city from the list."));
    } catch (e) {
      setMsg(
        e instanceof Error ? e.message : L("Не удалось определить местоположение", "Couldn’t detect your location"),
      );
    } finally {
      setBusy("");
    }
  };

  if (!city) return null;

  // без запроса: текущий город (если его нет среди частых) и частые города
  const here: Row = {
    key: `c:${city.city}|${city.area}`,
    city: city.city,
    area: city.area,
    pick: async () => city,
  };
  const shown =
    !q && !POPULAR.some((c) => sameCity(c, city)) ? [here, ...rows] : rows;

  if (shownMode === "confirm") {
    return (
      <Sheet
        open
        onClose={close}
        title={L(`Ваш город — ${city.city}?`, `Is your city ${city.city}?`)}
        closeLabel={L("Закрыть", "Close")}
      >
        <p className={styles.cityText}>
          {L(nb("Покажем сроки и условия доставки в ваш город"), "We’ll show shipping times and terms for your location")}
        </p>
        <div className={styles.cityActions}>
          <Button variant="primary" block onClick={() => choose(city, "confirm")}>
            {L("Да, верно", "Yes, that’s right")}
          </Button>
          <Button variant="secondary" block onClick={() => setMode("pick")}>
            {L("Выбрать другой", "Choose another")}
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={shownMode === "pick"}
      onClose={close}
      title={L("Выберите город", "Choose your city")}
      closeLabel={L("Закрыть", "Close")}
    >
      <div className={styles.cityPick}>
        <p className={styles.cityText}>
          {L(nb("Покажем сроки и условия доставки в ваш город"), "We’ll show shipping times and terms for your location")}
        </p>
        <FloatInput
          name="ru-city"
          type="search"
          label={L("Город", "City")}
          placeholder={L("Начните вводить название", "Start typing a city")}
          value={query}
          onChange={setQuery}
          autoComplete="off"
        />
        <button
          type="button"
          className={styles.cityLocate}
          onClick={locate}
          disabled={busy === "geo"}
        >
          <Icon name="pin" size={18} />
          {busy === "geo" ? L("Определяем…", "Detecting…") : L("Определить по геолокации", "Use my location")}
        </button>
        {msg && (
          <p className={`${styles.authMsg} ${styles.authBad}`} role="status">
            {msg}
          </p>
        )}
        <ul className={styles.cityList}>
          {rows.length === 0 && q && (!places || google?.q === q) && (
            <li className={styles.cityEmpty}>{L("Город не найден", "City not found")}</li>
          )}
          {shown.map((r) => {
            const current = sameCity(r, city);
            return (
              <li key={r.key}>
                <button
                  type="button"
                  className={styles.cityRow}
                  aria-current={current || undefined}
                  disabled={Boolean(busy)}
                  onClick={() => (current ? close() : pickRow(r))}
                >
                  <span>
                    <strong>{r.city}</strong>
                    {r.area && r.area !== r.city && <small>{r.area}</small>}
                  </span>
                  {busy === r.key ? (
                    <span className={styles.citySpin}>…</span>
                  ) : current ? (
                    <Icon name="check" size={18} />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}
