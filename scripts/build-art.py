"""Menggambar semua aset tampilan (public/art, public/icons) dengan PhotoCraft.

Jalankan dari folder web:  python3 scripts/build-art.py [nama ...]
Butuh photocraft-cli di PATH.
"""
import json
import subprocess
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
ART = WEB / "public/art"
ICONS = WEB / "public/icons"

BROWN, DARK, RUST, TEAL, RED, CREAM, LEAF = (
    "#8a4a22", "#5b2c18", "#b8632a", "#2b7f77", "#c2452f", "#fff3cf", "#3f7a45")


class Art:
    def __init__(self, w, h, bg="transparent"):
        self.new = {"width": w, "height": h, "background": bg}
        self.w, self.h, self.steps = w, h, []

    def cmd(self, id, **p):
        self.steps.append((id, p))

    def shape(self, kind, fill, **p):
        self.cmd("shape.create", kind=kind, fill=fill, **p)

    def rect(self, x, y, w, h, fill, r=0):
        if r:
            self.shape("roundedRect", fill, rect=[x, y, w, h], radii=r)
        else:
            self.shape("rect", fill, rect=[x, y, w, h])

    def ell(self, x, y, w, h, fill, **p):
        self.shape("ellipse", fill, rect=[x, y, w, h], **p)

    def poly(self, pts, fill, **p):
        """pts: [x,y] sudut, atau [x,y, inx,iny, outx,outy] titik kurva."""
        knots = [k if len(k) == 2 else {"anchor": k[:2], "in": k[2:4], "out": k[4:6], "smooth": False} for k in pts]
        self.shape("path", fill, path={"subpaths": [{"closed": True, "knots": knots}]}, **p)

    def line(self, a, b, weight, fill):
        self.shape("line", fill, **{"from": a, "to": b, "weight": weight})

    def glow(self, cx, cy, r, color="#fff6d0", strength=1.0):
        self.ell(cx - r, cy - r, 2 * r, 2 * r, {"gradient": {
            "stops": [[0, color], [1, color]], "style": "radial", "angle": 0, "scale": 100,
            "opacityStops": [[0, strength], [0.45, strength * 0.4], [1, 0]]}})

    def save(self, path, quality=None, extra=()):
        args = ["photocraft-cli", "run", "--new", json.dumps(self.new)]
        for id, p in [*self.steps, *extra]:
            args += ["--cmd", id, "--params", json.dumps(p)]
        args += ["--out", str(path)]
        if quality:
            args += ["--quality", str(quality)]
        r = subprocess.run(args, capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"{path.name}: {r.stderr[-800:]}")
        print(path.relative_to(WEB), path.stat().st_size // 1024, "KB")


def lin(a, b, angle=270):
    return {"gradient": {"stops": [[0, a], [1, b]], "style": "linear", "angle": angle, "scale": 100}}


# ---------- area luar kos (480 x 560) ----------
W, H = 480, 560


def room(a, floor=470, wall=("#ffd676", "#f0a040"), ground=("#b8632a", "#96481f")):
    a.rect(0, 0, W, H, lin(*wall))
    a.rect(0, floor, W, H - floor, lin(*ground))
    a.rect(0, floor - 14, W, 14, "#d98a38")


def pendant(a, x, y, w=150, color=TEAL):
    """Lampu gantung: kabel, kap, bohlam, dan cahayanya."""
    h = w * 0.52
    a.glow(x, y + h, 300, "#fff3bd", 0.95)
    a.line([x, 0], [x, y], 5, DARK)
    a.ell(x - 22, y + h - 24, 44, 48, "#fffdf0")
    a.poly([[x - 16, y], [x + 16, y, x + 16, y, x + w * .42, y + 4], [x + w / 2, y + h, x + w * .5, y + h * .45, x + w / 2, y + h],
            [x - w / 2, y + h, x - w / 2, y + h, x - w * .5, y + h * .45], [x - 16, y, x - w * .42, y + 4, x - 16, y]], color)
    a.rect(x - 11, y - 12, 22, 16, DARK, 4)


def leaf(a, x, y, dx, dy, width, color=LEAF):
    """Daun dari pangkal (x,y) ke ujung (x+dx, y+dy)."""
    nx, ny = -dy, dx
    n = (nx * nx + ny * ny) ** .5
    nx, ny = nx / n * width, ny / n * width
    mx, my = x + dx * .5, y + dy * .5
    a.poly([[x, y, mx - nx, my - ny, mx + nx, my + ny],
            [x + dx, y + dy, mx + nx + dx * .2, my + ny + dy * .2, mx - nx + dx * .2, my - ny + dy * .2]], color)


def plant(a, x, y, s=1.0, pot=RED):
    for dx, dy, w, c in [(-95, -105, 34, "#2f6a40"), (92, -115, 34, "#2f6a40"), (-48, -170, 36, LEAF),
                         (52, -178, 36, "#4d8a4c"), (0, -205, 34, LEAF), (-110, -45, 26, LEAF), (108, -50, 26, "#4d8a4c")]:
        leaf(a, x, y, dx * s, dy * s, w * s, c)
    p = 46 * s
    a.poly([[x - p, y - 6], [x + p, y - 6], [x + p * .72, y + 78 * s], [x - p * .72, y + 78 * s]], pot)
    a.rect(x - p - 6, y - 14, 2 * p + 12, 20 * s, "#a33724", 4)


def door(a, x, y, w, h, color, tag=None):
    """Pintu kamar kos dengan lubang angin di atasnya."""
    a.rect(x - 9, y - 44, w + 18, h + 44, CREAM, 3)
    a.rect(x, y - 35, w, 27, DARK)
    for i in range(3):
        a.rect(x, y - 32 + i * 9, w, 4, RUST)
    a.rect(x, y, w, h, color)
    a.rect(x + w * .16, y + 18, w * .68, h * .36, shade(color), 4)
    a.rect(x + w * .16, y + h * .52, w * .68, h * .38, shade(color), 4)
    a.ell(x + w * .82, y + h * .47, 11, 11, "#f3b64e")


def shade(c, k=0.82):
    return "#" + "".join(f"{int(int(c[i:i + 2], 16) * k):02x}" for i in (1, 3, 5))


def sandals(a, x, y, c):
    for dx in (0, 24):
        a.ell(x + dx, y, 20, 34, c)
        a.line([x + dx + 4, y + 14], [x + dx + 16, y + 14], 4, CREAM)


def dome(a, x, y, w=120, r=290):
    """Lampu plafon bulat."""
    a.glow(x, y + 14, r, "#fff3bd", 1)
    a.rect(x - w / 2, y - 6, w, 14, DARK, 6)
    a.ell(x - w * .4, y - 22, w * .8, 56, "#fffdf0")
    a.rect(x - w / 2, y - 24, w, 26, "#e9a94a")
    a.rect(x - w / 2, y - 4, w, 12, DARK, 5)


def sky(a, floor):
    """Langit malam dengan cahaya lampu; dipakai untuk area terbuka."""
    a.rect(0, 0, W, H, lin("#4a4f8c", "#e79a5a"))
    for x, y in ((60, 60), (180, 34), (420, 74), (330, 40), (110, 128)):
        a.ell(x, y, 6, 6, CREAM)


def ground(a, y, c1="#c98a4a", c2="#96603a"):
    a.rect(0, y, W, H - y, lin(c1, c2))


def selasar(a):
    room(a, 452, ground=("#d9925a", "#a5633a"))
    a.rect(0, 0, W, 44, "#e9a94a")
    dome(a, 240, 46, 130)
    door(a, 46, 190, 118, 262, TEAL)
    door(a, 316, 190, 118, 262, TEAL)
    a.rect(198, 226, 84, 92, CREAM, 3)
    a.rect(206, 234, 68, 76, "#8fc7b6")
    a.rect(237, 234, 6, 76, CREAM)
    a.rect(196, 312, 88, 12, BROWN, 3)
    sandals(a, 64, 474, RED)
    sandals(a, 356, 478, "#23695f")
    for x in (0, 160, 320):
        a.line([x + 80, 452], [x + 80 + (x - 80) * .3, 560], 3, "#b8733f")


def balkon(a):
    room(a, 440, ground=("#d9925a", "#a5633a"))
    a.rect(0, 0, W, 40, "#e9a94a")
    pendant(a, 176, 76, 130, TEAL)
    door(a, 300, 176, 128, 264, RED)
    plant(a, 92, 386, 0.72, "#f3b64e")
    # pagar balkon
    a.rect(0, 380, W, 16, CREAM, 3)
    for x in range(14, W, 34):
        a.rect(x, 396, 9, 118, CREAM)
    a.rect(0, 512, W, 16, CREAM, 3)
    a.rect(0, 528, W, 32, "#a5633a")


def tangga(a):
    a.rect(0, 0, W, H, lin("#ffd676", "#f0a040"))
    a.glow(120, 120, 300, "#fff3bd", 1)
    a.rect(98, 70, 44, 16, DARK, 5)
    a.ell(84, 80, 72, 72, "#fffdf0")
    a.rect(98, 78, 44, 12, DARK, 5)
    n = 7
    for i in range(n):
        x, y = 40 + i * 64, 500 - i * 56
        a.rect(x, y, W - x, H - y, "#b8632a" if i % 2 else "#c4713a")
        a.rect(x - 6, y - 12, W - x + 6, 14, CREAM, 3)
    for i in range(n):
        x, y = 66 + i * 64, 488 - i * 56
        a.rect(x, y - 122, 8, 122, DARK)
    a.poly([[52, 378], [480, 3], [480, 26], [58, 396]], TEAL)
    a.rect(0, 520, W, 40, "#96481f")


def teras(a):
    room(a, 460, ("#ffcb68", "#e88f3a"), ("#c2452f", "#9a3322"))
    for x in range(-60, 520, 96):
        a.line([240 + (x - 240) * .75, 460], [x, 560], 3, "#e06a4c")
    a.line([0, 500], [480, 500], 3, "#e06a4c")
    # pintu
    a.rect(258, 150, 166, 312, DARK, 6)
    a.rect(270, 162, 142, 298, BROWN)
    for x in (282, 348):
        a.rect(x, 178, 54, 110, RUST, 4)
        a.rect(x, 306, 54, 136, RUST, 4)
    a.ell(334, 306, 14, 14, "#f3b64e")
    # lampu dinding
    a.glow(196, 170, 290, "#fff3bd", 0.95)
    a.rect(184, 92, 24, 40, DARK, 5)
    a.poly([[166, 140], [226, 140], [212, 118], [180, 118]], DARK)
    a.poly([[172, 142], [220, 142], [210, 206], [182, 206]], "#fffbe2")
    a.rect(178, 204, 36, 10, DARK, 4)
    # sangkar burung
    a.line([82, 0], [82, 74], 4, DARK)
    a.poly([[40, 116, 40, 116, 44, 66], [124, 116, 120, 66, 124, 116], [124, 196], [40, 196]], None,
           stroke={"width": 5, "color": DARK})
    for x in (57, 74, 91, 108):
        a.line([x, 84], [x, 196], 3, DARK)
    a.ell(64, 140, 40, 30, TEAL)
    a.ell(92, 126, 22, 22, TEAL)
    a.poly([[112, 134], [124, 139], [112, 143]], "#fff3cf")
    a.rect(34, 192, 96, 12, BROWN, 4)
    plant(a, 98, 432, 0.95, TEAL)
    plant(a, 442, 474, 0.5, "#f3b64e")


def parkir(a):
    a.rect(0, 0, W, H, lin("#ffd070", "#ec9c42"))
    a.rect(0, 0, W, 60, "#23695f")
    for x in range(0, W, 40):
        a.rect(x, 0, 20, 60, TEAL)
    a.rect(0, 58, W, 12, DARK)
    a.rect(30, 70, 18, 390, BROWN)
    a.rect(432, 70, 18, 390, BROWN)
    a.glow(240, 116, 300, "#fff3bd", 1)
    a.rect(150, 84, 180, 16, DARK, 5)
    a.rect(160, 98, 160, 18, "#fffdf0", 9)
    ground(a, 452, "#b9a58a", "#8a7560")
    a.poly([[60, 560], [84, 452], [94, 452], [74, 560]], CREAM)
    a.poly([[420, 560], [396, 452], [386, 452], [406, 560]], CREAM)
    # motor matic, menghadap kanan
    for x in (92, 304):
        a.ell(x, 404, 104, 104, DARK)
        a.ell(x + 24, 428, 56, 56, "#d9c9a8")
        a.ell(x + 42, 446, 20, 20, DARK)
    a.poly([[92, 344], [226, 336, 226, 336, 252, 350], [250, 440, 246, 420, 250, 440], [330, 440], [322, 462], [196, 462, 196, 462, 176, 440], [150, 404, 170, 410, 118, 398], [92, 384]], RED)
    a.poly([[86, 330, 86, 330, 110, 312], [230, 326, 200, 312, 240, 330], [236, 348], [96, 350]], DARK)
    a.poly([[320, 300, 320, 300, 350, 300], [362, 350, 358, 320, 366, 376], [346, 452, 360, 430, 330, 460], [300, 462], [318, 400, 314, 440, 324, 360]], RED)
    a.poly([[344, 366], [358, 362], [366, 452], [350, 452]], DARK)
    a.line([334, 306], [322, 262], 10, DARK)
    a.line([296, 262], [336, 256], 11, DARK)
    a.poly([[318, 268], [356, 276, 350, 262, 362, 292], [350, 308], [316, 302]], RED)
    a.ell(342, 278, 24, 24, "#fffdf0")
    a.line([318, 256], [306, 226], 4, DARK)
    a.ell(290, 208, 30, 20, DARK)
    a.rect(74, 350, 20, 14, "#f3b64e", 3)


def gerbang(a):
    sky(a, 470)
    a.rect(0, 330, W, 140, "#f0b45c")
    ground(a, 470, "#b9a58a", "#8a7560")
    for cx in (72, 408):
        a.glow(cx, 146, 250, "#ffe9a0", 1)
    for cx in (72, 408):
        a.rect(cx - 42, 222, 84, 268, lin("#ffdf93", "#e39a45"))
        a.rect(cx - 52, 206, 104, 22, CREAM, 3)
        a.rect(cx - 42, 456, 84, 34, BROWN)
        a.rect(cx - 8, 186, 16, 22, DARK)
        a.ell(cx - 34, 116, 68, 72, "#fffdf0")
        a.rect(cx - 18, 108, 36, 12, DARK, 5)
    # pintu besi
    for x0, x1, rise in ((118, 238, 1), (242, 362, -1)):
        a.rect(x0, 272, x1 - x0, 10, DARK)
        a.rect(x0, 372, x1 - x0, 10, DARK)
        a.rect(x0, 468, x1 - x0, 12, DARK)
        a.rect(x0, 384, x1 - x0, 84, TEAL)
        for i in range(7):
            x = x0 + i * 18.6
            a.rect(x, 246, 8, 230, DARK)
            a.poly([[x - 3, 250], [x + 11, 250], [x + 4, 228]], "#f3b64e")


def jemuran(a):
    sky(a, 460)
    a.glow(396, 128, 330, "#ffe9a0", 1)
    a.rect(0, 392, W, 78, "#f0b45c")
    a.rect(0, 380, W, 16, CREAM)
    ground(a, 470, "#d9925a", "#a5633a")
    a.rect(420, 60, 14, 420, DARK)
    a.rect(384, 70, 48, 10, DARK, 4)
    a.poly([[374, 106], [418, 106], [406, 78], [386, 78]], TEAL)
    a.ell(382, 98, 28, 32, "#fffdf0")
    a.rect(34, 150, 12, 334, BROWN)
    a.line([40, 170], [424, 184], 4, DARK)
    # kaus, sarung, handuk
    a.poly([[92, 176], [116, 178, 116, 178, 126, 194], [152, 180, 142, 194, 152, 180], [176, 182], [198, 218], [174, 232], [172, 298], [98, 298], [96, 230], [72, 214]], RED)
    a.rect(216, 180, 72, 170, TEAL)
    for y in (200, 236, 272, 308):
        a.rect(216, y, 72, 8, "#8fc7b6")
    for x in (230, 262):
        a.rect(x, 180, 6, 170, "#23695f")
    a.rect(310, 182, 52, 104, CREAM)
    a.rect(310, 262, 52, 10, "#f3b64e")
    for x in (98, 168, 222, 280, 316, 354):
        a.rect(x, 168, 7, 20, "#f3b64e", 2)
    a.poly([[196, 424], [304, 424], [290, 500], [210, 500]], "#23695f")
    a.rect(188, 414, 124, 18, TEAL, 6)


def taman(a):
    sky(a, 450)
    a.rect(0, 280, W, 180, "#f0b45c")
    a.rect(0, 268, W, 16, CREAM)
    for y in range(292, 450, 36):
        for x in range(-40 if (y // 36) % 2 else 0, W, 80):
            a.rect(x + 2, y, 76, 32, "#f6c572", 2)
    a.glow(240, 150, 330, "#ffe9a0", 1)
    ground(a, 456, "#7aa05a", "#4c7a45")
    a.poly([[196, 560, 196, 560, 210, 510], [222, 456], [262, 456], [292, 560, 276, 510, 292, 560]], "#e8c48a")
    a.rect(233, 196, 14, 286, DARK)
    a.rect(214, 474, 52, 14, DARK, 4)
    a.poly([[204, 122], [276, 122], [262, 192], [218, 192]], "#fffbe2")
    a.poly([[194, 124], [286, 124], [250, 92], [230, 92]], DARK)
    a.rect(212, 190, 56, 10, DARK, 4)
    plant(a, 92, 444, 1.0, TEAL)
    plant(a, 398, 452, 0.86, RED)


def kardus(a, x, y, w, h, c="#c98a4a"):
    a.rect(x, y, w, h, c, 3)
    a.rect(x, y, w, 10, shade(c), 3)
    a.rect(x + w / 2 - 7, y, 14, h * .5, "#f0cf94")


def gudang(a):
    room(a, 470, ("#f4c46c", "#d98a3c"), ("#a5633a", "#7d4526"))
    # bohlam telanjang
    a.glow(150, 128, 310, "#fff3bd", 1)
    a.line([150, 0], [150, 84], 5, DARK)
    a.rect(136, 78, 28, 26, DARK, 5)
    a.ell(122, 98, 56, 62, "#fffdf0")
    # rak berisi barang
    for x in (246, 440):
        a.rect(x, 130, 14, 344, BROWN)
    for y in (236, 350, 456):
        a.rect(240, y, 220, 14, DARK, 3)
    kardus(a, 266, 160, 82, 76)
    a.rect(362, 176, 30, 60, TEAL, 5)
    a.rect(366, 164, 22, 14, DARK, 3)
    a.rect(400, 190, 32, 46, RED, 5)
    a.rect(404, 178, 24, 14, DARK, 3)
    kardus(a, 352, 276, 82, 74, "#d99a55")
    a.poly([[266, 304], [338, 304], [328, 350], [276, 350]], TEAL)
    a.rect(260, 296, 84, 12, "#23695f", 4)
    kardus(a, 266, 382, 106, 74, "#d99a55")
    a.ell(382, 404, 52, 52, DARK)
    a.ell(396, 418, 24, 24, "#d9c9a8")
    # sapu
    a.line([62, 206], [84, 420], 10, BROWN)
    a.poly([[66, 412], [104, 408], [126, 492], [58, 498]], "#f3b64e")
    a.line([66, 424], [106, 420], 7, RED)
    for x0, x1 in ((78, 76), (88, 92), (97, 108)):
        a.line([x0, 432], [x1, 490], 3, "#c98a2e")
    # tumpukan kardus di lantai
    kardus(a, 128, 424, 112, 92)
    kardus(a, 144, 354, 80, 70, "#d99a55")


def teras_atas(a):
    """Teras lantai atas: terbuka, berpagar, atap rumah tetangga di bawahnya."""
    sky(a, 440)
    # atap tetangga
    a.poly([[-20, 392], [70, 316], [190, 316], [270, 392]], "#8f3a30")
    a.poly([[230, 392], [310, 338], [430, 338], [510, 392]], "#a5452f")
    a.glow(372, 158, 320, "#ffe9a0", 1)
    ground(a, 440, "#d9925a", "#a5633a")
    a.line([0, 492], [480, 492], 3, "#b8733f")
    for x in (60, 180, 300, 420):
        a.line([240 + (x - 240) * .85, 440], [240 + (x - 240) * 1.15, 560], 3, "#b8733f")
    # pagar
    for x in range(12, W, 34):
        a.rect(x, 340, 9, 104, CREAM)
    a.rect(0, 326, W, 16, CREAM, 3)
    a.rect(0, 438, W, 12, CREAM, 3)
    # tiang lampu
    a.rect(365, 176, 14, 296, DARK)
    a.rect(346, 464, 52, 14, DARK, 4)
    a.poly([[338, 104], [406, 104], [392, 176], [352, 176]], "#fffbe2")
    a.poly([[328, 106], [416, 106], [382, 74], [362, 74]], DARK)
    a.rect(346, 172, 52, 10, DARK, 4)
    # kursi santai dan tanaman
    a.poly([[150, 330], [172, 326], [204, 436], [182, 440]], TEAL)
    a.rect(184, 424, 116, 18, TEAL, 6)
    a.line([194, 440], [178, 510], 9, DARK)
    a.line([286, 440], [300, 510], 9, DARK)
    plant(a, 74, 446, 0.72, RED)


ROOMS = {"gudang": gudang, "teras-atas": teras_atas} | dict(selasar=selasar, balkon=balkon, tangga=tangga, teras=teras, parkir=parkir, gerbang=gerbang, jemuran=jemuran, taman=taman)

GRAIN = [("layer.flattenImage", {}), ("filter.noise.addNoise", {"amount": 2.2, "distribution": "gaussian", "monochromatic": True, "seed": 7})]
NIGHT = [("layer.flattenImage", {}), ("image.adjustments.gradientMap", {"stops": [[0, "#0a1430"], [0.45, "#152449"], [0.8, "#22365f"], [1, "#38507d"]]}),
         GRAIN[1]]


def draw_rooms(names):
    for n in names:
        a = Art(W, H, "white")
        ROOMS[n](a)
        a.save(ART / f"{n}-nyala.webp", 84, GRAIN)
        a.save(ART / f"{n}-mati.webp", 80, NIGHT)


def kerai():
    """Kerai bambu yang menutup area selama lampunya tidak tersambung."""
    a = Art(480, 560, "white")
    a.rect(0, 0, 480, 560, "#7a5a34")
    tones = (("#cfa866", "#a98347"), ("#c59d5b", "#9f7a41"), ("#d6b071", "#b08a4d"))
    for i, y in enumerate(range(0, 560, 14)):
        a.rect(0, y, 480, 12, lin(*tones[(i * 5 + i // 3) % 3]))
    for x in (76, 236, 396):
        a.rect(x, 0, 8, 560, "#6b4724")
    a.rect(0, 538, 480, 22, BROWN)
    a.save(ART / "kerai.webp", 84, GRAIN)


def kawung():
    """Latar: motif batik kawung, senada dengan hijau dinding. Menyambung mulus."""
    a = Art(192, 192, "white")
    a.rect(0, 0, 192, 192, "#1f6460")
    for x0, y0, x1, y1 in ((0, 0, 96, 96), (96, 96, 192, 192), (192, 0, 96, 96), (96, 96, 0, 192)):
        dx, dy = x1 - x0, y1 - y0
        leaf(a, x0 + dx * .1, y0 + dy * .1, dx * .8, dy * .8, 34, "#296f6a")
        for side in (-1, 1):
            ox, oy = -dy / 96 * 5 * side, dx / 96 * 5 * side
            a.line([x0 + dx * .36 + ox, y0 + dy * .36 + oy], [x0 + dx * .64 + ox, y0 + dy * .64 + oy], 4, "#1f6460")
    for x, y in ((0, 0), (192, 0), (0, 192), (192, 192), (96, 96), (96, 0), (96, 192), (0, 96), (192, 96)):
        a.ell(x - 6, y - 6, 12, 12, "#2d7670")
    a.save(ART / "pola-kawung.webp")


def anyaman():
    """Kartu: anyaman bambu, versi lampu mati dan lampu menyala."""
    for name, base, strip in (("mati", "#174d4a", "#1c5551"), ("nyala", "#ffe7a6", "#ffdf8f")):
        a = Art(128, 128, "white")
        a.rect(0, 0, 128, 128, base)
        for qx, qy in ((0, 0), (64, 0), (0, 64), (64, 64)):
            for i in range(3):
                d = 5 + i * 20
                if (qx + qy) % 128:
                    a.rect(qx + d, qy + 3, 14, 58, strip, 5)
                else:
                    a.rect(qx + 3, qy + d, 58, 14, strip, 5)
        a.save(ART / f"pola-anyaman-{name}.webp")


def kelapa():
    """Siluet pohon kelapa untuk langit, warnanya diatur lewat CSS mask."""
    a = Art(360, 420)
    ink = "#000000"
    a.poly([[196, 420, 196, 420, 190, 300], [214, 132, 226, 220, 214, 132], [228, 136, 228, 136, 246, 230], [222, 420, 212, 310, 222, 420]], ink)
    for tip, c1, c2 in (((20, 176), (150, 40), (60, 70)), ((52, 262), (150, 100), (70, 150)), ((118, 24), (200, 80), (160, 28)),
                        ((262, 10), (222, 70), (236, 24)), ((346, 92), (270, 60), (320, 50)), ((350, 206), (280, 90), (342, 130)),
                        ((290, 268), (252, 140), (290, 190)), ((136, 296), (190, 160), (140, 210))):
        a.poly([[220, 134, c2[0] + 34, c2[1] + 46, *c1], [*tip, *c2, c2[0] + 14, c2[1] + 26]], ink)
    for x, y in ((202, 138), (222, 146), (212, 156)):
        a.ell(x, y, 24, 26, ink)
    a.save(ART / "kelapa.webp")


def ikon():
    for name, size, pad in (("icon-512", 512, 0), ("maskable-512", 512, 46), ("icon-192", 192, 0), ("apple-touch-icon", 180, 0)):
        a = Art(512, 512, "white")
        k = (512 - 2 * pad) / 512

        def t(v):
            return pad + v * k
        a.rect(0, 0, 512, 512, lin("#2a63a8", "#12325c"))
        a.glow(256, t(300), 330 * k, "#ffc94d", 0.6)
        a.poly([[t(256), t(48)], [t(478), t(196)], [t(478), t(232)], [t(34), t(232)], [t(34), t(196)]], "#c9523a")
        a.rect(t(34), t(214), 444 * k, 24 * k, CREAM)
        a.rect(t(116), t(262), 280 * k, 206 * k, CREAM, 14 * k)
        a.rect(t(136), t(282), 240 * k, 166 * k, lin("#ffe07a", "#ffb52e"))
        a.glow(256, t(350), 120 * k, "#fffbe0", 1)
        a.rect(t(247), t(282), 18 * k, 166 * k, CREAM)
        a.rect(t(100), t(456), 312 * k, 22 * k, CREAM, 6 * k)
        extra = [("layer.flattenImage", {})]
        if size != 512:
            extra.append(("image.imageSize", {"width": size, "height": size}))
        a.save(ICONS / f"{name}.png", None, extra)


OTHER = dict(kerai=kerai, kawung=kawung, anyaman=anyaman, kelapa=kelapa, ikon=ikon)

if __name__ == "__main__":
    ART.mkdir(parents=True, exist_ok=True)
    want = sys.argv[1:] or [*ROOMS, *OTHER]
    draw_rooms([n for n in want if n in ROOMS])
    for n in want:
        if n in OTHER:
            OTHER[n]()
