"use client";

import type { ReactNode } from "react";
import { Carousel } from "@/components/organisms/Carousel";
import { ProductCard } from "@/components/organisms/ProductCard";
import { CARD_RU } from "@/components/organisms/ProductCard";
import { addRu, qtyOf, setRuQty, useRuCart } from "@/lib/ru/cart";
import { ruHrefOf, rub, ruTitle, type RuProduct } from "@/lib/ru/shop";
import { useRuMember, useRuPrices, useRuSaleInfo } from "@/lib/ru/live";
import { RuPoints, hasPoints } from "./RuPoints";
import { RuPriceSkeleton } from "./RuPriceSkeleton";

/** Карточка товара магазина России: цена участника, зачёркнутая обычная и тег скидки — для гостя и участника. */
export function RuCard({
  p,
  index,
  wide,
  single,
  eager,
}: {
  p: RuProduct;
  index: number;
  wide?: boolean;
  /** одно фото, без слайдера (карусели) */
  single?: boolean;
  /** первый экран сетки: фото сразу, с высоким приоритетом (LCP) */
  eager?: boolean;
}) {
  const member = useRuMember();
  const prices = useRuPrices();
  const cart = useRuCart();
  const live = prices.get(p.code);
  const club = live?.club ?? null;
  const retail = live?.retail ?? null;
  const sold = live ? live.available && club !== null : true;
  const title = ruTitle(p);

  // гость: цена участника, зачёркнутая обычная и тег скидки (вход — при оформлении заказа); вошедший член клуба —
  // одна своя цена; товар в акции — для всех цена акции, зачёркнутая цена до акции и скидка акции
  const sale = useRuSaleInfo().get(p.code);
  const off = club !== null && retail && retail > club ? Math.round((1 - club / retail) * 100) : 0;
  const price = !live ? <RuPriceSkeleton /> : !sold ? "Нет в наличии" : rub(club as number);
  const was = live && sold && sale ? rub(sale.was) : live && sold && off > 0 && member !== true ? rub(retail as number) : undefined;
  const tag = sale ? sale.tag : `−${off}%`;
  // вошедшему члену клуба вместо скидки — баллы за товар
  const points = member === true && live && sold && hasPoints(live.bonuses) ? <RuPoints n={live.bonuses} /> : undefined;

  return (
    <div data-analytics-item={p.code} data-analytics-index={index} style={{ display: "contents" }}>
      <ProductCard
        fluid
        priority={eager}
        wide={wide}
        title={title}
        tag={p.tag}
        labels={CARD_RU}
        price={price}
        priceWas={was}
        priceTag={!points && was ? tag : undefined}
        priceAside={points}
        href={ruHrefOf(p)}
        cartHref={ruHrefOf(p)}
        images={single ? p.images.slice(0, 1) : p.images /* первым всегда пэкшот на сером, и у широкой карточки */}
        cartQty={qtyOf(cart, p.code)}
        onSetQty={(next) => setRuQty(p.code, next)}
        onAddToCart={live && sold ? () => addRu(p, Boolean(member), rub(club as number), was) : undefined}
      />
    </div>
  );
}

/**
 * Ряд карточек (карусель на телефоне, сетка на вебе). `availableFirst` — товары, которых нет в наличии в городе
 * покупателя, в конец ряда (для подборок; состав набора остаётся по порядку).
 */
export function RuCards({
  products,
  label,
  listId,
  minCols,
  availableFirst,
  title,
}: {
  products: RuProduct[];
  /** заголовок ряда — как у каруселей главной основного магазина */
  title?: ReactNode;
  label: string;
  listId: string;
  minCols?: number;
  availableFirst?: boolean;
}) {
  const prices = useRuPrices();
  const sold = (p: RuProduct) => {
    const live = prices.get(p.code);
    return !live || (live.available && live.club !== null);
  };
  const list = availableFirst ? [...products.filter(sold), ...products.filter((p) => !sold(p))] : products;
  return (
    <div data-analytics-list={listId} data-analytics-list-items={list.map((p) => p.code).join(",")}>
      <Carousel label={label} title={title} maxCols={4} minCols={minCols} stretchFew>
        {list.map((p, i) => (
          // в каруселях — одно фото: слайдер фото внутри прокручиваемого ряда мешает листать ряд
          <RuCard key={p.slug} p={p} index={i + 1} wide={products.length === 1} single />
        ))}
      </Carousel>
    </div>
  );
}
