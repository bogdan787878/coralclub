"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Carousel } from "@/components/organisms/Carousel";
import { RU_BASE } from "@/lib/ru/shop";
import { loadRuBanners, promoSlug, type RuBanner } from "@/lib/ru/live";
import styles from "./Ru.module.css";

/**
 * «Акции» главной: по нажатию — каталог с акционными товарами (/catalog/?sale=1). Баннеры сайта России (тот же список, что в слайдере coralclub.ru, из API 2.0 /home),
 * вертикальными карточками в карусели; одна акция — карточка на всю ширину. Пока список не пришёл — серые
 * заглушки; пустой — блока нет.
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
  // одна акция — на телефоне карточка на всю ширину, баннер сайта целиком (16:9); на вебе — половина колонки
  // (на всю ширину 1200 px баннер выходит выше экрана)
  const single = banners?.length === 1;

  return (
    <Carousel
      label="Акции"
      title={title}
      itemWidth={single ? "100%" : "var(--ru-promo-w)"}
      maxCols={single ? 1 : 4}
      minCols={single ? 2 : 3}
    >
      {(banners ?? [null, null]).map((b, i) =>
        b ? (
          <Link key={b.href + i} className={`${styles.promo} ${single ? styles.promoWide : ""}`} href={`${RU_BASE}/catalog/?sale=${encodeURIComponent(promoSlug(b.href) || "sale")}`}
            data-analytics-id="promo_banner"
            data-analytics-promo={promoSlug(b.href) || "sale"}
            data-analytics-promo-name={b.title}
            data-analytics-creative={b.image.split("/").pop() ?? ""}
            data-analytics-slot={`home_promo_${i + 1}`}
          >
            <span className={styles.promoMedia}>
              {/* eslint-disable-next-line @next/next/no-img-element -- баннер с сайта магазина, внешний адрес */}
              <img src={b.image} alt="" loading={i > 1 ? "lazy" : undefined} />
              {b.logo && (
                // eslint-disable-next-line @next/next/no-img-element -- логотип акции с сайта магазина
                <img className={styles.promoLogo} src={b.logo} alt="" />
              )}
            </span>
            {/* текст акции целиком: заголовок, скидка, сроки, пометки (срок годности) */}
            <span className={styles.promoTitle}>{b.title}</span>
            {b.badges.length > 0 && (
              <span className={styles.promoInfo}>
                {b.badges.map((x) => (
                  // скидка — тегом, сроки — серым тегом (как на странице товара), пометки — текстом
                  <span key={x.text} className={x.kind === "off" ? styles.promoOff : x.kind === "dates" ? styles.promoDates : styles.promoNote}>
                    {x.text}
                  </span>
                ))}
              </span>
            )}
          </Link>
        ) : (
          <span key={i} className={styles.promo} aria-hidden="true">
            <span className={`${styles.promoMedia} ${styles.promoSkeleton}`} />
          </span>
        ),
      )}
    </Carousel>
  );
}
