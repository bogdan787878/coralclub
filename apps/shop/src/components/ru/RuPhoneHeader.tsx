"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cc4 } from "@coral/api";
import { tz } from "@/lib/lk/cabinet/format";
import { Icon } from "@/components/ui";
import { RU_BASE } from "@/lib/ru/shop";
import { useRuCity } from "@/lib/ru/city";
import { setSearchQuery, useSearchQuery } from "@/lib/ru/searchQuery";
import { openRuCity } from "./RuCity";
import { RuLogo } from "./RuLogo";
import { pointsWord } from "./RuPoints";
import styles from "./RuPhoneHeader.module.css";
import { L } from "@/lib/ru/market";

const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const CACHE = "ru_transfer_points";
const TTL = 5 * 60_000;

/**
 * Баллы участника из кабинета — трансферный счёт: баллы текущего (последнего) месяца, `balanceMonth` из
 * GET /personal-new/transfer/month (то же, что «Трансферный счёт» в кабинете, useCabinet). Запоминаем во вкладке
 * на 5 минут: шапка живёт между переходами, а при перезагрузке страницы не дёргаем кабинет заново.
 */
function useMemberPoints(member: boolean | null): number | null {
  const [points, setPoints] = useState<number | null>(null);
  useEffect(() => {
    if (!member) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- вышли из клуба: баллов нет
      setPoints(null);
      return;
    }
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE) ?? "null") as { v: number; at: number } | null;
      if (c && Date.now() - c.at < TTL) return setPoints(c.v);
    } catch {
      /* нет хранилища — спросим кабинет */
    }
    let alive = true;
    cc4<{ data?: { item?: { month: string | number; balanceMonth?: number | string }[] } }>(`/personal-new/transfer/month?timeZone=${encodeURIComponent(tz())}`)
      .then((r) => {
        if (!alive || !r?.ok) return;
        // последний месяц — первым (как в кабинете); месяцев нет — 0
        const last = [...(r.json?.data?.item ?? [])].sort((a, b) => (String(a.month) < String(b.month) ? 1 : -1))[0];
        const v = Number(String(last?.balanceMonth ?? 0).replace(/\s/g, "").replace(",", "."));
        if (!Number.isFinite(v)) return;
        setPoints(v);
        try {
          sessionStorage.setItem(CACHE, JSON.stringify({ v, at: Date.now() }));
        } catch {
          /* без кэша */
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [member]);
  return points;
}

/** Поле поиска в шапке на странице поиска: запрос общий со страницей (выдача обновляется на лету), сразу в фокусе. */
function SearchField() {
  const q = useSearchQuery();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <form
      className={styles.search}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        input.current?.blur();
      }}
    >
      <Icon name="search" size={20} />
      <input
        ref={input}
        className={styles.input}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        placeholder={L("Найти продукты", "Find products")}
        aria-label={L("Поиск по магазину", "Search the shop")}
        value={q}
        onChange={(e) => setSearchQuery(e.target.value)}
      />
      {q && (
        <button
          type="button"
          className={styles.clear}
          aria-label={L("Очистить", "Clear")}
          onClick={() => {
            setSearchQuery("");
            input.current?.focus();
          }}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </form>
  );
}

/**
 * Шапка магазина на телефоне: мягкий зелёный градиент, низ прямой. Сверху — город (открывает выбор) и баллы
 * участника из кабинета; ниже — логотип и строка поиска (ведёт на страницу поиска). На странице поиска вместо
 * логотипа — «назад» (туда, откуда пришли), а строка поиска — само поле ввода.
 */
export function RuPhoneHeader({ member, searching = false, onCloseSearch }: { member: boolean | null; searching?: boolean; onCloseSearch?: () => void }) {
  const city = useRuCity();
  const points = useMemberPoints(member);
  return (
    <header className={styles.head}>
      <div className={styles.top}>
        <button type="button" className={styles.city} onClick={openRuCity} aria-label={city ? L(`Город: ${city.city}. Изменить`, `Location: ${city.city}. Change`) : L("Выбрать город", "Choose location")}>
          <Icon name="pin" size={16} />
          <span className={styles.cityName}>{city?.city ?? L("Выберите город", "Choose location")}</span>
          <span className={styles.chev} aria-hidden="true">
            <Icon name="next" size={10} />
          </span>
        </button>
        {member && points !== null && (
          <span className={styles.points} aria-label={L(`Трансферный счёт: ${fmt(points)} ${pointsWord(points)}`, `Transfer account: ${fmt(points)} ${pointsWord(points)}`)} title={L(`Трансферный счёт: ${fmt(points)} ${pointsWord(points)}`, `Transfer account: ${fmt(points)} ${pointsWord(points)}`)}>
            <span className={styles.gem}>
              <Icon name="gem" size={12} />
            </span>
            {fmt(points)}
          </span>
        )}
      </div>
      <div className={styles.row}>
        {searching ? (
          <>
            <button type="button" className={styles.back} onClick={onCloseSearch} aria-label={L("Закрыть поиск", "Close search")}>
              <Icon name="back" size={24} />
            </button>
            <SearchField />
          </>
        ) : (
          <>
            <Link href={`${RU_BASE}/`} className={styles.logo} aria-label={L("Coral Club — на главную", "Coral Club — home")}>
              <RuLogo />
            </Link>
            <Link href={`${RU_BASE}/search/`} className={styles.search}>
              <Icon name="search" size={20} />
              <span>{L("Найти продукты", "Find products")}</span>
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
