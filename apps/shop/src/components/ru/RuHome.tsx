"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Accent, Section } from "@/components/ui";
import { HeroCarousel } from "@/components/organisms/HeroCarousel";
import { Carousel } from "@/components/organisms/Carousel";
import { asset } from "@/lib/asset";
import { SeriesFeature } from "@/components/organisms/SeriesFeature";
import { DomainCarousel } from "@/components/organisms/DomainCarousel";
import home from "@/components/organisms/HomeView.module.css";
import phasesCss from "@/components/organisms/PhasesSection.module.css";
import { addRu, qtyOf, setRuQty, useRuCart } from "@/lib/ru/cart";
import { loadRuHits, useRuMember, useRuPrices, ruProductAt } from "@/lib/ru/live";
import { RuPromo } from "./RuPromo";
import { BALANCE_DOMAINS, DETOX_PACKS, HYDRATION_PACK, RU_PHASES, type RuPack, type RuPhaseId } from "@/lib/ru/home";
import { RU_PRODUCTS, ruHref, ruProductByCode, ruProducts, rub, ruTitle, type RuProduct } from "@/lib/ru/shop";
import { RuCard, RuCards } from "./RuCards";
import { RuPoints, hasPoints } from "./RuPoints";
import { RuPriceSkeleton } from "./RuPriceSkeleton";
import { ruPriceView } from "@/lib/ru/pricing";
import { RuPriceTags } from "./RuPriceTags";
import styles from "./Ru.module.css";

// фото карточек фаз (public/images/ru/phases): одна модель в мятном, верх закрыт
const PHASE_PHOTO: Record<RuPhaseId, string> = { hydration: "hydration", detox: "reset", balance: "personalization" };

const SERIES_RU = { add: "В корзину", removeOne: "Убрать одну", addOne: "Добавить ещё", inside: "что входит" };

/** Набор — SeriesFeature основного магазина: крупная карточка с ценой и корзиной России, под ней — состав. */
function Pack({ pack, tightTop }: { pack: RuPack; tightTop?: boolean }) {
  const p = ruProductByCode(pack.code);
  const prices = useRuPrices();
  const cart = useRuCart();
  const member = useRuMember();
  if (!p) return null;
  const live = prices.get(p.code);
  const club = live?.club ?? null;
  const retail = live?.retail ?? null;
  const sold = live ? live.available && club !== null : true;
  // цены и скидки — lib/ru/pricing (клубная и скидка акции раздельно)
  const view = live && sold && club !== null ? ruPriceView({ club, retail, original: live.original }, member === true) : null;
  const now = !live ? <RuPriceSkeleton /> : !sold ? "Нет в наличии" : rub(club as number);
  const was = view?.was ? rub(view.was) : undefined;

  const images = (pack.images?.length ? pack.images : p.images.map((i) => i.src)).map((src) => ({ src, alt: p.name }));
  const parts = ruProducts(pack.parts);

  return (
    <SeriesFeature
      seriesName={p.name}
      heading={pack.title ? undefined : p.name}
      blurbTitle={pack.title}
      blurbBody={pack.blurb}
      images={images}
      buy={{
        href: ruHref(p.slug),
        name: ruTitle(p),
        now,
        was,
        // под ценой: скидки («Клубная цена −20%» + «Акция −10%») и вошедшему — баллы за набор
        extra: (
          <>
            {view && <RuPriceTags clubOff={view.clubOff} promoOff={view.promoOff} />}
            {member === true && live && sold && hasPoints(live.bonuses) && <RuPoints n={live.bonuses} />}
          </>
        ),
        qty: qtyOf(cart, p.code),
        onAdd: live && sold ? () => addRu(p, Boolean(member), rub(club as number), was) : undefined,
        onSetQty: (n) => setRuQty(p.code, n),
      }}
      carouselItems={parts.length ? parts.map((x, i) => <RuCard key={x.code} p={x} index={i + 1} single />) : undefined}
      carouselTitle={parts.length ? "Что входит в набор" : undefined}
      labels={SERIES_RU}
      tightTop={tightTop}
    />
  );
}

/** Подборка с главной сайта России (API): хиты, акции; пока сайт не ответил — раздела нет. */
function SiteRow({ id, load, lead, accent }: { id: string; load: () => Promise<number[]>; lead: string; accent?: string }) {
  const [codes, setCodes] = useState<number[] | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((c) => alive && setCodes(c));
    return () => {
      alive = false;
    };
  }, [load]);
  // фасовки одного товара (2200 и 2201) — одна карточка
  // артикул подборки — фасовка (у акции — та, на которую акция): карточка в этой фасовке
  const products = [...new Map((codes ?? []).map((c) => ruProductAt(c)).filter((p): p is RuProduct => Boolean(p)).map((p) => [p.code, p])).values()].slice(0, 12);
  if (!products.length) return null;
  return (
    <Section tone="surface" data-analytics-section={id}>
      <RuCards
        products={products}
        listId={id}
        label={accent ? `${lead} ${accent}` : lead}
        availableFirst
        title={
          accent ? (
            <>
              {lead} <Accent>{accent}</Accent>
            </>
          ) : (
            lead
          )
        }
      />
    </Section>
  );
}

/** Наборы сайта (Промарин + маски, «… & Корал-Майн» и т. п.) — в порядке сайта; каталог собирает их сам (sync). */
const KITS = RU_PRODUCTS.filter((p) => p.kit > 0).sort((a, b) => a.kit - b.kit);

function Kits() {
  if (!KITS.length) return null;
  return (
    <Section tone="surface" data-analytics-section="kits">
      <RuCards products={KITS.slice(0, 12)} listId="kits" label="Наборы" availableFirst title="Наборы" />
    </Section>
  );
}

/** Хиты и наборы — под каждой фазой. */
function Tail() {
  return (
    <>
      <SiteRow id="hits" load={loadRuHits} lead="Хиты" accent="продаж" />
      <Kits />
    </>
  );
}

function Balance({ id, setId }: { id: string; setId: (id: string) => void }) {
  const domain = BALANCE_DOMAINS.find((d) => d.id === id) ?? BALANCE_DOMAINS[0];
  if (!domain) return null;
  return (
    <>
      <DomainCarousel domains={BALANCE_DOMAINS} value={domain.id} onChange={setId} label="Домены здоровья" />
      <Fragment key={domain.id}>
        {domain.products.length > 0 && (
          <RuCards
            products={domain.products}
            listId={`balance_${domain.id}`}
            label={domain.label}
            availableFirst
            title={
              <>
                Ваш маршрут: <Accent>{domain.label.toLowerCase()}</Accent>
              </>
            }
          />
        )}
        {domain.packs.map((p) => (
          <Pack key={p.code} pack={{ code: p.code, parts: p.parts }} />
        ))}
      </Fragment>
    </>
  );
}

/**
 * Главная магазина России — разметка и компоненты главной основного магазина (HomeView): хиро-карусель фаз с
 * теми же картинками, липкий переключатель фаз, блок фазы (PhasesSection), затем акции и хиты.
 *   Гидратация — Гидрамакс Плюс и что в него входит.
 *   Перезагрузка — Корал Детокс, Парашилд, Коло-Вада Плюс, у каждого состав.
 *   Персонализация — домены здоровья (DomainCarousel) и их продукты и наборы.
 */
export function RuHome() {
  const [phase, setPhase] = useState<RuPhaseId>("hydration");
  const [domainId, setDomainId] = useState(BALANCE_DOMAINS[0]?.id ?? "");
  const ids = RU_PHASES.map((p) => p.id);

  // фаза и домен — в адресе (?phase=balance&domain=heart-vessels): ссылку можно скопировать и открыть там же
  const urlRead = useRef(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const d = BALANCE_DOMAINS.find((x) => x.id === q.get("domain"));
    const ph = q.get("phase");
    const next: RuPhaseId | null = d ? "balance" : ids.includes(ph as RuPhaseId) ? (ph as RuPhaseId) : null;
    urlRead.current = true;
    if (!next) return;
    /* eslint-disable react-hooks/set-state-in-effect -- состояние из адреса: статическая страница узнаёт его только в браузере */
    setPhase(next);
    if (d) setDomainId(d.id);
    /* eslint-enable react-hooks/set-state-in-effect */
    // открыли ссылку на фазу — сразу к ней, мимо обложки
    requestAnimationFrame(() => document.getElementById("phases")?.scrollIntoView({ block: "start" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- только при открытии страницы
  }, []);
  useEffect(() => {
    if (!urlRead.current) return;
    const url = new URL(window.location.href);
    if (phase === "hydration") url.searchParams.delete("phase");
    else url.searchParams.set("phase", phase);
    if (phase === "balance" && domainId) url.searchParams.set("domain", domainId);
    else url.searchParams.delete("domain");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [phase, domainId]);
  const index = ids.indexOf(phase);
  // в какую сторону въезжает новая фаза — как у HomeView
  const [prev, setPrev] = useState(phase);
  const [dir, setDir] = useState(1);
  if (phase !== prev) {
    setDir(ids.indexOf(phase) - ids.indexOf(prev) >= 0 ? 1 : -1);
    setPrev(phase);
  }
  const toPhase = () => document.getElementById("phases")?.scrollIntoView({ behavior: "smooth", block: "start" });
  // фазу сменили листанием обложки — выбранная карточка въезжает в ленту, если была за краем экрана
  const switcher = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const card = switcher.current?.querySelector<HTMLElement>(`[data-phase="${phase}"]`);
    const track = card?.closest("ul");
    if (!card || !track) return;
    const c = card.getBoundingClientRect();
    const t = track.getBoundingClientRect();
    if (c.left < t.left) track.scrollBy({ left: c.left - t.left - 20, behavior: "smooth" });
    else if (c.right > t.right) track.scrollBy({ left: c.right - t.right + 20, behavior: "smooth" });
  }, [phase]);

  return (
    <main data-analytics-location="home">
      <div className={styles.heroWrap}>
      <HeroCarousel
        dotsOnImage
        activeIndex={index}
        onSelect={(i) => setPhase(ids[i] ?? "hydration")}
        labels={{ dots: "Фазы", dot: (n) => `Фаза ${n}` }}
        slides={RU_PHASES.map((p) => ({
          title: (
            <>
              {p.hero.title.lead.map((l) => (
                <Fragment key={l}>
                  {l}
                  <br />
                </Fragment>
              ))}
              <Accent>{p.hero.title.accent}</Accent>
            </>
          ),
          image: p.hero.image,
          // веб: фото на весь блок, текст поверх
          wide: true,
          widePosition: p.hero.widePosition,
          // телефон: мягкое размытие под заголовком — размытой копией фото с плавной маской (полосы и маска на
          // backdrop-filter в Chrome давали ступеньки и резкий край)
          softTopBlur: true,
          cta: { label: p.hero.cta, onClick: toPhase },
        }))}
      />
      </div>

      {/* фазы — карточки с фото, как акции, но уже; выбранная — с обводкой */}
      <Section tone="surface" className={styles.phaseCardsTop} data-analytics-section="phases_switcher">
        <div ref={switcher}>
          <Carousel label="Выберите фазу" itemWidth="var(--ru-phase-w)" maxCols={4} minCols={4}>
            {RU_PHASES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`${styles.phaseCard} ${p.id === phase ? styles.phaseCardOn : ""}`}
                aria-pressed={p.id === phase}
                data-phase={p.id}
                onClick={() => setPhase(p.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- статическая сборка без оптимизатора картинок */}
                <img src={asset(`/images/ru/phases/${PHASE_PHOTO[p.id]}.webp`)} alt="" />
                <span className={styles.phaseCardName}>{p.name}</span>
              </button>
            ))}
          </Carousel>
        </div>
      </Section>

      {/* акции — сразу под обложкой и переключателем, без заголовка (баннеры сайта; по нажатию — каталог акции) */}
      <Section tone="surface" className={styles.promoTop} data-analytics-section="promo">
        <RuPromo />
      </Section>

      <div id="phases" className={styles.phase}>
        <Section tone="surface" className={phasesCss.section}>
          <div key={phase} className={`${phasesCss.inner} ${phasesCss.phaseSlide}`} style={{ ["--slide-dir" as string]: dir }}>
            {phase === "hydration" && <Pack pack={HYDRATION_PACK} tightTop />}
            {phase === "detox" && DETOX_PACKS.map((pack, i) => <Pack key={pack.code} pack={pack} tightTop={i === 0} />)}
            {phase === "balance" && <Balance id={domainId} setId={setDomainId} />}
          </div>
        </Section>
      </div>

      <div key={`tail-${phase}`} className={home.swap} style={{ ["--slide-dir" as string]: dir }}>
        <Tail />
      </div>

    </main>
  );
}
