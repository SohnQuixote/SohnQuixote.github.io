"""
놀이마당 「덕돌해전」 도트 원본. 기획 문서: docs/GAME-HAEJEON.md

  python3 tools/pixel/haejeon.py
  → assets/img/pixel/haejeon-fleet.png   배 10척. 한 칸 32px, 위에서 본 모습, 뱃머리가 오른쪽. 세로 배치는 90도 돌려 쓴다
                                          가로줄 = SHIPS 순서, 왼쪽 0 = 덕돌 수군, 오른쪽 160 = 승호인 함대
  → assets/img/pixel/haejeon-fx.png      32px 칸 × 8: FX 순서 (명중·빗나감·튕김·정찰·국수·조개·조준·잔해)
  → assets/img/pixel/haejeon-cut-*.png   어명·격침 컷인. 첨부 포스터(src/haejeon-poster.jpg)를 줄여 색을 묶은 것
  → assets/img/haejeon-poster.jpg        시작 화면 배경 (포스터의 그림 부분)
  → docs/haejeon-*.png                   기획 확인용 (배포 안 됨)

제목 글씨는 Black Han Sans(OFL). ~/.cache/haejeon/BlackHanSans.ttf 에 두면 쓰고, 없으면 도트 글꼴로 대신한다.
  https://raw.githubusercontent.com/google/fonts/main/ofl/blackhansans/BlackHanSans-Regular.ttf
"""
from pathlib import Path
import math
import random

from PIL import Image, ImageDraw, ImageFont
from linekit import Canvas

ROOT = Path(__file__).resolve().parents[2]
OUT, DOCS, SRC = ROOT / "assets/img/pixel", ROOT / "docs", ROOT / "tools/pixel/src/haejeon-poster.jpg"
UNI = "/usr/share/fonts/opentype/unifont/unifont.otf"
BHS = Path.home() / ".cache/haejeon/BlackHanSans.ttf"
C = 32                                                    # 판 한 칸
# 포스터에서 뽑은 색
INK, COAL, IRON, STEEL = (18, 20, 24), (40, 40, 42), (72, 70, 68), (112, 110, 104)
RED, DRED, HOT = (226, 76, 44), (146, 42, 32), (248, 150, 84)
PAPER, SAND, WOOD = (236, 214, 174), (200, 164, 114), (134, 96, 62)
SEA, SEA2, SEA3, FOAM = (20, 54, 66), (30, 72, 84), (74, 116, 122), (206, 214, 196)
GREEN, GOLD, WINE, FISH, FISH2 = (138, 170, 88), (232, 176, 78), (104, 30, 36), (134, 146, 152), (196, 200, 194)

# 영문 이름, 칸 수, 덕돌 수군 이름, 승호인 함대 이름, 어명, 값(포탄 수)
SHIPS = [("battleship", 5, "덕돌대전함", "토후대전함", "견적필살", 1),
         ("carrier", 4, "연꽃항모", "돌고래항모", "정찰 비행", 1),
         ("cruiser", 3, "거북순양함", "철갑순양함", "덕돌무적", 1),
         ("submarine", 3, "수달잠수함", "주둥이잠수함", "어뢰", 1),
         ("destroyer", 2, "국수구축함", "조개구축함", "미끼", 0)]
FX = ["명중", "빗나감", "튕김", "정찰", "국수", "조개", "조준", "잔해"]


def lotus(c, x, y, s, col):
    """연꽃 문장. 가운데 잎과 양쪽 두 장씩."""
    for dx, h, lean in ((-1.0, .55, -1), (1.0, .55, 1), (-.5, .8, -.5), (.5, .8, .5), (0, 1, 0)):
        bx, tip = x + dx * s * .45, (x + dx * s * .55 + lean * s * .35, y - h * s)
        m = c.blob([(bx, y), (bx - s * .28, y - h * s * .5), tip, tip, (bx + s * .28, y - h * s * .5)])
        c.fill(m, col)
    c.fill(c.poly([(x - s * .7, y), (x + s * .7, y), (x + s * .4, y + s * .22), (x - s * .4, y + s * .22)]), col)


def dolphin_mark(c, x, y, s, col):
    """승호인 깃발의 뛰어오르는 돌고래."""
    c.fill(c.blob([(x - s, y + s * .7), (x - s * .7, y - s * .1), (x, y - s * .7), (x + s * .7, y - s * .45), (x + s * 1.1, y - s * .1),
                   (x + s * .5, y - s * .1), (x, y), (x - s * .5, y + s * .45)]), col)
    c.fill(c.poly([(x - s * .1, y - s * .5), (x + s * .05, y - s * 1.1), (x + s * .4, y - s * .5)]), col)


def turret(c, x, y, s, col, lit, barrels=2, length=13):
    for i in range(barrels):
        oy = (i - (barrels - 1) / 2) * 4
        c.part(c.poly([(x, y + oy - 1), (x + length, y + oy - 1), (x + length, y + oy + 1), (x, y + oy + 1)]), IRON, edge=1)
        c.fill(c.poly([(x + length - 2, y + oy - 1), (x + length, y + oy - 1), (x + length, y + oy + 1), (x + length - 2, y + oy + 1)]), PAPER)
    c.part(c.poly([(x - s, y - s * .6), (x - s * .5, y - s), (x + s * .5, y - s * .8), (x + s, y - s * .4), (x + s, y + s * .4), (x + s * .5, y + s * .8), (x - s * .5, y + s), (x - s, y + s * .6)]),
           col, [(c.poly([(x - s, y - s), (x + s, y - s), (x + s, y - s * .35), (x - s, y - s * .35)]), lit)], edge=1)


def plane(c, x, y, k=1.0):
    """위에서 본 복엽기 (오른쪽을 향함)."""
    p = lambda a: [(x + u * k, y + v * k) for u, v in a]
    c.part(c.poly(p([(-7, -1), (6, -1.5), (6, 1.5), (-7, 1)])), IRON, edge=1)
    c.part(c.poly(p([(0, -9), (4, -9), (4, 9), (0, 9)])), RED, [(c.poly(p([(0, -9), (1.3, -9), (1.3, 9), (0, 9)])), DRED)], edge=1)
    c.part(c.poly(p([(-8, -4), (-6, -4), (-6, 4), (-8, 4)])), RED, edge=1)
    c.fill(c.poly(p([(7, -3), (8, -3), (8, 3), (7, 3)])), PAPER)


def ship(kind, n, foe):
    w, m = n * C, C / 2
    c = Canvas(w, C, INK)
    hull, trim, deck, lit = (WINE, GOLD, IRON, STEEL) if foe else (DRED, RED, COAL, IRON)
    roof, roof2 = (GOLD, (176, 120, 48)) if foe else (RED, DRED)
    fat = dict(battleship=12, carrier=12, cruiser=12, submarine=7, destroyer=9)[kind]
    bow = w - (17 if kind in ("battleship",) else 4)
    if kind == "carrier":
        body = [(4, m - fat), (w - 16, m - fat), (w - 4, m - 7), (w - 4, m + 7), (w - 16, m + fat), (4, m + fat)]
        inner = [(6, m - fat + 2), (w - 17, m - fat + 2), (w - 7, m - 6), (w - 7, m + 6), (w - 17, m + fat - 2), (6, m + fat - 2)]
        hullm, innerm = c.poly(body), c.poly(inner)
    else:
        f = lambda g, b0, b1: c.blob([(b0, m - g * .55), (b0 + 6, m - g), (w * .4, m - g), (w * .72, m - g * .92), (b1, m), (b1, m), (w * .72, m + g * .92), (w * .4, m + g), (b0 + 6, m + g), (b0, m + g * .55)])
        hullm, innerm = f(fat, 4, bow), f(fat - 3, 7, bow - 6)
    c.part(hullm, trim, [(c.poly([(0, m), (w, m), (w, C), (0, C)]), hull)])
    c.fill(innerm, deck if kind != "carrier" else SAND)
    upper = c.poly([(0, 0), (w, 0), (w, m - fat * .45), (0, m - fat * .45)])
    c.fill(innerm & upper, lit if kind != "carrier" else PAPER)

    if kind == "battleship":
        for x in range(20, 120, 8):                                          # 갑판 널과 난간 못
            c.fill(c.poly([(x, 5), (x + 1, 5), (x + 1, 27), (x, 27)]) & innerm, INK)
        turret(c, 20, m, 7, roof2, roof, 2, -13)
        for s, col in ((11, INK), (10, roof2), (7, INK), (6, roof), (3, PAPER)):     # 위에서 본 층층 누각
            c.fill(c.poly([(52 - s, m - s), (52 + s, m - s), (52 + s, m + s), (52 - s, m + s)]), col)
        for s in (-1, 1):
            for t in (-1, 1): c.fill(c.stroke([(52 + s * 4, m + t * 4), (52 + s * 10, m + t * 10)], 1), PAPER)
        turret(c, 77, m, 7, roof2, roof, 2, 14)
        turret(c, 103, m, 8, roof2, roof, 2, 15)
        if foe:                                                              # 돌고래 머리: 긴 주둥이
            c.part(c.blob([(128, m - 9), (140, m - 10), (149, m - 4), (158, m - 2), (158, m + 2), (149, m + 4), (140, m + 10), (128, m + 9)]), FISH,
                   [(c.poly([(126, 0), (160, 0), (160, m - 4), (126, m - 4)]), FISH2)])
            c.fill(c.oval(138, m - 2, 142, m + 2), INK)
            for t in (-1, 1): c.fill(c.oval(141, m + t * 7 - 1.5, 144, m + t * 7 + 1.5), INK)
        else:                                                                # 수달 머리: 둥근 귀, 수염, 입 속의 포
            for t in (-1, 1): c.part(c.oval(128, m + t * 10 - 4, 136, m + t * 10 + 4), DRED, edge=1)
            c.part(c.blob([(128, m - 10), (140, m - 12), (150, m - 8), (154, m), (150, m + 8), (140, m + 12), (128, m + 10)]), RED,
                   [(c.poly([(124, m + 3), (160, m + 3), (160, C), (124, C)]), (190, 58, 38)), (c.oval(128, m - 9, 142, m - 3), HOT)])
            c.part(c.oval(146, m - 6, 157, m + 6), HOT, edge=1)
            c.part(c.oval(150, m - 4, 158, m + 4), IRON, edge=1); c.fill(c.oval(152, m - 2, 158, m + 2), INK)
            for t in (-1, 1):
                c.fill(c.oval(140, m + t * 7 - 1.6, 143.5, m + t * 7 + 1.6), INK)
                for a in (9, 12): c.fill(c.stroke([(149, m + t * 6), (144 - a * .2, m + t * (a + 3))], 1), PAPER)
    elif kind == "carrier":
        for x in range(38, w - 18, 11): c.fill(c.poly([(x, m - .5), (x + 6, m - .5), (x + 6, m + .5), (x, m + .5)]), WOOD)
        (dolphin_mark if foe else lotus)(c, 19, m + (1 if foe else 6), 8 if foe else 12, WINE if foe else RED)
        for x, y in ((46, 11), (68, 21), (92, 13)): plane(c, x, y, .78)
        c.part(c.poly([(70, 2), (88, 2), (88, 8), (70, 8)]), roof2, [(c.poly([(72, 3), (86, 3), (86, 5), (72, 5)]), roof)], edge=1)
        c.fill(c.poly([(w - 12, m - 6), (w - 10, m - 6), (w - 10, m + 6), (w - 12, m + 6)]), trim)
    elif kind == "cruiser":                                                  # 거북 등딱지에 쇠못
        c.part(c.blob([(12, m - 7), (28, m - 11), (52, m - 11), (70, m - 6), (72, m + 6), (52, m + 11), (28, m + 11), (12, m + 7)]), roof2,
               [(c.poly([(0, 0), (w, 0), (w, 12), (0, 12)]), roof)], edge=1)
        for x in (18, 32, 46, 60):
            c.fill(c.stroke([(x + 5, 5), (x, m), (x + 5, 27)], 1, False) , INK)
        c.fill(c.stroke([(14, m), (70, m)], 1), INK)
        for x, y in ((24, 10), (38, 9), (52, 10), (24, 22), (38, 23), (52, 22), (64, 12), (64, 20), (31, 16), (45, 16), (17, 16)):
            c.fill(c.poly([(x - 1, y - 1), (x + 2, y - 1), (x + 2, y + 2), (x - 1, y + 2)]), PAPER)
        head, hl = (FISH, FISH2) if foe else (GREEN, (182, 204, 126))
        c.part(c.blob([(74, m - 5), (84, m - 6), (92, m - 2), (92, m + 2), (84, m + 6), (74, m + 5)]), head, [(c.poly([(70, 0), (96, 0), (96, m - 2), (70, m - 2)]), hl)], edge=1)
        for t in (-1, 1): c.fill(c.oval(84, m + t * 3.5 - 1, 87, m + t * 3.5 + 1), INK)
    elif kind == "submarine":
        for x in (14, 78): c.part(c.poly([(x, m - 11), (x + 5, m - 11), (x + 8, m - 5), (x + 8, m + 5), (x + 5, m + 11), (x, m + 11), (x + 2, m)]), roof2, edge=1)
        c.fill(hullm, deck); c.fill(hullm & upper, lit)
        c.fill(hullm & c.poly([(0, m - .7), (w, m - .7), (w, m + .7), (0, m + .7)]), INK)
        c.part(c.oval(34, m - 6, 58, m + 6), roof2, [(c.oval(35, m - 6, 57, m), roof)], edge=1)
        c.fill(c.oval(43, m - 2.5, 48, m + 2.5), INK); c.fill(c.stroke([(46, m), (56, m)], 1.5), PAPER)
        for x in (70, 76): c.fill(c.oval(x, m - 2, x + 3, m + 1), PAPER)
        for t in (-1, 1): c.fill(c.oval(84, m + t * 2.5 - 1, 87, m + t * 2.5 + 1), GOLD if foe else HOT)
    else:
        turret(c, 41, m, 5, roof2, roof, 1, 11)
        c.part(c.oval(24, m - 4, 32, m + 4), IRON, [(c.oval(26, m - 2, 30, m + 2), INK)], edge=1)
        for x, y in ((14, m - 2), (17, m + 3)):                              # 뒷갑판에 실은 미끼
            c.part(c.oval(x - 4, y - 4, x + 4, y + 4), PAPER if not foe else FISH2, [(c.oval(x - 2, y - 2, x + 2, y + 2), RED if not foe else WOOD)], edge=1)
    return c.image()


def fx(i):
    c, m = Canvas(C, C, INK), C / 2
    star = lambda r1, r2, n, turn=0: c.poly([(m + (r1 if k % 2 == 0 else r2) * math.cos(k * 3.1416 / n + turn), m + (r1 if k % 2 == 0 else r2) * math.sin(k * 3.1416 / n + turn)) for k in range(2 * n)])
    if i == 0:
        c.part(star(14, 8, 8), RED, [(star(10, 5, 8, .3), HOT), (c.oval(12, 12, 20, 20), PAPER)], edge=1)
    elif i == 1:                                                             # 물보라: 둥근 고리와 물방울
        ring = c.oval(5, 11, 27, 27) & ~c.oval(8, 14, 24, 24)
        c.fill(ring, FOAM); c.fill(c.oval(12, 17, 20, 22), SEA3)
        for x, y, h in ((16, 4, 9), (10, 8, 6), (22, 8, 6)): c.fill(c.blob([(x, y), (x, y), (x + 2, y + h), (x, y + h + 2), (x - 2, y + h)]), FOAM)
    elif i == 2:                                                             # 연꽃 방패
        c.part(c.oval(2, 2, 30, 30), GOLD, [(c.oval(5, 5, 27, 27), DRED)], edge=1)
        lotus(c, 16, 21, 14, PAPER)
    elif i == 3:                                                             # 정찰로 본 배
        for a in ((4, 4, 1, 1), (28, 4, -1, 1), (4, 28, 1, -1), (28, 28, -1, -1)):
            x, y, sx, sy = a; c.fill(c.stroke([(x + 7 * sx, y), (x, y), (x, y + 7 * sy)], 2, False), GREEN)
        c.part(c.blob([(7, 16), (16, 9), (25, 16), (16, 23)]), PAPER, [(c.oval(12, 12, 20, 20), INK), (c.oval(13, 13, 16, 16), PAPER)], edge=1)
    elif i == 4:
        c.part(c.oval(2, 7, 30, 27), PAPER, [(c.oval(5, 10, 27, 24), SAND), (c.oval(7, 9, 25, 22), RED)], edge=1)
        for y in (12, 15, 18): c.fill(c.stroke([(9, y), (14, y + 2), (18, y - 1), (23, y + 1)], 1), HOT)
        c.fill(c.stroke([(15, 11), (20, 14), (13, 19)], 1), DRED)
    elif i == 5:
        c.part(c.blob([(16, 5), (27, 11), (28, 20), (19, 27), (13, 27), (4, 20), (5, 11)]), SAND, [(c.blob([(16, 7), (25, 12), (24, 16), (8, 16), (7, 12)]), PAPER)], edge=1)
        for x in (7, 12, 16, 20, 25): c.fill(c.stroke([(16, 26), (x, 9 + abs(x - 16) * .4)], 1), WOOD)
    elif i == 6:
        c.fill(c.oval(4, 4, 28, 28) & ~c.oval(6, 6, 26, 26), GOLD)
        for a in ([(16, 1), (16, 10)], [(16, 22), (16, 31)], [(1, 16), (10, 16)], [(22, 16), (31, 16)]): c.fill(c.stroke(a, 2), GOLD)
        c.fill(c.oval(14, 14, 18, 18), RED)
    else:
        for p in ([(4, 20), (15, 8)], [(12, 27), (26, 17)], [(18, 6), (28, 10)]): c.part(c.stroke(p, 4), WOOD, [(c.stroke(p, 1), SAND)], edge=1)
        for p in ((7, 7), (22, 25), (27, 21)): c.fill(c.oval(p[0] - 1, p[1] - 1, p[0] + 2, p[1] + 2), FOAM)
    return c.image()


POSTER = Image.open(SRC).convert("RGB")
CUTS = dict(otter=(560, 425, 890, 675), plane=(24, 100, 214, 244), seungho=(10, 935, 300, 1225), chef=(480, 965, 800, 1207), flag=(690, 1035, 1040, 1300), ship=(0, 155, 1054, 950))


def cut(name, w, colors=14):
    """포스터 조각 → 도트. 줄인 뒤 색을 묶는다."""
    b = CUTS[name]; h = round(w * (b[3] - b[1]) / (b[2] - b[0]))
    im = POSTER.crop(b).resize((w, h), Image.Resampling.BOX)
    return im.quantize(colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")


def text(im, x, y, s, col, k=1, anchor="l", edge=None, big=False):
    """big=True면 포스터 글씨(Black Han Sans, k = 크기 px)."""
    f = ImageFont.truetype(str(BHS), k) if big and BHS.exists() else ImageFont.truetype(UNI, 16 * (max(1, k // 16) if big else k))
    d = ImageDraw.Draw(im); d.fontmode = "L" if big else "1"
    w = d.textlength(s, font=f); x -= w * dict(l=0, m=.5, r=1)[anchor]
    d.text((int(x), y), s, font=f, fill=col, stroke_width=0 if edge is None else (3 if big else 1), stroke_fill=edge)
    return w


def sea(n=10, cell=C, seed=1):
    im = Image.new("RGB", (n * cell, n * cell), SEA); d = ImageDraw.Draw(im); r = random.Random(seed)
    for y in range(n):
        for x in range(n):
            if (x + y) % 2: d.rectangle((x * cell, y * cell, x * cell + cell - 1, y * cell + cell - 1), fill=(24, 60, 72))
    for _ in range(n * n):                                                   # 목판화 같은 짧은 물결
        x, y = r.randrange(n * cell - 12), r.randrange(4, n * cell - 4)
        d.arc((x, y, x + 6, y + 4), 180, 360, fill=SEA2); d.arc((x + 6, y, x + 12, y + 4), 180, 360, fill=SEA2)
    for i in range(1, n): d.line((i * cell, 0, i * cell, n * cell), fill=(42, 84, 94)); d.line((0, i * cell, n * cell, i * cell), fill=(42, 84, 94))
    return im


def put(im, art, x, y, w=None):
    if w: art = art.resize((w, round(art.height * w / art.width)), Image.Resampling.NEAREST)
    im.paste(art, (x, y), art if art.mode == "RGBA" else None)


class Art:
    def __init__(self):
        self.own = [ship(k, n, False) for k, n, *_ in SHIPS]
        self.foe = [ship(k, n, True) for k, n, *_ in SHIPS]
        self.fx = [fx(i) for i in range(8)]


def place(board, art, r, c, vert=False, ox=0, oy=0, fade=False):
    a = art.rotate(-90, expand=True) if vert else art
    if fade: a = a.copy(); a.putalpha(a.getchannel("A").point(lambda v: v * 2 // 5))
    board.paste(a, (ox + c * C, oy + r * C), a)


def frame(title, right=""):
    im = Image.new("RGB", (360, 640), COAL); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 360, 36), fill=INK); d.rectangle((0, 36, 360, 38), fill=RED)
    text(im, 12, 10, title, PAPER); text(im, 348, 10, right, GOLD, anchor="r")
    return im, d


def grid(im, board, x, y):
    for i in range(10):
        text(im, x + i * C + 16, y - 17, "가나다라마바사아자차"[i], SAND, anchor="m"); text(im, x - 4, y + i * C + 8, str(i + 1), SAND, anchor="r")
    im.paste(board, (x, y)); ImageDraw.Draw(im).rectangle((x - 1, y - 1, x + 320, y + 320), outline=SAND)


def button(im, box, s, col=RED, ink=PAPER):
    d = ImageDraw.Draw(im); x0, y0, x1, y1 = box
    d.rectangle((x0, y0 + 3, x1, y1 + 3), fill=INK); d.rectangle(box, fill=col); d.rectangle(box, outline=INK, width=2)
    text(im, (x0 + x1) // 2, (y0 + y1) // 2 - 8, s, ink, anchor="m")


def order_bar(im, A, y, used=(), on=None):
    d = ImageDraw.Draw(im)
    icons = [cut("otter", 40), cut("plane", 40), A.fx[2], None, A.fx[4]]
    for i, s in enumerate(SHIPS):
        x = 8 + i * 70; off = i in used
        d.rectangle((x, y, x + 64, y + 62), fill=IRON if off else PAPER, outline=GOLD if on == i else INK, width=3 if on == i else 2)
        if i == 3:
            d.rectangle((x + 14, y + 17, x + 42, y + 25), fill=IRON, outline=INK); d.polygon([(x + 42, y + 16), (x + 52, y + 21), (x + 42, y + 26)], fill=RED, outline=INK)
            d.polygon([(x + 14, y + 21), (x + 8, y + 14), (x + 8, y + 28)], fill=RED, outline=INK)
        else: put(im, icons[i], x + 32 - icons[i].width // 2, y + 6)
        if off: d.line((x + 6, y + 6, x + 58, y + 38), fill=RED, width=3); d.line((x + 58, y + 6, x + 6, y + 38), fill=RED, width=3)
        text(im, x + 32, y + 42, ("필살", "정찰", "무적", "어뢰", "미끼")[i], STEEL if off else INK, anchor="m")


def scenes(A):
    S = []
    # 1. 시작 화면
    im = Image.new("RGB", (360, 640), INK); art = POSTER.crop((0, 155, 1054, 1300)).resize((420, 456), Image.Resampling.LANCZOS)
    im.paste(art, (-30, 96)); d = ImageDraw.Draw(im); d.rectangle((0, 0, 360, 104), fill=PAPER); d.rectangle((0, 100, 360, 104), fill=RED)
    text(im, 180, 6, "덕돌해전", INK, 72, "m", big=True); text(im, 180, 80, "見敵必殺 · 德돌無敵", SEA2, anchor="m")
    d.rectangle((0, 470, 360, 640), fill=INK)
    for i, (s, col, ink) in enumerate((("혼자 하기", RED, PAPER), ("대전 방 만들기 · 참가", PAPER, INK), ("관전하기", SEA2, PAPER))): button(im, (40, 486 + i * 48, 320, 524 + i * 48), s, col, ink)
    S.append(("시작", im))
    # 2. 배치
    im, d = frame("함대 배치", "3 / 5척"); b = sea()
    place(b, A.own[0], 1, 1); place(b, A.own[1], 3, 7, True); place(b, A.own[2], 5, 2)
    d2 = ImageDraw.Draw(b)
    for i in range(3): d2.rectangle((4 * C + 2, (7 + i) * C + 2, 5 * C - 3, (8 + i) * C - 3), outline=GREEN, width=2)
    place(b, A.own[3], 7, 4, True); grid(im, b, 28, 62)
    text(im, 12, 396, "남은 배", PAPER); put(im, A.own[3], 12, 418); put(im, A.own[4], 128, 418)
    text(im, 12, 462, "수달잠수함 (3칸) · 어명: 어뢰", GOLD)
    text(im, 12, 484, "끌어서 놓고, 한 번 누르면 돌아갑니다", SAND)
    button(im, (12, 520, 120, 560), "돌리기", PAPER, INK); button(im, (128, 520, 236, 560), "아무렇게나", PAPER, INK); button(im, (244, 520, 348, 560), "출항!", IRON, STEEL)
    text(im, 180, 590, "다섯 척을 모두 놓으면 출항할 수 있습니다", STEEL, anchor="m"); S.append(("배치", im))
    # 3. 교전 (상대 바다가 큰 판)
    im, d = frame("6라운드", "포탄 ●●●○"); b = sea(seed=4)
    for r, c in ((0, 3), (2, 2), (1, 8), (4, 5), (8, 1), (6, 8), (9, 6), (5, 0), (3, 9), (7, 3), (2, 6)): b.paste(A.fx[1], (c * C, r * C), A.fx[1])
    place(b, A.foe[4], 7, 5, fade=False); [b.paste(A.fx[7], ((5 + i) * C, 7 * C), A.fx[7]) for i in range(2)]
    for r, c in ((4, 2), (4, 3)): b.paste(A.fx[0], (c * C, r * C), A.fx[0])
    for r, c in ((4, 1), (4, 4), (0, 6)): b.paste(A.fx[6], (c * C, r * C), A.fx[6])
    grid(im, b, 28, 62); order_bar(im, A, 394, used=(1,), on=None)
    mini = sea(seed=2); place(mini, A.own[0], 1, 1); place(mini, A.own[1], 3, 7, True); place(mini, A.own[2], 5, 2); place(mini, A.own[3], 7, 4, True); place(mini, A.own[4], 9, 7)
    for r, c, k in ((1, 2, 0), (1, 3, 0), (4, 7, 0), (6, 1, 1), (3, 3, 1), (8, 8, 1), (2, 5, 1)): mini.paste(A.fx[k], (c * C, r * C), A.fx[k])
    im.paste(mini.resize((160, 160), Image.Resampling.LANCZOS), (12, 470)); d.rectangle((11, 469, 172, 630), outline=SAND)
    text(im, 184, 470, "내 바다", PAPER); text(im, 184, 490, "눌러서 크게 보기", STEEL); text(im, 184, 518, "격침: 조개구축함", GREEN)
    text(im, 184, 538, "내 배 5척 생존", SAND); button(im, (184, 572, 348, 622), "4발 모두 고르기", IRON, SAND); S.append(("교전", im))
    # 4. 어명 컷인
    im2 = im.point(lambda v: v * 2 // 5); d = ImageDraw.Draw(im2); d.polygon([(0, 170), (360, 130), (360, 420), (0, 460)], fill=RED)
    face = cut("otter", 330).convert("RGBA"); mask = Image.new("L", (360, 640)); ImageDraw.Draw(mask).polygon([(0, 180), (360, 140), (360, 360), (0, 400)], fill=255)
    lay = Image.new("RGB", (360, 640), DRED); big = cut("otter", 190, 16).resize((380, 288), Image.Resampling.NEAREST); lay.paste(big, (-10, 130)); im2.paste(lay, (0, 0), mask)
    d = ImageDraw.Draw(im2); d.rectangle((0, 458, 360, 484), fill=INK)
    text(im2, 180, 362, "견적필살!", PAPER, 76, "m", INK, big=True); text(im2, 180, 462, "덕돌대전함의 어명 · 십자 5칸 포격", GOLD, anchor="m"); S.append(("어명", im2))
    # 5. 격침
    im, d = frame("8라운드", "결과"); big = cut("seungho", 180, 16).resize((360, 360), Image.Resampling.NEAREST); im.paste(big, (0, 39))
    text(im, 180, 312, "격침!", RED, 80, "m", INK, big=True); d.rectangle((0, 404, 360, 640), fill=COAL); put(im, A.foe[0], 20, 414, 320)
    for i in range(5): im.paste(A.fx[0].resize((48, 48), Image.Resampling.NEAREST), (28 + i * 64, 422), A.fx[0].resize((48, 48), Image.Resampling.NEAREST))
    text(im, 180, 492, "토후대전함이 가라앉았습니다", PAPER, anchor="m"); text(im, 180, 514, "남은 적함 3척 · 적의 견적필살도 사라졌습니다", SAND, anchor="m")
    button(im, (60, 560, 300, 604), "다음 라운드"); S.append(("격침", im))
    # 6. 로비
    im, d = frame("대전 방", "살아 있는 방 7 / 30"); button(im, (12, 50, 176, 88), "방 만들기"); button(im, (184, 50, 348, 88), "코드로 참가", PAPER, INK)
    rows = [("내 차례!", "손키호테 대 뚝벤", "6라운드 · 19시간 남음", GOLD, "이어하기"), ("모집 중", "인절미", "상대를 기다리는 중", GREEN, "참가"), ("교전 중", "설기 대 흑임자", "9라운드 · 관전 3명", SEA3, "관전"), ("교전 중", "방울이 대 덕맨", "2라운드 · 관전 0명", SEA3, "관전"), ("끝남", "뚝벤 승", "13라운드 · 어제 끝남", STEEL, "다시 보기")]
    for i, (st, who, info, col, go) in enumerate(rows):
        y = 104 + i * 84; d.rectangle((12, y, 348, y + 74), fill=PAPER if i == 0 else IRON, outline=col, width=2); ink = INK if i == 0 else PAPER
        d.rectangle((12, y, 84, y + 22), fill=col); text(im, 48, y + 3, st, INK, anchor="m"); text(im, 22, y + 29, who, ink); text(im, 22, y + 50, info, DRED if i == 0 else SAND)
        button(im, (262, y + 26, 338, y + 60), go, RED if i == 0 else COAL)
    text(im, 180, 540, "24시간 동안 명령이 없으면 닫힙니다", SAND, anchor="m"); text(im, 180, 562, "명령을 안 낸 쪽의 기권패", SAND, anchor="m"); S.append(("로비", im))
    return S


def main():
    A = Art()
    f = Image.new("RGBA", (320, 160))
    for i in range(5): f.paste(A.own[i], (0, i * C)); f.paste(A.foe[i], (160, i * C))
    f.save(OUT / "haejeon-fleet.png", optimize=True)
    e = Image.new("RGBA", (C * 8, C)); [e.paste(a, (i * C, 0)) for i, a in enumerate(A.fx)]; e.save(OUT / "haejeon-fx.png", optimize=True)
    for n, w in dict(otter=180, plane=120, seungho=150, chef=160, flag=160).items(): cut(n, w).save(OUT / f"haejeon-cut-{n}.png", optimize=True)
    b = POSTER.crop((600, 440, 880, 790)).resize((32, 40), Image.Resampling.BOX); b.save(OUT / "haejeon-thumb.png")
    POSTER.crop((130, 155, 937, 1300)).resize((634, 900), Image.Resampling.LANCZOS).save(ROOT / "assets/img/haejeon-poster.jpg", quality=82, optimize=True)   # 시작 화면
    sh = Image.new("RGB", (720, 560), SEA); sh.paste(sea(23, C, 3).crop((0, 0, 720, 560)))
    for j, (t, L) in enumerate((("덕돌 수군", A.own), ("승호인 함대", A.foe))):
        text(sh, 20 + j * 360, 12, t, PAPER, 2)
        for i, a in enumerate(L): text(sh, 20 + j * 360, 58 + i * 84, f"{SHIPS[i][2 + j]} {SHIPS[i][1]}칸", PAPER); put(sh, a, 20 + j * 360, 76 + i * 84, a.width * 2)
    for i, a in enumerate(A.fx): put(sh, a, 20 + i * 88, 486, 48); text(sh, 44 + i * 88, 538, FX[i], PAPER, anchor="m")
    sh.save(DOCS / "haejeon-sheet.png", optimize=True)
    S = scenes(A); W = Image.new("RGB", (3 * 372 - 12, 2 * 652 - 12), (255, 255, 255))
    for i, (_, im) in enumerate(S): W.paste(im, (i % 3 * 372, i // 3 * 652))
    W.save(DOCS / "haejeon-mockup.png", optimize=True)
    for i, (_, im) in enumerate(S): im.save(DOCS / f"haejeon-screen-{i + 1}.png", optimize=True)          # 기획 아티팩트(haejeon-plan.html)용
    print("저장:", ", ".join(sorted(p.name for p in [*OUT.glob("haejeon*"), *DOCS.glob("haejeon*")])))


if __name__ == "__main__":
    main()
