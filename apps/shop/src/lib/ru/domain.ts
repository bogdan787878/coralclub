"use client";

/**
 * Магазин России на домене Coral Club (сборка для передачи: coralclub.ru/landings/newdesign/). Страница и сайт
 * магазина — один домен, поэтому шлюз (Cloudflare Worker, packages/gateway) не нужен: запросы к сайту идут напрямую,
 * с куками сайта в браузере. Шлюз остаётся только у тестового стенда (GitHub Pages, localhost).
 *
 * Сессия сайта для участника открывается так же, как её открывает шлюз: API кабинета по токену входа отдаёт ссылку
 * web_views (`url`, `access_token`), сайт по ней с заголовком `x-access-token` открывает сессию участника — здесь
 * браузер сам получает куки. Признак успеха (как у шлюза): /sv-api/profiles отвечает не 401.
 */
import { cc4, getToken } from "@coral/api";
import type { ShopTransport } from "@coral/api/shop";

/** Хост сайта магазина России. */
export const RU_SHOP_HOST = "coralclub.ru";

/** Страница открыта на домене магазина (coralclub.ru, www.coralclub.ru): без шлюза. */
export function ruOnDomain(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === RU_SHOP_HOST || h.endsWith(`.${RU_SHOP_HOST}`);
}

/** Запрос к сайту магазина с этой страницы: тот же домен, куки сайта. */
export const siteFetch = (url: string, init: RequestInit = {}) => fetch(url, { credentials: "same-origin", cache: "no-store", ...init });

/** Открыть сессию сайта для вошедшего участника. Ошибка — причина (без токенов и ссылок). */
export async function openRuSiteSession(): Promise<void> {
  if (!getToken()) throw new Error("участник не вошёл");
  const r = await cc4<{ data?: { url?: string; access_token?: string } }>("/web_views/checkout_new");
  const link = r.json?.data;
  if (!link?.url || !link.access_token) throw new Error(r.ok ? "API кабинета не дал ссылку сессии" : `API кабинета ответил ${r.status || "нет связи"}`);
  const url = new URL(link.url, window.location.href);
  const headers = { "x-access-token": link.access_token, accept: "text/html,application/json,*/*" };
  if (url.host === window.location.host) await siteFetch(url.href, { headers });
  // ссылка на другой адрес магазина (www., ru.coral.club): запрос с куками; сработает, только если тот сайт
  // пускает этот домен (CORS) — иначе ошибка, и это видно в оформлении
  else if (/(^|\.)(coralclub\.ru|coral\.club)$/.test(url.hostname)) await fetch(url.href, { headers, credentials: "include", cache: "no-store" });
  else throw new Error(`ссылка сессии ведёт на ${url.host}`);
  const check = await siteFetch("/sv-api/profiles?language=ru", { headers: { accept: "application/json" } });
  if (check.status === 401) throw new Error("сайт не открыл сессию участника");
}

/**
 * Транспорт чек-аута на домене: прямые запросы к сайту, перед первым — сессия участника (один раз на загрузку,
 * общая для одновременных запросов). Сайт ответил 401 — сессия истекла: открываем заново и повторяем.
 */
export function ruDomainTransport(): ShopTransport & { reset: () => void } {
  let opened: Promise<void> | null = null;
  const open = () =>
    (opened ??= openRuSiteSession().catch((e) => {
      opened = null;
      throw e;
    }));
  const send = (async (url: string, init: RequestInit) => {
    await open().catch(() => undefined); // без сессии сайт ответит сам (гость / 401) — чек-аут покажет ошибку
    let r = await siteFetch(url, init);
    if (r.status === 401 && (!init.method || init.method === "GET")) {
      opened = null;
      await open().catch(() => undefined);
      r = await siteFetch(url, init);
    }
    return r;
  }) as ShopTransport & { reset: () => void };
  send.warm = () => open();
  send.reset = () => {
    opened = null;
  };
  return send;
}
