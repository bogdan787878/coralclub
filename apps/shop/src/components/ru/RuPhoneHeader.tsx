"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cc4 } from "@coral/api";
import { Icon } from "@/components/ui";
import { RU_BASE } from "@/lib/ru/shop";
import { useRuCity } from "@/lib/ru/city";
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

/**
 * Шапка магазина на телефоне (эксперимент): мягкий зелёный градиент со скруглением снизу. Сверху — город
 * (открывает выбор) и баллы участника из кабинета; ниже — логотип и строка поиска (ведёт на страницу поиска).
 */
export function RuPhoneHeader({ member }: { member: boolean | null }) {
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
        <Link href={`${RU_BASE}/`} className={styles.logo} aria-label="Coral Club — на главную">
          <RuLogo />
        </Link>
        <Link href={`${RU_BASE}/search/`} className={styles.search}>
          <Icon name="search" size={20} />
          <span>Найти товары</span>
        </Link>
      </div>
    </header>
  );
}
