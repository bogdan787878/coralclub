"use client";

import { useEffect, useState } from "react";
import styles from "./RuGarland.module.css";

/** Пролёт провода (px) и сколько пролётов рисуем — с запасом на ширину шапки (телефон и планшет, до 1023 px). */
const STEP = 72;
const STEPS = 16;
/** Провисание пролётов — чуть разное, чтобы провод был живой, а не штамп. */
const SAGS = [12, 15, 11, 14, 16, 12, 15, 13];
/** Плоские цвета фонариков по кругу: красный, жёлтый, зелёный, синий. */
const COLORS = ["#e8483f", "#f6c343", "#3dbb6a", "#3a86f0"];
/** Фонарик: круглый верх, к низу — заострённый (как ёлочная лампа C9); верх — под цоколем. */
const BULB = "M0 25C-4 21-8 16-8 11.5C-8 7.5-4.5 5 0 5C4.5 5 8 7.5 8 11.5C8 16 4 21 0 25Z";
const SHINE = "M-4.6 10.5C-4.6 8.6-3.4 7.6-2 7.4C-2.6 8.6-2.8 10.2-2.6 12.2C-3.6 12.6-4.6 11.8-4.6 10.5Z";

/** Новогодний сезон: с 1 декабря по 14 января (по часам посетителя). */
function inSeason(d = new Date()) {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 14);
}

/** Провод: пролёты-дуги между креплениями (y = 2), середина пролёта провисает на `sag`. */
const WIRE = Array.from({ length: STEPS }, (_, i) => `Q${i * STEP + STEP / 2} ${2 + SAGS[i % SAGS.length] * 2} ${(i + 1) * STEP} 2`).join(" ");

/** Фонарик — в самой нижней точке пролёта, чуть наклонён то влево, то вправо. */
const BULBS = Array.from({ length: STEPS }, (_, i) => ({
  x: i * STEP + STEP / 2,
  y: 2 + SAGS[i % SAGS.length] - 1,
  tilt: [-7, 5, -4, 8, -6, 4][i % 6],
  color: COLORS[i % COLORS.length],
}));

/**
 * Новогодняя гирлянда по нижнему краю шапки телефона (сейчас выключена: вернуть — <RuGarland /> в конец <header> RuPhoneHeader), плоская (SVG без теней и свечения): провод
 * дугами переходит с шапки на страницу, в каждой дуге — крупный фонарик. Только в сезон — по часам посетителя после
 * загрузки (страница статическая, сборка дату не знает). Нажатия проходят сквозь гирлянду.
 */
export function RuGarland() {
  const [on, setOn] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- дата посетителя известна только в браузере
  useEffect(() => setOn(inSeason()), []);
  if (!on) return null;
  return (
    <span className={styles.garland} aria-hidden="true">
      <svg width={STEP * STEPS} height={48} viewBox={`0 0 ${STEP * STEPS} 48`}>
        <path className={styles.wire} d={`M0 2 ${WIRE}`} />
        {BULBS.map((b, i) => (
          <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.tilt})`}>
            <path d={BULB} style={{ fill: b.color }} />
            <path className={styles.shine} d={SHINE} />
            <rect className={styles.cap} x={-4.5} y={-1} width={9} height={7.5} rx={2} />
          </g>
        ))}
      </svg>
    </span>
  );
}
