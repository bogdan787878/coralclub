"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cc4 } from "@coral/api";
import { Icon } from "@/components/ui";
import { RU_BASE } from "@/lib/ru/shop";
import { useRuCity } from "@/lib/ru/city";
import { setSearchQuery, useSearchQuery } from "@/lib/ru/searchQuery";
import { openRuCity } from "./RuCity";
import { RuLogo } from "./RuLogo";
import { pointsWord } from "./RuPoints";
import styles from "./RuPhoneHeader.module.css";

const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const CACHE = "ru_lo_points";
const TTL = 5 * 60_000;

/**
 * Баллы участника из кабинета — личный объём (ЛО) текущего месяца: `volumePersonal` из GET /account/dashboard
 * (то же, что в кабинете, плитка рангов). Запоминаем во вкладке на 5 минут: шапка живёт между переходами, а при
 * перезагрузке страницы не дёргаем кабинет заново.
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
    cc4<{ data?: { volumePersonal?: unknown } }>("/account/dashboard")
      .then((r) => {
        const v = Number(String(r?.json?.data?.volumePersonal ?? "").replace(/\s/g, "").replace(",", "."));
        if (!alive || !r?.ok || !Number.isFinite(v)) return;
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
        placeholder="Название, состав или что беспокоит"
        aria-label="Поиск по магазину"
        value={q}
        onChange={(e) => setSearchQuery(e.target.value)}
      />
      {q && (
        <button
          type="button"
          className={styles.clear}
          aria-label="Очистить"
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
        <button type="button" className={styles.city} onClick={openRuCity} aria-label={city ? `Город: ${city.city}. Изменить` : "Выбрать город"}>
          <Icon name="pin" size={18} />
          <span className={styles.cityName}>{city?.city ?? "Выберите город"}</span>
          <span className={styles.chev} aria-hidden="true">
            <Icon name="next" size={12} />
          </span>
        </button>
        {member && points !== null && (
          <span className={styles.points} aria-label={`${fmt(points)} ${pointsWord(points)} в этом месяце`} title={`Личный объём в этом месяце: ${fmt(points)} ${pointsWord(points)}`}>
            <span className={styles.gem}>
              <Icon name="gem" size={14} />
            </span>
            {fmt(points)}
          </span>
        )}
      </div>
      <div className={styles.row}>
        {searching ? (
          <>
            <button type="button" className={styles.back} onClick={onCloseSearch} aria-label="Закрыть поиск">
              <Icon name="back" size={24} />
            </button>
            <SearchField />
          </>
        ) : (
          <>
            <Link href={`${RU_BASE}/`} className={styles.logo} aria-label="Coral Club — на главную">
              <RuLogo />
            </Link>
            <Link href={`${RU_BASE}/search/`} className={styles.search}>
              <Icon name="search" size={20} />
              <span>Найти товары</span>
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
