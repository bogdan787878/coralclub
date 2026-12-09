#!/usr/bin/env python3
"""Превью фото сайта России для карточек: обрезает пустой серый фон вокруг продукта.

Фото каталога ru.coral.club — горизонтальные кадры 1920×1280 на сером #f6f6f6, продукт занимает 20–50 % ширины.
В вертикальной плитке карточки (5:7, фото вписано целиком) он выходит крошечным. Скрипт скачивает фото, которые идут
в карточки (превью товара, два первых фото и превью фасовок), находит продукт по отличию от цвета фона в углах и
обрезает с полями 8 %. Фон обрезанного кадра тот же #f6f6f6, что у плитки, — шва нет.

Фото не на однотонном фоне (интерьер, сцена) не трогаем. Результат: public/images/products/ru/thumb/*.webp и
content/ru/thumbs.json (адрес сайта → свой путь); магазин подставляет их в lib/ru/shop.ts.

Запуск: python3 scripts/crop-ru-thumbs.py  (из apps/shop; уже обрезанные не перекачивает, --force — заново)
"""
from __future__ import annotations

import hashlib
import io
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "content/ru/catalog.json"
OUT_DIR = ROOT / "public/images/products/ru/thumb"
MAP = ROOT / "content/ru/thumbs.json"
MARGIN = 0.08  # поля вокруг продукта, доля от большей стороны продукта
MAX_SIDE = 720
FORCE = "--force" in sys.argv


def urls() -> list[str]:
    d = json.loads(CATALOG.read_text())
    items = d if isinstance(d, list) else d["products"]
    out: list[str] = []
    for x in items:
        if x.get("preview"):
            out.append(x["preview"])
        out += x.get("pictures", [])[:2]
        out += [v["preview"] for v in x.get("variants", []) if v.get("preview")]
    return list(dict.fromkeys(u for u in out if u.startswith("https://ru.coral.club/")))


TILE_BG = 246  # фон плитки карточки (#f6f6f6)


def fit_bg(im: Image.Image, bg: tuple[int, int, int]) -> Image.Image:
    """Фон кадра (#efefef, #f9f9f9…) → фон плитки #f6f6f6: светлые нейтральные тона сдвигаем плавно (от 200),
    чтобы тени у упаковки не получили ступеньку. Цветные пиксели не трогаем."""
    b = sum(bg) / 3
    if abs(b - TILE_BG) <= 1 or b <= 200:
        return im
    import numpy as np

    a = np.asarray(im).astype(np.float32)
    v = a.mean(2)
    m = ((a.max(2) - a.min(2)) <= 6) & (v >= 200)
    k = (TILE_BG - 200) / (b - 200)
    nv = np.where(m, np.minimum(200 + (v - 200) * k, 255), v)
    return Image.fromarray(np.clip(a + (nv - v)[..., None], 0, 255).astype(np.uint8))


def crop(im: Image.Image) -> Image.Image | None:
    rgb = im.convert("RGB")
    w, h = rgb.size
    corners = [rgb.getpixel(p) for p in ((2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3))]
    bg = corners[0]
    # однотонный фон: все углы почти одного цвета и светлые
    if any(max(abs(a - b) for a, b in zip(c, bg)) > 6 for c in corners) or min(bg) < 225:
        return None
    diff = ImageChops.difference(rgb, Image.new("RGB", rgb.size, bg)).convert("L").point(lambda v: 255 if v > 18 else 0)
    bb = diff.getbbox()
    if not bb:
        return None
    x0, y0, x1, y1 = bb
    m = round(max(x1 - x0, y1 - y0) * MARGIN)
    box = (max(0, x0 - m), max(0, y0 - m), min(w, x1 + m), min(h, y1 + m))
    # продукт и так занимает почти весь кадр — не трогаем
    if (box[2] - box[0]) * (box[3] - box[1]) > 0.8 * w * h:
        return None
    c = fit_bg(rgb.crop(box), bg)
    if max(c.size) > MAX_SIDE:
        k = MAX_SIDE / max(c.size)
        c = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
    return c


def work(url: str) -> tuple[str, str | None]:
    name = hashlib.sha1(url.encode()).hexdigest()[:16] + ".webp"
    path = OUT_DIR / name
    rel = f"/images/products/ru/thumb/{name}"
    if path.exists() and not FORCE:
        return url, rel
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        im = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read()))
    except Exception as e:  # noqa: BLE001 — недоступное фото оставляем как есть
        print("пропуск", url, e, file=sys.stderr)
        return url, None
    c = crop(im)
    if c is None:
        return url, None
    c.save(path, "WEBP", quality=84, method=6)
    return url, rel


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    us = urls()
    with ThreadPoolExecutor(8) as ex:
        res = dict(r for r in ex.map(work, us) if r[1])
    MAP.write_text(json.dumps(dict(sorted(res.items())), ensure_ascii=False, indent=1) + "\n")
    print(f"фото: {len(us)}, обрезано: {len(res)} → {MAP.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
