"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Accent, Section } from "@/components/ui";
import { HeroCarousel } from "@/components/organisms/HeroCarousel";
import { Carousel } from "@/components/organisms/Carousel";
import { asset } from "@/lib/asset";
import { SeriesFeature } from "@/components/organisms/SeriesFeature";
import { Editorial } from "@/components/organisms/Editorial";
import { DomainCarousel } from "@/components/organisms/DomainCarousel";
import { PhaseSwitcherPills } from "@/components/organisms/PhaseSwitcherPills";
import Link from "next/link";
import home from "@/components/organisms/HomeView.module.css";
import phasesCss from "@/components/organisms/PhasesSection.module.css";
import { addRu, qtyOf, setRuQty, useRuCart } from "@/lib/ru/cart";
import { loadRuHits, loadRuSale, useRuMember, useRuPrices, ruProductAt } from "@/lib/ru/live";
import { BALANCE_DOMAINS, BEAUTY_PACKS, DETOX_PACKS, HYDRATION_PACK, RU_HERO, RU_PHASES, SYSTEMS, US_PHASES, type RuPack, type RuPhaseId, type RuSystemRow } from "@/lib/ru/home";
import { RU_BASE, RU_PRODUCTS, ruHref, ruProductByCode, ruProducts, rub, ruTitle, type RuProduct } from "@/lib/ru/shop";
import { RuCard, RuCards } from "./RuCards";
import { RuPoints, hasPoints } from "./RuPoints";
import { RuPriceSkeleton } from "./RuPriceSkeleton";
import { ruPriceView } from "@/lib/ru/pricing";
import { RuPriceTags } from "./RuPriceTags";
import { RuAbout } from "./RuAbout";
import { nb } from "@/lib/ru/typo";
import { L, US } from "@/lib/ru/market";
import styles from "./Ru.module.css";


const SERIES_RU = L(
  { add: "В корзину", removeOne: "Убрать одну", addOne: "Добавить ещё", inside: "что входит" },
  { add: "Add to cart", removeOne: "Remove one", addOne: "Add one more", inside: "what’s inside" },
);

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
  const now = !live ? <RuPriceSkeleton /> : !sold ? L("Нет в наличии", "Out of stock") : rub(club as number);
  const was = view?.was ? rub(view.was) : undefined;

  const images = (pack.images?.length ? pack.images : p.images.map((i) => i.src)).map((src) => ({ src, alt: p.name }));
  const parts = ruProducts(pack.parts);

  return (
    <SeriesFeature
      seriesName={nb(p.name)}
      heading={pack.title ? undefined : nb(p.name)}
      blurbTitle={pack.title}
      blurbBody={pack.blurb}
      images={images}
      buy={{
        href: ruHref(p.slug),
        name: nb(ruTitle(p)),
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
      carouselTitle={parts.length ? (pack.partsTitle ?? L(nb("Что входит в набор"), "What’s in the pack")) : undefined}
      labels={SERIES_RU}
      tightTop={tightTop}
      flushTop={tightTop}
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
      <RuCards products={KITS.slice(0, 12)} listId="kits" label={L("Наборы", "Bundles")} availableFirst title={L("Наборы", "Bundles")} />
    </Section>
  );
}

/** США: контентные блоки прежней американской главной — вода (девушка со стаканом) и кораллы Окинавы (оригиналы из Figma, скруглённый квадрат);
 *  между акциями и хитами продаж. */
function UsStory() {
  return (
    <>
      <Editorial
        title={{ lead: "You Are 90% Water.", accent: "Everything Else Depends On It." }}
        image={{ src: asset("/images/you-are-90-water-square.jpg"), alt: "Woman drinking a glass of water", width: 1024, height: 1024 }}
        rounded
        badge="90% water"
        body={
          <>
            <p>Most supplements skip the first step of your routine: the water you drink every day.</p>
            <p>
              You can take the best supplements, but if you’re dehydrated, your body doesn’t actually use them. That’s why
              Coral Club starts with what matters first: the water you drink daily. Everything else builds on top of that.
            </p>
          </>
        }
      />
      <Editorial
        title={{ lead: "Minerals from the Japan islands", accent: "where people live to 100" }}
        image={{ src: asset("/images/minerals-japan-square.jpg"), alt: "Sango fossil coral off the coast of Okinawa", width: 941, height: 941 }}
        rounded
        badge={
          <>
            <span aria-hidden="true">🇯🇵 </span>Okinawa, Japan
          </>
        }
        body={
          <p>
            Off the coast of Okinawa, one of the planet’s five Blue Zones, lies Sango fossil coral, naturally rich in calcium,
            magnesium and 70+ trace minerals.
          </p>
        }
      />
    </>
  );
}

/** Акции, хиты и наборы — под каждым разделом. Акции — продукты из блока «Акции» главной сайта, рядом карточек, как наборы
 *  (баннеры акций — в каталоге, ?sale=all). */
function Tail() {
  return (
    <>
      <SiteRow id="sale" load={loadRuSale} lead={L("Акции", "Promotions")} />
      {US && <UsStory />}
      <SiteRow id="hits" load={loadRuHits} lead={L("Хиты", "Best")} accent={L("продаж", "sellers")} />
      <Kits />
    </>
  );
}

/** Система (красота и стройность, спорт): ряды продуктов по нашим доменам здоровья. */
function System({ rows }: { rows: RuSystemRow[] }) {
  return (
    <div className={styles.systemRows}>
      {rows.map((r) => (
        <RuCards
          key={r.id}
          products={r.products}
          listId={`system_${r.id}`}
          label={`${r.title.lead} ${r.title.accent}`}
          availableFirst
          title={
            <>
              {r.title.lead} <Accent>{r.title.accent}</Accent>
            </>
          }
        />
      ))}
    </div>
  );
}

function Balance({ id, setId }: { id: string; setId: (id: string) => void }) {
  const domain = BALANCE_DOMAINS.find((d) => d.id === id) ?? BALANCE_DOMAINS[0];
  if (!domain) return null;
  return (
    <>
      <DomainCarousel domains={BALANCE_DOMAINS} value={domain.id} onChange={setId} label={L("Домены здоровья", "Health domains")} />
      <Fragment key={domain.id}>
        {domain.products.length > 0 && (
          <RuCards
            products={domain.products}
            listId={`balance_${domain.id}`}
            label={domain.label}
            availableFirst
            title={
              <>
                {L("Ваш маршрут:", "Your route:")} <Accent>{domain.label.toLowerCase()}</Accent>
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
 * Главная магазина России — разметка и компоненты главной основного магазина (HomeView), по схеме Карины: обложка —
 * система восстановления водного баланса (фундамент здоровья), под ней карточки систем, блок выбранной, затем акции,
 * хиты и наборы.
 *   Водный баланс — Гидрамакс Плюс и что в него входит.
 *   Красота и стройность — широкие карточки Промарина и Би-Лурона, под ними ряды по нашим доменам здоровья.
 *   Спорт — ряды продуктов по нашим доменам здоровья.
 *   Комплексное очищение — Корал Детокс, Парашилд, Коло-Вада Плюс, у каждого состав.
 *   Подбор по целям — домены здоровья (DomainCarousel) и их продукты и наборы.
 */
export function RuHome() {
  const [phase, setPhase] = useState<RuPhaseId>("hydration");
  const [domainId, setDomainId] = useState(BALANCE_DOMAINS[0]?.id ?? "");
  const ids = (US ? US_PHASES : RU_PHASES).map((p) => p.id);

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
  // в какую сторону въезжает новая фаза — как у HomeView
  const [prev, setPrev] = useState(phase);
  const [dir, setDir] = useState(1);
  if (phase !== prev) {
    setDir(ids.indexOf(phase) - ids.indexOf(prev) >= 0 ? 1 : -1);
    setPrev(phase);
  }
  const toPhase = () => document.getElementById("phases")?.scrollIntoView({ behavior: "smooth", block: "start" });
  // раздел выбрали (или открыли по ссылке) — его карточка въезжает в ленту, если была за краем экрана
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

  if (US) return <UsHome phase={phase} setPhase={setPhase} dir={dir} domainId={domainId} setDomainId={setDomainId} toPhase={toPhase} />;

  return (
    <main data-analytics-location="home">
      <div className={styles.heroWrap}>
      {/* обложка — одна: водный баланс, фундамент здоровья; системы — карточками ниже */}
      <HeroCarousel
        dotsOnImage
        activeIndex={0}
        onSelect={() => {}}
        labels={{ dots: "Обложка", dot: (n) => `Слайд ${n}` }}
        slides={[
          {
            title: (
              <>
                {RU_HERO.title.lead.map((l) => (
                  <Fragment key={l}>
                    {l}
                    <br />
                  </Fragment>
                ))}
                <Accent>{RU_HERO.title.accent}</Accent>
              </>
            ),
            image: RU_HERO.image,
            // веб: фото на весь блок, текст поверх
            wide: true,
            widePosition: RU_HERO.widePosition,
            // телефон: мягкое размытие под заголовком — размытой копией фото с плавной маской (полосы и маска на
            // backdrop-filter в Chrome давали ступеньки и резкий край)
            softTopBlur: true,
            cta: { label: RU_HERO.cta, onClick: toPhase },
          },
        ]}
      />
      </div>

      {/* разделы — карточки как плитки каталога (мятная 3D-иконка), по форме как акции, но уже; выбранная — с обводкой */}
      <Section tone="surface" className={styles.phaseCardsTop} data-analytics-section="phases_switcher">
        <div ref={switcher}>
          <Carousel label="Выберите систему" itemWidth="var(--ru-phase-w)" maxCols={5} minCols={5}>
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
                <img className={styles.phaseCardIcon} src={asset(p.icon)} alt="" />
                <span className={styles.phaseCardName}>{p.name}</span>
                {p.sub && <span className={styles.phaseCardSub}>{p.sub}</span>}
              </button>
            ))}
          </Carousel>
        </div>
      </Section>

      <div id="phases" className={styles.phase}>
        <Section tone="surface" className={phasesCss.section}>
          <div key={phase} className={`${phasesCss.inner} ${phasesCss.phaseSlide}`} style={{ ["--slide-dir" as string]: dir }}>
            {phase === "hydration" && <Pack pack={HYDRATION_PACK} tightTop />}
            {phase === "beauty" && BEAUTY_PACKS.map((pack, i) => <Pack key={pack.code} pack={pack} tightTop={i === 0} />)}
            {(phase === "beauty" || phase === "sport") && <System rows={SYSTEMS[phase]} />}
            {phase === "detox" && DETOX_PACKS.map((pack, i) => <Pack key={pack.code} pack={pack} tightTop={i === 0} />)}
            {phase === "balance" && <Balance id={domainId} setId={setDomainId} />}
          </div>
        </Section>
      </div>

      <div key={`tail-${phase}`} className={home.swap} style={{ ["--slide-dir" as string]: dir }}>
        <Tail />
      </div>

      {/* о компании: видео, производство, научный совет, отзывы, финал (отзыв покупателя: «не понимаешь, куда пришёл») */}
      <RuAbout />

    </main>
  );
}

/**
 * Главная США (coralclub.pro/us): обложка — три слайда американской главной (Hydration · Restart · Personalization),
 * скруглённая, как у России; под ней переключатель фаз пилюлями (прилипает к верху), фаза — наборы и домены,
 * дальше Promotions, Best sellers, Bundles и о компании (с историями участников из Instagram).
 */
function UsHome({
  phase,
  setPhase,
  dir,
  domainId,
  setDomainId,
  toPhase,
}: {
  phase: RuPhaseId;
  setPhase: (p: RuPhaseId) => void;
  dir: number;
  domainId: string;
  setDomainId: (id: string) => void;
  toPhase: () => void;
}) {
  const ids = US_PHASES.map((p) => p.id);
  const index = Math.max(0, ids.indexOf(phase));
  // переключатель прилип к верху экрана (прокрутили обложку) — рядом круг поиска: шапка с поиском уже уехала
  const switcher = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const el = switcher.current;
      if (!el) return;
      const top = parseFloat(getComputedStyle(el).top) || 0;
      setStuck(window.scrollY > 40 && el.getBoundingClientRect().top <= top + 1);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <main data-analytics-location="home">
      <div className={`${styles.heroWrap} ${styles.heroPhases}`}>
        <HeroCarousel
          dotsOnImage
          activeIndex={index}
          onSelect={(i) => setPhase(ids[i] ?? "hydration")}
          labels={{ dots: "Phases", dot: (n) => `Phase ${n}` }}
          slides={US_PHASES.map((p) => ({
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
            wide: true,
            widePosition: p.hero.widePosition,
            softTopBlur: true,
            cta: { label: p.hero.cta, onClick: toPhase },
          }))}
        />
      </div>

      {/* на телефоне шапка не липкая — переключатель у самого верха экрана; на вебе — под липкой шапкой (RuGrid) */}
      <div ref={switcher} className={`${home.phaseSwitcherSticky} ${styles.phaseOnImage}`} style={{ top: "calc(var(--ru-sticky-top, 0px) + env(safe-area-inset-top, 0px) + 12px)" }}>
        <div className={styles.phaseRow}>
          <PhaseSwitcherPills phases={US_PHASES.map((p) => ({ id: p.id, name: p.name }))} value={phase} onChange={(id) => setPhase(id as RuPhaseId)} label="Choose a phase" short={{}} compact />
          {/* телефон, при прокрутке: стеклянный круг поиска справа от переключателя */}
          <Link href={`${RU_BASE}/search/`} className={`${styles.glassSearch} ${stuck ? styles.glassSearchOn : ""}`} aria-label="Search" tabIndex={stuck ? 0 : -1} aria-hidden={!stuck}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </Link>
        </div>
      </div>

      <div id="phases" className={`${styles.phase} ${styles.phaseUnderPills}`}>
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

      <RuAbout />
    </main>
  );
}
