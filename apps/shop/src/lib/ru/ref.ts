"use client";

/**
 * Пригласительная ссылка магазина России: главная магазина с ?ref=<Coral ID дистрибьютора> — человек начинает с
 * витрины, а не с анкеты. ref запоминается в браузере (с любой страницы магазина) и подставляется при регистрации
 * (после корзины): новый участник попадает в структуру пригласившего.
 */
import { useEffect, useState } from "react";
import { ensureMember } from "@coral/api";
import { RU_BASE } from "./shop";
import { useRuMember } from "./live";

const KEY = "coralclub.ru.ref";

/** Запомнить ref из адреса страницы, если он есть. */
export function captureRef(): void {
  try {
    const ref = new URLSearchParams(window.location.search).get("ref")?.replace(/\D/g, "") ?? "";
    if (ref) window.localStorage.setItem(KEY, ref);
  } catch {
    /* без хранилища — ref только в этом адресе */
  }
}

/** Coral ID пригласившего: из адреса или запомненный. */
export function savedRef(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("ref")?.replace(/\D/g, "") ?? "";
    return fromUrl || window.localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

/** Личная пригласительная ссылка дистрибьютора в магазин России: на главную, ref запоминается до регистрации. */
export function inviteUrl(memberId: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${window.location.origin}${base}${RU_BASE}/?ref=${encodeURIComponent(memberId)}`;
}

/**
 * Чей Coral ID ставить в ссылку «Поделиться» (любая страница магазина): вошедший участник — свой (кто рассылает
 * ссылки по чатам, к тому и попадают новые участники), гость — того, кто его пригласил (ссылка дальше по цепочке
 * ведёт в ту же структуру). Пусто — некого. Узнаём заранее: «Поделиться» в Safari открывается только сразу по нажатию.
 */
export function useShareRef(): string {
  const member = useRuMember();
  const [ref, setRef] = useState("");
  useEffect(() => {
    if (member === null) return;
    let alive = true;
    if (member) {
      ensureMember()
        .then((id) => alive && setRef(id ? String(id) : ""))
        .catch(() => undefined);
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ref гостя известен только в браузере
      setRef(savedRef());
    }
    return () => {
      alive = false;
    };
  }, [member]);
  return ref;
}

/** Адрес этой страницы с ?ref=<Coral ID> (старый ref в адресе заменяется). */
export function withRef(href: string, ref: string): string {
  if (!ref) return href;
  const u = new URL(href);
  u.searchParams.set("ref", ref);
  return u.toString();
}
