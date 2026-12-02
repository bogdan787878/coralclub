import type { CSSProperties, ReactNode } from "react";
import { getImageProps } from "next/image";
import { preload } from "react-dom";
import { BodyLong, Button, Heading } from "@/components/ui";
import styles from "./Hero.module.css";

export type HeroImage = {
  /** Shown at >=768px (matches Hero.module.css's breakpoint). */
  desktopSrc: string;
  /** Shown below 768px — pass the same value as desktopSrc when there's
   *  no dedicated mobile crop. */
  mobileSrc: string;
  alt: string;
};

export type HeroProps = {
  title: ReactNode;
  /** Text under the title; leave out for a title-only hero. */
  body?: ReactNode;
  /** Fills the panel as its background. */
  image: HeroImage;
  cta: { label: string; href?: string; onClick?: () => void };
  /** Preload the background image. Off for off-screen carousel slides. */
  priority?: boolean;
  /** Skip mounting the <Image> entirely (off-screen carousel slide, no
   *  interaction yet) — the navy panel + copy still render. */
  renderImage?: boolean;
  /** Phone and tablet: the title sits centred just above the button (photo's subject stays clear at the top). */
  align?: "top" | "bottom";
  /**
   * Web (1024+): the photo fills the whole block (the grid column, rounded) and the copy sits over it in white,
   * instead of the split panel (text column + photo cell). Pass a wide (16:9) desktopSrc.
   */
  wide?: boolean;
  /** wide: how the photo is framed (object-position), e.g. "50% 70%" */
  widePosition?: string;
  /**
   * Phone: the top blur as plain stacked bands (no masks), strongest first, e.g. [10, 8, 6, 4, 3, 2, 1] px — instead
   * of the default masked layers. Chrome ignores mask-image on a backdrop-filter element, so the masked layers render
   * as one solid blur with a hard bottom edge there; thin bands that each blur a little less fade out cleanly
   * everywhere. The bands share the .topBlur box (its height — from the page's CSS).
   */
  topBlurSteps?: number[];
};

/**
 * Hero — a panel whose background is the product photo, with white copy and
 * the primary call to action over it. Pair it with <SiteHeader /> above.
 * Presentational; <HeroCarousel> stacks these into a swipeable slider.
 */
export function Hero({
  title,
  body,
  image,
  cta,
  priority = true,
  renderImage = true,
  align = "top",
  wide = false,
  widePosition,
  topBlurSteps,
}: HeroProps) {
  return (
    <section
      className={`${styles.panel}${align === "bottom" ? ` ${styles.bottom}` : ""}${wide ? ` ${styles.wide}` : ""}`}
      style={widePosition ? ({ "--hero-wide-position": widePosition } as CSSProperties) : undefined}
    >
      {/* No src yet (a hero block with a missing/not-yet-uploaded image) —
          skip <Image> entirely and let the neutral-gray .panel background
          show through, instead of passing next/image an empty src. */}
      {renderImage && (image.mobileSrc || image.desktopSrc) && (
        <div className={styles.mediaCol}>
          <HeroPicture image={image} priority={priority} />
        </div>
      )}

      {/* Progressive blur, top 200px, mobile only (Hero.module.css hides it
          >=768px) — a single backdrop-filter can't vary its own blur radius
          across space, so this stacks a few bands, each blurred a different
          amount and faded in/out at a different depth, to approximate a
          smooth 20px -> 0px falloff. blur is set inline (not in the CSS
          module) because the build's autoprefixer rewrites the standalone
          `backdrop-filter` declaration down to just `-webkit-` and drops
          the unprefixed one, which some browsers need instead. */}
      <div className={styles.topBlur} aria-hidden="true">
        {topBlurSteps
          ? topBlurSteps.map((blur, i) => (
              <span
                key={i}
                className={styles.topBlurStep}
                style={{
                  top: `${(i * 100) / topBlurSteps.length}%`,
                  height: `${100 / topBlurSteps.length}%`,
                  backdropFilter: `blur(${blur}px)`,
                  WebkitBackdropFilter: `blur(${blur}px)`,
                }}
              />
            ))
          : [20, 14, 8, 3].map((blur, i) => (
              <span
                key={i}
                className={styles.topBlurLayer}
                style={{
                  backdropFilter: `blur(${blur}px)`,
                  WebkitBackdropFilter: `blur(${blur}px)`,
                }}
              />
            ))}
      </div>

      <div className={styles.content}>
        <div className={styles.copy}>
          {/* full width of the panel, flat 16px side gutters — Hero
              deliberately doesn't use <Container>/--container-max, so it
              stays full-bleed even where the rest of the page centers
              into a narrower column on wide screens */}
          <div className={styles.inset}>
            <Heading className={styles.title}>{title}</Heading>
          </div>
          {body ? (
            <BodyLong as="div" className={styles.body}>
              {body}
            </BodyLong>
          ) : null}
        </div>

        <div className={`${styles.inset} ${styles.ctaRow}`}>
          {cta.href ? (
            <Button variant="secondary" href={cta.href} className={styles.cta}>
              {cta.label}
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={cta.onClick}
              className={styles.cta}
            >
              {cta.label}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

/** Ширина, с которой показывается кадр для компьютера (Hero.module.css: @media (min-width: 768px)). */
const DESKTOP_MEDIA = "(min-width: 768px)";

/**
 * Фото героя — одним <picture> (art direction): кадр для телефона и для компьютера, но браузер скачивает только
 * нужный. Раньше были два <Image>, оба с приоритетом: на телефоне скрытый кадр для компьютера отнимал канал у
 * главной картинки (LCP). Первый слайд — предзагрузка по media и fetchpriority=high (в Next 16 `priority` его не ставит).
 */
function HeroPicture({ image, priority }: { image: HeroProps["image"]; priority: boolean }) {
  const common = { alt: image.alt, fill: true as const, sizes: "100vw", quality: 75 };
  const mobileSrc = image.mobileSrc || image.desktopSrc;
  const art = Boolean(image.desktopSrc) && image.desktopSrc !== mobileSrc;
  const mob = getImageProps({ ...common, src: mobileSrc, fetchPriority: priority ? "high" : "auto", loading: priority ? "eager" : "lazy" }).props;
  const desk = art ? getImageProps({ ...common, src: image.desktopSrc }).props : null;
  if (priority) {
    preload(mob.src, { as: "image", imageSrcSet: mob.srcSet, imageSizes: mob.sizes, fetchPriority: "high", ...(desk ? { media: "(max-width: 767px)" } : {}) });
    if (desk) preload(desk.src, { as: "image", imageSrcSet: desk.srcSet, imageSizes: desk.sizes, fetchPriority: "high", media: DESKTOP_MEDIA });
  }
  return (
    <picture>
      {desk && <source media={DESKTOP_MEDIA} srcSet={desk.srcSet} sizes={desk.sizes} />}
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt в props (getImageProps) */}
      <img {...mob} className={styles.bg} />
    </picture>
  );
}
