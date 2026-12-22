/** Кабинет (/lk): куда идут его запросы. Сами адреса живут в общем пакете @coral/api. */
import { configureApi } from "@coral/api";

configureApi({
  production: process.env.NODE_ENV === "production",
  // локально: NEXT_PUBLIC_GATEWAY_URL=http://localhost:8787 (npm run dev:gateway); пусто — развёрнутый Worker
  // магазин США (NEXT_PUBLIC_MARKET=us) — всегда шлюз на Cloudflare (lib/ru/market: US_GATEWAY), Яндекс — для России
  gateway: process.env.NEXT_PUBLIC_MARKET === "us" ? "https://coral-lk-checkout.bogdan787878.workers.dev" : (process.env.NEXT_PUBLIC_GATEWAY_URL ?? ""),
});

export { CC4_BASE, GATEWAY_URL, LEGACY_LK_URL, LOGIN_URL, cc4Base, gatewayEndpoint, gatewayUrl, nextGatewaySid } from "@coral/api";
