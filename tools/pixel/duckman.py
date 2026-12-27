"""
놀이마당 「덕맨」 도트 원본. 기획 문서: docs/GAME-DUCKMAN.md

  python3 tools/pixel/duckman.py
  → assets/img/pixel/duckman-duckdol.png  20×20 칸, 가로 4프레임(다묾·반쯤·활짝·반쯤) × 세로 4줄(오른쪽·왼쪽·위·아래)
                                       + 5번째 줄: 잡혔을 때 4프레임
  → assets/img/pixel/duckman-bells.png    20×20 칸. 0~3줄: 홍·솔·금·밤방울 (가로 = 오른쪽·왼쪽·위·아래 × 2걸음 = 8칸)
                                       4줄: 겁먹음 2 + 깜빡임 2 + 눈만 돌아가기 4방향
  → assets/img/pixel/duckman-items.png    16×16 칸 × 10 (ITEMS 순서)
  → assets/img/pixel/duckman-map.png      304×320 맵 배경 (먹이 없음)
  → assets/img/pixel/bell-portrait.png 32×40 시작 화면용 상반신 (duckdol-portrait.png와 같은 크기)
  → assets/img/pixel/duckman-thumb.png 32×40 놀이마당 목록 그림
  → assets/js/duckman-map.js           게임이 읽는 길 정보 (맵 그림과 어긋나지 않게 여기서 함께 만든다)
  → docs/duckman-sheet.png, docs/duckman-mockup.png, docs/duckman-mockup.gif  기획 확인용 (배포 안 됨)

맵은 MAZE 글자 지도의 왼쪽 절반만 적고 좌우로 뒤집는다. 실행할 때마다 check_maze()가
막다른 길·닿지 못하는 길·2×2 빈터가 없는지 검사하므로 마음 놓고 고쳐도 된다.
"""
import json
import math
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT, DOCS = ROOT / "assets/img/pixel", ROOT / "docs"
TILE, CELL = 16, 20                      # 미로 한 칸, 캐릭터 한 칸 (캐릭터가 길보다 조금 크다)
DIRS = {"R": (1, 0), "L": (-1, 0), "U": (0, -1), "D": (0, 1)}

# 한 글자 = 한 색 (덕돌아 색은 duckdol.py와 같다)
PAL = {
    "K": (27, 20, 32), "H": (38, 38, 48), "h": (74, 74, 92),
    "B": (138, 106, 79), "b": (98, 72, 52), "L": (214, 193, 160), "G": (196, 170, 112),
    "W": (255, 255, 255), "E": (40, 26, 18), "M": (110, 40, 40), "m": (214, 92, 96),
    "R": (196, 38, 44), "r": (140, 24, 30), "Y": (234, 184, 66), "y": (176, 124, 32),
    "C": (244, 240, 230), "c": (206, 204, 214),
    "P": (226, 112, 146), "p": (172, 66, 104), "q": (250, 172, 190),      # 분홍 머리
    "F": (255, 224, 212), "f": (244, 134, 140),                           # 피부, 볼 홍조
    "e": (70, 78, 84), "z": (232, 30, 62), "O": (58, 56, 70), "o": (112, 108, 126),  # 짝눈, 뿔
    "A": (204, 40, 48), "a": (140, 22, 34),                               # 모자·외투 (방울마다 바뀜)
    "T": (184, 134, 84), "t": (122, 82, 46), "N": (52, 120, 72), "n": (30, 78, 50),
    "S": (242, 166, 160), "s": (217, 122, 120),
}

BELLS = [   # 이름, 모자·외투 밝은색/어두운색
    ("홍방울", (204, 40, 48), (140, 22, 34)),
    ("솔방울", (46, 142, 88), (24, 88, 58)),
    ("금방울", (232, 170, 52), (170, 108, 28)),
    ("밤방울", (122, 84, 196), (76, 48, 136)),
]


def sprite(text, w, swap=None):
    """글자 지도 → 그림. '.'은 투명."""
    pal = {**PAL, **(swap or {})}
    rows = [r.strip() for r in text.strip().split("\n")]
    im = Image.new("RGBA", (w, len(rows)))
    for y, r in enumerate(rows):
        assert len(r) == w, (len(r), w, r)
        for x, ch in enumerate(r):
            if ch != ".":
                im.putpixel((x, y), pal[ch] + (255,))
    return im


def flip(im):
    return im.transpose(Image.FLIP_LEFT_RIGHT)


# ───────────────────────── 덕돌아 (팩맨 역할) ─────────────────────────
# 머리만 동그랗게. 익선관·금테 안경은 그대로 두고 입만 부채꼴로 벌어진다.
# 어두운 바닥에서 주인공이 바로 보이도록 털·모자를 원래보다 밝게 하고 금테 모자챙을 둘렀다.
DUCK = {"B": (176, 130, 90), "b": (128, 90, 62), "L": (236, 214, 176), "H": (58, 58, 84), "h": (112, 112, 148),
        "G": (246, 208, 110)}


def duck_side(opening):
    """오른쪽을 보는 옆얼굴. opening = 아래턱이 벌어진 각도(도). 위턱은 안경을 지키려고 조금만 올라간다."""
    im, pal = Image.new("RGBA", (CELL, CELL)), {**PAL, **DUCK}
    cx, cy, r = 9.5, 11.5, 8.3
    inside = lambda x, y: (x - cx) ** 2 + (y - cy) ** 2 <= r * r

    def in_mouth(x, y):
        dx, dy = x - 6.5, y - 13.0
        return opening and dx > 0 and -opening * .3 < math.degrees(math.atan2(dy, dx)) < opening

    for y in range(CELL):
        for x in range(CELL):
            if not inside(x, y) or in_mouth(x, y):
                continue
            edge = any(not inside(x + a, y + b) for a, b in DIRS.values())
            lip = any(in_mouth(x + a, y + b) for a, b in DIRS.values())
            c = "K" if edge else "B"
            if not edge and (x > 11 and y > 10 or y > 14 and x > 8):
                c = "L"                                            # 밝은 주둥이·턱
            if not edge and y > 15 and x < 9:
                c = "R"                                            # 곤룡포 깃
            if lip and not edge:
                c = "W" if x > 9 else "M"                          # 이빨, 입 안쪽
            im.putpixel((x, y), pal[c] + (255,))
    if not opening:                                                # 다문 입: 씩 웃는 이빨 한 줄
        d = ImageDraw.Draw(im)
        d.line((9, 13, 16, 13), PAL["W"]); d.line((9, 14, 16, 14), PAL["M"])
    im.alpha_composite(sprite("""
        ...KK.....KK....
        ..KhHK...KHHK...
        ..KHHHKKKHHHHK..
        .KHhhHHHHHHYHHK.
        .KHHHHHHHHHHHHK.
        KYYYYYYYYYYYYYYK""", 16, DUCK), (2, 0))
    im.alpha_composite(sprite("""
        ..GGGGGG
        GGGWWEEG
        ..GWWEEG
        ..GGGGGG""", 8, DUCK), (7, 6))
    im.alpha_composite(sprite("EE\nEE", 2), (17, 9))               # 코
    im.alpha_composite(sprite(".KK\nKbK\n.KK", 3, DUCK), (2, 7))    # 귀
    return im


DUCK_DOWN = """
    ....................
    .....KK......KK.....
    ....KhHK....KHHK....
    ....KHHHKKKKHHHK....
    ...KHhhHHYYHHHHHK...
    ...KHHHHHHHHHHHHK...
    ..KYYYYYYYYYYYYYYK..
    .KbKBBBBBBBBBBBBKbK.
    .KKGGGGGBBBBGGGGGKK.
    ..KGWEBGGGGGGBEWGK..
    ..KGEEBGBEEBGBEEGK..
    ..KGGGGGLEELGGGGGK..
    {mouth}
    ....KBLLLLLLLLBK....
    .....KKRRYYRRKK.....
    .......KKKKKK......."""
DUCK_MOUTH = ["""
    ..KBBBLLLLLLLLBBBK..
    ..KBBWWWWWWWWWWBBK..
    ..KBBLMMMMMMMMLBBK..
    ...KBLLLLLLLLLLBK...""", """
    ..KBBLLLLLLLLLLBBK..
    ..KBMWWWWWWWWWWMBK..
    ..KBMMMMMMMMMMMMBK..
    ...KBMMmmmmmmMMBK...""", """
    ..KBMWWWWWWWWWWMBK..
    ..KBMMMMMMMMMMMMBK..
    ..KBMMMMMMMMMMMMBK..
    ...KMMmmmmmmmmMMK..."""]
DUCK_UP = """
    ....................
    .....KK......KK.....
    ....KHhK....KHHK....
    ....KHHHKKKKHHHK....
    ...KHhHHHHHHHHHHK...
    ...KHHHHHHHHHHHHK...
    ..KYYYYYYYYYYYYYYK..
    .KbKBBBBBBBBBBBBKbK.
    .KKBBBBBBBBBBBBBBKK.
    ..KBBBBBBBBBBBBBBK..
    ..KBBbBBBBBBBBbBBK..
    ..KBBBBBBBBBBBBBBK..
    {cheek}
    ....KbBBBBBBBBbK....
    .....KKRRRRRRKK.....
    .......KKKKKK......."""
DUCK_CHEEK = ["""
    ..KBBBBBBBBBBBBBBK..
    ..KBBBBBBBBBBBBBBK..
    ..KbBBBBBBBBBBBBbK..
    ...KBBBBBBBBBBBBK...""", """
    ..KBBBBBBBBBBBBBBK..
    .KLBBBBBBBBBBBBBBLK.
    .KLbBBBBBBBBBBBBbLK.
    ...KBBBBBBBBBBBBK...""", """
    .KLBBBBBBBBBBBBBBLK.
    KLLBBBBBBBBBBBBBBLLK
    .KLbBBBBBBBBBBBBbLK.
    ...KBBBBBBBBBBBBK..."""]


def duck_frames():
    seq = [0, 1, 2, 1]
    side = [duck_side(a) for a in (0, 24, 44)]
    down = [sprite(DUCK_DOWN.replace("{mouth}", m.strip()), CELL, DUCK) for m in DUCK_MOUTH]
    up = [sprite(DUCK_UP.replace("{cheek}", m.strip()), CELL, DUCK) for m in DUCK_CHEEK]
    out = {"R": [side[i] for i in seq], "L": [flip(side[i]) for i in seq],
           "U": [up[i] for i in seq], "D": [down[i] for i in seq]}
    # 잡혔을 때: 납작해지다가 익선관만 남는다
    hat = down[0].crop((0, 0, CELL, 7))
    dead = []
    for h in (16, 11, 6, 0):
        im = Image.new("RGBA", (CELL, CELL))
        if h:
            im.alpha_composite(down[2].crop((0, 7, CELL, CELL)).resize((CELL, max(1, h - 4)), 0), (0, CELL - h + 4))
        im.alpha_composite(hat, (0, min(13, CELL - h - 3)))
        dead.append(im)
    out["X"] = dead
    return out


# ───────────────────────── 방울이 (고스트 역할) ─────────────────────────
# 첨부 일러에서 딴 것: 분홍 긴 머리+흰 새치, 검은 뿔, 산타 모자, 짝눈(왼쪽 회색·오른쪽 빨강),
# 홍조와 뚱한 입, 목의 방울, 빨간 리본. 옷은 게임용으로 털 달린 산타 외투를 입혔다.
BELL_TOP = """
    .......KKKKKKK......
    .KKK.KKAAAAAAAKK....
    KCCCKAAAAAAAAAAAK...
    KCCcKaAAAAAAAAAAK...
    .KKKKCCCCCCCCCCKKKK.
    KOoKKCCCCCCCCCCKKoOK
    KOKKPPPPPPCPPPPPKKOK
    KoOKPPpPPPCPPpPPKOoK
    .KKPPpFPPFCPFFpPPKK.
    ..KPpKKFPFFFKKFpPK..
    .KPPpFFFFFFFFFFpPPK.
    .KPpFFFFFFFFFFFFpPK.
    .KPpffFFFFFFFFffpPK.
    .KPPpFFFFKKFFFFpPPK.
    KPqPPKKCCYYCCKKPPqPK
    KPqPKAACaYyaCAAKPqPK
    KPPPKAAAaCCaAAAKPPPK
    KPPKCCCCCCCCCCCCKPPK
"""
BELL_HEM = ["""
    KpPKPKqPPKKPPqKPKPpK
    .KK.KK.KK..KK.KK.KK.""", """
    KpKPPKPqKPPKqPKPPKpK
    .K.KK.KK.KK.KK.KK.K."""]


def bell(swap, look, step, scared=False):
    im = sprite(BELL_TOP.rstrip() + BELL_HEM[step], CELL, swap)
    put = lambda x, y, c: im.putpixel((x, y), {**PAL, **swap}[c] + (255,))
    if scared:                                       # 겁먹음: > < 눈, 덜덜 떠는 물결 입
        for y in range(9, 14):
            for x in range(5, 15):
                put(x, y, "F")
        for x, y in ((5, 9), (6, 10), (7, 11), (6, 12), (5, 13)):
            put(x, y, "K"); put(19 - x, y, "K")
        for x in range(8, 12):
            put(x, 13 - x % 2, "K")
        return im
    top = 11 if look == "D" else 10
    dx = DIRS[look][0]
    for x0, c in ((5, "e"), (12, "z")):              # 흰자 3×2 안에서 눈동자 2×2가 보는 쪽으로 움직임
        px = x0 + (0 if dx < 0 else 1)
        for y in (top, top + 1):
            for x in range(x0, x0 + 3):
                pupil = x in (px, px + 1) and not (look == "U" and y > top)
                put(x, y, c if pupil else "W")
    return im


# 겁먹은 색 / 풀리기 직전 깜빡이는 색. 머리·얼굴·옷을 통째로 바꿔 멀리서도 한눈에 구별되게 한다.
SCARED = {"P": (62, 104, 214), "p": (40, 68, 160), "q": (110, 156, 246), "F": (206, 228, 255), "f": (206, 228, 255),
          "A": (34, 48, 120), "a": (24, 34, 88), "C": (150, 184, 240), "c": (120, 150, 210),
          "O": (30, 36, 80), "o": (66, 80, 140)}
BLINK = {**SCARED, "P": (226, 230, 244), "p": (172, 178, 206), "q": (255, 255, 255), "F": (255, 236, 236),
         "A": (204, 40, 48), "a": (140, 22, 34), "C": (255, 255, 255)}


def bell_eyes(look):
    """잡힌 뒤: 산타 모자와 짝눈만 남아 선물상자로 돌아간다."""
    src = bell({}, look, 0)
    im = Image.new("RGBA", (CELL, CELL))
    im.alpha_composite(src.crop((0, 0, 17, 4)), (0, 1))
    ImageDraw.Draw(im).rectangle((4, 5, 15, 7), PAL["C"], PAL["K"])
    for x0 in (4, 11):
        ImageDraw.Draw(im).rectangle((x0, 9, x0 + 4, 13), PAL["K"])
        im.paste(src.crop((x0 + 1, 10, x0 + 4, 13)), (x0 + 1, 10))
        for y in (10, 12):                           # 살색으로 남은 줄은 흰자로
            for x in range(x0 + 1, x0 + 4):
                if im.getpixel((x, y))[:3] in (PAL["F"], PAL["f"]):
                    im.putpixel((x, y), PAL["W"] + (255,))
    return im


def bell_frames():
    rows = []
    for _, a, b in BELLS:
        rows.append({d: [bell({"A": a, "a": b}, d, s) for s in (0, 1)] for d in DIRS})
    scared = [bell(SCARED, "R", s, True) for s in (0, 1)]
    blink = [bell(BLINK, "R", s, True) for s in (0, 1)]
    return rows, scared, blink, {d: bell_eyes(d) for d in DIRS}


BELL_PORTRAIT = """
    ...........KKKKKKKKK............
    .........KKAAAAAAAAAKK..........
    .......KKAAAAAAAAAAAAAK.........
    ......KAAAAAAAAAAAAAAAAK........
    .KKK.KAAAaaAAAAAAAAAAAAAK.......
    KCCCKAAaaKKAAAAAAAAAAAAAAK......
    KCCCCKaKKAAAAAAAAAAAAAAAAK......
    KCCccKKKCCCCCCCCCCCCCCCCCCK.....
    .KccKKKCCCCCCCCCCCCCCCCCCCCKKK..
    ..KKKOoKCCcCCCCcCCCCcCCCCcCKoOK.
    ..KOoOOKKccccccccccccccccKKOOoOK
    .KoOOKKKPPPPPPPPPCPPPPPPPPKKKOOK
    .KOoKKPPPqqPPPPPCCPPPPqqPPPKKoOK
    .KOOKPPPqPPPPpPPCPPPpPPPqPPPKOOK
    .KoOKPPPPPPPpPPPCPPPPpPPPPPPKOoK
    ..KOKPPPPPPpFPPPCPPFPPpPPPPPKOK.
    ...KKPPPpPpFFPPFCPFFFPPpPpPPKK..
    ...KPPPpKKKKFPFFFFPFKKKKPpPPK...
    ..KPPPPpFKKKKFFFFFFKKKKFPpPPPK..
    ..KPPPPpFKeeKFFFFFFKzzKFpPPPPK..
    ..KPqPPpFWeKKFFFFFFKzWzFpPPqPK..
    .KPPqPPpFWeeWFFFFFFWzzWFpPPqPPK.
    .KPqPPPpfffffFFFFFFfffffpPPPqPK.
    .KPqPPPPpffffFFFFFFffffpPPPPqPK.
    .KPPPPPPpFFFFFKKFKFFFFFpPPPPPPK.
    KPPqPPPPPpFFFFFFKFFFFFpPPPPPqPPK
    KPqqPPPPPPKKFFFFFFFFKKPPPPPPqqPK
    KPqPPPPpPPPPKKKKKKKKPPPPpPPPPqPK
    KPPPPPpPKKCCCCKYYKCCCCKKPpPPPPPK
    KpPPPpPKACCCRRKYYYKRRCCCAKPpPPpK
    KPPqPPKAAACRRRrYyYrRRRCAAAKPPqPK
    KPqPPPKAAAARRrKKKKrRRAAAAAKPPqPK
    KPqqPKAAAAAArAACCAArAAAAAAAKPqPK
    KPPPPKAAAAAAAAACCAAAAAAAAAAKPPPK
    KpPPPKAAaAAAAAACCAAAAAAaAAAKPPpK
    KPpPKAAAaAAAAAACCAAAAAAaAAAAKpPK
    KPPPKAAaAAAAYYACCAYYAAAAaAAAKPPK
    KpPPKAAaAAAAAAACCAAAAAAAaAAAKPpK
    KPpKaaaaaaaaaaaCCaaaaaaaaaaaaKPK
    .KKKKKKKKKKKKKKKKKKKKKKKKKKKKKK."""


# ───────────────────────── 아이템 ─────────────────────────
ITEMS = [   # (이름, 글자 지도) 모두 16×16 칸 가운데에 놓는다
    ("엽전", 4, ".YY.\nYyyY\nYyyY\n.YY."),
    ("황금 방울", 12, """
        ....KKKK....
        ...KRRRRK...
        ..KRrKKrRK..
        ..KKKYYKKK..
        ..KYYYYYyK..
        .KYWYYYYYyK.
        .KYWYYYYYyK.
        .KYYYYYYYyK.
        KYYYYYYYYyyK
        KyyyyyyyyyyK
        .KKKKKKKKKK.
        ....KyyK....
        .....KK....."""),
    ("조개", 12, """
        ....KKKK....
        ..KKSSSSKK..
        .KSSsSSsSSK.
        KSSsSSSSsSSK
        KSsSSsSsSSsK
        KSsSSsSsSSsK
        .KSsSSSSsSK.
        ..KKSSSSKK..
        ...KyYYyK...
        ....KKKK...."""),
    ("약과", 12, """
        ....KKKK....
        .KKKTTTTKKK.
        .KTTtTTtTTK.
        .KTtTTTTtTK.
        KTTTTttTTTTK
        KTtTtYYtTtTK
        KTtTtYYtTtTK
        KTTTTttTTTTK
        .KTtTTTTtTK.
        .KTTtTTtTTK.
        .KKKTTTTKKK.
        ....KKKK...."""),
    ("상소문", 14, """
        .KKK......KKK.
        KyYyKKKKKKyYyK
        KyYyCCCCCCyYyK
        KyYyCKKKCCyYyK
        KyYyCCCCCCyYyK
        KyYyCKKCRRyYyK
        KyYyCCCCRRyYyK
        KyYyKKKKKKyYyK
        .KKK......KKK."""),
    ("선물상자", 14, """
        ...KKK..KKK...
        ..KYYYKKYYYK..
        ..KYKYYYYKYK..
        .KKKKKYYKKKKK.
        KRRRRRYYRRRRRK
        KRRRRRYYRRRRRK
        KKKKKKYYKKKKKK
        .KrRRRYYRRRrK.
        .KrRRRYYRRRrK.
        .KYYYYYYYYYYK.
        .KrRRRYYRRRrK.
        .KKKKKKKKKKKK."""),
    ("눈사람떡", 12, """
        ...KKKKKK...
        ..KRRRRRRK..
        ...KCCCCK...
        ..KCKCCKCK..
        ..KCCTTCCK..
        ..KRRRRRRK..
        .KCCCCCRCCK.
        KCCCCKCRCCCK
        KCCCCCCCCCcK
        KCCCCKCCCCcK
        .KCCCCCCCcK.
        ..KKKKKKKK.."""),
    ("옥새", 12, """
        ....KKKK....
        ...KYYYYK...
        ..KYWYYYyK..
        ..KYYyyYyK..
        ...KYYYyK...
        .KKKKKKKKKK.
        KYYYYYYYYYyK
        KyyyyyyyyyyK
        KRRCRCCRCRRK
        KRRRCRRCRRRK
        KKKKKKKKKKKK"""),
    ("비단 신", 14, """
        .KKKK.........
        .KRRRK........
        .KRRRK........
        .KRRRKKK......
        .KRRRRRRKK.KK.
        KRRRYYRRRRKYYK
        KRRRRRRRRRRRYK
        KYYYYYYYYYYYK.
        .KKKKKKKKKKK.."""),
    ("리본 덫", 14, """
        .KKKK....KKKK.
        KAAAAK..KAAAAK
        KAaaAAKKAAaaAK
        KAaKaAAAAaKaAK
        KAaaAAaaAAaaAK
        KAAAAKAAKAAAAK
        .KKKKAKKAKKKK.
        ..KAAAK.KAAAK.
        .KAAKK...KKAAK
        ..KK.......KK."""),
]


def item_images():
    out = {}
    for name, w, text in ITEMS:
        s = sprite(text, w)
        im = Image.new("RGBA", (16, 16))
        im.alpha_composite(s, ((16 - s.width) // 2, (16 - s.height) // 2))
        out[name] = im
    return out


# ───────────────────────── 미로 ─────────────────────────
# 왼쪽 10칸(가운데 줄 포함)만 적는다. # 담, . 엽전, o 황금 방울, _ 빈 길, - 선물상자 문, = 선물상자 안
MAZE = """
    ##########
    #....#....
    #o##.#.##.
    #.##...##.
    #....#....
    ##.#.#.###
    #..#.#...#
    #.##.###.#
    #.....____
    ####.#_##-
    ____.__#==
    ####.#_###
    #....#____
    #.##.#.###
    #.#......_
    #.#.##.##.
    #o..#.....
    #.###.###.
    #.........
    ##########"""
START = (9, 14)         # 덕돌아 출발 칸
FRUIT = (9, 12)         # 간식이 나오는 칸


def maze_grid():
    rows = [r.strip() for r in MAZE.strip().split("\n")]
    assert all(len(r) == 10 for r in rows)
    return [r + r[-2::-1] for r in rows]


def check_maze(g):
    w, h = len(g[0]), len(g)
    road = {(x, y) for y in range(h) for x in range(w) if g[y][x] in "._o"}
    near = lambda c: [n for n in (((c[0] + a) % w, c[1] + b) for a, b in DIRS.values()) if n in road]
    seen, q = {START}, deque([START])
    while q:
        for n in near(q.popleft()):
            if n not in seen:
                seen.add(n); q.append(n)
    assert seen == road, ("닿지 못하는 길", road - seen)
    dead = [c for c in road if len(near(c)) < 2]
    assert not dead, ("막다른 길", dead)
    wide = [(x, y) for x, y in road if {(x + 1, y), (x, y + 1), (x + 1, y + 1)} <= road]
    assert not wide, ("2×2 빈터", wide)
    return {"크기": (w, h), "길": len(road), "엽전": sum(r.count(".") for r in g), "황금 방울": sum(r.count("o") for r in g),
            "갈림길": sum(len(near(c)) > 2 for c in road)}


def noise(x, y, n):
    """늘 같은 결과가 나오는 난수 (그림이 실행할 때마다 바뀌지 않게)."""
    v = (x * 374761393 + y * 668265263) & 0xFFFFFFFF
    return ((v ^ (v >> 13)) * 1274126177 & 0xFFFFFFFF) >> 8 if n == 0 else (((v ^ (v >> 13)) * 1274126177 & 0xFFFFFFFF) >> 8) % n


def map_image(g):
    """눈 내린 겨울밤 궁궐. 담은 위가 기와+눈, 아래가 붉은 벽."""
    w, h = len(g[0]) * TILE, len(g) * TILE
    pad = 3                                          # 길을 양옆으로 3px 넓혀 20px 캐릭터가 담에 덜 겹치게
    open_ = [[False] * w for _ in range(h)]
    for ty, r in enumerate(g):
        for tx, c in enumerate(r):
            if c != "#":
                for y in range(max(0, ty * TILE - pad), min(h, (ty + 1) * TILE + pad)):
                    for x in range(max(0, tx * TILE - pad), min(w, (tx + 1) * TILE + pad)):
                        open_[y][x] = True
    is_open = lambda x, y: 0 <= x < w and 0 <= y < h and open_[y][x]
    im = Image.new("RGBA", (w, h))
    for y in range(h):
        for x in range(w):
            if open_[y][x]:                          # 바닥: 어두운 박석 + 드문 눈
                c = (32, 34, 58) if (x // 8 + y // 8) % 2 else (29, 30, 52)
                if any(not is_open(x, y - k) for k in (1, 2)) and y > 1:
                    c = (18, 18, 34)                 # 담 그림자
                elif noise(x, y, 61) == 0:
                    c = (74, 82, 118)
            else:
                up = next((k for k in range(1, 6) if is_open(x, y - k)), 9)
                down = next((k for k in range(1, 8) if is_open(x, y + k)), 9)
                side = is_open(x - 1, y) or is_open(x + 1, y)
                snow = 2 + (noise(x // 3, y // 16, 3) > 0) + (noise(x // 5, 7, 2))
                if up == 1 or down == 1 or side:
                    c = PAL["K"]
                elif up <= snow:
                    c = (240, 246, 255) if up < snow else (176, 194, 226)
                elif down <= 5:                      # 붉은 벽 + 금색 띠
                    c = (234, 184, 66) if down == 5 else (150, 34, 42) if x % 8 else (104, 22, 32)
                elif down == 6:
                    c = PAL["K"]
                else:                                # 기와
                    c = [(46, 58, 100), (62, 78, 128), (46, 58, 100), (32, 40, 74)][x % 4]
                    if y % 6 == 0:
                        c = (32, 40, 74)
            im.putpixel((x, y), tuple(c) + (255,))
    # 가운데 집: 거대한 선물상자. 문은 금색 리본
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = 7 * TILE + 3, 9 * TILE + 3, 12 * TILE - 4, 12 * TILE - 4
    d.rectangle((x0, y0, x1, y1), PAL["R"], PAL["K"])
    d.rectangle((x0 + 1, y0 + 1, x1 - 1, y0 + 2), (226, 74, 78))
    d.rectangle((x0 + 1, y1 - 3, x1 - 1, y1 - 1), PAL["r"])
    for x in (x0 + 7, x1 - 11):                      # 세로 리본 두 줄
        d.rectangle((x, y0 + 1, x + 4, y1 - 1), PAL["Y"]); d.line((x + 4, y0 + 1, x + 4, y1 - 1), PAL["y"])
    ix0, iy0, ix1, iy1 = 8 * TILE - 3, 10 * TILE - 5, 11 * TILE + 2, 11 * TILE + 2
    d.rectangle((ix0, iy0, ix1, iy1), (44, 20, 40), PAL["K"])
    d.rectangle((9 * TILE - 3, y0, 10 * TILE + 2, iy0), (44, 20, 40))
    for x in range(9 * TILE - 3, 10 * TILE + 3):
        for y in range(y0 + 1, y0 + 4):
            im.putpixel((x, y), (PAL["Y"] if (x + y) % 4 < 2 else PAL["C"]) + (255,))
    return im


# ───────────────────────── 기획 확인용 그림 ─────────────────────────
FONT = {c: b for c, b in zip("0123456789", (
    "111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
    "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"))}


def digits(im, x, y, text, color, k=2):
    d = ImageDraw.Draw(im)
    for ch in text:
        for i, b in enumerate(FONT[ch]):
            if b == "1":
                px, py = x + i % 3 * k, y + i // 3 * k
                d.rectangle((px, py, px + k - 1, py + k - 1), color)
        x += 4 * k


HUD = 40                                             # 위·아래 정보칸 높이 → 화면 304×400


def scene(g, bg, items, eaten, actors, score, lives=2):
    im = Image.new("RGBA", (bg.width, bg.height + HUD * 2), (16, 14, 28, 255))
    im.alpha_composite(bg, (0, HUD))
    for ty, r in enumerate(g):
        for tx, c in enumerate(r):
            if (tx, ty) in eaten or c not in ".o":
                continue
            im.alpha_composite(items["엽전" if c == "." else "황금 방울"], (tx * TILE, ty * TILE + HUD))
    for spr, (x, y) in actors:                       # x, y = 칸 좌표 (소수 가능)
        off = (spr.width - TILE) // 2
        px, py = round(x * TILE) - off, round(y * TILE) - off + HUD
        if -CELL < px < im.width and py > -CELL:
            layer = Image.new("RGBA", im.size); layer.paste(spr, (px, py)); im.alpha_composite(layer)
    digits(im, 12, 15, f"{score:05d}", PAL["Y"])
    for i in range(4):                               # 방울 네 명의 모자색 = 지금 몇 명이 나왔나
        im.alpha_composite(bell({"A": BELLS[i][1], "a": BELLS[i][2]}, "D", 0), (208 + i * 22, 10))
    duck = duck_side(24)
    for i in range(lives):
        im.alpha_composite(duck, (10 + i * 24, bg.height + HUD + 10))
    for i, n in enumerate(("조개", "약과", "상소문")):
        im.alpha_composite(items[n], (bg.width - 28 - i * 22, bg.height + HUD + 12))
    return im


def grow(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def sheet_image(duck, rows, scared, blink, eyes, items, portrait):
    im = Image.new("RGBA", (232, 236), (30, 30, 50, 255))
    king = Image.open(OUT / "duckdol-portrait.png").convert("RGBA")
    im.alpha_composite(king, (8, 6)); im.alpha_composite(portrait, (46, 6))
    for i, d in enumerate("RLUD"):
        for f in range(3):
            im.alpha_composite(duck[d][f], (90 + f * 22 + (i % 2) * 70, 4 + (i // 2) * 22))
    y = 54
    for f in range(4):
        im.alpha_composite(duck["X"][f], (8 + f * 24, y))
    for i, r in enumerate(rows):
        for j, d in enumerate("RLUD"):
            for s in (0, 1):
                im.alpha_composite(r[d][s], (8 + (j * 2 + s) * 27, y + 26 + i * 25))
    y += 26 + 100
    for i, s in enumerate(scared + blink + [eyes[d] for d in "RLUD"]):
        im.alpha_composite(s, (8 + i * 27, y))
    for i, n in enumerate(items):
        im.alpha_composite(items[n], (8 + i * 22, y + 30))
    return im


def mockup_gif(g, bg, duck, rows, scared, items):
    """덕돌아가 황금 방울을 먹자 쫓아오던 방울들이 겁먹고 돌아서는 장면."""
    def walk(cells, t):
        t = max(0, min(t, len(cells) - 1.001)); i = int(t); f = t - i
        (ax, ay), (bx, by) = cells[i], cells[i + 1]
        d = next(k for k, v in DIRS.items() if v == (bx - ax, by - ay))
        return (ax + (bx - ax) * f, ay + (by - ay) * f), d
    path = [(9, 14), (8, 14), (7, 14), (6, 14), (5, 14), (4, 14), (3, 14), (3, 15), (3, 16), (2, 16), (1, 16),
            (1, 17), (1, 18), (2, 18), (3, 18), (4, 18), (5, 18), (6, 18)]
    red = [(6, 10), (6, 11), (6, 12), (6, 13)] + path[3:10]
    green = [(4, 10), (4, 11), (4, 12), (3, 12), (2, 12), (1, 12), (1, 13), (1, 14)]
    frames, turn = [], 10
    for n in range(17 * 6):
        t = n / 6
        (dx, dy), dd = walk(path, t)
        eaten = set(path[:int(t + .6) + 1])
        fear = t >= turn
        def chaser(cells, k):
            if not fear:
                pos, d = walk(cells, t * k); return rows_by[d][n // 4 % 2], pos
            back = cells[:int(turn * k) + 2][::-1]
            pos, d = walk(back, .4 + (t - turn) * .5); return scared[n // 4 % 2], pos
        acts = []
        for i, cells, k in ((0, red, .8), (1, green, .58)):
            rows_by = rows[i]; acts.append(chaser(cells, k))
        for i, x in ((2, 8.3), (3, 9.7)):
            acts.append((scared[n // 4 % 2] if fear else rows[i]["D"][n // 4 % 2], (x, 10 + (n // 5 % 2) / 16)))
        acts.append((duck[dd][n // 2 % 4], (dx, dy)))
        coins = sum(g[y][x] == "." for x, y in eaten)
        frames.append(grow(scene(g, bg, items, eaten, acts, coins * 10 + 50 * fear), 1).convert("RGB"))
    pal = frames[-1].quantize(128)
    fr = [grow(f.quantize(palette=pal, dither=0), 2) for f in frames]
    fr[0].save(DOCS / "duckman-mockup.gif", save_all=True, append_images=fr[1:], duration=50, loop=0, optimize=True)


def grid_sheet(rows, size):
    im = Image.new("RGBA", (max(map(len, rows)) * size, len(rows) * size))
    for y, r in enumerate(rows):
        for x, s in enumerate(r):
            im.paste(s, (x * size, y * size))
    return im


def thumb_image(bg, duck, bells, items):
    im = Image.new("RGBA", (32, 40))
    im.paste(bg.crop((TILE, 11 * TILE, TILE + 32, 11 * TILE + 40)).resize((32, 40)), (0, 0))
    ImageDraw.Draw(im).rectangle((0, 6, 31, 33), (29, 30, 52))
    for y in (0, 34):
        im.paste(bg.crop((6 * TILE + 8, 13 * TILE + 3, 6 * TILE + 40, 13 * TILE + 9)), (0, y))
    im.alpha_composite(bells[0]["R"][0], (-4 + 4, 8))
    im.alpha_composite(duck["R"][2], (12, 15))
    return im


def write_map_js(g):
    rows = ",\n    ".join(json.dumps(r) for r in g)
    (ROOT / "assets/js/duckman-map.js").write_text(f"""/*
 * 덕맨 길 정보. tools/pixel/duckman.py가 맵 그림과 함께 만드는 파일이라 직접 고치지 않는다.
 * # 담, . 엽전, o 황금 방울, _ 빈 길, - 선물상자 문, = 선물상자 안
 */
window.DUCKMAN_MAP = {{
  rows: [
    {rows}
  ],
  start: {json.dumps(START)},
  snack: {json.dumps(FRUIT)}
}};
""", encoding="utf-8")


def main():
    g = maze_grid()
    print("미로 검사 통과:", check_maze(g))
    duck, (rows, scared, blink, eyes), items = duck_frames(), bell_frames(), item_images()
    portrait, bg = sprite(BELL_PORTRAIT, 32), map_image(g)
    grid_sheet([duck[k] for k in "RLUDX"], CELL).save(OUT / "duckman-duckdol.png")
    grid_sheet([[r[d][s] for d in "RLUD" for s in (0, 1)] for r in rows]
               + [scared + blink + [eyes[d] for d in "RLUD"]], CELL).save(OUT / "duckman-bells.png")
    grid_sheet([list(items.values())], 16).save(OUT / "duckman-items.png")
    bg.save(OUT / "duckman-map.png")
    thumb_image(bg, duck, rows, items).save(OUT / "duckman-thumb.png")
    write_map_js(g)
    portrait.save(OUT / "bell-portrait.png")
    grow(sheet_image(duck, rows, scared, blink, eyes, items, portrait), 4).save(DOCS / "duckman-sheet.png")
    eaten = {(x, 14) for x in range(6, 10)}
    acts = [(rows[0]["L"][0], (9.2, 14)), (rows[1]["D"][1], (4, 12.4)), (rows[2]["R"][0], (12, 4)),
            (rows[3]["U"][0], (9, 10)), (items["선물상자"], FRUIT), (duck["L"][2], (5.6, 14))]
    grow(scene(g, bg, items, eaten, acts, 1240), 3).save(DOCS / "duckman-mockup.png")
    mockup_gif(g, bg, duck, rows, scared, items)


if __name__ == "__main__":
    main()
