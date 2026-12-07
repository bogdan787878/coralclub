"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Accent, BodyLong, Container, Heading, Icon } from "@/components/ui";
import { addItem, useCart, setQty } from "@/lib/cart";
import { productHref } from "@/lib/catalog";
import { Carousel } from "./Carousel";
import { ImageSlider } from "./ImageSlider";
import type { Product } from "@/lib/products";
import styles from "./SeriesFeature.module.css";

export type SeriesFeatureProps = {
  /** Name of the set, e.g. "Hydration" → "The Hydration Series". */
  seriesName: string;
  /** Overrides the default "The {seriesName} Series" heading. Ignored when
   *  blurbTitle is set. */
  heading?: ReactNode;
  /** The product that represents the set. Omit for a product LINE with no
   *  single bundle SKU (e.g. Privilege) — the name/price/cart row is
   *  skipped. */
  product?: Product | null;
  /** Big-card photos — typically the series' own CMS-uploaded images
   *  (Series Blocks), independent of the product's own PDP packshots.
   *  Omit (or pass an empty list) to fall back to the product's PDP
   *  images, or a placeholder when there's no product either. */
  images?: { src: string; alt: string }[];
  /** Replaces the generic heading with the phase's own — sans lead +
   *  Newton-italic accent, same convention as Hero/Editorial — plus an
   *  optional body paragraph under it, both above the image. Also switches
   *  to the desktop layout: the card on the left, the text beside it on
   *  the right, not sticky (see .blockSplit) — the generic heading keeps
   *  the older image-beside-text layout instead. */
  blurbTitle?: { lead: string; accent: string };
  blurbBody?: string;
  /** Pre-rendered "what's in it" cards. Below 1024px these sit in their
   *  own scroll row directly under the card, inside this block; at
   *  1024px+ they move into the shared full-bleed <Carousel> underneath
   *  the whole block instead (same treatment as Restart's own product
   *  carousel), rather than staying confined next to the card. */
  carouselItems?: ReactNode[];
  /** Заголовок над рядом «что входит» — как у остальных каруселей главной (h2), например «Что входит в набор». */
  carouselTitle?: ReactNode;
  /** Drops the block's own top margin — for callers that already sit in a
   *  flex column with its own gap (e.g. PhasesSection), where the
   *  self-margin would double up on that gap. */
  tightTop?: boolean;
  /** desktop: no 56px top padding of the split layout — the block opens its section right under another block
   *  (RU home: under the section cards, the gap is the section's own) */
  flushTop?: boolean;
  /** Своя покупка вместо общей корзины магазина (магазин России): название, цены, ссылка, количество и
   *  действия корзины. С ней `product` не нужен. */
  buy?: {
    href: string;
    name: string;
    /** цена; пока грузится — свой элемент (скелетон) */
    now: ReactNode;
    was?: string;
    note?: string;
    /** под ценой, без плашки (баллы участника в магазине России) */
    extra?: ReactNode;
    qty: number;
    /** нет — товара нет в наличии: кнопки корзины нет */
    onAdd?: () => void;
    onSetQty: (n: number) => void;
  };
  /** Подписи для переведённой витрины (по умолчанию английские). */
  labels?: { add?: string; removeOne?: string; addOne?: string; inside?: string };
};

function CartIcon() {
  return (
    <Icon name="cart" size={24} />
  );
}

/**
 * SeriesFeature — spotlights a set as a whole: a heading, an image, and
 * (when there's a single bundle product) its name + price with a floating
 * cart button, plus an optional row of "what's in it" cards.
 */
export function SeriesFeature({
  seriesName,
  heading,
  product,
  images: customImages,
  blurbTitle,
  blurbBody,
  carouselItems,
  tightTop,
  flushTop,
  buy,
  labels,
  carouselTitle,
}: SeriesFeatureProps) {
  const cart = useCart();
  const [acted, setActed] = useState(false);
  const anim = acted ? ` ${styles.animIn}` : "";

  const club = buy ? buy.now : product?.prices[0]?.price;
  const clubNote = buy ? buy.note : product?.prices[0]?.note;
  const regular = buy ? buy.was : product?.prices[1]?.price;
  const shopHref = product?.prices[1]?.cta.href;
  const images =
    customImages && customImages.length > 0
      ? customImages
      : product
        ? product.pdpImages.map((src) => ({ src, alt: product.name }))
        : [];

  const coralId = product?.coralId;
  const qty = buy ? buy.qty : coralId ? (cart.find((l) => l.coralId === coralId)?.qty ?? 0) : 0;

  const href = buy ? buy.href : product ? productHref(product.slug) : undefined;
  const changeQty = (n: number) => (buy ? buy.onSetQty(n) : coralId && setQty(coralId, n));

  const add = () => {
    if (buy) {
      setActed(true);
      buy.onAdd?.();
      return;
    }
    if (!product) return;
    setActed(true);
    addItem({
      coralId: coralId as string,
      slug: product.slug,
      name: product.name,
      price: club as string,
      image: images[0]?.src,
    });
  };

  const split = Boolean(blurbTitle);

  return (
    <>
      <Container className={styles.container}>
        <div
          className={`${styles.block}${split ? ` ${styles.blockSplit}` : ""}${tightTop ? ` ${styles.tightTop}` : ""}${flushTop ? ` ${styles.flushTop}` : ""}`}
        >
          {blurbTitle ? (
            <div className={styles.intro}>
              <Heading as="h2" className={styles.title}>
                {blurbTitle.lead}
                {/* без точки в конце первой части (магазин России) — курсив с новой строки, чтобы не слиплось в одну фразу */}
                {/[.!?…,:;]$/.test(blurbTitle.lead) ? " " : <br />}
                <Accent>{blurbTitle.accent}</Accent>
              </Heading>
              {blurbBody && (
                <BodyLong className={styles.introBody}>{blurbBody}</BodyLong>
              )}
            </div>
          ) : (
            <Heading as="h2" className={styles.title}>
              {heading ?? `The ${seriesName} Series`}
            </Heading>
          )}

          <div className={styles.cardWrap}>
            <div className={styles.media}>
              <div className={styles.mediaInner}>
                {images.length > 0 ? (
                  <ImageSlider
                    images={images}
                    // телефон — во всю ширину; веб (≥1024) — колонка не шире половины контейнера 1200
                    sizes="(min-width: 1024px) 600px, 100vw"
                    fit="cover"
                    href={href}
                    lightDots
                  />
                ) : (
                  <span className={styles.mediaEmpty} aria-hidden="true" />
                )}
              </div>
            </div>

            {/* on mobile just two more flex children (display:contents below
                1024px); on desktop this becomes the text column beside .media
                (generic heading) or stays stacked under it (blurbTitle) */}
            {(product || buy) && (
              <div className={styles.info}>
                <div className={styles.priceRow}>
                  {/* name + price share one frame; the stretched link still
                      covers the whole card via .name::after */}
                  <div className={styles.nameFrame}>
                    <Link href={href as string} className={styles.name}>
                      {buy ? buy.name : product?.headline}
                    </Link>
                    <p className={styles.price}>
                      <span className={styles.now}>{club}</span>
                      <span className={styles.was}>{regular}</span>
                    </p>
                    {clubNote && (
                      <span className={styles.savings}>{clubNote}</span>
                    )}
                    {buy?.extra}
                  </div>

                  {/* fixed-width slot, sized for the stepper (the widest of
                      the three states) so the name column beside it doesn't
                      reflow when a cart button swaps for a stepper */}
                  <div className={styles.actionSlot}>
                    {buy && !buy.onAdd && qty === 0 ? null : coralId || buy ? (
                      qty > 0 ? (
                        <span className={styles.stepper + anim}>
                          <button
                            type="button"
                            aria-label={labels?.removeOne ?? "Remove one"}
                            onClick={() => {
                              setActed(true);
                              changeQty(qty - 1);
                            }}
                          >
                            −
                          </button>
                          <span
                            className={styles.stepperCount}
                            aria-live="polite"
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={labels?.addOne ?? "Add one"}
                            onClick={() => {
                              setActed(true);
                              changeQty(qty + 1);
                            }}
                          >
                            +
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={styles.cart + anim}
                          onClick={add}
                          aria-label={labels?.add ?? "Add to cart"}
                        >
                          <CartIcon />
                        </button>
                      )
                    ) : (
                      <a
                        className={styles.cart}
                        href={shopHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Add to cart"
                      >
                        <CartIcon />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* mobile/tablet only (hidden at 1024px+, see .carouselSlot) — a
              scroll row confined to the card's own column */}
          {carouselItems && carouselItems.length > 0 && carouselTitle && (
            <Heading as="h2" className={`${styles.insideTitle} ${styles.insideMobile}`}>
              {carouselTitle}
            </Heading>
          )}
          {carouselItems && carouselItems.length > 0 && (
            <div className={styles.carouselSlot}>
              {carouselItems.map((item, i) => (
                <div key={i} className={styles.carouselItem}>
                  {item}
                </div>
              ))}
            </div>
          )}
        </div>
      </Container>

      {/* desktop only (1024px+, see .desktopCarousel) — the shared
          full-bleed <Carousel>, same treatment as Restart's own product
          carousel, sitting below the whole card instead of confined
          beside it */}
      {carouselItems && carouselItems.length > 0 && (
        <div className={`${styles.desktopCarousel}${carouselTitle ? ` ${styles.desktopCarouselTitled}` : ""}`}>
          {/* заголовок — родной заголовок карусели, как у остальных рядов главной («Хиты продаж») */}
          <Carousel label={`${seriesName} — ${labels?.inside ?? "what's in it"}`} title={carouselTitle}>
            {carouselItems}
          </Carousel>
        </div>
      )}
    </>
  );
}
