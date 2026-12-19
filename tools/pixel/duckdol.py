"""
덕돌아 도트 캐릭터 원본. 그림을 픽셀 문자 지도로 적어 두고, 이 스크립트가 PNG로 굽는다.
왼쪽 절반만 그리고 좌우를 뒤집어 붙이므로 얼굴이 항상 대칭이다 (한 줄에 글자 16개 / 12개).

  python3 tools/pixel/duckdol.py
  → assets/img/pixel/duckdol-portrait.png  32×40  상반신 (프로필·게시판 아이콘용)
  → assets/img/pixel/duckdol-sprite.png    96×30  게임용 전신 4프레임(각 24×30):
                                            0 서 있기, 1 숨쉬기(1px 내려감), 2 왼발, 3 오른발

색은 PAL에서 한 글자 = 한 색. 화면에 키울 때는 CSS image-rendering: pixelated 로 흐려지지 않게 한다.
"""
from pathlib import Path
from PIL import Image

PAL = {
 '.': None,
 'K': (27,20,32), 'H': (38,38,48), 'h': (74,74,92),
 'B': (138,106,79), 'b': (98,72,52), 'L': (214,193,160), 'l': (184,160,126),
 'G': (196,170,112), 'W': (236,242,248), 'E': (40,26,18), 'N': (60,38,32),
 'T': (255,255,255), 'M': (110,40,40),
 'R': (196,38,44), 'r': (140,24,30), 'Y': (234,184,66), 'y': (176,124,32),
 'C': (244,240,230), 'S': (20,20,24), 'P': (120,90,66),
}

PORTRAIT = """
.........KKKK...
........KHhHHK..
........KHHHHKKK
.......KHHHHHHHH
......KHHHhhhHHH
......KHHHHHHHHH
......KHHHHHHHYH
......KKKKKKKKKK
.....KHHHHHHHHHH
.....KHhhHHHHHHH
.....KHHHHHHHHHH
....KKKKKKKKKKKK
..KKKBBBBBBBBBBB
.KbbKBBBBBBBBBBB
.KbKBGGGGGGBBBBB
..KBBGWBBBBGGGGG
..KBBGBBWEBGBBBB
..KBBGBBEEBGBBBB
..KBBGGGGGGBBBBB
..KBBBBBBBLLLLNN
..KBBBBBBLLLLLNN
..KBBBBBMLLlLLLL
..KBBBBBMTTTTTTT
..KBBBBBLMTTTTTT
...KBBBBLLMMMMMM
...KBBBBLLLLLLLL
....KKBBBLLLLLLL
...KRRKKKBBBBBBB
..KRRRRRKCCBBBBB
.KRRRRRRRKCCCCBB
.KRYYRRRRRKCCCCC
KRYyYYRRRRRKCCCC
KRYYYyRRRRRRKKCC
KRRYYRRRRRRRRRKK
KRRRRRRRRRRRRYYY
KRRRRRRRRRRYYyYY
KRRRRRRRRRYYyYyy
KRRRRRRRRRYyYYYY
KrRRRRRRRRRYYyYY
KrrrrrrrrrrrYYYY
.KKKKKKKKKKKKKKK
"""

BODY = """
.....KKK....
....KHhHK...
....KHHHKKKK
...KHHHhhHHH
...KHHHHHHYH
...KKKKKKKKK
..KHHHHHHHHH
..KHhHHHHHHH
.KKKKKKKKKKK
KbKBBBBBBBBB
KbKGGGGGBBBB
.KBGWBBGGGGG
.KBGBEEGBBBB
.KBGGGGGBBLN
.KBBBBBMLLLL
.KBBBBBMTTTT
..KBBBBLMMMM
...KKBBLLLLL
...KRRKKCBBB
..KRRRRRKCCC
.KRYYRRRRKCC
.KRYyRRRRRKK
.KBRRRRRRRRR
.KBRRRRRRYYY
..KRRRRRRYyY
..Krrrrrrrrr
...KKKKKKKKK
"""

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "img" / "pixel"


def mirror(text, half):
    rows = text.strip("\n").split("\n")
    for r in rows:
        assert len(r) == half, (len(r), r)
    return [r + r[::-1] for r in rows]


def to_image(rows):
    im = Image.new("RGBA", (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if PAL[c]:
                im.putpixel((x, y), PAL[c] + (255,))
    return im


def body_frame(base, shift, lift):
    """shift: 몸을 내릴 픽셀(숨쉬기), lift: 'L'/'R'이면 그 발을 한 칸 들어 올림(걷기)."""
    w, h = len(base[0]), 30
    rows = [list("." * w) for _ in range(h)]
    for y, r in enumerate(base):
        for x, c in enumerate(r):
            if c != ".":
                rows[y + shift][x] = c
    foot = len(base) + shift
    for side, x0 in (("L", 4), ("R", 15)):
        y = foot - (1 if lift == side else 0)
        rows[y][x0:x0 + 5] = list("KSSSK")
        rows[y + 1][x0:x0 + 5] = list("KKKKK")
    return ["".join(r) for r in rows]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    to_image(mirror(PORTRAIT, 16)).save(OUT / "duckdol-portrait.png")
    base = mirror(BODY, 12)
    frames = [body_frame(base, 0, None), body_frame(base, 1, None),
              body_frame(base, 0, "L"), body_frame(base, 0, "R")]
    sheet = Image.new("RGBA", (24 * len(frames), 30), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(to_image(f), (i * 24, 0))
    sheet.save(OUT / "duckdol-sprite.png")
    print("saved", OUT)


if __name__ == "__main__":
    main()
