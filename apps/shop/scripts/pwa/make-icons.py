"""Иконки PWA и фавиконка магазина России из scripts/pwa/icon-source.webp (надпись coralclub на волнах).

Запуск из apps/shop: python3 scripts/pwa/make-icons.py
Исходник 320×320 — 512 получается увеличением (фон — плавный градиент, на нём незаметно). Будет исходник крупнее —
просто замените файл и запустите снова. Надпись — в круге 37% ширины от центра: картинка годится и как maskable
(Android обрезает по кругу 40%).
"""
from pathlib import Path
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = HERE.parent.parent / "public" / "pwa"
OUT.mkdir(parents=True, exist_ok=True)
src = Image.open(HERE / "icon-source.webp").convert("RGB")

def size(n: int) -> Image.Image:
    im = src.resize((n, n), Image.LANCZOS)
    return im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2)) if n > src.width else im

for n, name in [(512, "icon-512.png"), (192, "icon-192.png"), (180, "apple-touch-icon.png")]:
    size(n).save(OUT / name, optimize=True)
size(256).convert("RGBA").save(HERE.parent.parent / "src" / "app" / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("ok:", ", ".join(sorted(p.name for p in OUT.iterdir())))
