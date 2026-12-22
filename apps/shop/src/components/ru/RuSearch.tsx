"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createSearch, type Search, type SearchDoc } from "@coral/search";
import { Container } from "@/components/ui";
import { useRuPrices } from "@/lib/ru/live";
import { track, trackOnce } from "@/lib/analytics";
import { searchQueryNow, setSearchQuery, useSearchQuery } from "@/lib/ru/searchQuery";
import { RU_BASE, RU_PRODUCTS, ruProductByCode, ruVariant, type RuProduct } from "@/lib/ru/shop";
import { RuCard } from "./RuCards";
import grid from "./RuCatalog.module.css";
import styles from "./RuSearch.module.css";
import { L } from "@/lib/ru/market";

/** Частые запросы — пока ничего не введено. */
const POPULAR = L(
  ["Энергия", "Плохо сплю", "Коллаген", "Магний", "Детокс", "Иммунитет", "Для суставов", "Без глютена"],
  ["Energy", "Sleep", "Collagen", "Magnesium", "Detox", "Immunity", "Joints", "Gluten-free"],
);

type Extra = { code: number; en: string; terms: string[]; ingredients: string[]; text: string };

/** Индекс поиска: товары каталога + то, что знает канон (content/ru/search.json — грузится только здесь). */
let engine: Promise<Search> | null = null;
function loadEngine(): Promise<Search> {
  // условие — на process.env прямо здесь: сборщик выбрасывает чужой индекс
  engine ??= (process.env.NEXT_PUBLIC_MARKET === "us" ? import("../../../content/us/search.json") : import("../../../content/ru/search.json")).then((m) => {
    const extra = new Map((m.default as Extra[]).map((e) => [e.code, e]));
    // фасовки (курс, 3 коробки масок, вкусы шейка) — отдельными строками: в каталоге их нет, в поиске есть
    const docs: SearchDoc[] = RU_PRODUCTS.flatMap((p) => {
      const e = extra.get(p.code);
      const other = new Set(p.variants.filter((v) => v.code !== p.code).map((v) => v.code));
      const doc = (id: number, title: string, pack: string, codes: number[]): SearchDoc => ({
        id: String(id),
        title,
        aliases: [e?.en ?? "", ...(e?.terms ?? []), pack].filter(Boolean),
        codes: codes.map(String),
        ingredients: e?.ingredients ?? [],
        domains: p.domains,
        phases: p.phase,
        feats: p.feat,
        forms: p.formGroup ? [p.formGroup] : [],
        text: e?.text ?? "",
      });
      return [
        doc(p.code, p.name, p.pack, p.codes.filter((c) => !other.has(c))),
        ...p.variants.filter((v) => other.has(v.code)).map((v) => doc(v.code, v.option ? v.name : p.name, v.pack, [v.code])),
      ];
    });
    return createSearch(docs);
  });
  return engine;
}

/**
 * Поиск магазина России (движок — пакет @coral/search): по названию, артикулу и составу, с опечатками и
 * неверной раскладкой, по намерению («плохо сплю» → сон и стресс) и со стоп-словами БАД (болезни — без товаров,
 * лечение — предупреждение). Запрос в адресе: /search/?q=магний.
 */
export function RuSearch() {
  const prices = useRuPrices();
  const [search, setSearch] = useState<Search | null>(null);
  // запрос — общий с полем в шапке (веб)
  const q = useSearchQuery();
  const setQ = setSearchQuery;

  useEffect(() => {
    let alive = true;
    loadEngine().then((s) => alive && setSearch(s));
    const fromUrl = new URLSearchParams(window.location.search).get("q") ?? "";
    // из адреса — если в поле ещё нет этого (в шапке могли успеть допечатать)
    if (fromUrl) {
      const cur = searchQueryNow();
      if (!cur.startsWith(fromUrl)) setSearchQuery(fromUrl);
    }
    return () => {
      alive = false;
    };
  }, []);

  // запрос — в адрес (назад возвращает к выдаче)
  useEffect(() => {
    const t = setTimeout(() => {
      const url = new URL(window.location.href);
      if (q.trim()) url.searchParams.set("q", q.trim());
      else url.searchParams.delete("q");
      window.history.replaceState(null, "", url);
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const result = useMemo(() => (search && q.trim() ? search.search(q) : null), [search, q]);
  const products = useMemo(() => {
    // строка поиска — товар в своей фасовке (подпись фасовки, цена, ссылка на неё)
    const list = (result?.ids ?? [])
      .map((id) => {
        const p = ruProductByCode(id);
        return p && ruVariant(p, Number(id));
      })
      .filter((p): p is RuProduct => Boolean(p));
    const sold = (p: RuProduct) => {
      const l = prices.get(p.code);
      return !l || (l.available && l.club !== null);
    };
    // запрос целиком в названии («корал майн», «коралмайн» → Корал-Майн, Корал-Майн Сильвер) — выше всего, даже если
    // товара нет в наличии: иначе точное совпадение уходит под непохожие наборы. Дальше: отдельные товары — до
    // наборов, в наличии — до отсутствующих (в остальном порядок поиска)
    const compact = (t: string) => t.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, "");
    const words = q.toLowerCase().replace(/ё/g, "е").split(/[^a-zа-я0-9]+/).filter((w) => w.length >= 2);
    const named = (p: RuProduct) => words.length > 0 && words.every((w) => compact(p.name).includes(w));
    const rank = (p: RuProduct) => (named(p) ? 0 : 4) + (p.set ? 2 : 0) + (sold(p) ? 0 : 1);
    return list
      .map((p, i) => ({ p, i }))
      .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
      .map((x) => x.p);
  }, [result, prices, q]);

  // запрос — `search` и `view_search_results` (или `search_no_results`), когда человек перестал печатать
  const term = q.trim();
  const found = result ? result.ids.length : null;
  useEffect(() => {
    if (!term || found === null) return;
    const t = setTimeout(() => {
      trackOnce(`search:${term.toLowerCase()}`, () => {
        track("search", { search_term: term });
        track(found ? "view_search_results" : "search_no_results", { search_term: term, results_count: found });
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [term, found]);


  return (
    <main className={styles.page} data-analytics-location="search">
      <Container>
        {/* поле поиска — в шапке (на телефоне — шапка магазина RuPhoneHeader, на вебе — шапка Layout): запрос общий */}

        {!q.trim() && (
          <section className={styles.block}>
            <p className={styles.label}>{L("Часто ищут", "Popular searches")}</p>
            <div className={styles.chips}>
              {POPULAR.map((p) => (
                <button key={p} type="button" className={styles.chip} onClick={() => (track("search_suggestion_click", { search_term: p }), setQ(p))} data-analytics-id="search_popular_chip">
                  {p}
                </button>
              ))}
            </div>
          </section>
        )}


        {result && (
          <>
            {result.notice && (
              <div className={`${styles.notice} ${result.status === "blocked" ? styles.noticeStrong : ""}`} role="note">
                {result.notice}
              </div>
            )}
            {result.understood && (
              <p className={styles.note}>
                {L("Показываем результаты по запросу", "Showing results for")} «{result.understood}»
              </p>
            )}
            {result.status === "ok" &&
              (products.length ? (
                <>
                  <p className={styles.count}>
                    {result.partial ? L("Точных совпадений нет — похожие продукты", "No exact matches — similar products") : L(`Найдено: ${products.length}`, `Found: ${products.length}`)}
                  </p>
                  <ul key={result.ids.join(",")} className={`${grid.grid} ${styles.results}`} data-analytics-list="search" data-analytics-list-name={L("Поиск", "Search")} data-analytics-list-items={products.map((p) => p.code).join(",")}>
                    {products.map((p, i) => (
                      <li key={p.code}>
                        <RuCard p={p} index={i + 1} eager={i < 4} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className={styles.block}>
                  <p className={styles.note}>{L("Ничего не нашли. Попробуйте иначе или загляните в каталог.", "Nothing found. Try different words or browse the catalog.")}</p>
                  <Link className={`${styles.chip} ${styles.chipIntent}`} href={`${RU_BASE}/catalog/`}>
                    {L("Каталог →", "Catalog →")}
                  </Link>
                </div>
              ))}
          </>
        )}
      </Container>
    </main>
  );
}
