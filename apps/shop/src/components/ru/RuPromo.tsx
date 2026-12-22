"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Carousel } from "@/components/organisms/Carousel";
import { RU_BASE, RU_SITE } from "@/lib/ru/shop";
import { loadRuBanners, promoSlug, type RuBanner } from "@/lib/ru/live";
import ads from "../../../content/ru/ads.json";
import styles from "./Ru.module.css";
import cat from "./RuCatalog.module.css";
import { L, US } from "@/lib/ru/market";

type Ad = { advertiser: string; inn: string; erid?: string };
const ADS = ads as { advertiser: string; inn: string; banners: Record<string, Ad> };

/** Маркировка баннера (content/ru/ads.json, scripts/sync-ru-ads.mjs — с главной coralclub.ru): по пути ссылки; новой
 *  акции, которой ещё нет в файле, — рекламодатель по умолчанию, без токена. */
function adOf(b: RuBanner): Ad | null {
  // маркировка рекламы — закон России; у США её нет
  if (US) return null;
  let key = "";
  try {
    key = new URL(b.href, RU_SITE).pathname;
  } catch {
    /* ссылка не разобралась */
  }
  return ADS.banners[key] ?? (ADS.advertiser ? { advertiser: ADS.advertiser, inn: ADS.inn } : null);
}

/** Тег «Реклама» в правом нижнем углу баннера (внизу слева у баннеров надпись «БАД…»); по нажатию — рекламодатель,
 *  ИНН и токен (erid) над тегом. */
function AdMark({ ad }: { ad: Ad }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <span ref={box} className={styles.adMark}>
      <button type="button" className={styles.adTag} aria-expanded={open} data-analytics-id="promo_ad_info" onClick={() => setOpen((v) => !v)}>
        Реклама
      </button>
      {open && (
        <span className={styles.adInfo} role="note">
          {ad.advertiser}
          <br />
          ИНН {ad.inn}
          {ad.erid && (
            <>
              <br />
              erid: {ad.erid}
            </>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * «Акции» главной: по нажатию — каталог с акционными товарами (/catalog/?sale=1). Баннеры сайта России (тот же список, что в слайдере coralclub.ru, из API 2.0 /home),
 * в карусели. Телефон — как баннер в каталоге акции: 16:9, название и теги поверх картинки, карточка чуть уже экрана
 * (видна следующая); веб — баннер 2:1 целиком, текст под ним. Одна акция — карточка на всю ширину. Пока список не
 * пришёл — серые заглушки; пустой — блока нет. У каждой — тег «Реклама» с данными рекламодателя.
 */
export function RuPromo({ title }: { title?: ReactNode } = {}) {
  const [banners, setBanners] = useState<RuBanner[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadRuBanners().then((b) => alive && setBanners(b));
    return () => {
      alive = false;
    };
  }, []);
  if (banners && !banners.length) return null;
  // одна акция — на телефоне карточка на всю ширину; на вебе — половина колонки (на всю ширину 1200 px баннер выходит
  // выше экрана)
  const single = banners?.length === 1;

  return (
    <Carousel
      label={L("Акции", "Promotions")}
      title={title}
      itemWidth={single ? "100%" : "var(--ru-promo-w)"}
      maxCols={single ? 1 : 4}
      minCols={single ? 2 : 3}
    >
      {(banners ?? [null, null]).map((b, i) => {
        if (!b)
          return (
            <span key={i} className={styles.promo} aria-hidden="true">
              <span className={`${styles.promoMedia} ${styles.promoSkeleton}`} />
            </span>
          );
        const ad = adOf(b);
        return (
          <div key={b.href + i} className={styles.promoCard}>
            <Link
              className={`${styles.promo} ${single ? styles.promoWide : ""}`}
              href={`${RU_BASE}/catalog/?sale=${encodeURIComponent(promoSlug(b.href) || "sale")}`}
              data-analytics-id="promo_banner"
              data-analytics-promo={promoSlug(b.href) || "sale"}
              data-analytics-promo-name={b.title}
              data-analytics-creative={b.image.split("/").pop() ?? ""}
              data-analytics-slot={`home_promo_${i + 1}`}
            >
              <span className={styles.promoMedia}>
                {/* телефон: название и теги — поверх баннера, как в каталоге акции (RuCatalog .saleInfo) */}
                <span className={`${cat.saleInfo} ${styles.promoOver}`}>
                  <span className={cat.saleTitle}>{b.title}</span>
                  {b.badges.length > 0 && (
                    <span className={cat.saleBadges}>
                      {b.badges.map((x) => (
                        <span key={x.text} className={x.kind === "off" ? cat.saleOff : cat.saleNote}>
                          {x.kind === "off" ? `${L("Акция", "Sale")} ${x.text}` : x.text}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element -- баннер с сайта магазина, внешний адрес */}
                <img src={b.image} alt="" loading={i > 1 ? "lazy" : undefined} />
                {b.logo && (
                  // eslint-disable-next-line @next/next/no-img-element -- логотип акции с сайта магазина
                  <img className={styles.promoLogo} src={b.logo} alt="" />
                )}
              </span>
              {/* веб: текст акции под баннером целиком — заголовок, скидка, сроки, пометки (срок годности) */}
              <span className={`${styles.promoTitle} ${styles.promoBelow}`}>{b.title}</span>
              {b.badges.length > 0 && (
                <span className={`${styles.promoInfo} ${styles.promoBelow}`}>
                  {b.badges.map((x) => (
                    // скидка — тегом, сроки — серым тегом (как на странице товара), пометки — текстом
                    <span key={x.text} className={x.kind === "off" ? styles.promoOff : x.kind === "dates" ? styles.promoDates : styles.promoNote}>
                      {x.text}
                    </span>
                  ))}
                </span>
              )}
            </Link>
            {/* тег — рядом со ссылкой, не внутри: кнопка в ссылке — недопустимая разметка, нажатие ушло бы в акцию */}
            {ad && <AdMark ad={ad} />}
          </div>
        );
      })}
    </Carousel>
  );
}
