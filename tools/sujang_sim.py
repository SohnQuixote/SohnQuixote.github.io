#!/usr/bin/env python3
"""「수장하라!」(가칭) 기획용 모의실험: 발사 수 규칙에 따라 한 판이 몇 라운드인지, 역전이 되는지 잰다.

실행: python3 tools/sujang_sim.py [판 수=400]      (numpy 필요, 배포되지 않음)

규칙: 두 사람이 같은 라운드에 동시에 쏜다. 명중/빗나감은 칸마다 알려 주고, 격침되면 그 배의 자리가 드러난다.
봇:   density = 남은 배가 놓일 수 있는 자리를 세어 가장 유력한 칸을 쏜다 (잘하는 사람 쪽)
      hunt    = 아무 데나 쏘다가 맞으면 그 옆을 쏜다 (보통 사람 쪽)
어명(특수 기술)은 들어 있지 않다.
"""
import sys
import numpy as np

FLEETS = {10: [5, 4, 3, 3, 2], 8: [4, 3, 3, 2]}


def placements(n, size):
    out = []
    for r in range(n):
        for c in range(n - size + 1):
            a = np.zeros((n, n), bool); a[r, c:c + size] = True
            out += [a.ravel(), a.T.ravel()]
    return np.array(out)


PL = {n: {s: placements(n, s) for s in set(f)} for n, f in FLEETS.items()}


class Side:
    """한쪽 바다. 배의 자리와, 상대가 여기에 쏜 결과를 갖는다."""
    def __init__(self, n, rng):
        self.n, self.rng, self.ships = n, rng, []
        used = np.zeros(n * n, bool)
        for s in FLEETS[n]:
            opts = PL[n][s][~(PL[n][s] & used).any(1)]
            m = opts[rng.integers(len(opts))]
            used |= m; self.ships.append(m)
        self.shot = np.zeros(n * n, bool)
        self.sunk = [False] * len(self.ships)

    def alive(self): return self.sunk.count(False)

    def known(self):
        """쏜 쪽이 아는 것: 아직 격침되지 않은 명중 칸, 배가 없는 칸(빗나감·격침된 배)."""
        open_hit = np.zeros(self.n ** 2, bool); dead = np.zeros(self.n ** 2, bool)
        for m, s in zip(self.ships, self.sunk):
            if s: dead |= m
            else: open_hit |= m & self.shot
        return open_hit, (self.shot & ~open_hit) | dead

    def fire(self, cells):
        self.shot[cells] = True
        self.sunk = [bool((m & ~self.shot).sum() == 0) for m in self.ships]


def aim(t, k, bot):
    """상대 바다 t에 쏠 k칸. 한 라운드의 발사는 결과를 보기 전에 한꺼번에 고른다."""
    hit, dead = t.known(); free = ~t.shot; picks = []
    k = min(k, int(free.sum()))
    if bot == "hunt":
        near = np.zeros(t.n ** 2, bool)
        for i in np.flatnonzero(hit):
            r, c = divmod(i, t.n)
            for a, b in ((r+1, c), (r-1, c), (r, c+1), (r, c-1)):
                if 0 <= a < t.n and 0 <= b < t.n: near[a * t.n + b] = True
        w = t.rng.random(t.n ** 2) + near * 10
        w[~free] = -1
        return np.argsort(-w)[:k]
    ms, ws = [], []
    for size in [s for s, x in zip(FLEETS[t.n], t.sunk) if not x]:
        m = PL[t.n][size]; m = m[~(m & dead).any(1)]
        ms.append(m); ws.append(30.0 ** (m & hit).sum(1))
    ms, ws = np.concatenate(ms), np.concatenate(ws)
    for _ in range(k):
        d = ws @ ms + t.rng.random(t.n ** 2) * 1e-3
        d[~free] = -1; d[picks] = -1
        p = int(d.argmax()); picks.append(p)
        ws = np.where(ms[:, p], ws * .5, ws)     # 같은 배를 노리는 칸에만 몰아 쏘지 않게
    return picks


SHOTS = {                                        # (살아 있는 배, 처음 배 수) → 이번 라운드 발사 수
    "고전: 1발": lambda a, n: 1,
    "3발 고정": lambda a, n: 3,
    "4발 고정": lambda a, n: 4,
    "살보: 남은 배 수": lambda a, n: a,
    "살보 + 최소 3발": lambda a, n: max(3, a),
}


def play(n, rule, bots, rng):
    s = [Side(n, rng), Side(n, rng)]; rounds = 0; first = None
    while s[0].alive() and s[1].alive():
        rounds += 1
        k = [rule(x.alive(), len(x.ships)) for x in s]
        cells = [aim(s[1 - i], k[i], bots[i]) for i in (0, 1)]   # 둘 다 고른 뒤에 쏜다
        for i in (0, 1): s[1 - i].fire(cells[i])
        if first is None:
            lost = [len(x.ships) - x.alive() for x in s]
            if lost[0] != lost[1]: first = int(lost[1] > lost[0])  # 먼저 배를 더 잃은 쪽
    a = [x.alive() for x in s]
    win = None if a[0] == a[1] else int(a[1] > a[0])
    return rounds, win, first


def main():
    games = int(sys.argv[1]) if len(sys.argv) > 1 else 400
    print(f"{games}판씩 | 라운드 = 두 사람이 한 번씩 명령을 낸 횟수")
    print("판 | 발사 규칙 | 봇 | 라운드 평균 (10~90%) | 무승부 | 먼저 배를 잃은 쪽의 승률")
    for n in (10, 8):
        for name, rule in SHOTS.items():
            for bot in ("density", "hunt"):
                rng = np.random.default_rng(7)
                r = [play(n, rule, (bot, bot), rng) for _ in range(games)]
                R = np.array([x[0] for x in r])
                dec = [x for x in r if x[1] is not None and x[2] is not None]
                print(f"{n}x{n} | {name} | {bot} | {R.mean():.1f} ({np.percentile(R,10):.0f}~{np.percentile(R,90):.0f})"
                      f" | {np.mean([x[1] is None for x in r]):.1%} | {np.mean([x[1] == x[2] for x in dec]):.0%}")
    print("\n실력 차이: density가 hunt를 이기는 비율 (무승부 제외)")
    for n in (10, 8):
        for name, rule in SHOTS.items():
            rng = np.random.default_rng(11)
            r = [play(n, rule, ("density", "hunt"), rng)[1] for _ in range(games)]
            r = [x for x in r if x is not None]
            print(f"{n}x{n} | {name} | {np.mean([x == 0 for x in r]):.0%}")


if __name__ == "__main__":
    main()
