"use client";

import { Chip, Chips, OptionCard, OptionCards } from "@/components/ui";
import { useRuPrices } from "@/lib/ru/live";
import { rub, type RuProduct } from "@/lib/ru/shop";
import styles from "./RuPdp.module.css";

/**
 * Выбор фасовки на странице товара — карточки выбора UI kit (как способы доставки): подпись фасовки и цена
 * участника; у шейка — ещё вкус (чипы). Выбор меняет артикул: цену, наличие и то, что ляжет в корзину.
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
    return <span className={l.available && l.club !== null ? undefined : styles.variantOut}>{l.available && l.club !== null ? rub(l.club) : "Нет в наличии"}</span>;
  };

  return (
    <div className={styles.variants}>
      {packs.length > 1 && (
        <OptionCards label="Фасовка">
          {packs.map((pack) => {
            const v = inPack(pack);
            return <OptionCard key={pack} name={`ru-pack-${p.slug}`} checked={pack === cur.pack} onChange={() => onPick(v.code)} title={pack} lines={priceOf(v.code)} />;
          })}
        </OptionCards>
      )}
      {flavors.length > 1 && (
        <div className={styles.flavors}>
          <p className={styles.variantLabel}>
            Вкус: <span>{cur.option}</span>
          </p>
          <Chips aria-label="Вкус">
            {flavors.map((v) => (
              <Chip key={v.code} active={v.code === cur.code} aria-pressed={v.code === cur.code} onClick={() => onPick(v.code)}>
                {v.option}
              </Chip>
            ))}
          </Chips>
        </div>
      )}
    </div>
  );
}
