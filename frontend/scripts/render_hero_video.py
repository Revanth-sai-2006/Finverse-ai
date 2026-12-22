"""Procedurally render the finVerse AI hero background loop (no third-party footage, no licensing).

Every element is periodic in T, so frame N == frame 0 and the clip loops seamlessly:
  * deep-ink canvas with drifting violet / blue / magenta aurora glows
  * a synthwave perspective grid floor streaming toward the viewer
  * a wireframe "transaction globe" (right) with pulsing arcs between cities
  * scrolling candlesticks + two glowing rising equity curves that draw themselves in
  * floating ₹ glyphs and horizontal data-stream particles

Usage:  python3 render_hero_video.py OUTDIR START END   (frames START..END-1, 1280x720 @ 30 fps)
Then encode with ffmpeg (see encode_hero_video.sh).
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS, T = 1280, 720, 30, 10.0
N = int(FPS * T)
TAU = math.tau
INK = np.array([7, 6, 20], np.float32)
VIOLET, BLUE, MAGENTA, GOLD, MINT = (124, 77, 255), (42, 140, 255), (236, 72, 196), (255, 200, 87), (52, 222, 160)
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

rng = np.random.default_rng(107)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def blob(cx, cy, r, color, a):
    d = ((xx - cx) ** 2 + (yy - cy) ** 2) / (r * r)
    return np.exp(-d * 2.2)[..., None] * (np.array(color, np.float32) * a)


# ---------------------------------------------------------------- static data
# globe: fibonacci sphere points
GN = 340
gi = np.arange(GN) + 0.5
g_phi = np.arccos(1 - 2 * gi / GN)
g_th = math.pi * (1 + 5 ** 0.5) * gi
GLOBE = np.stack([np.sin(g_phi) * np.cos(g_th), np.cos(g_phi), np.sin(g_phi) * np.sin(g_th)], 1)
ARCS = [(int(a), int(b), float(p)) for a, b, p in zip(rng.integers(0, GN, 14), rng.integers(0, GN, 14), rng.random(14))]

# candles: periodic strip
CS = 22
CM = int(math.ceil((W + 200) / CS))
STRIP = CM * CS
ci = np.arange(CM)
c_mid = 0.55 * np.sin(TAU * ci / CM) + 0.3 * np.sin(TAU * 3 * ci / CM + 1.3) + 0.15 * np.sin(TAU * 7 * ci / CM + 0.4)
c_body = rng.normal(0, 0.12, CM)
c_wick = np.abs(rng.normal(0.12, 0.06, CM))


def curve(seed, n=90):
    r = np.random.default_rng(seed)
    steps = r.normal(0.012, 0.03, n)
    y = np.cumsum(steps)
    y = (y - y.min()) / (y.max() - y.min())
    return y


CURVES = [curve(11), curve(29)]

# ₹ glyph sprites + particles
RUPEES = [dict(x=float(rng.uniform(0, W)), y0=float(rng.uniform(0, H)), k=int(rng.integers(1, 3)), s=int(rng.integers(18, 44)),
               ph=float(rng.uniform(0, TAU)), col=[VIOLET, MAGENTA, BLUE, GOLD][i % 4]) for i in range(16)]
STREAMS = [dict(y=float(rng.uniform(H * 0.08, H * 0.92)), k=int(rng.integers(1, 4)), x0=float(rng.uniform(0, W)), n=int(rng.integers(3, 7)),
                col=[BLUE, MAGENTA, VIOLET][i % 3]) for i in range(26)]
font_cache = {}


def font(s):
    if s not in font_cache:
        font_cache[s] = ImageFont.truetype(FONT, s)
    return font_cache[s]


def frame(f):
    t = f / N  # 0..1, periodic
    # ---------------- background aurora (float, numpy)
    bg = np.broadcast_to(INK, (H, W, 3)).copy()
    bg += blob(W * (0.18 + 0.05 * math.sin(TAU * t)), H * (0.12 + 0.05 * math.cos(TAU * t)), 520, VIOLET, 0.42)
    bg += blob(W * (0.86 + 0.04 * math.cos(TAU * t)), H * (0.25 + 0.06 * math.sin(TAU * t)), 460, MAGENTA, 0.30)
    bg += blob(W * (0.5 + 0.08 * math.sin(TAU * t + 1)), H * 1.05, 600, BLUE, 0.30)
    base = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))

    sharp = Image.new("RGB", (W, H), (0, 0, 0))  # additive line art
    d = ImageDraw.Draw(sharp)

    # ---------------- perspective grid floor
    hz = H * 0.62
    vx = W / 2
    for k in range(-22, 23):
        x_bottom = vx + k * 120
        d.line([(vx + k * 6, hz), (x_bottom, H + 40)], fill=(44, 28, 110), width=1)
    for j in range(14):
        z = ((j + t * 2) % 14) / 14  # 2 rows per loop -> seamless
        yv = hz + (H - hz) * (z ** 2.2)
        c = int(30 + 90 * z)
        d.line([(0, yv), (W, yv)], fill=(c // 2, c // 3, c), width=1)
    d.line([(0, hz), (W, hz)], fill=(120, 80, 255), width=1)

    # ---------------- candlesticks (scrolling periodic strip, lower-middle band)
    off = t * STRIP
    band_y, band_h = H * 0.70, H * 0.17
    for i in range(CM):
        x = (i * CS - off) % STRIP - 100
        if x < -30 or x > W + 30:
            continue
        mid = band_y - c_mid[i] * band_h * 0.5
        o, cl = mid - c_body[i] * band_h * 0.5, mid + c_body[i] * band_h * 0.5
        up = c_body[i] > 0
        col = (40, 190, 150) if up else (200, 60, 150)
        fade = min(1.0, min(x + 30, W + 30 - x) / 220)
        col = tuple(int(v * 0.55 * fade) for v in col)
        top, bot = min(o, cl), max(o, cl)
        d.line([(x, top - c_wick[i] * band_h), (x, bot + c_wick[i] * band_h)], fill=col, width=1)
        d.rectangle([x - 5, top, x + 5, max(bot, top + 2)], fill=col)

    # ---------------- transaction globe (right)
    gx, gy, gr = W * 0.84, H * 0.40, 190
    ang = TAU * t
    ca, sa = math.cos(ang), math.sin(ang)
    tilt = 0.38
    ct, st = math.cos(tilt), math.sin(tilt)
    P = GLOBE.copy()
    x1 = P[:, 0] * ca + P[:, 2] * sa
    z1 = -P[:, 0] * sa + P[:, 2] * ca
    y1 = P[:, 1] * ct - z1 * st
    z2 = P[:, 1] * st + z1 * ct
    sx, sy = gx + x1 * gr, gy - y1 * gr
    for i in range(GN):
        front = z2[i] > 0
        b = 0.35 + 0.65 * (z2[i] + 1) / 2
        c = (int(150 * b), int(120 * b), int(255 * b)) if front else (int(40 * b), int(30 * b), int(90 * b))
        rr = 1.8 if front else 1.0
        d.ellipse([sx[i] - rr, sy[i] - rr, sx[i] + rr, sy[i] + rr], fill=c)
    d.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], outline=(70, 50, 170), width=1)
    for a, b_, ph in ARCS:
        if z2[a] < -0.1 or z2[b_] < -0.1:
            continue
        p0, p1 = np.array([sx[a], sy[a]]), np.array([sx[b_], sy[b_]])
        m = (p0 + p1) / 2
        n = np.array([gx, gy])
        ctrl = m + (m - n) * 0.9 + np.array([0, -30])
        prog = (t * 2 + ph) % 1.0  # pulse travels along the arc twice per loop
        pts = []
        for s in np.linspace(0, 1, 26):
            q = (1 - s) ** 2 * p0 + 2 * (1 - s) * s * ctrl + s ** 2 * p1
            pts.append(tuple(q))
        d.line(pts, fill=(110, 60, 160), width=1)
        k = int(prog * 25)
        seg = pts[max(0, k - 5):k + 1]
        if len(seg) > 1:
            d.line(seg, fill=(255, 120, 230), width=3)
        hx, hy = pts[k]
        d.ellipse([hx - 3, hy - 3, hx + 3, hy + 3], fill=(255, 220, 255))

    # ---------------- glowing rising equity curves (self-drawing, phase-offset, fade in/out)
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for ci_, (ys, phase, cols) in enumerate([(CURVES[0], 0.0, (VIOLET, MAGENTA)), (CURVES[1], 0.5, (BLUE, VIOLET))]):
        u = (t + phase) % 1.0
        draw = min(1.0, u / 0.62)
        alpha = min(1.0, u / 0.08) * (1.0 if u < 0.80 else max(0.0, (1.0 - u) / 0.20))
        if alpha <= 0:
            continue
        x0, x1_ = W * 0.03, W * (0.96 if ci_ == 0 else 0.90)
        y_lo, y_hi = H * (0.80 if ci_ == 0 else 0.86), H * (0.22 if ci_ == 0 else 0.40)
        n = len(ys)
        m = max(2, int(draw * (n - 1)) + 1)
        pts = [(x0 + (x1_ - x0) * i / (n - 1), y_lo + (y_hi - y_lo) * ys[i]) for i in range(m)]
        c0, c1 = cols
        for i in range(len(pts) - 1):
            s = i / (n - 1)
            col = tuple(int((c0[j] * (1 - s) + c1[j] * s) * alpha) for j in range(3))
            gd.line([pts[i], pts[i + 1]], fill=col, width=7)
            d.line([pts[i], pts[i + 1]], fill=tuple(min(255, int(v * 1.25 + 40 * alpha)) for v in col), width=2)
        # area fill under the curve (faint)
        poly = pts + [(pts[-1][0], H * 0.9), (pts[0][0], H * 0.9)]
        gd.polygon(poly, fill=tuple(int(v * 0.05 * alpha) for v in c0))
        hx, hy = pts[-1]
        if draw < 1.0:
            gd.ellipse([hx - 14, hy - 14, hx + 14, hy + 14], fill=tuple(int(255 * alpha * v) for v in (1, .85, 1)))
            d.ellipse([hx - 4, hy - 4, hx + 4, hy + 4], fill=(255, 255, 255))

    # ---------------- data streams
    for s in STREAMS:
        x = (s["x0"] + t * s["k"] * (W + 300)) % (W + 300) - 150
        for j in range(s["n"]):
            xx_ = x - j * 16
            c = tuple(int(v * (1 - j / s["n"]) * 0.8) for v in s["col"])
            d.rectangle([xx_, s["y"], xx_ + 9, s["y"] + 1], fill=c)
        gd.ellipse([x - 3, s["y"] - 3, x + 3, s["y"] + 3], fill=s["col"])

    # ---------------- floating ₹ glyphs
    for r in RUPEES:
        y = (r["y0"] - t * r["k"] * (H + 120)) % (H + 120) - 60
        x = r["x"] + 14 * math.sin(TAU * t * r["k"] + r["ph"])
        edge = min(1.0, (y + 60) / 160, (H + 60 - y) / 160)
        tw = 0.55 + 0.45 * math.sin(TAU * t * 2 + r["ph"]) ** 2
        col = tuple(int(v * edge * tw) for v in r["col"])
        gd.text((x, y), "₹", font=font(r["s"]), fill=col, anchor="mm")
        d.text((x, y), "₹", font=font(r["s"]), fill=tuple(int(v * 0.7) for v in col), anchor="mm")

    # ---------------- composite: base + bloom(glow) + glow + sharp (additive)
    small = glow.resize((W // 4, H // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(6)).resize((W, H), Image.BILINEAR)
    mid = glow.resize((W // 2, H // 2), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3)).resize((W, H), Image.BILINEAR)
    sharp_soft = sharp.filter(ImageFilter.GaussianBlur(0.6))
    out = np.asarray(base, np.float32)
    out += np.asarray(small, np.float32) * 1.6 + np.asarray(mid, np.float32) * 0.9
    out += np.asarray(sharp_soft, np.float32)
    # subtle vignette baked in
    v = 1 - 0.45 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) ** 1.2 * 0.5
    out *= np.clip(v, 0.4, 1)[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


if __name__ == "__main__":
    outdir, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    os.makedirs(outdir, exist_ok=True)
    for f in range(a, min(b, N)):
        frame(f).save(os.path.join(outdir, f"f{f:04d}.png"), compress_level=1)
