/**
 * Сайт магазина России (coralclub.ru): регистрация, расчёт доставки. На тестовом стенде (GitHub Pages) страница не
 * может держать сессию сайта — её держит шлюз (гостевая сессия coralclub.ru); на домене Coral Club — сам браузер.
 */
import { gatewayEndpoint, nextGatewaySid } from "@/lib/lk/config";
import { ruOnDomain, siteFetch } from "./domain";
import { MARKET } from "./market";

const SITE = MARKET.siteHost;
const SID_KEY = "ru_reg_sid";


const read = () => {
  try {
    return window.sessionStorage.getItem(SID_KEY);
  } catch {
    return null;
  }
};
const save = (sid: string | null) => {
  try {
    if (sid) window.sessionStorage.setItem(SID_KEY, sid);
    else window.sessionStorage.removeItem(SID_KEY);
  } catch {
    /* вкладка без хранилища — сессия на одну загрузку */
  }
};

let opening: Promise<string> | null = null;
async function session(fresh = false): Promise<string> {
  const have = fresh ? null : read();
  if (have) return have;
  opening ??= fetch(gatewayEndpoint("/session/guest"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ site: SITE }),
    // не висеть: телефон в плохой сети (или с VPN) иначе ждёт без конца
    signal: AbortSignal.timeout(10_000),
  })
    .then(async (r) => {
      const j = (await r.json().catch(() => null)) as { sid?: string; error?: string } | null;
      if (!j?.sid) throw new Error(j?.error || `шлюз ответил ${r.status}`);
      save(j.sid);
      return j.sid;
    })
    .finally(() => {
      opening = null;
    });
  return opening;
}

/**
 * Запрос к сайту магазина; JSON ответа или null. На домене Coral Club — напрямую (куки сайта в браузере), на тестовом
 * стенде — через шлюз (истёкшая сессия — одна повторная попытка).
 */
export async function shop<T>(path: string, init: { method?: "GET" | "POST"; form?: Record<string, string> } = {}): Promise<T | null> {
  if (ruOnDomain()) {
    const r = await siteFetch(path, {
      method: init.method ?? "GET",
      headers: { accept: "application/json", ...(init.form ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
      ...(init.form ? { body: new URLSearchParams(init.form).toString() } : {}),
    });
    return (await r.json().catch(() => null)) as T | null;
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const sid = await session(attempt > 0);
    const r = await fetch(gatewayEndpoint(`/shop${path}`), {
      method: init.method ?? "GET",
      headers: {
        "x-lk-sid": sid,
        accept: "application/json",
        ...(init.form ? { "content-type": "application/x-www-form-urlencoded" } : {}),
      },
      ...(init.form ? { body: new URLSearchParams(init.form).toString() } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 401) {
      save(null);
      continue;
    }
    // Яндекс: обновлённый ключ сессии (куки магазина изменились или продление)
    const next = nextGatewaySid(r);
    if (next) save(next);
    const text = await r.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }
  return null;
}

