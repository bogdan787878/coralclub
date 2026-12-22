"use client";

import { useEffect, useMemo, useState } from "react";
import { catalogProduct, guestProductDetail, type ProductDetail } from "@coral/api";
import { Container, Heading, Section } from "@/components/ui";
import { track, trackOnce } from "@/lib/analytics";
import { trackRuItem } from "@/lib/ru/analytics";
import { RU_BASE, RU_PRODUCTS, ruName, ruProduct, ruProducts, ruVariant, type RuProduct } from "@/lib/ru/shop";
import { DETOX_PACKS, HYDRATION_PACK } from "@/lib/ru/home";
import { useRuMember, useRuPrices } from "@/lib/ru/live";
import { cityKey, useRuCity } from "@/lib/ru/city";
import shop from "@/app/(shop)/products/[slug]/page.module.css";
import styles from "@/app/landing/product/[slug]/page.module.css";
import { RuProductSkeleton, RuProductView } from "./RuProductView";
import { RuCards } from "./RuCards";
import { RuVariantPicker } from "./RuVariantPicker";
import { L, MARKET } from "@/lib/ru/market";

/** Состав наборов главной — как на витрине (у канона он бывает другим). */
const PACK_PARTS = new Map([HYDRATION_PACK, ...DETOX_PACKS].map((x) => [x.code, x.parts]));

/** Низ страницы: у набора — что в него входит, у товара — товары той же фазы или домена. */
function moreFor(p: RuProduct): { heading: string; list: RuProduct[] } {
  const parts = ruProducts(PACK_PARTS.get(p.code) ?? p.parts);
  if (p.set && parts.length) return { heading: L("Что входит в набор", "What’s in the pack"), list: parts };
  const same = (x: RuProduct) =>
    x.code !== p.code &&
    ((p.phase.includes("hydration") && x.phase.includes("hydration")) ||
      (p.phase.includes("reset") && x.phase.includes("reset")) ||
      (p.domains[0] !== undefined && x.domains.includes(p.domains[0])));
  return { heading: L("Вам может подойти", "You may also like"), list: RU_PRODUCTS.filter(same).slice(0, 8) };
}

/**
 * Страница товара магазина России (как у «Друга клуба»): галерея, текст, блок покупки, подробности, состав,
 * «Ещё для гидратации». Тексты и цены — API каталога России: гостю по анонимной сессии (обе цены), участнику
 * по его сессии (его цена). Фото — наши пэкшоты, затем фото товара из API.
 */
export function RuPdp({
  slug,
  lead = "",
  teasers = {},
}: {
  slug: string;
  /** краткое описание (из полного каталога при сборке) */
  lead?: string;
  /** согласованные тизеры по артикулам фасовок этого товара (content/ru/teasers.json) */
  teasers?: Record<string, string>;
}) {
  // один объект на страницу (от него зависит загрузка цен и наличия)
  const p = useMemo(() => {
    const base = ruProduct(slug);
    return base && lead ? { ...base, lead } : base;
  }, [slug, lead]);
  const member = useRuMember();
  const prices = useRuPrices();
  const city = useRuCity();
  // выбранная фасовка: из адреса (?v=артикул — ссылка из поиска), иначе главная
  const [code, setCode] = useState<number | null>(null);
  useEffect(() => {
    if (!p) return;
    const v = Number(new URLSearchParams(window.location.search).get("v"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- адрес есть только в браузере
    setCode(p.variants.some((x) => x.code === v) ? v : p.code);
  }, [p]);
  const pick = (next: number) => {
    if (p && next !== code) {
      const v = p.variants.find((x) => x.code === next);
      track("select_variant", { item_id: String(next), item_group_id: String(p.code), variant_pack: v?.pack ?? "", variant_option: v?.option ?? "" });
    }
    setCode(next);
    const url = new URL(window.location.href);
    if (p && next !== p.code) url.searchParams.set("v", String(next));
    else url.searchParams.delete("v");
    window.history.replaceState(window.history.state, "", url);
  };
  const cur = p && code !== null ? code : null;
  // просмотр товара — и каждой выбранной фасовки (свой артикул и цена); цены могут прийти позже — ждём их
  const priced = cur !== null && prices.has(cur);
  useEffect(() => {
    if (cur === null || !priced) return;
    trackOnce(`view_item:${cur}:${window.location.pathname}`, () => trackRuItem("view_item", cur));
  }, [cur, priced]);
  const [got, setGot] = useState<{ key: string; slug: string; detail: ProductDetail | null } | null>(null);
  // наличие — со склада города: другой город, другой ответ
  const key = `${slug}:${cur}:${member ? "m" : "g"}:${city ? cityKey(city) : ""}`;

  useEffect(() => {
    if (!p || cur === null || member === null || !city) return;
    let alive = true;
    const ask = member
      ? // цены участника — его сессия; наличие — склад города (город в сессию участника не пишем: там его корзина)
        Promise.all([catalogProduct(cur), guestProductDetail(String(cur), { country: MARKET.country, language: MARKET.language, location: city })]).then(([mine, stock]) =>
          mine && stock ? { ...mine, available: stock.available } : mine,
        )
      : guestProductDetail(String(cur), { country: MARKET.country, language: MARKET.language, location: city });
    ask.then((detail) => alive && setGot({ key, slug, detail }));
    return () => {
      alive = false;
    };
    // city — новый объект на каждый рендер: следим за ключом
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, cur, member, key]);

  if (!p) return null;
  // другая фасовка грузится — пока показываем прежнюю страницу (без мигания скелетона)
  const detail = got?.key === key ? got.detail : got?.slug === slug && got.detail ? got.detail : undefined;

  const pv = cur !== null ? ruVariant(p, cur) : p;
  const title = ruName(p, pv.code);
  const picker = p.variants.length > 1 && cur !== null ? <RuVariantPicker p={p} code={cur} onPick={pick} /> : undefined;
  // тизер выбранной фасовки (вкус, курс на месяц), иначе — товара
  const teaser = teasers[pv.code] ?? teasers[p.code];
  if (detail === undefined) return <RuProductSkeleton p={pv} title={title} images={pv.gallery ?? pv.images} backHref={`${RU_BASE}/`} picker={picker} teaser={teaser} />;
  if (detail === null) {
    return (
      <main className={shop.page}>
        <Container>
          <p style={{ padding: "48px 0", fontFamily: "var(--font-sans)" }}>{L("Не удалось загрузить продукт. Обновите страницу.", "Couldn’t load the product. Please refresh the page.")}</p>
        </Container>
      </main>
    );
  }

  const seen = new Set<string>();
  // фото другой фасовки — сразу её пэкшот; фото из API — только её (пока грузятся, прежние не показываем)
  const fresh = got?.key === key;
  // другая фасовка ещё грузится — цена и наличие сразу её, из цен каталога (они есть у всех фасовок)
  const live = prices.get(pv.code);
  const shown = fresh || !live ? detail : { ...detail, club: live.club, retail: live.retail, available: live.available, bonuses: live.bonuses ?? detail.bonuses, original: live.original };
  const images =
    pv.gallery ?? [...pv.images, ...(fresh ? detail.pictures : []).map((src) => ({ src, alt: title }))].filter((i) => !seen.has(i.src) && seen.add(i.src));
  const { heading, list } = moreFor(p);
  return (
    <RuProductView
      p={pv}
      d={shown}
      title={title}
      images={images}
      picker={picker}
      teaser={teaser}
      member={Boolean(member)}
      backHref={`${RU_BASE}/`}
      more={
        <Section tone="default" className={styles.more}>
          <Container>
            <Heading as="h2" className={shop.moreTitle}>
              {heading}
            </Heading>
          </Container>
          <RuCards products={list} listId="pdp_similar" label={heading} />
        </Section>
      }
    />
  );
}
