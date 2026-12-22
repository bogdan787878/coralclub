"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TopBar } from "./RuProductView";
import { useEffect, useMemo, useState } from "react";
import { track } from "@/lib/analytics";
import { Button, Container, Heading, Icon, OptionCard, OptionCards, Sheet } from "@/components/ui";
import { loadRuBanners, loadRuHits, loadRuSale, promoSlug, ruBannerTarget, ruProductAt, useRuMember, useRuPrices, useRuSaleInfo, type RuBanner, type RuBannerTarget } from "@/lib/ru/live";
import { ruPriceView } from "@/lib/ru/pricing";
import { RU_BASE, RU_DOMAINS, RU_PRODUCTS, type RuProduct } from "@/lib/ru/shop";
import { RuCard } from "./RuCards";
import { RuPromo } from "./RuPromo";
import promo from "./Ru.module.css";
import styles from "./RuCatalog.module.css";
import { L, MARKET, formLabel, featLabel } from "@/lib/ru/market";

/** Файлы из public/ — с базовым путём сборки (магазин России в корне — пусто). */
const ASSET = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const CATALOG = `${RU_BASE}/catalog/`;

type Sort = "default" | "name" | "cheap" | "dear" | "discount" | "points";
const SORTS: { id: Sort; label: string; member?: true }[] = [
  { id: "name", label: L("По названию", "By name") },
  { id: "cheap", label: L("Сначала дешевле", "Price: low to high") },
  { id: "dear", label: L("Сначала дороже", "Price: high to low") },
  { id: "discount", label: L("По размеру скидки", "Biggest discount") },
  // баллы видит только вошедший член клуба — гостю сортировка по невидимому числу ни к чему
  { id: "points", label: L("По баллам", "Most points"), member: true },
];

/** Значения фильтра со счётчиками (как в Product Master), по убыванию количества. */
function facet(list: RuProduct[], values: (p: RuProduct) => string[]): [string, number][] {
  const n = new Map<string, number>();
  for (const p of list) for (const v of new Set(values(p))) if (v) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], MARKET.htmlLang));
}

const toggle = (set: string[], v: string) => (set.includes(v) ? set.filter((x) => x !== v) : [...set, v]);

/** Фильтр или сортировка, выбранные человеком. */
const filterEvent = (filter_type: string, filter_value: string, on = true) =>
  track(filter_type === "sort" ? "catalog_sort" : "catalog_filter", { filter_type, filter_value, filter_on: on ? "yes" : "no" });

/** Товары акций (блок «Акции» главной сайта) — коды → товары магазина, без повторов. */
const productsOf = (codes: number[]) => [
  ...new Map(
    codes
      .map((c) => ruProductAt(c))
      .filter((p): p is RuProduct => Boolean(p))
      .map((p) => [p.code, p]),
  ).values(),
];

/** Самая большая скидка среди акций: «−20%» → 20. */
const maxOff = (banners: RuBanner[]) =>
  Math.max(0, ...banners.flatMap((b) => b.badges.filter((x) => x.kind === "off").map((x) => Number(x.text.replace(/[^\d]/g, "")) || 0)));

/** Наборы — как блок «Наборы» главной: наборы сайта по их порядку. */
const KITS = RU_PRODUCTS.filter((p) => p.kit > 0).sort((a, b) => a.kit - b.kit);

/** Строки-плашки (?d=…): подборки, а не домены. «Все продукты» — сразу под «Акциями», остальные — внизу плиток. */
const ROWS = [
  { id: "all", label: L("Все продукты", "All products") },
  { id: "sets", label: L("Наборы", "Bundles") },
  { id: "hits", label: L("Хиты продаж", "Best sellers") },
] as const;

/** Хиты продаж (блок «Хиты продаж» главной сайта) — товары магазина по порядку сайта; null — ещё грузятся. */
function useHits() {
  const [hits, setHits] = useState<RuProduct[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadRuHits().then((codes) => alive && setHits(productsOf(codes)));
    return () => {
      alive = false;
    };
  }, []);
  return hits;
}

/**
 * Каталог магазина России. Адрес решает, что показать:
 * - /catalog/ — плитки разделов (как у маркетплейсов): сверху широкая «Акции», ниже 12 доменов здоровья с мятными
 *   3D-иконками (public/catalog-icons), под «Акциями» плашка «Все продукты», в конце строки «Наборы», «Хиты продаж»;
 * - ?d=<домен>, ?d=sets, ?d=hits или ?d=all — раздел: товары с фильтрами и сортировкой;
 * - ?sale=all — все акции: баннеры акций и все акционные товары с фильтрами и сортировкой;
 * - ?sale=<акция> — одна акция (из блока «Акции» главной): её картинка и товары.
 * На телефоне у раздела и акции вместо шапки магазина — полоса «назад · название · поделиться» (RuShell).
 */
export function RuCatalog() {
  const params = useSearchParams();
  const d = params.get("d") ?? "";
  const sale = params.get("sale") ?? "";
  // шапка магазина (RuShell) решает по адресу, есть ли полоса с «назад» — сообщаем ей, что адрес сменился
  useEffect(() => {
    window.dispatchEvent(new Event("ru:search"));
  }, [d, sale]);
  if (sale === "all") return <AllSales key="sale-all" />;
  if (sale) return <OneSale key={sale} id={sale} />;
  if (d === "hits") return <Hits key="hits" />;
  if (d === "sets") return <Section key="sets" domain="sets" title={L("Наборы", "Bundles")} list={KITS} keepOrder />;
  if (d === "all" || RU_DOMAINS.some((x) => x.id === d)) return <Section key={d} domain={d} />;
  return <Tiles />;
}

/** Плитки разделов каталога. */
function Tiles() {
  const [banners, setBanners] = useState<RuBanner[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadRuBanners().then((b) => alive && setBanners(b));
    return () => {
      alive = false;
    };
  }, []);
  // «до −N%» — самая большая скидка: по баннерам акций и по ценам акционных товаров магазина (у товара бывает больше,
  // чем на баннере; товары сайта, которых у нас нет, не в счёт)
  const saleInfo = useRuSaleInfo();
  const off = Math.max(banners ? maxOff(banners) : 0, ...[...saleInfo.entries()].filter(([code]) => ruProductAt(code)).map(([, x]) => Math.round((1 - x.price / x.was) * 100)));
  const n = banners?.length ?? 0;
  const hits = useHits();
  const rowCount = { sets: KITS.length, hits: hits?.length ?? null, all: RU_PRODUCTS.length };
  const row = (r: (typeof ROWS)[number]) => {
    if (rowCount[r.id] === 0) return null;
    return (
      <li key={r.id} className={styles.tileWide}>
        <Link className={`${styles.tile} ${styles.tileAll}`} href={`${CATALOG}?d=${r.id}`} data-analytics-id="catalog_tile" data-analytics-tile={r.id}>
          <span className={styles.tileName}>{r.label}</span>
          <span className={styles.tileArrow} aria-hidden="true">
            <Icon name="next" size={20} />
          </span>
        </Link>
      </li>
    );
  };

  return (
    <main className={styles.page} data-analytics-location="catalog">
      <Container>
        <Heading className={styles.title}>{L("Каталог", "Catalog")}</Heading>
        <ul className={styles.tiles}>
          {/* акций нет — плитки нет; пока список не пришёл — плитка без счётчика */}
          {(banners === null || n > 0) && (
            <li className={styles.tileWide}>
              <Link className={`${styles.tile} ${styles.tileSale}`} href={`${CATALOG}?sale=all`} data-analytics-id="catalog_tile" data-analytics-tile="sale">
                <span className={styles.tileName}>{L("Акции", "Promotions")}</span>
                {/* без счётчика акций — только самая большая скидка */}
                {off > 0 && (
                  <span className={styles.tileSub}>
                    <em className={styles.tileOff}>{L("до", "up to")} −{off}%</em>
                  </span>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element -- статичная картинка из public/, без оптимизатора (static export) */}
                <img className={styles.saleIcon} src={`${ASSET}/catalog-icons/sale.webp`} alt="" width={144} height={144} />
              </Link>
            </li>
          )}
          {ROWS.filter((r) => r.id === "all").map(row)}
          {RU_DOMAINS.map((x) => {
            return (
              <li key={x.id}>
                <Link className={styles.tile} href={`${CATALOG}?d=${x.id}`} data-analytics-id="catalog_tile" data-analytics-tile={x.id} onClick={() => filterEvent("domain", x.id)}>
                  <span className={styles.tileName}>{x.label}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element -- статичная картинка из public/, без оптимизатора (static export) */}
                  <img className={styles.tileIcon} src={`${ASSET}/catalog-icons/${x.id}.webp`} alt="" width={144} height={144} loading="lazy" />
                </Link>
              </li>
            );
          })}
          {ROWS.filter((r) => r.id !== "all").map(row)}
        </ul>
      </Container>
    </main>
  );
}

/** Раздел: домен здоровья (?d=energy), подборка (?d=sets, ?d=hits) или все товары (?d=all) — фильтры, сортировка, товары. */
function Section({ domain, title: name, list: given, keepOrder }: { domain: string; title?: string; list?: RuProduct[] | null; keepOrder?: boolean }) {
  const d = RU_DOMAINS.find((x) => x.id === domain);
  const all = useMemo(() => (d ? RU_PRODUCTS.filter((p) => p.domains.includes(d.canon)) : RU_PRODUCTS), [d]);
  const list = given === undefined ? all : given;
  const title = name ?? d?.label ?? L("Все продукты", "All products");
  return (
    <main className={`${styles.page} ${styles.salePage}`} data-analytics-location="catalog">
      <Container>
        <TopBar title={title} backHref={CATALOG} solid />
        <SubHead title={title} />
        <Listing list={list} listId={`catalog_${domain}`} listName={title} keepOrder={keepOrder} />
      </Container>
    </main>
  );
}

/** Хиты продаж (?d=hits): подборка главной сайта, по умолчанию — в её порядке. */
function Hits() {
  const hits = useHits();
  return <Section domain="hits" title={L("Хиты продаж", "Best sellers")} list={hits} keepOrder />;
}

/** Все акции (?sale=all): баннеры акций каруселью, под ними — все акционные товары с фильтрами и сортировкой. */
function AllSales() {
  const [list, setList] = useState<RuProduct[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadRuSale().then((codes) => alive && setList(productsOf(codes)));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <main className={`${styles.page} ${styles.salePage}`} data-analytics-location="catalog_sale">
      <Container>
        <TopBar title={L("Акции", "Promotions")} backHref={CATALOG} solid />
        <SubHead title={L("Акции", "Promotions")} />
      </Container>
      {/* баннеры — как на главной: по нажатию — акция и её товары */}
      <div className={`${promo.home} ${styles.salePromos}`}>
        <RuPromo />
      </div>
      <Container>
        <Listing list={list} listId="catalog_sale" listName={L("Акции", "Promotions")} keepOrder />
      </Container>
    </main>
  );
}

/** Одна акция (?sale=<акция>, из блока «Акции» главной): сверху её картинка, под ней — её товары. */
function OneSale({ id }: { id: string }) {
  const [sale, setSale] = useState<RuProduct[] | null>(null);
  const [banner, setBanner] = useState<RuBanner | null | undefined>(undefined);
  const [target, setTarget] = useState<RuBannerTarget | null>(null);
  useEffect(() => {
    let alive = true;
    // товары акции — по кнопке баннера: товар магазина → он; лендинг (челлендж) → без товаров; товара нет у нас →
    // все акционные (блок «Акции» главной сайта)
    Promise.all([loadRuBanners(), loadRuSale()]).then(([list, codes]) => {
      if (!alive) return;
      const b = list.find((x) => promoSlug(x.href) === id) ?? list[0] ?? null;
      setBanner(b);
      const t: RuBannerTarget = b ? ruBannerTarget(b) : { kind: "all" };
      setTarget(t);
      setSale(productsOf(t.kind === "product" ? [t.code] : t.kind === "external" ? [] : codes));
    });
    return () => {
      alive = false;
    };
  }, [id]);

  return (
    <main className={`${styles.page} ${styles.salePage}`} data-analytics-location="catalog_sale">
      <Container>
        {/* телефон: полоса как на странице товара — «назад», «Акции», «поделиться» (шапки магазина нет);
            название акции — поверх баннера (сверху слева: внизу слева у баннеров надпись «БАД…») */}
        <TopBar title={L("Акции", "Promotions")} backHref={`${CATALOG}?sale=all`} solid />
        <div className={`${promo.promoMedia} ${styles.saleHero} ${banner ? "" : promo.promoSkeleton}`}>
          {banner && (
            <div className={styles.saleInfo}>
              <h1 className={styles.saleTitle}>{banner.title}</h1>
              {/* как на сайте Coral Club: скидка и сроки акции, кнопка с текстом баннера */}
              {banner.badges.length > 0 && (
                <div className={styles.saleBadges}>
                  {banner.badges.map((x) => (
                    <span key={x.text} className={x.kind === "off" ? styles.saleOff : styles.saleNote}>
                      {x.kind === "off" ? `${L("Акция", "Sale")} ${x.text}` : x.text}
                    </span>
                  ))}
                </div>
              )}
              {/* кнопка — только у акции без товаров (челлендж LIŪMI): иначе туда не попасть; у акции на товары
                  товары и так под баннером */}
              {target?.kind === "external" && (
                <a className={styles.saleBtn} href={target.url} data-analytics-id="sale_banner_cta">
                  {banner.button}
                </a>
              )}
            </div>
          )}
          {banner && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- баннер с сайта магазина, внешний адрес */}
              <img src={banner.image} alt={banner.title} />
              {banner.logo && (
                // eslint-disable-next-line @next/next/no-img-element -- логотип акции с сайта магазина
                <img className={promo.promoLogo} src={banner.logo} alt="" />
              )}
            </>
          )}
        </div>
        {target?.kind !== "external" && (
          <div className={styles.saleGrid} id="sale-grid">
            <Grid shown={sale ?? []} listId="catalog_sale" listName={L("Акция", "Sale")} empty={sale ? L("В акции нет продуктов магазина.", "No shop products in this promotion.") : L("Продукты акции загружаются…", "Loading products…")} />
          </div>
        )}
      </Container>
    </main>
  );
}

/** Заголовок раздела на вебе (на телефоне название — в полосе сверху) и ссылка назад в каталог. */
function SubHead({ title }: { title: string }) {
  return (
    <div className={styles.subHead}>
      <Link className={styles.crumb} href={CATALOG}>
        <Icon name="back" size={16} />
        {L("Каталог", "Catalog")}
      </Link>
      <Heading className={styles.title}>{title}</Heading>
    </div>
  );
}

function Grid({ shown, listId, listName, empty }: { shown: RuProduct[]; listId: string; listName: string; empty: string }) {
  return shown.length ? (
    <ul className={styles.grid} data-analytics-list={listId} data-analytics-list-name={listName} data-analytics-list-items={shown.map((p) => p.code).join(",")}>
      {shown.map((p, i) => (
        <li key={p.code}>
          <RuCard p={p} index={i + 1} eager={i < 4} />
        </li>
      ))}
    </ul>
  ) : (
    <p className={styles.empty}>{empty}</p>
  );
}

/**
 * Товары раздела с фильтрами «Форма» и «Особенности» (со счётчиками, как в Product Master) и сортировкой: на телефоне
 * и планшете — кнопки над сеткой и шторки, на вебе фильтры — липкой колонкой слева. `keepOrder` — сначала порядок как
 * пришёл (акции, хиты, наборы — как на сайте), отдельным пунктом сортировки его нет: на кнопке «Сортировка», пока не
 * выбрали другую; без него — по названию. Нет в наличии — в конце.
 */
function Listing({ list, listId, listName, keepOrder }: { list: RuProduct[] | null; listId: string; listName: string; keepOrder?: boolean }) {
  const prices = useRuPrices();
  const saleInfo = useRuSaleInfo();
  const member = useRuMember() === true;
  const [forms, setForms] = useState<string[]>([]);
  const [feats, setFeats] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>(keepOrder ? "default" : "name");
  const [sheet, setSheet] = useState<"" | "filters" | "sort">("");
  const sorts = SORTS.filter((x) => member || !x.member);
  // вышел из клуба, а выбраны баллы — как без выбора
  const sortBy: Sort = sorts.some((x) => x.id === sort) ? sort : keepOrder ? "default" : "name";
  const sortLabel = sortBy === "default" ? L("Сортировка", "Sort") : (SORTS.find((x) => x.id === sortBy)?.label ?? "");

  const all = useMemo(() => list ?? [], [list]);
  const formFacet = facet(all, (p) => [p.formGroup]);
  const featFacet = facet(all, (p) => p.feat);

  // нет в наличии в городе покупателя — в конце (список ≤ 150 товаров: пересчёт на каждый рендер дешёвый)
  const price = (p: RuProduct) => prices.get(p.code)?.club ?? null;
  // скидка — как на карточке (lib/ru/pricing): гостю от обычной цены (клубная + акция), члену клуба — акция
  const discount = (p: RuProduct) => {
    const l = prices.get(p.code);
    if (!l || l.club === null) return null;
    const v = ruPriceView({ club: l.club, retail: l.retail, original: l.original ?? saleInfo.get(p.code)?.was ?? null }, member);
    return v.was && v.was > v.price ? 1 - v.price / v.was : 0;
  };
  const points = (p: RuProduct) => prices.get(p.code)?.bonuses ?? null;
  const sold = (p: RuProduct) => {
    const l = prices.get(p.code);
    return !l || (l.available && l.club !== null);
  };
  const picked = all.filter((p) => (!forms.length || forms.includes(p.formGroup)) && feats.every((f) => p.feat.includes(f)));
  const sorted =
    sortBy === "default"
      ? picked
      : [...picked].sort((a, b) => {
          if (sortBy === "name") return a.name.localeCompare(b.name, MARKET.htmlLang);
          const value = sortBy === "discount" ? discount : sortBy === "points" ? points : price;
          const pa = value(a);
          const pb = value(b);
          // цена (скидка, баллы) ещё не пришла — в конец
          if (pa === null || pb === null) return (pa === null ? 1 : 0) - (pb === null ? 1 : 0);
          // скидка и баллы — сначала больше; поровну — по названию
          const d = sortBy === "cheap" ? pa - pb : pb - pa;
          return d || a.name.localeCompare(b.name, MARKET.htmlLang);
        });
  const shown = [...sorted.filter(sold), ...sorted.filter((p) => !sold(p))];

  const active = forms.length + feats.length;
  const close = () => setSheet("");

  const facets = (
    <>
      {formFacet.length > 1 && (
        <div className={styles.facet}>
          <span className={styles.facetName}>{L("Форма", "Form")}</span>
          {formFacet.map(([v, n]) => (
            <button key={v} type="button" aria-pressed={forms.includes(v)} className={`${styles.chip} ${forms.includes(v) ? styles.chipOn : ""}`} onClick={() => (filterEvent("form", v, !forms.includes(v)), setForms((x) => toggle(x, v)))}>
              {formLabel(v)} <span>{n}</span>
            </button>
          ))}
        </div>
      )}
      {featFacet.length > 0 && (
        <div className={styles.facet}>
          <span className={styles.facetName}>{L("Особенности", "Features")}</span>
          {featFacet.map(([v, n]) => (
            <button key={v} type="button" aria-pressed={feats.includes(v)} className={`${styles.chip} ${feats.includes(v) ? styles.chipOn : ""}`} onClick={() => (filterEvent("feature", v, !feats.includes(v)), setFeats((x) => toggle(x, v)))}>
              {featLabel(v)} <span>{n}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );

  return (
    <>
      {/* веб: фильтры — липкая колонка слева; телефон и планшет — кнопка-иконка и шторка */}
      <div className={styles.body}>
        <aside className={styles.filters} aria-label={L("Фильтры", "Filters")}>
          {facets}
        </aside>
        <div className={styles.main}>
          <div className={styles.bar}>
            <span className={styles.count}>{list ? `${shown.length} ${plural(shown.length)}` : "\u00a0"}</span>
            <div className={styles.tools}>
              <button type="button" className={styles.tool} onClick={() => setSheet("sort")} aria-haspopup="dialog">
                <Icon name="sort" size={18} />
                {sortLabel}
              </button>
              <button type="button" className={`${styles.tool} ${styles.filterBtn}`} onClick={() => setSheet("filters")} aria-haspopup="dialog" aria-label={active ? L(`Фильтры: выбрано ${active}`, `Filters: ${active} selected`) : L("Фильтры", "Filters")}>
                <Icon name="filter" size={18} />
                {active > 0 && <em className={styles.toolBadge}>{active}</em>}
              </button>
            </div>
          </div>
          <Grid shown={shown} listId={listId} listName={listName} empty={list ? L("Под эти фильтры продуктов нет.", "No products match these filters.") : L("Продукты загружаются…", "Loading products…")} />
        </div>
      </div>

      <Sheet open={sheet === "filters"} onClose={close} title={L("Фильтры", "Filters")} closeLabel={L("Закрыть", "Close")}>
        <div className={styles.sheetFacets}>{facets}</div>
        <div className={styles.sheetActions}>
          {active > 0 && (
            <Button
              variant="ghost"
              onClick={() => {
                setForms([]);
                setFeats([]);
              }}
            >
              {L("Сбросить", "Reset")}
            </Button>
          )}
          <Button variant="primary" block onClick={close}>
            {L("Показать", "Show")} {shown.length} {plural(shown.length)}
          </Button>
        </div>
      </Sheet>
      <Sheet open={sheet === "sort"} onClose={close} title={L("Сортировка", "Sort")} closeLabel={L("Закрыть", "Close")}>
        <OptionCards label={L("Сортировка", "Sort")} layout="group">
          {sorts.map((x) => (
            <OptionCard
              key={x.id}
              name="sort"
              checked={sortBy === x.id}
              onChange={() => {
                filterEvent("sort", x.id);
                setSort(x.id);
                close();
              }}
              title={x.label}
            />
          ))}
        </OptionCards>
      </Sheet>
    </>
  );
}

function pluralize(n: number, one: string, few: string, many: string) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

function plural(n: number) {
  return L(pluralize(n, "продукт", "продукта", "продуктов"), n === 1 ? "product" : "products");
}
