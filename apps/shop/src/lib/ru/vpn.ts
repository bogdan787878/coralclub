"use client";

import { useEffect, useState } from "react";
import { trackOnce, track } from "@/lib/analytics";

/**
 * Похоже ли, что у покупателя включён VPN (для предупреждения на оформлении: с VPN API Coral Club отвечают медленно
 * или отказывают). Признак — сразу два условия:
 *   1. часовой пояс телефона российский (человек в России, а не за границей);
 *   2. страна по IP — не Россия. Страну знает только запасной шлюз на Cloudflare (`/geo`, request.cf; основной
 *      шлюз в Яндекс.Облаке её не видит). Без VPN из России Cloudflare часто не отвечает — тогда ответа нет и
 *      предупреждения тоже нет (ложных срабатываний меньше).
 * Ответ запоминается во вкладке на 10 минут.
 */
const GEO_URL = "https://coral-lk-checkout.bogdan787878.workers.dev/geo";
const CACHE = "ru_vpn_check";
const TTL = 10 * 60_000;

const RU_TIME_ZONES = new Set([
  "Europe/Moscow", "Europe/Kaliningrad", "Europe/Simferopol", "Europe/Kirov", "Europe/Volgograd", "Europe/Astrakhan",
  "Europe/Saratov", "Europe/Ulyanovsk", "Europe/Samara", "Asia/Yekaterinburg", "Asia/Omsk", "Asia/Novosibirsk",
  "Asia/Barnaul", "Asia/Tomsk", "Asia/Novokuznetsk", "Asia/Krasnoyarsk", "Asia/Irkutsk", "Asia/Chita", "Asia/Yakutsk",
  "Asia/Khandyga", "Asia/Vladivostok", "Asia/Ust-Nera", "Asia/Magadan", "Asia/Sakhalin", "Asia/Srednekolymsk",
  "Asia/Kamchatka", "Asia/Anadyr",
]);

async function check(): Promise<boolean> {
  let tz = "";
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return false;
  }
  if (!RU_TIME_ZONES.has(tz)) return false;
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE) ?? "null") as { v: boolean; at: number } | null;
    if (c && Date.now() - c.at < TTL) return c.v;
  } catch {
    /* без хранилища — спросим */
  }
  let v = false;
  try {
    const r = await fetch(GEO_URL, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(4000) });
    const g = (await r.json().catch(() => null)) as { country?: string } | null;
    v = Boolean(g?.country) && g?.country !== "RU";
  } catch {
    v = false; // нет ответа — скорее всего, без VPN
  }
  try {
    sessionStorage.setItem(CACHE, JSON.stringify({ v, at: Date.now() }));
  } catch {
    /* без кэша */
  }
  return v;
}

/** true — показать предупреждение «похоже, включён VPN». */
export function useVpnSuspected(): boolean {
  const [vpn, setVpn] = useState(false);
  useEffect(() => {
    let alive = true;
    void check().then((v) => {
      if (!alive) return;
      setVpn(v);
      if (v) trackOnce("vpn_notice", () => track("vpn_notice_view", { page_type: "checkout" }));
    });
    return () => {
      alive = false;
    };
  }, []);
  return vpn;
}
