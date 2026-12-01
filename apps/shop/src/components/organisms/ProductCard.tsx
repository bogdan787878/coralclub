"use client";

import { Icon } from "@/components/ui";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./ProductCard.module.css";

export type ProductImage = {
  src: string;
  alt: string;
  /** object-position for framing the packshot. */
  position?: string;
};

/**
 * A plain packshot (product centered on its own transparent canvas) needs
 * object-fit:contain to show accurately. A full lifestyle-style photo
 * (different composition, not on our packshot canvas convention) looks
 * tiny/off-center under contain — it needs cover instead.
 *
 * Defaults by slide position: the first slide (the packshot every product
 * has) is contain; every slide after it defaults to cover, since in
 * practice that's almost always a lifestyle photo added after the
 * packshot — so uploading a second image in the CMS doesn't also require
 * remembering to tag it. A slide can still override the default by
 * appending `?fit=cover` or `?fit=contain` to its path in
 * content/products/<slug>.json (e.g. a second packshot angle wants
 * contain) — this strips that marker back out before it reaches <Image>,
 * so the loader/manifest lookup sees the clean path.
 */
function resolveFit(
  src: string,
  index: number,
): { src: string; fit: "contain" | "cover" } {
  const qIndex = src.indexOf("?");
  const byPosition = index === 0 ? "contain" : "cover";
  if (qIndex === -1) return { src, fit: byPosition };
  const base = src.slice(0, qIndex);
  const params = new URLSearchParams(src.slice(qIndex + 1));
  const override = params.get("fit");
  const fit =
    override === "cover" || override === "contain" ? override : byPosition;
  params.delete("fit");
  const rest = params.toString();
  return { src: rest ? `${base}?${rest}` : base, fit };
}

export type ProductCardProps = {
  /** первый экран (верх сетки каталога): первое фото — сразу и с высоким приоритетом, а не лениво */
  priority?: boolean;
  /** Two-line product name. */
  title: ReactNode;
  /** Tan category pill above the name. */
  category?: string;
  /** Green tag above the name — what the product is for. */
  tag?: string;
  /** Keep the tag's height when this card has none, so the names and
   *  prices of neighbouring cards still line up. */
  reserveTag?: boolean;
  /** Current / sale price. */
  price: ReactNode;
  /** Struck-through "was" price shown next to it. */
  priceWas?: ReactNode;
  /** Small pill after the prices — e.g. the discount size "−20%". */
  priceTag?: ReactNode;
  /** Several pills after the prices (e.g. «Клубная −20%» and «Акция −10%») — each the same as priceTag. */
  priceTags?: ReactNode[];
  /** A second, smaller line under the prices — e.g. the member price for a guest. */
  priceNote?: ReactNode;
  /** в строке цены, прижато к правому краю (баллы участника в магазине России) */
  priceAside?: ReactNode;
  /** Round "sticker" over the photo's top-left corner, e.g. 5 / масок. */
  badge?: { count: string; unit: string };
  /** Product page the name links to; leave out for a card with no page. */
  href?: string;
  /** Packshots — one per slide of the card's own nested carousel. */
  images?: ProductImage[];
  /** Where the cart button links when there's no local-cart handler. */
  cartHref?: string;
  /** Adds the product to the local cart. Takes over the cart button. */
  onAddToCart?: () => void;
  /** Current quantity of this product in the cart. */
  cartQty?: number;
  /** Set the cart quantity (0 removes). Powers the −/+ stepper. */
  onSetQty?: (qty: number) => void;
  /** Fill the container (for a grid) instead of the fixed 150px carousel width. */
  fluid?: boolean;
  /** Words of the card's buttons (screen readers); English by default. */
  labels?: Partial<ProductCardLabels>;
  /** One card across the whole row: a lower, wider picture tile. */
  wide?: boolean;
};
export type ProductCardLabels = { prev: string; next: string; removeOne: string; addOne: string; add: string };
const CARD_EN: ProductCardLabels = { prev: "Previous image", next: "Next image", removeOne: "Remove one", addOne: "Add one", add: "Add to bag" };
export const CARD_RU: ProductCardLabels = { prev: "Предыдущее фото", next: "Следующее фото", removeOne: "Убрать одну", addOne: "Добавить ещё", add: "В корзину" };

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return <Icon name={direction === "left" ? "back" : "next"} />;
}

/** A link when the card has a page, a plain span when it has none. */
function MaybeLink({
  href,
  children,
  ...rest
}: {
  href?: string;
  children?: ReactNode;
  className?: string;
  tabIndex?: number;
  style?: CSSProperties;
  "aria-hidden"?: boolean | "true" | "false";
  "data-analytics-id"?: string;
}) {
  return href ? (
    <Link href={href} {...rest}>
      {children}
    </Link>
  ) : (
    <span {...rest}>{children}</span>
  );
}

function CartIcon() {
  return (
    <Icon name="cart" size={24} />
  );
}

/**
 * ProductCard — a packshot tile (the only filled surface; the section
 * behind is the "card") with its own nested image carousel + dots and a
 * floating cart button; below it, on no background, the category pill, the
 * name and the sale price. The text block links to the product page.
 */
export function ProductCard({
  priority = false,
  title,
  category,
  tag,
  reserveTag,
  price,
  priceWas,
  priceTag,
  priceTags,
  priceNote,
  priceAside,
  badge,
  href,
  images = [],
  cartHref = "#add-to-bag",
  onAddToCart,
  cartQty = 0,
  onSetQty,
  fluid = false,
  labels,
  wide = false,
}: ProductCardProps) {
  const L = { ...CARD_EN, ...labels };
  const [active, setActive] = useState(0);
  const [acted, setActed] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const anim = acted ? ` ${styles.animIn}` : "";

  const onScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    setActive(Math.round(el.scrollLeft / el.clientWidth));
  };

  const multi = images.length > 1;

  const page = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth, behavior: "smooth" });
  };

  return (
    <article className={`${styles.card}${fluid ? ` ${styles.fluid}` : ""}${wide ? ` ${styles.wide}` : ""}`}>
      <div className={styles.media}>
        {badge && (
          <span className={styles.badge}>
            <span className={styles.badgeCount}>{badge.count}</span>
            <span className={styles.badgeUnit}>{badge.unit}</span>
          </span>
        )}
        <div
          className={styles.track}
          ref={trackRef}
          onScroll={multi ? onScroll : undefined}
        >
          {images.length ? (
            images.map((img, i) => {
              const { src, fit } = resolveFit(img.src, i);
              return (
                <span className={styles.slide} key={i}>
                  {/* Link lives inside the scroll track (a real descendant of
                    it, not an overlay sibling) so the browser can tell a
                    tap from a drag on its own — an overlay on top of the
                    track would intercept the swipe instead of passing it
                    through. */}
                  <MaybeLink
                    href={href}
                    className={styles.frame}
                    data-analytics-id="card_photo_link"
                    tabIndex={-1}
                    style={fit === "cover" ? { inset: 0 } : undefined}
                  >
                    <Image
                      src={src}
                      alt={img.alt}
                      fill
                      sizes="(max-width: 767px) 150px, 250px"
                      priority={priority && i === 0}
                      style={{
                        objectFit: fit,
                        ...(img.position
                          ? { objectPosition: img.position }
                          : {}),
                      }}
                    />
                  </MaybeLink>
                </span>
              );
            })
          ) : (
            <span
              className={`${styles.slide} ${styles.slideEmpty}`}
              aria-hidden="true"
            >
              <MaybeLink
                href={href}
                className={styles.mediaLink}
                aria-hidden="true"
                tabIndex={-1}
              />
            </span>
          )}
        </div>

        {/* desktop only, and only when there's something to page through
            (see .arrow) — revealed on hovering the tile, since a mouse
            has no swipe gesture to fall back on */}
        {multi && (
          <>
            <button
              type="button"
              className={`${styles.arrow} ${styles.arrowPrev}`}
              onClick={() => page(-1)}
              aria-label={L.prev}
              data-analytics-id="card_image_prev"
              disabled={active === 0}
              tabIndex={-1}
            >
              <ChevronIcon direction="left" />
            </button>
            <button
              type="button"
              className={`${styles.arrow} ${styles.arrowNext}`}
              onClick={() => page(1)}
              aria-label={L.next}
              data-analytics-id="card_image_next"
              disabled={active === images.length - 1}
              tabIndex={-1}
            >
              <ChevronIcon direction="right" />
            </button>
          </>
        )}

        {onAddToCart ? (
          cartQty > 0 ? (
            <span className={styles.stepper + anim}>
              <button
                type="button"
                aria-label={L.removeOne}
                data-analytics-id="card_qty_dec"
                onClick={() => {
                  setActed(true);
                  onSetQty?.(cartQty - 1);
                }}
              >
                −
              </button>
              <span className={styles.stepperCount} aria-live="polite">
                {cartQty}
              </span>
              <button
                type="button"
                aria-label={L.addOne}
                data-analytics-id="card_qty_inc"
                onClick={() => {
                  setActed(true);
                  onSetQty?.(cartQty + 1);
                }}
              >
                +
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActed(true);
                onAddToCart();
              }}
              className={styles.cart + anim}
              aria-label={L.add}
              data-analytics-id="card_add_to_cart_btn"
            >
              <CartIcon />
            </button>
          )
        ) : /^https?:/.test(cartHref) ? (
          <a
            href={cartHref}
            className={styles.cart}
            aria-label={L.add}
            target="_blank"
            rel="noopener noreferrer"
          >
            <CartIcon />
          </a>
        ) : (
          <Link href={cartHref} className={styles.cart} aria-label={L.add}>
            <CartIcon />
          </Link>
        )}
      </div>

      {multi && (
        <span className={styles.dots} aria-hidden="true">
          {images.map((_, i) => (
            <span
              key={i}
              className={`${styles.dot} ${i === active ? styles.dotOn : ""}`}
            />
          ))}
        </span>
      )}

      <div className={styles.info}>
        {category && <span className={styles.category}>{category}</span>}
        {tag ? (
          <span className={styles.tag}>{tag}</span>
        ) : reserveTag ? (
          <span className={styles.tagSpacer} aria-hidden="true" />
        ) : null}

        <h3 className={styles.title}>
          <MaybeLink
            href={href}
            className={styles.titleLink}
            data-analytics-id="card_name_link"
          >
            {title}
          </MaybeLink>
        </h3>

        <p className={styles.price}>
          <span className={styles.priceNow}>{price}</span>
          {priceWas && <span className={styles.priceWas}>{priceWas}</span>}
          {priceTag && <span className={styles.priceTag}>{priceTag}</span>}
          {priceTags?.map((t, i) => (
            <span key={i} className={styles.priceTag}>
              {t}
            </span>
          ))}
          {priceAside && <span className={styles.priceAside}>{priceAside}</span>}
        </p>
        {priceNote && <p className={styles.priceNote}>{priceNote}</p>}
      </div>
    </article>
  );
}
