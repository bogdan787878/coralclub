"use client";

import Image from "next/image";
import { OptionCard, OptionCards } from "@/components/ui";
import { useRuPrices } from "@/lib/ru/live";
import { rub, type RuProduct } from "@/lib/ru/shop";
import styles from "./RuPdp.module.css";
import { L } from "@/lib/ru/market";

/**
 * Выбор фасовки на странице товара — карточки выбора UI kit (как способы доставки): подпись фасовки и цена
 * участника; у шейка — ещё вкус (плитки: пэкшот вкуса и подпись под ним, выбранный — рамкой). Выбор меняет
 * артикул: цену, наличие и то, что ляжет в корзину.
 */
export function RuVariantPicker({ p, code, onPick }: { p: RuProduct; code: number; onPick: (code: number) => void }) {
  const prices = useRuPrices();
  const cur = p.variants.find((v) => v.code === code) ?? p.variants[0];
  if (!cur || p.variants.length < 2) return null;
  const packs = [...new Set(p.variants.map((v) => v.pack))];
  const flavors = p.variants.filter((v) => v.pack === cur.pack && v.option);
  // фасовка того же вкуса, иначе первая
  const inPack = (pack: string) => p.variants.find((v) => v.pack === pack && v.option === cur.option) ?? p.variants.find((v) => v.pack === pack)!;
  const priceOf = (c: number) => {
    const l = prices.get(c);
    if (!l) return undefined;
    return <span className={l.available && l.club !== null ? undefined : styles.variantOut}>{l.available && l.club !== null ? rub(l.club) : L("Нет в наличии", "Out of stock")}</span>;
  };

  return (
    <div className={styles.variants}>
      {packs.length > 1 && (
        <OptionCards label={L("Фасовка", "Size")}>
          {packs.map((pack) => {
            const v = inPack(pack);
            return <OptionCard key={pack} name={`ru-pack-${p.slug}`} checked={pack === cur.pack} onChange={() => onPick(v.code)} title={pack} lines={priceOf(v.code)} />;
          })}
        </OptionCards>
      )}
      {flavors.length > 1 && (
        <div className={styles.flavors} role="radiogroup" aria-label={L("Вкус", "Flavor")}>
          {flavors.map((v) => {
            const on = v.code === cur.code;
            return (
              <button
                key={v.code}
                type="button"
                role="radio"
                aria-checked={on}
                className={`${styles.flavor} ${on ? styles.flavorOn : ""}`}
                onClick={() => onPick(v.code)}
              >
                <span className={styles.flavorImg}>
                  {v.preview && <Image src={v.preview} alt="" fill sizes="88px" />}
                </span>
                <span className={styles.flavorName}>{v.option}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
