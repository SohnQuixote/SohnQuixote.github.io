"""
놀이마당 「뚝벤스보른」 도트 원본. 기획 문서: docs/GAME-LINE.md

  python3 tools/pixel/line.py
  → assets/img/pixel/line-seungho.png  176×244 칸 × 4 (새치기·약올리기·맞음·어질어질)
  → assets/img/pixel/line-cats.png     160×244 칸, 가로 3(기본·웃음·삐짐) × 세로 3(CATS 순서)
  → assets/img/pixel/line-duck.png     160×244 칸 × 3 (덕돌아 기본·흐뭇·버럭)
  → assets/img/pixel/line-icons.png    28×26 칸 × 3 (버튼·어명에 쓰는 고양이 얼굴)
  → assets/img/pixel/line-bg.png       360×480 배경, line-thumb.png 32×40 목록 그림
  → docs/line-sheet.png, docs/line-seungho.png, docs/line-mockup.png, docs/line-mockup.gif  기획 확인용 (배포 안 됨)

흰 고양이와 덕돌아는 손키호테의 첨부 일러(tools/pixel/src/)를 1/6로 줄인 것이다.
다른 고양이 두 마리는 흰 고양이의 색을 바꾸고 머리 장식을 얹었다. 승호인은 여기서 새로 그렸다.
칸마다 발바닥이 칸의 맨 아래, 몸 가운데가 칸의 가운데에 오도록 맞췄다.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from linekit import Canvas, grow, shrink

ROOT = Path(__file__).resolve().parents[2]
OUT, DOCS, SRC = ROOT / "assets/img/pixel", ROOT / "docs", ROOT / "tools/pixel/src"
FONT = "/usr/share/fonts/opentype/unifont/unifont.otf"
W, H = 360, 480                       # 게임 화면
CELL, CWID = 244, 160                 # 고양이·덕돌아 칸 높이, 너비
CATS = ["설기", "인절미", "흑임자"]
BTN = [(92, 122, 178), (72, 140, 92), (196, 58, 66)]      # 버튼 색 = 치마 색

INK = (56, 24, 28)
SEA = dict(D=(127, 147, 181), d=(94, 112, 148), l=(160, 178, 208), w=(222, 229, 240), s=(188, 199, 222),
           O=(126, 112, 62), o=(92, 80, 46), h=(164, 150, 92), c=(244, 234, 190),
           U=(208, 184, 138), u=(168, 142, 100), v=(228, 208, 166), B=(116, 74, 44), b=(82, 50, 34),
           R=(190, 44, 50), W=(244, 238, 226), m=(232, 128, 140), M=(130, 38, 52), Y=(234, 184, 66), y=(176, 124, 32))
SW, SH, TOP = 176, 244, 24            # 승호인 한 칸. TOP = 철모가 튀어 오를 머리 위 여백


def seungho(frame):
    """
    승호인. 0 새치기(가짜 번호표를 들고 씨익), 1 약올리기(혀 내밀기), 2 맞음(철모가 벗겨짐), 3 어질어질(혹)
    첨부 일러와 같은 큰 머리·굵은 외곽선. 머리는 손키호테가 고른 옆모습, 몸은 앞을 본다.
    """
    k, c = SEA, Canvas(SW, SH, INK, top=TOP)
    hurt = frame >= 2
    # 꼬리: 등 뒤로 말려 올라간 꼬리지느러미
    c.part(c.blob([(52, 186), (30, 188), (17, 176), (15, 160), (24, 158), (30, 170), (44, 172), (58, 168)]), k["D"],
           [(c.blob([(52, 188), (28, 190), (14, 176), (16, 166), (28, 180), (56, 178)]), k["d"])])
    c.part(c.poly([(21, 163), (7, 160), (1, 146), (13, 148), (19, 153), (25, 146), (38, 143), (34, 156)]), k["D"],
           [(c.poly([(21, 163), (7, 160), (1, 146), (12, 156), (22, 158)]), k["d"])])
    # 바지와 군화
    for x in (52, 88):
        c.part(c.poly([(x, 184), (x + 30, 184), (x + 28, 206), (x + 3, 206)]), k["u"], [(c.poly([(x + 14, 184), (x + 30, 184), (x + 28, 206), (x + 12, 206)]), k["U"])])
        c.part(c.blob([(x + 1, 203), (x + 27, 203), (x + 33, 210), (x + 33, 216), (x - 1, 216), (x - 1, 208)]), k["b"],
               [(c.poly([(x, 200), (x + 26, 200), (x + 30, 208), (x, 208)]), k["B"]), (c.poly([(x - 4, 214), (x + 40, 214), (x + 40, 222), (x - 4, 222)]), (52, 32, 26))])
    # 군복 윗옷 (아래로 퍼지는 자락)
    coat = c.blob([(60, 110), (106, 110), (122, 122), (124, 148), (130, 184), (128, 192), (86, 195), (44, 192), (42, 184), (46, 148), (46, 122)])
    c.part(coat, k["U"], [(c.poly([(40, 108), (62, 108), (58, 150), (62, 198), (38, 198)]), k["u"]),
                          (c.poly([(98, 162), (104, 162), (112, 196), (102, 196)]), k["u"]),
                          (c.poly([(112, 120), (120, 122), (126, 184), (120, 184)]), k["v"])])
    c.fill(coat & c.stroke([(86, 118), (86, 194)], 2), INK)                       # 앞섶
    for y in (138, 176):
        c.fill(c.oval(90, y - 2, 94, y + 2), k["b"])
    c.part(coat & c.poly([(56, 112), (66, 110), (126, 158), (126, 168)]), k["B"], [(c.poly([(56, 110), (66, 110), (126, 156), (126, 161)]), (146, 98, 60))], edge=1)
    belt = coat & c.poly([(38, 154), (134, 154), (134, 164), (38, 164)])
    c.part(belt, k["B"], [(c.poly([(38, 154), (134, 154), (134, 157), (38, 157)]), (146, 98, 60))], edge=1)
    c.part(c.poly([(78, 151), (94, 151), (94, 167), (78, 167)]), k["Y"], [(c.poly([(82, 155), (90, 155), (90, 163), (82, 163)]), k["y"])], edge=1)
    c.part(c.poly([(52, 158), (68, 158), (68, 174), (52, 174)]), k["B"], [(c.poly([(52, 158), (68, 158), (68, 164), (52, 164)]), (146, 98, 60))], edge=1)
    # 왼팔: 허리에 척. 맞으면 축 늘어짐
    if hurt:
        arm = [(50, 118), (60, 128), (52, 146), (44, 164), (32, 160), (34, 142), (40, 124)]
        c.part(c.blob([(33, 156), (47, 160), (48, 172), (38, 178), (29, 170)]), k["D"], [(c.oval(26, 164, 44, 184), k["d"])])
    else:
        arm = [(50, 116), (60, 126), (48, 138), (44, 144), (56, 154), (50, 164), (36, 158), (24, 146), (28, 134), (40, 120)]
        c.part(c.blob([(48, 150), (60, 150), (66, 158), (58, 165), (47, 163)]), k["D"], [(c.oval(46, 158, 66, 170), k["d"])])
    c.part(c.blob(arm), k["U"], [(c.blob([(x - 6, y + 5) for x, y in arm]), k["u"])])
    # 오른팔: 가짜 번호표 '1'을 치켜듦
    if hurt:
        c.part(c.blob([(126, 156), (140, 154), (144, 168), (136, 178), (126, 172)]), k["D"], [(c.oval(122, 166, 142, 184), k["d"])])
        c.part(c.blob([(112, 118), (124, 122), (136, 142), (142, 158), (128, 164), (118, 148), (108, 134)]), k["U"],
               [(c.stroke([(112, 136), (124, 156), (130, 164)], 6), k["u"])])
    else:
        c.part(c.poly([(136, 96), (165, 92), (169, 124), (140, 128)]), k["W"], [(c.poly([(136, 96), (165, 92), (166, 100), (137, 104)]), k["R"])])
        c.fill(c.poly([(150, 107), (155, 105), (157, 121), (152, 122)]) | c.poly([(146, 110), (152, 105), (153, 109), (147, 113)]), INK)
        c.part(c.blob([(110, 118), (122, 120), (132, 134), (142, 128), (152, 138), (140, 152), (126, 154), (108, 138)]), k["U"],
               [(c.stroke([(108, 140), (126, 153), (142, 150)], 7), k["u"])])
        c.part(c.blob([(139, 122), (150, 121), (158, 127), (156, 137), (147, 142), (138, 135)]), k["D"], [(c.oval(142, 133, 160, 146), k["d"])])
        c.fill(c.stroke([(149, 125), (156, 127)], 1) | c.stroke([(149, 130), (157, 131)], 1), k["d"])
    # 체크 목도리
    scarf = c.blob([(44, 100), (84, 106), (122, 98), (128, 110), (118, 124), (88, 130), (56, 126), (40, 114)])
    end = c.poly([(56, 118), (74, 122), (68, 148), (50, 142)])
    yy, xx = np.mgrid[:SH, :SW]
    check = ((xx // 4 + (yy - TOP) // 4) % 2 == 0)
    for m in (end, scarf):
        c.part(m, k["W"], [(check, k["R"])])
    c.fill(scarf & c.stroke([(42, 112), (62, 122), (90, 126), (116, 120)], 2), INK)
    # 머리: 둥근 이마와 긴 주둥이
    jaw_open = frame == 1
    if frame == 1:
        c.part(c.blob([(84, 82), (128, 78), (150, 88), (150, 100), (126, 110), (92, 108)]), k["w"], [(c.blob([(84, 98), (152, 95), (126, 114), (92, 112)]), k["s"])])
        c.part(c.poly([(90, 76), (148, 78), (146, 91), (124, 98), (94, 94)]), k["M"], [], edge=1)
        c.part(c.blob([(104, 88), (120, 84), (132, 90), (138, 104), (133, 114), (124, 109), (119, 97), (106, 95)]), k["m"],
               [(c.stroke([(114, 89), (126, 95), (131, 106)], 2), (196, 88, 106))], edge=1)
    head = c.blob([(28, 66), (32, 36), (62, 14), (98, 18), (118, 42), (138, 54), (164, 60), (171, 70), (164, 80),
                   (134, 86), (112, 104), (78, 112), (44, 102)]) if frame != 1 else \
        c.blob([(28, 66), (32, 36), (62, 14), (98, 18), (118, 40), (138, 48), (164, 51), (172, 61), (165, 71),
                (134, 78), (106, 86), (98, 104), (74, 112), (44, 102)])
    c.part(head, k["D"], [(c.blob([(20, 60), (26, 30), (42, 24), (38, 56), (48, 90), (76, 106), (70, 118), (36, 108)]), k["d"]),
                          (c.stroke([(122, 53), (140, 59), (156, 62)] if frame != 1 else [(122, 48), (140, 53), (156, 54)], 3), k["l"])])
    if frame != 1:
        c.fill(head & c.blob([(84, 82), (112, 80), (140, 78), (176, 72), (166, 90), (134, 94), (112, 112), (76, 118), (62, 106)]), k["w"])
        c.fill(head & c.blob([(66, 104), (90, 104), (112, 94), (134, 84), (136, 92), (112, 112), (76, 118)]), k["s"])
    else:
        c.fill(head & c.blob([(70, 90), (96, 84), (110, 88), (100, 112), (72, 118), (56, 108)]), k["w"])
        c.fill(head & c.blob([(60, 106), (86, 104), (104, 94), (100, 116), (72, 118)]), k["s"])
    # 입
    if frame == 0:                                                   # 이빨 보이며 씨익
        grin = c.blob([(92, 78), (92, 78), (120, 78), (146, 74), (167, 69), (167, 69), (146, 85), (118, 90), (98, 88)])
        c.part(grin & head, (255, 255, 255), [], edge=1)
        for x in range(102, 160, 8):
            c.fill(grin & c.stroke([(x, 66), (x + 1, 96)], 1), INK)
        c.fill(grin & c.stroke([(94, 83), (120, 84), (146, 79), (164, 72)], 1), INK)
        c.fill(c.stroke([(88, 74), (92, 78), (90, 82)], 2), INK)
    elif frame == 1:
        c.fill(c.stroke([(86, 78), (90, 82), (87, 87)], 2), INK)
        for x in range(108, 142, 9):
            c.fill(c.poly([(x, 79 - (x - 112) // 8), (x + 6, 78 - (x - 112) // 8), (x + 3, 85 - (x - 112) // 8)]), (255, 255, 255))
    else:
        c.fill(c.stroke([(94, 82), (104, 86), (114, 81), (124, 85), (134, 79), (144, 81), (156, 74), (166, 72)], 2), INK)
        c.part(c.blob([(138, 81), (150, 78), (153, 92), (146, 99), (139, 93)]), k["m"], [(c.stroke([(146, 82), (147, 92)], 1), (196, 88, 106))], edge=1)
    # 볼
    c.fill(head & c.oval(62, 78, 80, 88), (214, 150, 168))
    # 눈 (고양이처럼 크고, 눈썹은 덕돌아처럼 사나움)
    if not hurt:
        c.fill(c.blob([(74, 46), (92, 42), (106, 50), (108, 64), (100, 74), (84, 74), (74, 64)]), INK)
        c.fill(c.blob([(79, 54), (92, 51), (102, 56), (103, 64), (97, 71), (85, 71), (79, 64)]), (255, 255, 255))
        x = 0 if frame == 0 else -5
        c.fill(c.oval(87 + x, 51, 103 + x, 71), (46, 30, 40)); c.fill(c.oval(89 + x, 60, 101 + x, 70), (170, 74, 40)); c.fill(c.oval(91 + x, 64, 99 + x, 70), (232, 142, 62))
        c.fill(c.oval(92 + x, 55, 98 + x, 65), (46, 30, 40)); c.fill(c.poly([(95 + x, 53), (100 + x, 53), (100 + x, 58), (95 + x, 58)]), (255, 255, 255))
        c.fill(c.poly([(70, 40), (76, 38), (110, 53), (107, 58), (72, 47)]), INK)
    elif frame == 2:                                                 # > 모양으로 질끈
        c.fill(c.stroke([(78, 48), (100, 59), (78, 70)], 5, curve=False), INK)
    else:                                                            # 뱅뱅 도는 눈
        c.part(c.oval(75, 44, 105, 74), (255, 255, 255))
        t = np.linspace(0, 4.4 * np.pi, 60)
        c.fill(c.stroke([(90 + (1 + a * .92) * np.cos(a), 59 + (1 + a * .92) * np.sin(a)) for a in t], 2, curve=False), INK)
    # 철모
    dx, dy, slant = {0: (0, 0, 0), 1: (0, -1, -.05), 2: (-10, -22, -.42)}.get(frame, (0, 0, 0))
    if frame != 3:
        def at(p):
            x, y = p[0] - 72, p[1] - 38
            return 72 + x * np.cos(slant) - y * np.sin(slant) + dx, 38 + x * np.sin(slant) + y * np.cos(slant) + dy + 6
        dome = c.blob([at(p) for p in [(20, 40), (24, 14), (46, -2), (76, -4), (102, 10), (114, 34), (114, 34), (70, 32)]])
        c.part(dome, k["O"], [(c.blob([at(p) for p in [(14, 42), (18, 12), (40, -4), (34, 14), (36, 36)]]), k["o"]),
                              (c.stroke([at(p) for p in [(52, 6), (66, 3), (80, 4)]], 4), k["h"])])
        c.part(c.blob([at(p) for p in [(12, 42), (14, 35), (44, 30), (84, 28), (118, 32), (124, 40), (118, 44), (80, 39), (44, 40), (18, 47)]]), k["O"],
               [(c.stroke([at(p) for p in [(12, 45), (44, 39), (84, 38), (120, 43)]], 4), k["o"])])
        moon = c.oval(*at((60, 10)), *[a + b for a, b in zip(at((60, 10)), (17, 17))]) & ~c.oval(*[a + b for a, b in zip(at((60, 10)), (6, -1))], *[a + b for a, b in zip(at((60, 10)), (20, 13))])
        c.fill(moon, k["c"])
    else:                                                            # 혹과 반창고
        c.part(c.blob([(54, 20), (52, 6), (62, -1 + 3), (74, 5), (76, 18)]), (222, 128, 140), [(c.oval(58, 5, 66, 11), (250, 188, 192))])
        c.fill(c.blob([(48, 24), (54, 15), (76, 15), (84, 24), (66, 27)]), k["D"])
    if hurt:                                                         # 별
        for x, y in ((112, 10), (132, 26), (24, 12)) if frame == 3 else ((126, 14), (146, 34)):
            star = [(x + r * np.sin(i * np.pi / 5), y - r * np.cos(i * np.pi / 5)) for i in range(10) for r in [(8, 3.6)[i % 2]]]
            c.part(c.poly(star), k["Y"], [(c.oval(x - 3, y - 4, x + 1, y), (255, 244, 200))], edge=1)
    return c.image()


# ---------- 고양이 ----------

def tone(rgb, ramp):
    """밝기를 ramp(어두운 색 → 밝은 색)에 맞춰 다시 칠한다."""
    v = rgb.astype(float).mean(1) / 255
    lo, hi = v.min(), max(v.max(), v.min() + .01)
    t = (v - lo) / (hi - lo) * (len(ramp) - 1)
    i = np.clip(t.astype(int), 0, len(ramp) - 2)
    r = np.array(ramp, float)
    return (r[i] + (r[i + 1] - r[i]) * (t - i)[:, None]).round().astype(np.uint8)


def cell(im, w, dx=0):
    """발바닥을 칸 맨 아래에 맞춰 넣는다."""
    out = Image.new("RGBA", (w, CELL))
    out.alpha_composite(im, ((w - im.width) // 2 + dx, CELL - im.height))
    return out


def cat(base, kind, mood):
    """kind 0 설기(첨부 일러 그대로) / 1 인절미(치즈색, 전모) / 2 흑임자(검정, 큰 댕기). mood 0 기본, 1 눈웃음, 2 삐짐"""
    happy = mood > 0                                # 눈을 새로 그리는 표정
    c = Canvas(CWID, CELL, INK)
    c.a = np.array(cell(base, CWID))
    a = c.a
    ox, oy = (CWID - base.width) // 2, CELL - base.height
    rgb = a[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    on, yy = a[..., 3] > 0, np.mgrid[:CELL, :CWID][0] - oy
    dark = rgb.sum(2) < 200
    head = yy < 97
    blue = on & ~dark & (b > r + 12) & ~head
    cream = on & ~dark & (r - b > 28) & ~head & (yy < 160)
    pink = on & ~dark & (r - g > 34) & head
    xx = np.mgrid[:CELL, :CWID][1] - ox
    eyes = head & (yy > 57) & (yy < 80) & (((xx > 17) & (xx < 50)) | ((xx > 62) & (xx < 96)))
    collar = (yy >= 97) & (yy < 112) & (xx > 38) & (xx < 76)
    fur = on & ~dark & ~blue & ~cream & ~pink & ~collar & (yy < 170) & ~(eyes & (b > r + 8))
    glint = eyes & (rgb.min(2) > 251)
    fur &= ~glint
    if happy:                                       # 눈을 털색으로 덮는다. 새 눈은 아래에서 그린다
        cover = np.zeros_like(on)
        for x0, x1 in ((24, 50), (63, 90)):
            cover |= (xx >= x0) & (xx <= x1) & (yy >= 58) & (yy <= 79)
        cover |= (yy >= 60) & (yy <= 79) & (((xx >= 18) & (xx < 25)) | ((xx > 89) & (xx <= 95)))
        a[cover & on] = (*np.median(a[fur & head][:, :3], 0).astype(np.uint8), 255)
        fur |= cover & on; dark &= ~cover
    if kind:
        ramp = [None, [(206, 128, 62), (232, 164, 88), (250, 206, 138)], [(52, 48, 62), (72, 68, 86), (98, 94, 114)]][kind]
        a[fur, :3] = tone(a[fur][:, :3], ramp)
        a[blue, :3] = tone(a[blue][:, :3], [None, [(38, 84, 62), (72, 140, 92), (92, 162, 110)], [(120, 26, 40), (190, 52, 64), (214, 78, 84)]][kind])
        a[cream, :3] = tone(a[cream][:, :3], [None, [(176, 150, 92), (250, 240, 206), (255, 248, 222)], [(170, 110, 120), (240, 206, 210), (250, 222, 224)]][kind])
        iris = eyes & (b > r + 8) & on & ~dark
        if not happy:
            a[iris, :3] = tone(a[iris][:, :3], [None, [(70, 84, 30), (106, 140, 50), (158, 196, 84)], [(150, 88, 20), (222, 156, 40), (255, 214, 92)]][kind])
    P = lambda pts: [(x + ox, y + oy) for x, y in pts]
    if happy:
        line = INK if kind < 2 else (24, 12, 20)
        if mood == 1:                               # ∩ 모양 눈웃음
            for pts in ([(24, 72), (30, 64), (37, 62), (44, 64), (49, 72)], [(64, 72), (69, 64), (76, 62), (83, 64), (89, 72)]):
                c.fill(c.stroke(P(pts), 3), line)
        else:                                       # 삐짐: 치켜 올라간 눈썹, 옆으로 흘긴 반쯤 감은 눈
            for s in (1, -1):
                X = lambda x: 56.5 + s * x
                c.fill(c.poly(P([(X(8), 68), (X(32), 62), (X(32), 67), (X(29), 76), (X(13), 77)])), line)
                c.fill(c.poly(P([(X(12), 71), (X(29), 68), (X(27), 74), (X(14), 75)])), (255, 255, 255))
                x = 56.5 + s * 20 - 4
                c.fill(c.poly(P([(x - 4, 69), (x + 3, 69), (x + 3, 76), (x - 4, 76)])), line)
        for x in (20, 86):
            c.fill(fur & c.oval(x + ox, 76 + oy, x + 11 + ox, 82 + oy), (250, 160, 164))
    if kind == 1:                                   # 줄무늬와 전모(꽃 달린 넓은 갓)
        stripe = np.zeros_like(on)
        for pts in ([(5, 74), (15, 76)], [(8, 84), (19, 83)], [(108, 74), (98, 76)], [(105, 84), (94, 83)],
                    [(88, 108), (95, 116)], [(103, 105), (103, 115)], [(118, 113), (110, 120)], [(126, 130), (114, 131)], [(122, 148), (112, 141)], [(108, 160), (102, 148)]):
            stripe |= c.stroke(P(pts), 4, curve=False)
        c.fill(fur & stripe, (206, 126, 58))
        brim = c.blob(P([(-13, 39), (-2, 27), (30, 17), (56, 14), (82, 17), (114, 27), (125, 39), (106, 44), (56, 47), (6, 44)]))
        c.part(brim, (226, 196, 130), [(c.blob(P([(-15, 41), (24, 38), (56, 40), (90, 38), (127, 41), (90, 50), (20, 50)])), (184, 146, 86))] +
               [(c.stroke(P([(56, 6), (x, 48)]), 1, curve=False), (196, 160, 98)) for x in (4, 28, 84, 108)])
        c.part(c.blob(P([(38, 22), (44, 6), (56, 0), (68, 6), (74, 22), (56, 26)])), (236, 208, 146), [(c.blob(P([(34, 24), (38, 6), (48, 2), (46, 24)])), (196, 160, 98))])
        for x, y, col in ((84, 28, (232, 84, 104)), (96, 32, (250, 236, 236)), (74, 31, (250, 200, 80))):
            c.part(c.oval(x - 5 + ox, y - 5 + oy, x + 5 + ox, y + 5 + oy), col, [(c.oval(x - 2 + ox, y - 2 + oy, x + 2 + ox, y + 2 + oy), (240, 170, 50) if col[2] > 90 else (200, 110, 40))], edge=1)
    if kind == 2:                                   # 오른쪽 귀에 비스듬히 맨 커다란 붉은 댕기. 좌우가 달라 실루엣으로도 알아본다
        Q = lambda pts: P([(92 + x * .92 - y * .39, 16 + x * .39 + y * .92) for x, y in pts])
        for s in (1, -1):
            c.part(c.poly(Q([(s * 2, 4), (s * 12, 4), (s * 20, 34), (s * 11, 30), (s * 5, 36)])), (176, 40, 54))
        for s in (1, -1):
            c.part(c.blob(Q([(s * x, y) for x, y in ((2, 0), (14, -16), (32, -24), (38, -12), (38, 6), (32, 17), (14, 9))])), (206, 54, 66),
                   [(c.blob(Q([(s * x, y) for x, y in ((2, 3), (18, 3), (40, 2), (34, 20), (14, 12))])), (150, 30, 46)),
                    (c.stroke(Q([(s * 15, -9), (s * 28, -16)]), 3, curve=False), (240, 112, 116))])
        c.part(c.blob(Q([(-8, -7), (0, -10), (8, -7), (9, 3), (6, 9), (-6, 9), (-9, 3)])), (234, 184, 66), [(c.blob(Q([(-5, -6), (0, -7), (0, 0), (-5, 0)])), (255, 236, 160))])
    return c.image()


def duck_moods(base):
    """덕돌아 세 표정: 0 첨부 일러 그대로, 1 흐뭇(웃는 입), 2 버럭(벌린 입, 화난 표시)"""
    out = []
    for mood in range(3):
        c = Canvas(CWID, CELL, (36, 14, 14))
        c.a = np.array(cell(base, CWID))
        ox, oy = (CWID - base.width) // 2, CELL - base.height
        P = lambda pts: [(x + ox, y + oy) for x, y in pts]
        if mood:
            c.fill(c.poly(P([(47, 100), (71, 100), (71, 108), (47, 108)])), (247, 217, 184))
        if mood == 1:
            c.fill(c.stroke(P([(48, 100), (53, 104), (59, 101), (65, 104), (70, 100)]), 2), c.ink)
            for x in (30, 80):
                c.fill(c.oval(x + ox, 93 + oy, x + 9 + ox, 99 + oy), (240, 158, 140))
        if mood == 2:
            c.part(c.blob(P([(49, 107), (53, 101), (59, 100), (65, 101), (69, 107), (64, 110), (54, 110)])), (130, 30, 36), [(c.poly(P([(52, 99), (66, 99), (65, 103), (53, 103)])), (255, 255, 255))], edge=1)
            for sx in (1, -1):                      # 화난 표시: 가운데를 등진 ㄱ자 네 개
                for sy in (1, -1):
                    c.fill(c.stroke(P([(108 + sx * 3, 46 + sy * 9), (108 + sx * 3, 46 + sy * 3), (108 + sx * 9, 46 + sy * 3)]), 3, curve=False), (226, 40, 46))
        out.append(c.image())
    return out


def icon(kind):
    """버튼과 어명에 쓰는 고양이 얼굴 28×26. 색뿐 아니라 머리 장식으로도 구별된다."""
    c = Canvas(28, 26, INK)
    fur, shade, eye = [((253, 243, 238), (208, 198, 212), (70, 130, 190)), ((248, 196, 122), (214, 144, 76), (96, 140, 50)), ((84, 80, 100), (58, 54, 70), (255, 206, 80))][kind]
    for s in (1, -1):
        X = lambda x: 14 + s * x
        c.part(c.poly([(X(3), 9), (X(11), 1), (X(12), 14)]), fur, [(c.poly([(X(7), 9), (X(10), 4), (X(11), 12)]), (250, 160, 156))], edge=1)
    c.part(c.blob([(3, 15), (7, 8), (14, 7), (21, 8), (25, 15), (22, 22), (14, 24), (6, 22)]), fur, [(c.poly([(0, 21), (28, 21), (28, 26), (0, 26)]), shade)], edge=1)
    for x in (8, 18):
        c.fill(c.poly([(x, 13), (x + 3, 13), (x + 3, 18), (x, 18)]), INK if kind < 2 else (20, 12, 22)); c.fill(c.poly([(x, 16), (x + 3, 16), (x + 3, 18), (x, 18)]), eye)
        c.fill(c.poly([(x + 1, 13), (x + 2, 13), (x + 2, 14), (x + 1, 14)]), (255, 255, 255))
    c.fill(c.poly([(13, 17), (15, 17), (15, 19), (13, 19)]), (240, 120, 124))
    if kind == 1:
        c.part(c.blob([(2, 9), (9, 4), (14, 1), (19, 4), (26, 9), (14, 10)]), (230, 200, 136), [(c.poly([(0, 8), (28, 8), (28, 12), (0, 12)]), (184, 146, 86))], edge=1)
        c.fill(c.oval(17, 4, 21, 8), (232, 84, 104))
    if kind == 2:
        for s in (1, -1):
            c.part(c.poly([(21, 6), (21 + s * 5, 2), (21 + s * 5, 10)]), (206, 54, 66), edge=1)
        c.part(c.oval(19, 4, 23, 8), (234, 184, 66), edge=1)
    return c.image()


# ---------- 시안 ----------

def text(im, x, y, s, col, k=1, anchor="l", edge=None):
    f, probe = ImageFont.truetype(FONT, 16), Image.new("1", (400, 20))
    ImageDraw.Draw(probe).text((1, 1), s, font=f, fill=1)
    box = probe.getbbox()
    g = probe.crop((0, 0, box[2] + 1, 18)).resize(((box[2] + 1) * k, 18 * k), 0)
    x -= {"l": 0, "m": g.width // 2, "r": g.width}[anchor]
    if edge:
        for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            im.paste(edge, (x + a * k, y + b * k), g)
    im.paste(col, (x, y), g)


def background():
    """궁궐 대문 앞 마당 (임시 그림). 줄이 오른쪽 위로 이어진다."""
    im = Image.new("RGBA", (W, H), (150, 206, 232, 255)); d = ImageDraw.Draw(im); d.fontmode = "1"
    for x, y in ((30, 62), (236, 50)):
        for a, b, r in ((0, 6, 9), (14, 0, 13), (32, 5, 10)):
            d.ellipse((x + a - r, y + b - r, x + a + r, y + b + r), (238, 248, 250))
    d.rectangle((0, 134, W, 214), (190, 92, 72)); d.rectangle((0, 192, W, 214), (150, 140, 130))
    for x in range(0, W, 24):
        d.rectangle((x, 192, x + 22, 202), (176, 168, 156)); d.rectangle((x - 12, 204, x + 10, 213), (168, 158, 148))
    d.rectangle((0, 112, W, 134), (74, 84, 104)); d.rectangle((0, 108, W, 113), (52, 58, 76))
    for x in range(0, W, 12):
        d.rectangle((x, 112, x + 3, 130), (98, 110, 134)); d.ellipse((x - 3, 128, x + 5, 136), (116, 128, 150))
    d.rectangle((0, 214, W, H), (222, 200, 160))
    for i in range(9):
        y = 214 + i * i * 3 + i * 6
        d.line((0, y, W, y), (206, 182, 140))
    d.polygon([(40, 372), (196, 372), (372, 252), (372, 224), (300, 224)], (234, 216, 182))
    return im


def silhouette(im, col):
    a = np.array(im); a[a[..., 3] > 0] = (*col, 255)
    return Image.fromarray(a, "RGBA")


SPOT = [(112, 374), (220, 342), (300, 316)]        # 줄 선 자리(발바닥 가운데): 맨 앞, 둘째, 셋째
SHADE = [None, (74, 62, 92), (136, 128, 156)]      # 둘째·셋째 실루엣 색. 멀수록 옅다


def heart(d, x, y, r, col=(240, 84, 116)):
    d.ellipse((x - r, y - r, x, y), col); d.ellipse((x, y - r, x + r, y), col); d.polygon([(x - r, y - r // 3), (x + r, y - r // 3), (x, y + r)], col)


def scene(A, line, left, secs, order=None, done=0, press=None, leave=None, step=1.0, hearts=0, hit=None, say=None, hp=None):
    """line = 맨 앞부터 세 자리의 그림, order = 어명(고양이 번호), step = 줄이 앞으로 당겨진 정도(0~1)"""
    im = A["bg"].copy(); d = ImageDraw.Draw(im); d.fontmode = "1"
    for i in (2, 1, 0):
        if line[i] is None:
            continue
        a, b = SPOT[i], SPOT[min(i + 1, 2)]
        x, y = (round(a[j] + (b[j] - a[j]) * (1 - step)) for j in (0, 1))
        p = line[i] if i == 0 else silhouette(line[i], SHADE[i])
        if i:
            p = p.resize((round(p.width * (.9, .8)[i - 1]), round(p.height * (.9, .8)[i - 1])), 0)
        d.ellipse((x - 46, y - 8, x + 46, y + 6), (188, 164, 124) if i == 0 else (204, 184, 148))
        im.alpha_composite(p, (max(0, x - p.width // 2), max(0, y - p.height))) if x - p.width // 2 >= 0 else im.paste(p, (x - p.width // 2, y - p.height), p)
    if leave:
        p, dx = leave
        im.paste(p, (SPOT[0][0] - p.width // 2 - dx, SPOT[0][1] - p.height - dx // 8), p)
    d = ImageDraw.Draw(im); d.fontmode = "1"
    for i in range(hearts):
        x, y, r = ((196, 176, 13), (222, 140, 9), (176, 126, 7))[i]
        heart(d, x, y, r + 2, INK); heart(d, x, y, r)
    if hit:
        x, y = hit
        for i in range(8):
            a = i * np.pi / 4
            d.line((x + 20 * np.cos(a), y + 20 * np.sin(a), x + 36 * np.cos(a), y + 36 * np.sin(a)), INK, 7); d.line((x + 21 * np.cos(a), y + 21 * np.sin(a), x + 34 * np.cos(a), y + 34 * np.sin(a)), (255, 240, 150), 3)
    if order:
        n = len(order); w = n * 34 + 12; x0 = min(190, W - 8 - w)
        d.rounded_rectangle((x0, 58, x0 + w, 116), 6, INK); d.rounded_rectangle((x0 + 2, 60, x0 + w - 2, 114), 5, (252, 244, 220))
        d.polygon([(x0 + 14, 113), (x0 + 28, 113), (152, 134)], INK); d.polygon([(x0 + 16, 112), (x0 + 25, 112), (157, 130)], (252, 244, 220))
        text(im, x0 + w // 2, 62, "어명이다!", (170, 36, 40), anchor="m")
        for i, o in enumerate(order):
            x = x0 + 9 + i * 34
            if i == done:
                d.rounded_rectangle((x - 2, 80, x + 29, 111), 4, (255, 214, 92))
            im.alpha_composite(A["icon"][o], (x, 83))
            if i < done:
                d.line((x + 6, 97, x + 12, 104), (40, 150, 80), 4); d.line((x + 12, 104, x + 23, 88), (40, 150, 80), 4)
    if hp:
        for i in range(hp[1]):
            x = 78 + i * 30
            d.rounded_rectangle((x, 114, x + 26, 124), 3, INK); d.rounded_rectangle((x + 2, 116, x + 24, 122), 2, (226, 60, 66) if i < hp[0] else (96, 80, 84))
    if say:
        text(im, W // 2, 70, say, (255, 236, 130), 2, "m", INK)
    # 위쪽 정보
    d.rectangle((0, 0, W, 38), (44, 30, 36)); d.rectangle((0, 38, W, 40), (234, 184, 66))
    text(im, 10, 10, f"{left}명 남음", (255, 226, 130)); text(im, W - 10, 10, f"{secs:.2f}초", (255, 255, 255), anchor="r")
    for i in range(4):
        x = 112 + i * 34
        d.rectangle((x, 15, x + 30, 24), (92, 70, 72)); d.rectangle((x, 15, x + round(30 * max(0, min(1, (40 - left) / 10 - i))), 24), (234, 184, 66))
    # 버튼
    d.rectangle((0, 386, W, H), (72, 48, 46)); d.rectangle((0, 386, W, 388), (120, 84, 66))
    for i in range(3):
        x, dn = 10 + i * 116, 5 if press == i else 0
        d.rounded_rectangle((x, 398, x + 107, 471), 9, INK)
        d.rounded_rectangle((x + 2, 400 + dn, x + 105, 463 + dn), 8, BTN[i])
        if not dn:
            d.rectangle((x + 10, 402, x + 97, 404), tuple(min(255, v + 46) for v in BTN[i]))
        k = A["icon"][i].resize((56, 52), 0)
        im.alpha_composite(k, (x + 26, 405 + dn))
    return im.convert("RGB")


def frames(A):
    """시안 GIF: 고양이 → 고양이 → 승호인(두 대) → 덕돌아 어명 → 다음 마디"""
    c, s, k = A["cat"], A["seungho"], A["duck"]
    line = [c[0][0], c[1][0], s[0], k, c[2][0], c[2][0], c[0][0]]
    out, t, left = [], 14.20, 24
    def add(ms, **kw):
        nonlocal t
        out.append((scene(A, kw.pop("line"), left, t, **kw), ms)); t += ms / 1000 if ms < 500 else .3
    for i in (0, 1):
        L = line[i:i + 3]; add(420, line=L)
        add(120, line=[c[i][1], *L[1:]], press=i, hearts=1)
        add(160, line=[c[i][1], *L[1:]], press=i, hearts=3)
        left -= 1
        N = line[i + 1:i + 4]
        add(70, line=N, step=.35, leave=(c[i][1], 70), hearts=2); add(70, line=N, step=.75, leave=(c[i][1], 160))
    L = line[2:5]
    add(420, line=L, say="새치기다!", hp=(2, 2)); add(300, line=[s[1], *L[1:]], hp=(2, 2))
    add(180, line=[s[2], *L[1:]], hit=(84, 158), hp=(1, 2)); add(260, line=[s[1], *L[1:]], hp=(1, 2))
    add(180, line=[s[2], *L[1:]], hit=(84, 158), hp=(0, 2)); add(420, line=[s[3], *L[1:]], say="무찔렀다!")
    left -= 1; L = line[3:6]
    add(70, line=L, step=.35, leave=(s[3], 80)); add(70, line=L, step=.75, leave=(s[3], 170))
    order = [2, 2, 0]
    add(700, line=L, order=order)
    for i, o in enumerate(order):
        add(140, line=L, order=order, done=i, press=o); add(240, line=L, order=order, done=i + 1)
    left -= 1; L = line[4:7]
    add(70, line=L, step=.35, leave=(k, 80)); add(70, line=L, step=.75, leave=(k, 170)); add(900, line=L)
    return out


def sheet(A):
    """캐릭터 모음 (2배)"""
    im = Image.new("RGBA", (720, 600), (72, 54, 56, 255))
    x = 0
    for i, n in enumerate(CATS):
        im.alpha_composite(A["cat"][i][0], (i * 144, 20)); im.alpha_composite(A["icon"][i], (i * 144 + 66, 292))
        text(im, i * 144 + 80, 268, n, (255, 226, 130), anchor="m")
    im.alpha_composite(A["duck"], (428, 20)); text(im, 508, 268, "덕돌아", (255, 226, 130), anchor="m")
    for i, (n, x) in enumerate(((0, 0), (1, 180), (2, 360), (3, 540))):
        im.alpha_composite(A["seungho"][n], (x + 2, 326)); text(im, x + 84, 576, ("새치기", "약올리기", "맞음", "어질어질")[n], (255, 226, 130), anchor="m")
    for i, p in enumerate((A["cat"][0][0], A["cat"][1][0], A["cat"][2][0], A["seungho"][0], A["duck"])):
        q = silhouette(p, (188, 168, 176)).resize((p.width * 2 // 5, p.height * 2 // 5), 0)
        im.alpha_composite(q, (580 + (i % 2) * 68 - (2 if i == 3 else 0), 2 + i // 2 * 95))
    text(im, 720 - 8, 292, "뒤에서 보일 때", (255, 226, 130), anchor="r")
    return im.convert("RGB")


def strip(rows):
    w, h = rows[0][0].size
    im = Image.new("RGBA", (w * len(rows[0]), h * len(rows)))
    for y, r in enumerate(rows):
        for x, p in enumerate(r):
            im.paste(p, (x * w, y * h))
    return im


def main():
    white = shrink(SRC / "line-cat.jpg", 6, 28, INK, seeds=[(800, 860), (585, 1270)])
    duck = shrink(SRC / "line-duck.jpg", 6, 40, (36, 14, 14))
    A = dict(bg=background(), cat=[[cat(white, k, h) for h in range(3)] for k in range(3)], duck=cell(duck, CWID), ducks=duck_moods(duck),
             seungho=[seungho(i) for i in range(4)], icon=[icon(i) for i in range(3)])
    strip([A["seungho"]]).save(OUT / "line-seungho.png", optimize=True)
    strip(A["cat"]).save(OUT / "line-cats.png", optimize=True)
    strip([A["ducks"]]).save(OUT / "line-duck.png", optimize=True)
    A["bg"].convert("RGB").save(OUT / "line-bg.png", optimize=True)
    th = Image.new("RGBA", (32, 40), (190, 92, 72, 255))
    for k, x, y in ((2, 4, 0), (1, 0, 6), (0, 2, 14)):
        th.alpha_composite(A["icon"][k], (x, y))
    th.convert("RGB").save(OUT / "line-thumb.png")
    strip([A["icon"]]).save(OUT / "line-icons.png", optimize=True)
    s = sheet(A); s.resize((s.width * 2, s.height * 2), 0).save(DOCS / "line-sheet.png", optimize=True)
    solo = Image.new("RGB", (SW * 4, SH + 8), (222, 200, 160))
    for i, p in enumerate(A["seungho"]):
        solo.paste(p, (i * SW, 4), p)
    solo.resize((solo.width * 2, solo.height * 2), 0).save(DOCS / "line-seungho.png", optimize=True)
    c, g, k = A["cat"], A["seungho"], A["duck"]
    shots = [scene(A, [c[0][1], c[1][0], g[0]], 24, 14.62, press=0, hearts=3),
             scene(A, [g[2], k, c[2][0]], 22, 16.08, hit=(84, 158), hp=(1, 2)),
             scene(A, [k, c[2][0], c[2][0]], 21, 17.35, order=[2, 2, 0], done=1)]
    m = Image.new("RGB", (W * 3 + 24, H), (255, 255, 255))
    for i, p in enumerate(shots):
        m.paste(p, (i * (W + 12), 0))
    m.save(DOCS / "line-mockup.png", optimize=True)
    fr = frames(A)
    one = Image.new("RGB", (W * 2, H))                 # 두 장면의 색으로 공통 팔레트를 만든다
    one.paste(shots[1], (0, 0)); one.paste(shots[2], (W, 0)); pal = one.quantize(255)
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f, _ in fr]
    q[0].save(DOCS / "line-mockup.gif", save_all=True, append_images=q[1:], duration=[ms for _, ms in fr], loop=0, optimize=False)


if __name__ == "__main__":
    main()
