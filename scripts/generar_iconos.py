"""Genera los íconos PWA de Kodra (isotipo: k blanca + bloque menta sobre círculo negro con halo verde)."""
import sys
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
S = 1024

def k_shape(d, scale, ox, oy):
    def p(x, y):
        return (ox + x * scale, oy + y * scale)
    d.rectangle([p(30, 20), p(41, 80)], fill=(248, 250, 252, 255))
    d.polygon([p(41, 53), p(60, 40), p(70.5, 40), p(50, 58), p(62.6, 80), p(54.5, 80), p(41, 64)], fill=(248, 250, 252, 255))
    d.rectangle([p(63.5, 70.2), p(78.3, 80)], fill=(28, 224, 154, 255))

def icono(size, maskable=False):
    img = Image.new("RGBA", (S, S), (8, 9, 10, 255) if maskable else (0, 0, 0, 0))
    # halo verde
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([S * .2, S * .2, S * .8, S * .8], fill=(16, 185, 129, 75))
    glow = glow.filter(ImageFilter.GaussianBlur(S * .08))
    base = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    b = ImageDraw.Draw(base)
    pad = S * (0.0 if maskable else 0.02)
    b.ellipse([pad, pad, S - pad, S - pad], fill=(11, 13, 14, 255))
    img.alpha_composite(base)
    img.alpha_composite(glow)
    r = ImageDraw.Draw(img)
    c = S / 2
    rr = S * .33
    r.ellipse([c - rr, c - rr, c + rr, c + rr], outline=(16, 185, 129, 70), width=max(2, S // 300))
    inner = 0.58 if maskable else 0.64
    scale = S * inner / 100
    off = (S - 100 * scale) / 2
    k_shape(r, scale, off + 2 * scale, off)
    return img.resize((size, size), Image.LANCZOS)

for size in (192, 512):
    icono(size).save(f"{OUT}/icon-{size}.png")
    icono(size, maskable=True).save(f"{OUT}/maskable-{size}.png")
icono(180, maskable=True).save(f"{OUT}/apple-touch-icon.png")
icono(32).save(f"{OUT}/favicon-32.png")
print("ok")
