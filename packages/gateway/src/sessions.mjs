// Где шлюз держит сессию магазина (куки PHPSESSID и др. для страниц на другом домене).
//
//  - Cloudflare Worker: KV (привязка SESSIONS), ключ — случайный sid из 48 hex;
//  - Яндекс Cloud Functions (и любой хостинг без хранилища): сессия зашифрована (AES-GCM, секрет SESSION_KEY —
//    64 hex) и лежит у самого покупателя как sid; изменилась — шлюз отдаёт новый sid в заголовке x-lk-sid.
//    Отдельная база не нужна, нагрузка на хранилище — ноль; прочитать или подделать сессию без ключа нельзя.
//
// Сессия живёт час с последнего обращения (TTL). Токены и куки нигде не логируются.
export const TTL = 3600;

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const kv = (ns) => ({
  async create(data) {
    const sid = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await ns.put(sid, JSON.stringify(data), { expirationTtl: TTL });
    return sid;
  },
  async read(sid) {
    if (!/^[0-9a-f]{48}$/.test(sid)) return null;
    const v = await ns.get(sid);
    return v ? JSON.parse(v) : null;
  },
  /** пишем, только если куки изменились: у KV мало записей в сутки на бесплатном тарифе; sid тот же */
  async write(sid, data, changed) {
    if (changed) await ns.put(sid, JSON.stringify(data), { expirationTtl: TTL });
    return null;
  },
});

let keyCache = null;
async function aesKey(hex) {
  if (keyCache?.hex === hex) return keyCache.key;
  const raw = Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
  if (raw.length !== 32) throw new Error("SESSION_KEY — 64 шестнадцатеричных символа");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  keyCache = { hex, key };
  return key;
}

const sealed = (hex) => {
  const seal = async (data) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new TextEncoder().encode(JSON.stringify({ ...data, exp: Date.now() + TTL * 1000 }));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(hex), body);
    const out = new Uint8Array(12 + ct.byteLength);
    out.set(iv, 0);
    out.set(new Uint8Array(ct), 12);
    return `s1.${b64u(out)}`;
  };
  return {
    create: seal,
    async read(sid) {
      if (!/^s1\.[A-Za-z0-9_-]{40,8000}$/.test(sid)) return null;
      try {
        const raw = unb64u(sid.slice(3));
        const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await aesKey(hex), raw.slice(12));
        const data = JSON.parse(new TextDecoder().decode(pt));
        if (!data || typeof data.exp !== "number" || data.exp < Date.now()) return null;
        return data;
      } catch {
        return null; // чужой, повреждённый или подделанный ключ
      }
    },
    /** новый sid — когда куки изменились или до конца часа меньше половины (продлеваем, пока покупатель на сайте) */
    async write(_sid, data, changed) {
      const left = (data.exp ?? 0) - Date.now();
      if (!changed && left > (TTL * 1000) / 2) return null;
      const { exp: _exp, ...rest } = data;
      void _exp;
      return seal(rest);
    },
  };
};

/** Хранилище сессий по окружению: есть KV — KV, иначе зашифрованный sid (нужен SESSION_KEY). */
export function sessionsFor(env) {
  if (env.SESSIONS && typeof env.SESSIONS.get === "function") return kv(env.SESSIONS);
  if (!env.SESSION_KEY) throw new Error("нет хранилища сессий: SESSIONS (KV) или SESSION_KEY");
  return sealed(String(env.SESSION_KEY).trim());
}
