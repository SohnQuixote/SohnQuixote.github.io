"""
놀이마당 「승호인 잡기」 도트 원본. 기획 문서: docs/GAME-WHACK.md

  python3 tools/pixel/whack.py
  → assets/img/pixel/whack-chars.png   36×40 칸, 가로 3프레임(빼꼼·외침·맞음) × 세로 4줄(CHARS 순서)
  → assets/img/pixel/whack-items.png   24×24 칸 × 4 (ITEMS 순서)
  → assets/img/pixel/whack-jar.png     52×44 칸 × 3 (닫힌 독·열린 독 뒤쪽·열린 독 앞쪽)
  → assets/img/pixel/whack-hammer.png  40×40 칸 × 4 (뿅망치 들기·치기, 황금 망치 들기·치기)
  → assets/img/pixel/whack-bg.png      240×320 장독대 배경
  → assets/img/pixel/whack-thumb.png   32×40 놀이마당 목록 그림
  → docs/whack-sheet.png, docs/whack-mockup.png, docs/whack-mockup.gif  기획 확인용 (배포 안 됨)

덕돌아는 duckdol.py의 상반신을 그대로 쓰므로, 거기서 얼굴을 고치면 여기도 함께 바뀐다.
승호인 색은 assets/js/survivor-art.js의 COL과 같다. 외곽선은 outline()이 자동으로 두른다.
시안의 한글·숫자는 유니폰트(시스템 글꼴)로 찍는다. 게임 그림에는 글꼴을 쓰지 않는다.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

import duckdol

ROOT = Path(__file__).resolve().parents[2]
OUT, DOCS = ROOT / "assets/img/pixel", ROOT / "docs"
W, H = 240, 320                       # 게임 화면
CW, CH = 36, 40                       # 캐릭터 한 칸
COLS, ROWS = (44, 120, 196), (152, 230, 308)   # 독의 가운데 x, 바닥 y
FONT = "/usr/share/fonts/opentype/unifont/unifont.otf"

INK = (27, 20, 32)
BLUE = dict(L=(156, 175, 206), D=(127, 147, 181), d=(90, 107, 140), w=(201, 211, 230), O=(122, 106, 58), o=(90, 78, 46),
            c=(240, 230, 184), R=(184, 40, 46), W=(239, 233, 220), U=(201, 180, 138), u=(154, 134, 98),
            m=(224, 122, 136), M=(138, 44, 58))
GOLD = dict(L=(255, 226, 118), D=(250, 204, 74), d=(206, 146, 36), w=(255, 240, 170), O=(255, 226, 110), o=(214, 158, 44),
            c=(255, 255, 255), R=(226, 150, 34), W=(255, 244, 200), U=(240, 186, 62), u=(190, 130, 34),
            m=(224, 122, 136), M=(138, 44, 58))
CHARS = ["승호인", "골든 승호인", "덕돌아", "가짜 임금"]
ITEMS = ["징", "모래시계", "석빙고 얼음", "황금 망치"]


def blank(w, h):
    im = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(im)
    d.fontmode = "1"
    return im, d


def outline(im, col=INK):
    """투명한 칸 가운데 그림과 맞닿은 칸을 외곽선 색으로 채운다."""
    src, out = im.load(), im.copy()
    for y in range(im.height):
        for x in range(im.width):
            if src[x, y][3] == 0 and any(
                    0 <= x + a < im.width and 0 <= y + b < im.height and src[x + a, y + b][3]
                    for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), col + (255,))
    return out


def grow(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


# ---------- 캐릭터 ----------

def portrait():
    return duckdol.to_image(duckdol.mirror(duckdol.PORTRAIT, 16))


def cross(d, x, y, col=INK):
    """질끈 감은 X자 눈 (5×5)"""
    d.line((x, y, x + 4, y + 4), col)
    d.line((x, y + 4, x + 4, y), col)


def dolphin(frame, c, king=False):
    """정면을 보는 승호인. frame 0 빼꼼(입 다묾), 1 외침, 2 맞음. king이면 익선관과 안경으로 변장.
    왼쪽 절반만 신경 써서 그리고 마지막에 좌우로 뒤집어 붙인다 (가운데는 x 17과 18 사이)."""
    im, d = blank(CW, CH)
    # 군복, 멜빵
    d.polygon([(5, 39), (5, 33), (10, 28), (18, 27), (18, 39)], c["U"])
    d.rectangle((5, 35, 7, 39), c["u"])
    d.line((11, 29, 14, 39), c["o"], 2)
    # 머리: 이마가 둥글고 볼 아래가 밝다
    d.ellipse((5, 5, 30, 29), c["D"])
    d.rectangle((5, 13, 6, 21), c["d"])
    d.chord((8, 16, 27, 29), 0, 180, c["w"])
    # 체크 두건
    for y in range(27, 32):
        for x in range(8 - (y > 28), 18):
            d.point((x, y), c["R"] if (x // 2 + y // 2) % 2 else c["W"])
    # 눈: 돌고래답게 얼굴 양옆에 멀리
    if frame == 2:
        cross(d, 6, 14)
    else:
        d.rectangle((7, 14, 9, 17), INK)
        d.point((8, 14), (255, 255, 255))
        d.line((7, 12, 11, 14), c["d"])                          # 부릅뜬 눈썹
    # 앞으로 튀어나온 주둥이: 몸보다 밝은 색(L)에 어두운 테두리(d)로 볼록하게
    if frame == 1:
        d.ellipse((12, 18, 23, 31), INK)
        d.ellipse((13, 19, 22, 30), c["w"])                      # 아래턱
        d.ellipse((14, 18, 21, 28), c["M"])
        d.ellipse((15, 24, 20, 28), c["m"])
        d.rounded_rectangle((11, 14, 24, 21), 3, c["d"])
        d.rounded_rectangle((12, 14, 23, 20), 3, c["L"])         # 위턱
        d.line((13, 21, 22, 21), INK)
        d.line((14, 22, 21, 22), (255, 255, 255))                # 잔니
    else:
        d.ellipse((10, 14, 25, 27), c["d"])
        d.ellipse((11, 14, 24, 26), c["w"])
        d.chord((11, 14, 24, 27), 180, 360, c["L"])
        d.rectangle((11, 20, 24, 21), c["L"])
        d.line((10, 20, 12, 22), INK); d.line((12, 22, 18, 22), INK)   # 올라간 입꼬리
    d.line((15, 15, 18, 15), c["w"])                             # 주둥이 윗면 윤기
    half = im.crop((0, 0, 18, CH))
    im.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (18, 0))
    d = ImageDraw.Draw(im); d.fontmode = "1"
    d.rectangle((29, 13, 30, 24), c["d"]) if im.getpixel((30, 18))[3] else None
    if frame == 2:                                               # 삐죽 나온 혀
        d.rectangle((19, 24, 22, 27), c["m"]); d.line((20, 24, 20, 26), c["M"])
    if king:
        im.alpha_composite(portrait().crop((0, 0, 32, 12)), (2, 0))
        g = duckdol.PAL["G"]
        for x in (5, 25):
            d.rectangle((x, 13, x + 5, 19), outline=g)
        d.line((11, 14, 24, 14), g)
    else:                                                        # 초승달 철모
        hat, h = blank(CW, 14)
        h.pieslice((5, 1, 30, 23), 180, 360, c["O"])
        h.arc((5, 1, 30, 23), 180, 235, c["o"], 2)
        h.rectangle((3, 11, 32, 12), c["o"]); h.line((3, 11, 32, 11), c["O"])
        h.ellipse((14, 3, 20, 9), c["c"]); h.ellipse((16, 3, 21, 8), c["O"])
        if frame == 2:                                           # 맞아서 삐딱해진 철모
            hat = hat.rotate(7, Image.NEAREST, center=(18, 12))
        im.alpha_composite(hat)
    im = outline(im)
    if c is GOLD:                                                # 반짝임
        d = ImageDraw.Draw(im)
        for x, y in ((32, 5), (3, 25)) if frame != 1 else ((32, 24), (3, 6)):
            d.line((x - 2, y, x + 2, y), (255, 255, 255))
            d.line((x, y - 2, x, y + 2), (255, 255, 255))
    return im


def duck(frame):
    """덕돌아: 0 살짝 내려앉음, 1 활짝, 2 맞고 버럭."""
    p = portrait()
    if frame == 2:
        d = ImageDraw.Draw(p)
        P = duckdol.PAL
        for x0, s in ((6, 1), (25, -1)):                         # >_< 눈
            d.rectangle((min(x0, x0 + 3 * s), 16, max(x0, x0 + 3 * s), 17), P["B"])
            d.line((x0, 16, x0 + 3 * s, 16), P["E"])
            d.line((x0 + 2 * s, 17, x0 + 3 * s, 17), P["E"])
            d.line((x0, 18, x0 + 2 * s, 18), P["E"])
            d.rectangle((min(x0, x0 + s), 20, max(x0, x0 + s), 21), (226, 92, 84))   # 붉어진 볼
        d.rectangle((9, 21, 22, 25), P["L"])
        d.rectangle((11, 21, 20, 25), P["M"])                    # 고함치는 입
        d.rectangle((12, 21, 19, 21), P["T"])
        d.rectangle((13, 24, 18, 25), (214, 92, 96))
    im = Image.new("RGBA", (CW, CH))
    im.alpha_composite(p, (2, 1 if frame == 0 else 0))
    if frame == 2:                                               # 핏대
        d = ImageDraw.Draw(im)
        r = (232, 30, 62)
        for a in ((29, 3, 31, 3), (31, 1, 31, 3), (33, 1, 33, 3), (33, 3, 35, 3),
                  (29, 5, 31, 5), (31, 5, 31, 7), (33, 5, 35, 5), (33, 5, 33, 7)):
            d.line(a, r)
    return im


def char_rows():
    return [[dolphin(f, BLUE) for f in range(3)], [dolphin(f, GOLD) for f in range(3)],
            [duck(f) for f in range(3)], [dolphin(f, BLUE, True) for f in range(3)]]


# ---------- 아이템·망치 ----------

def item_images():
    out = []
    # 징: 놋쇠 원판과 붉은 끈
    im, d = blank(24, 24)
    d.line((6, 1, 9, 6), (196, 38, 44), 2); d.line((17, 1, 14, 6), (196, 38, 44), 2)
    d.ellipse((3, 4, 20, 21), (176, 124, 32)); d.ellipse((4, 4, 19, 19), (234, 184, 66))
    d.ellipse((8, 8, 15, 15), (206, 150, 44)); d.ellipse((9, 8, 14, 13), (255, 226, 130))
    d.arc((5, 5, 18, 18), 190, 250, (255, 244, 200))
    out.append(outline(im))
    # 모래시계
    im, d = blank(24, 24)
    for y in (2, 19):
        d.rectangle((4, y, 19, y + 2), (138, 90, 42)); d.line((4, y, 19, y), (196, 142, 80))
    d.polygon([(6, 5), (17, 5), (12, 12), (17, 18), (6, 18), (11, 12)], (214, 236, 244))
    d.polygon([(8, 8), (15, 8), (12, 11), (11, 11)], (234, 184, 66))
    d.polygon([(8, 18), (15, 18), (12, 14), (11, 14)], (234, 184, 66))
    d.line((11, 11, 11, 15), (234, 184, 66))
    out.append(outline(im))
    # 얼음
    im, d = blank(24, 24)
    d.polygon([(3, 8), (12, 4), (21, 8), (12, 12)], (232, 250, 255))
    d.polygon([(3, 8), (12, 12), (12, 21), (3, 17)], (150, 212, 240))
    d.polygon([(21, 8), (12, 12), (12, 21), (21, 17)], (96, 170, 216))
    d.line((5, 11, 5, 15), (255, 255, 255)); d.line((7, 12, 7, 14), (255, 255, 255))
    d.line((12, 12, 12, 21), (200, 236, 250)); d.line((16, 13, 18, 15), (150, 212, 240))
    out.append(outline(im))
    out.append(small_hammer())
    return out


def small_hammer():
    im, d = blank(24, 24)
    d.line((12, 11, 12, 21), (138, 90, 42), 3); d.line((12, 11, 12, 21), (196, 142, 80))
    d.rectangle((3, 4, 20, 11), (234, 184, 66))
    d.rectangle((3, 9, 20, 11), (176, 124, 32)); d.line((4, 5, 19, 5), (255, 244, 200))
    for x in (7, 16):
        d.line((x, 4, x, 11), (206, 150, 44))
    d.rectangle((10, 6, 13, 9), (196, 38, 44)); d.point((10, 6), (244, 134, 140))
    return outline(im)


def hammer(gold, down):
    """장난감 뿅망치. 손잡이 끝이 오른쪽 아래, 머리가 왼쪽 위. 치면 주름이 눌린다."""
    im, d = blank(40, 40)
    A, a, hi = ((234, 184, 66), (176, 124, 32), (255, 244, 200)) if gold else ((214, 48, 52), (140, 24, 30), (250, 150, 146))
    B, b = ((255, 226, 130), (206, 150, 44)) if gold else ((250, 214, 84), (206, 150, 44))
    hd = (246, 238, 220), (190, 176, 150)
    if not down:                                                 # 들기: 비스듬히 (그리고 돌림)
        d.rectangle((18, 17, 21, 38), hd[0]); d.line((21, 17, 21, 38), hd[1])
        d.rectangle((5, 7, 11, 18), A); d.rectangle((28, 7, 34, 18), A)
        d.rectangle((5, 16, 11, 18), a); d.rectangle((28, 16, 34, 18), a)
        d.line((6, 8, 10, 8), hi); d.line((29, 8, 33, 8), hi)
        for i, x in enumerate(range(12, 28, 2)):
            d.rectangle((x, 8 + i % 2, x + 1, 17 - i % 2), B if i % 2 else b)
        return outline(im.rotate(-28, Image.NEAREST, center=(20, 20)))
    d.rectangle((13, 16, 38, 19), hd[0]); d.line((13, 19, 38, 19), hd[1])
    d.rectangle((5, 6, 17, 11), A); d.rectangle((5, 24, 17, 29), A)
    d.rectangle((15, 6, 17, 11), a); d.rectangle((15, 24, 17, 29), a); d.line((6, 7, 13, 7), hi)
    for i, y in enumerate(range(12, 24, 2)):
        d.rectangle((6 + i % 2, y, 16 - i % 2, y + 1), B if i % 2 else b)
    return outline(im)


# ---------- 장독과 배경 ----------

J, j, jl, jh = (112, 62, 42), (78, 40, 32), (150, 88, 56), (226, 170, 120)


def jar_body(d):
    d.polygon([(8, 13), (43, 13), (48, 22), (47, 31), (40, 42), (11, 42), (4, 31), (3, 22)], J)
    d.polygon([(43, 13), (48, 22), (47, 31), (40, 42), (32, 42), (40, 31), (41, 21), (38, 13)], j)
    d.line((5, 20, 46, 20), j); d.line((5, 22, 46, 22), jl)
    d.arc((14, 25, 24, 33), 180, 360, jl); d.arc((24, 25, 34, 33), 180, 360, jl)   # 손가락으로 그은 무늬
    d.line((8, 25, 10, 33), jh); d.line((9, 16, 7, 19), jh)


def jar_images():
    """닫힌 독, 열린 독의 뒤쪽(입구 안쪽), 열린 독의 앞쪽. 캐릭터는 뒤와 앞 사이에 끼운다."""
    shut, d = blank(52, 44)
    jar_body(d)
    d.rectangle((3, 10, 48, 13), jl); d.rectangle((3, 12, 48, 13), j)
    d.chord((6, 3, 45, 19), 180, 360, J); d.line((12, 6, 22, 4), jh)
    d.rectangle((22, 1, 29, 3), jl); d.line((22, 3, 29, 3), j)
    back, d = blank(52, 44)
    d.ellipse((5, 7, 46, 17), jl); d.ellipse((7, 8, 44, 16), (34, 20, 24))
    front, d = blank(52, 44)
    jar_body(d)
    d.chord((5, 7, 46, 17), 0, 180, jl)
    d.chord((7, 6, 44, 14), 0, 180, (0, 0, 0, 0))
    d.arc((5, 7, 46, 17), 60, 150, jh)
    d.rectangle((0, 0, 51, 9), (0, 0, 0, 0))
    return [outline(shut), outline(back), outline(front)]


def noise(x, y, n):
    v = (x * 374761393 + y * 668265263) & 0xffffffff
    return (((v ^ (v >> 13)) * 1274126177) & 0xffffffff) % n


def background():
    """맑은 가을날 장독대. 위에서부터 정보칸 자리, 하늘, 기와 담, 돌 축대."""
    im, d = blank(W, H)
    d.rectangle((0, 0, W, 100), (126, 196, 224))
    d.rectangle((0, 62, W, 80), (170, 218, 230))
    for x, y, r in ((30, 50, 9), (42, 46, 11), (54, 51, 8), (150, 58, 7), (160, 54, 9), (171, 58, 7)):
        d.ellipse((x - r, y - r // 2, x + r, y + r // 2), (240, 248, 246))
    # 담: 기와 + 회벽
    d.rectangle((0, 72, W, 87), (64, 74, 92))
    for x in range(0, W, 8):
        d.rectangle((x, 72, x + 2, 84), (92, 104, 124)); d.ellipse((x - 1, 81, x + 4, 86), (112, 124, 142)); d.point((x + 1, 83), (64, 74, 92))
    d.line((0, 72, W, 72), (140, 152, 168))
    d.rectangle((0, 87, W, 108), (226, 208, 172)); d.rectangle((0, 87, W, 88), (176, 152, 116))
    for x in range(-6, W, 20):
        d.rectangle((x, 97, x + 17, 108), (190, 162, 128)); d.line((x, 97, x + 17, 97), (208, 184, 150))
    # 감나무
    d.line((222, 100, 226, 40), (92, 62, 46), 5); d.line((226, 60, 204, 44), (92, 62, 46), 3)
    for x, y, r in ((226, 42, 15), (208, 44, 11), (238, 54, 11), (196, 50, 8)):
        d.ellipse((x - r, y - r * 2 // 3, x + r, y + r * 2 // 3), (196, 92, 48)); d.ellipse((x - r + 2, y - r * 2 // 3, x + r - 5, y + r // 3), (222, 124, 60))
    for x, y in ((204, 49), (216, 50), (232, 48), (224, 38), (194, 53)):
        d.ellipse((x - 2, y - 2, x + 2, y + 2), (250, 158, 44)); d.point((x - 1, y - 1), (255, 226, 150))
    # 돌 축대 세 단. 앞 단일수록 밝다
    for r, base in enumerate(ROWS):
        top, bot = (108 if r == 0 else ROWS[r - 1] + 11), base + 5
        shade = r * 6
        d.rectangle((0, top, W, bot), (178 + shade, 176 + shade, 158 + shade))
        for y in range(top, bot):
            for x in range(W):
                if noise(x, y, 41) == 0:
                    d.point((x, y), (160 + shade, 158 + shade, 142 + shade))
        for y in range(top + 14, bot - 8, 22):
            for x in range((y // 22 % 2) * 24 - 10, W, 48):
                d.line((x, y, x + 40, y), (156 + shade, 154 + shade, 138 + shade))
        d.rectangle((0, bot - 1, W, bot + 5), (122, 120, 112)); d.line((0, bot - 1, W, bot - 1), (222, 220, 202))
        for x in range(r * 14, W, 34):
            d.line((x, bot, x, bot + 5), (92, 90, 86))
    for x, y in ((14, 128), (84, 214), (160, 138), (158, 292), (6, 246), (236, 218)):     # 낙엽
        d.line((x, y, x + 2, y + 1), (206, 96, 48)); d.point((x + 1, y - 1), (236, 150, 60))
    return im


# ---------- 시안 ----------

def text(im, x, y, s, col, k=1, anchor="l", edge=INK):
    f = ImageFont.truetype(FONT, 16)
    w = int(f.getlength(s)) + 2
    t, d = blank(w, 18)
    d.text((1, 0), s, col, font=f)
    t = grow(outline(t, edge) if edge else t, k)
    im.alpha_composite(t, (max(0, min(im.width - t.width, int(x - (t.width / 2 if anchor == "m" else t.width if anchor == "r" else 0)))), max(0, int(y))))


def burst(d, x, y, r, col):
    for a in range(0, 360, 45):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        d.line((x + c * r * .55, y + s * r * .55, x + c * r, y + s * r), INK, 4)
        d.line((x + c * r * .6, y + s * r * .6, x + c * r * .95, y + s * r * .95), col, 2)


def scene(A, cells, score, secs, ham=None, pops=(), power=None, tint=None):
    """cells {칸 0~8: (종류, 프레임, 올라온 정도 0~1)} 종류 = 글자면 아이템, 숫자면 CHARS 번호, 'shake'면 뚜껑 들썩."""
    im = A["bg"].copy()
    d = ImageDraw.Draw(im); d.fontmode = "1"
    for n in range(9):
        cx, by = COLS[n % 3], ROWS[n // 3]
        jx, jy = cx - 26, by - 42
        d.ellipse((cx - 25, by - 5, cx + 27, by + 3), (128, 124, 114))
        c = cells.get(n)
        if not c or c[0] == "shake":
            im.alpha_composite(A["jar"][0], (jx + (c[1] if c else 0), jy))
            if c:
                for s in (-1, 1):
                    d.line((cx + s * 27, jy + 2, cx + s * 30, jy - 2), INK); d.line((cx + s * 27, jy + 6, cx + s * 31, jy + 6), INK)
            continue
        kind, fr, up = c
        im.alpha_composite(A["jar"][1], (jx, jy))
        spr = A["items"][int(kind[1])] if isinstance(kind, str) else A["chars"][kind][fr]
        rise = int((spr.height - (2 if isinstance(kind, str) else 6)) * up)
        if rise > 0:
            part = spr.crop((0, 0, spr.width, rise))
            im.alpha_composite(part, (cx - spr.width // 2, jy + 14 - rise))
        im.alpha_composite(A["jar"][2], (jx, jy))
    if tint:
        im = Image.alpha_composite(im, Image.new("RGBA", im.size, tint))
    for n, s, col, lift in pops:
        cx, by = COLS[n % 3], ROWS[n // 3]
        burst(ImageDraw.Draw(im), cx, by - 54, 23, col)
        text(im, cx - 26, by - 80 - lift, s, col, 1 if s == "얻음" else 2, "m")
    if ham:
        n, down, gold = ham
        cx, by = COLS[n % 3], ROWS[n // 3]
        im.alpha_composite(A["ham"][gold * 2 + down], ((min(cx - 4, W - 40), by - 78 - (0 if down else 14))))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 29), (44, 30, 34)); d.rectangle((0, 28, W, 29), (234, 184, 66))
    text(im, 6, 5, f"{score}점", (255, 226, 130), 1, edge=None)
    text(im, W - 6, 5, f"{secs}초", (255, 255, 255), 1, "r", None)
    d.rectangle((62, 11, 178, 17), (90, 66, 64)); d.rectangle((62, 11, 62 + int(116 * min(1, secs / 60)), 17), (214, 48, 52) if secs <= 10 else (234, 184, 66))
    if power:
        text(im, W // 2, 31, power, (255, 255, 255), 1, "m", (140, 24, 30))
    return im


def mock_frames(A):
    """시안 장면표. (그림, 보여 줄 시간 ms) 목록"""
    out = []
    S = [12]                                                    # 점수

    def show(ms, cells, secs, **k):
        out.append((scene(A, cells, S[0], secs, **k), ms))

    def pop(n, kind, secs, keep=None, **k):
        keep = keep or {}
        show(110, {**keep, n: ("shake", -1, 0)}, secs, **k); show(110, {**keep, n: ("shake", 1, 0)}, secs, **k)
        show(70, {**keep, n: (kind, 0, .5)}, secs, **k); show(260, {**keep, n: (kind, 1, 1)}, secs, **k)

    def hit(n, kind, gain, secs, keep=None, gold=0, **k):
        keep = keep or {}
        item = isinstance(kind, str)
        show(110, {**keep, n: (kind, 1, 1)}, secs, ham=(n, 0, gold), **k)
        if not item:
            S[0] += gain
        label = "얻음" if item else f"{gain:+d}"
        col = (255, 110, 110) if gain < 0 else (255, 226, 90) if gain > 1 or item else (255, 255, 255)
        show(150, {**keep, n: (kind, 2, .72)}, secs, ham=(n, 1, gold), pops=[(n, label, col, 0)], **k)
        show(170, {**keep, n: (kind, 2, .5)}, secs, pops=[(n, label, col, 5)], **k)

    pop(4, 0, 34); hit(4, 0, 1, 34)
    pop(2, 1, 33, {6: (0, 1, 1)}); hit(2, 1, 3, 33, {6: (0, 1, 1)}); hit(6, 0, 1, 32)
    pop(3, 2, 32); hit(3, 2, -5, 31); show(350, {3: (2, 2, .9)}, 31)

    def king(n, item, secs, keep=None):
        """가짜 임금을 잡으면 익선관이 벗겨지며 아이템이 튀어 오른다."""
        keep = keep or {}
        pop(n, 3, secs, keep); hit(n, 3, 2, secs, keep)
        for up in (.8, 1.5, 1.7, 1.4, 1):
            show(80, {**keep, n: (item, 0, up)}, secs)
        show(300, {**keep, n: (item, 0, 1)}, secs, power="아이템!")

    crowd = {0: (0, 1, 1), 5: (0, 1, 1), 7: (0, 1, 1), 8: (2, 1, 1)}
    king(4, "i0", 30, crowd); hit(4, "i0", 0, 29, crowd)
    S[0] += 3
    show(420, {n: (v[0], 2 if v[0] == 0 else 1, .72 if v[0] == 0 else 1) for n, v in crowd.items()}, 29, power="징~ 모두 잡기!",
         pops=[(n, "+1", (255, 255, 255), 0) for n, v in crowd.items() if v[0] == 0])
    king(1, "i3", 27, {6: (2, 1, 1)}); hit(1, "i3", 0, 26)
    P = dict(power="황금 망치 두 배")
    pop(6, 1, 25, {5: (0, 1, 1)}, **P); hit(6, 1, 6, 25, {5: (0, 1, 1)}, 1, **P); hit(5, 0, 2, 24, None, 1, **P)
    show(400, {}, 23)
    return out


def sheet(A):
    im, d = blank(318, 238)
    im.paste((74, 52, 50), (0, 0, 318, 238))
    for r, name in enumerate(CHARS):
        x, y = 8 + r % 2 * 156, 8 + r // 2 * 66
        text(im, x, y, name, (255, 226, 130), edge=None)
        for f in range(3):
            im.alpha_composite(A["chars"][r][f], (x + f * 42, y + 20))
    for i, name in enumerate(ITEMS):
        text(im, 8 + i * 78, 142, name.split()[-1] if i == 2 else name, (255, 226, 130), edge=None)
        im.alpha_composite(A["items"][i], (12 + i * 78, 161))
    for i in range(3):
        im.alpha_composite(A["jar"][i], (4 + i * 54, 190))
    for i in range(4):
        im.alpha_composite(A["ham"][i], (166 + i * 38, 190 + i % 2 * 4))
    return im


def strip(rows, w, h):
    im = Image.new("RGBA", (w * len(rows[0]), h * len(rows)))
    for y, r in enumerate(rows):
        for x, s in enumerate(r):
            im.paste(s, (x * w, y * h))
    return im


def main():
    A = dict(bg=background(), chars=char_rows(), items=item_images(), jar=jar_images(),
             ham=[hammer(g, k) for g in (False, True) for k in (False, True)])
    strip(A["chars"], CW, CH).save(OUT / "whack-chars.png")
    strip([A["items"]], 24, 24).save(OUT / "whack-items.png")
    strip([A["jar"]], 52, 44).save(OUT / "whack-jar.png")
    strip([A["ham"]], 40, 40).save(OUT / "whack-hammer.png")
    A["bg"].convert("RGB").save(OUT / "whack-bg.png")
    th = A["bg"].crop((4, 80, 36, 120))
    th.alpha_composite(A["jar"][1].crop((10, 0, 42, 20)), (0, 17))
    th.alpha_composite(A["chars"][0][1].crop((0, 0, 32, 26)), (1, 4))
    th.alpha_composite(A["jar"][2].crop((10, 10, 42, 24)), (0, 27))
    th.convert("RGB").save(OUT / "whack-thumb.png")

    grow(sheet(A), 3).convert("RGB").save(DOCS / "whack-sheet.png")
    still = scene(A, {0: (0, 1, 1), 1: ("shake", 1, 0), 2: (1, 1, 1), 4: (0, 2, .72), 5: ("i2", 1, 1), 6: (2, 1, 1), 8: (3, 1, 1)},
                  37, 24, ham=(4, 1, 0), pops=[(4, "+1", (255, 255, 255), 0)])
    grow(still, 3).convert("RGB").save(DOCS / "whack-mockup.png")
    fr = mock_frames(A)
    ims = [grow(f, 2).convert("RGB").quantize(128, dither=Image.Dither.NONE) for f, _ in fr]
    ims[0].save(DOCS / "whack-mockup.gif", save_all=True, append_images=ims[1:], duration=[t for _, t in fr], loop=0, optimize=True)
    print("saved", len(fr), "frames,", sum(t for _, t in fr) / 1000, "s")


if __name__ == "__main__":
    main()
