"""
「줄을 서시오」 도트용 도구. tools/pixel/line.py가 가져다 쓴다. (numpy, Pillow 필요)

- 부드러운 곡선으로 모양(mask)을 만들고, 모양마다 외곽선을 둘러 겹쳐 그린다 → 첨부 일러와 같은 "굵은 외곽선 + 납작한 색" 느낌
- 첨부 일러(JPG)를 게임 해상도로 줄이고 배경을 지운다
"""
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

SS = 4                                 # 모양을 4배로 그린 뒤 줄여서 곡선을 매끈하게 한다


def spline(pts, n=10):
    """점들을 지나는 닫힌 곡선(Catmull-Rom). 같은 점을 두 번 적으면 그 자리가 뾰족해진다."""
    p, out = np.array(pts, float), []
    for i in range(len(p)):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(q) for q in out]


def grow(m, r=1):
    """모양을 r칸 부풀린다."""
    for _ in range(r):
        g = m.copy()
        g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
        m = g
    return m


class Canvas:
    """top을 주면 좌표의 y=0이 그림 위에서 top칸 아래가 된다(머리 위 여백)."""

    def __init__(self, w, h, ink, top=0):
        self.w, self.h, self.ink, self.top = w, h, ink, top
        self.a = np.zeros((h, w, 4), np.uint8)

    def _mask(self, draw):
        im = Image.new("L", (self.w * SS, self.h * SS))
        draw(ImageDraw.Draw(im))
        b = np.asarray(im).reshape(self.h, SS, self.w, SS).mean((1, 3))
        return b >= 128

    def blob(self, pts):
        return self._mask(lambda d: d.polygon([(x * SS, (y + self.top) * SS) for x, y in spline(pts)], fill=255))

    def poly(self, pts):
        return self._mask(lambda d: d.polygon([(x * SS, (y + self.top) * SS) for x, y in pts], fill=255))

    def oval(self, x0, y0, x1, y1):
        return self._mask(lambda d: d.ellipse([v * SS for v in (x0, y0 + self.top, x1, y1 + self.top)], fill=255))

    def stroke(self, pts, w, curve=True):
        """열린 선. 끝이 둥글다."""
        if curve and len(pts) > 2:
            p = [pts[0], *pts, pts[-1]]
            q = []
            for i in range(1, len(p) - 2):
                a, b, c, e = (np.array(v, float) for v in p[i - 1:i + 3])
                q += [tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3))
                      for t in np.linspace(0, 1, 12)]
            pts = q

        def go(d):
            r = w * SS / 2
            s = [(x * SS, (y + self.top) * SS) for x, y in pts]
            d.line(s, fill=255, width=int(w * SS))
            for x, y in s:
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)
        return self._mask(go)

    def fill(self, m, col):
        self.a[m] = (*col, 255)

    def part(self, m, col, shades=(), edge=2):
        """외곽선(edge칸)을 두른 조각. shades = [(모양, 색)]는 조각 안쪽에만 칠한다."""
        if edge:
            self.fill(grow(m, edge), self.ink)
        self.fill(m, col)
        for s, c in shades:
            self.fill(m & s, c)

    def image(self):
        return Image.fromarray(self.a, "RGBA")


def outside(rgb, seeds=(), white=236):
    """가장자리(와 seeds)에서 이어진 흰 바탕을 찾는다."""
    h, w, _ = rgb.shape
    ok, seen = rgb.min(2) >= white, np.zeros((h, w), bool)
    q = deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)] + list(seeds))
    while q:
        x, y = q.popleft()
        if 0 <= x < w and 0 <= y < h and ok[y, x] and not seen[y, x]:
            seen[y, x] = True
            q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return seen


def shrink(path, k, colors, ink, seeds=(), dark=.42):
    """
    일러를 1/k로 줄인다. 칸마다 가장 많은 색을 고르되, 어두운 선이 dark 비율을 넘으면 선을 살린다.
    (첨부 일러는 도트 칸 크기가 들쭉날쭉해서 딱 맞는 배수가 없다)
    """
    im = Image.open(path).convert("RGB")
    im = im.crop((0, 0, im.width // k * k, im.height // k * k))
    rgb = np.asarray(im)
    out = outside(rgb, seeds)
    q = im.quantize(colors, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE)
    idx = np.asarray(q)
    h, w = im.height // k, im.width // k
    a = np.zeros((h, w, 4), np.uint8)
    lum = rgb.sum(2)
    for y in range(h):
        for x in range(w):
            s = np.s_[y * k:y * k + k, x * k:x * k + k]
            if out[s].mean() > .5:
                continue
            keep = ~out[s]
            if (lum[s] < 170).mean() > dark:
                a[y, x] = (*ink, 255)
            else:
                same = keep & (idx[s] == np.bincount(idx[s][keep]).argmax())
                a[y, x] = (*np.median(rgb[s][same], 0).astype(np.uint8), 255)
    for _ in range(2):                                     # 외곽선 바깥에 남은 밝은 티끌을 지운다
        bare = grow(a[..., 3] == 0) & (a[..., :3].astype(int).sum(2) > 330)
        a[bare] = 0
    on = a[..., 3] > 0                                     # 색을 colors개로 묶는다(k-평균). 외곽선은 ink 그대로
    px = a[on][:, :3].astype(float)
    c = np.unique(px, axis=0)
    c = c[np.linspace(0, len(c) - 1, colors).astype(int)]
    for _ in range(25):
        near = ((px[:, None] - c) ** 2).sum(2).argmin(1)
        c = np.array([px[near == i].mean(0) if (near == i).any() else c[i] for i in range(colors)])
    line = (px == ink).all(1)
    px = np.where(line[:, None], px, c[near].round())
    a[on, :3] = px.astype(np.uint8)
    ys, xs = np.nonzero(a[..., 3])
    return Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], "RGBA")
