#!/usr/bin/env python3
"""「덕돌해전」 기획용 모의실험: 발사 수 규칙과 어명의 값에 따라 한 판의 길이·역전·균형을 잰다.

실행: python3 tools/haejeon_sim.py [판 수=400]         발사 수 규칙 비교 (어명 없음)
      python3 tools/haejeon_sim.py orders [판 수=1600]  어명 하나만 가진 쪽이 맨손인 쪽을 이기는 비율, 모두 가진 판의 길이
(numpy 필요, 배포되지 않음)

규칙: 두 사람이 같은 라운드에 동시에 쏜다. 명중/빗나감은 칸마다 알려 주고, 격침되면 그 배의 자리가 드러난다.
봇:   density = 남은 배가 놓일 수 있는 자리를 세어 가장 유력한 칸을 쏜다 (잘하는 사람 쪽)
      hunt    = 아무 데나 쏘다가 맞으면 그 옆을 쏜다 (보통 사람 쪽)

어명(배마다 하나, 한 판에 한 번, 배가 살아 있을 때): 쓰는 라운드에는 4발 중 1발을 내놓는다(미끼는 공짜).
  bolt  덕돌대전함 견적필살  십자 5칸 포격
  scout 연꽃항모   정찰 비행  3×3칸을 그대로 들여다본다 (나만)
  guard 거북순양함 덕돌무적  이번 라운드에 날아온 포탄을 모두 쳐낸다. 상대는 맞았는지도 모른다
  torp  잠수함     어뢰      한 줄로 나아가 처음 만난 안 맞은 배 칸을 맞힘
  bait  구축함     국수 미끼  빈 칸 두 곳에 띄움. 맞으면 명중으로 보이고 다음 라운드에 들통난다
봇이 어명을 쓰는 때는 단순하다(use_order). 사람이 더 잘 쓰면 효과는 이보다 크다.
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
        z = lambda: np.zeros(n * n, bool)
        self.spot, self.empty = z(), z()          # 정찰로 배를 본 칸, 어뢰·정찰로 빈 것을 안 칸
        self.baits = {}                           # 미끼 칸 → 맞은 뒤 지난 라운드

    def alive(self): return self.sunk.count(False)

    def known(self):
        """쏜 쪽이 아는 것: 아직 격침되지 않은 명중 칸, 배가 없는 칸(빗나감·격침된 배)."""
        open_hit = np.zeros(self.n ** 2, bool); dead = np.zeros(self.n ** 2, bool)
        for m, s in zip(self.ships, self.sunk):
            if s: dead |= m
            else: open_hit |= m & self.shot
        open_hit |= self.spot & ~self.shot
        for p, age in self.baits.items():         # 아직 들통나지 않은 미끼는 명중으로 보인다
            if self.shot[p] and age < 1: open_hit[p] = True
        return open_hit, (self.shot & ~open_hit) | dead | (self.empty & ~open_hit)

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
    if not ms or not sum(map(len, ms)): return list(t.rng.permutation(np.flatnonzero(free))[:k])
    ms, ws = np.concatenate(ms), np.concatenate(ws)
    for _ in range(k):
        d = ws @ ms + t.rng.random(t.n ** 2) * 1e-3
        d[~free] = -1; d[picks] = -1
        p = int(d.argmax()); picks.append(p)
        ws = np.where(ms[:, p], ws * .5, ws)     # 같은 배를 노리는 칸에만 몰아 쏘지 않게
    return picks


SKILLS = ("bolt", "scout", "guard", "torp", "bait")          # 배 순서(5, 4, 3, 3, 2)와 같다
COST = dict(bolt=1, scout=1, guard=1, torp=1, bait=0)    # 그 라운드의 4발에서 내놓는 포탄 수


def heat(t):
    hit, dead = t.known(); d = np.zeros(t.n ** 2)
    for size in [s for s, x in zip(FLEETS[t.n], t.sunk) if not x]:
        m = PL[t.n][size]; d += m[~(m & dead).any(1)].sum(0)
    d[t.shot] = 0
    return d / max(d.max(), 1), hit.any()


def areas(n):
    sq, cr = [], []
    for r in range(1, n - 1):
        for c in range(1, n - 1):
            a = np.zeros((n, n), bool); b = a.copy()
            a[r-1:r+2, c-1:c+2] = True; b[r, c-1:c+2] = True; b[r-1:r+2, c] = True
            sq.append(a.ravel()); cr.append(b.ravel())
    return np.array(sq), np.array(cr)


SQ, CR = areas(10)


def use_order(me, foe, have, rounds):
    """이번 라운드에 쓸 어명 (이름, 대상) 또는 None. 격침된 배의 어명은 없다."""
    ok = lambda k: k in have and not me.sunk[SKILLS.index(k)]
    if ok("guard"):
        for m, s in zip(me.ships, me.sunk):
            if not s and (m & (me.shot | me.spot)).any(): return "guard", None
    d, chasing = heat(foe)
    if chasing: return None
    if ok("bait"):
        free = ~(np.any(me.ships, 0) | me.shot)
        return "bait", [int(x) for x in me.rng.choice(np.flatnonzero(free), 2, replace=False)]
    if ok("torp"):
        lines = [np.arange(100).reshape(10, 10)[i] for i in range(10)] + [np.arange(100).reshape(10, 10)[:, i] for i in range(10)]
        return "torp", max(lines, key=lambda l: d[l].sum() + me.rng.random() * .1)
    if ok("scout"): return "scout", SQ[int((SQ @ d).argmax())]
    if ok("bolt"): return "bolt", CR[int((CR @ d).argmax())]
    return None


def duel(haves, rng, cost):
    """어명이 있는 판 (10×10, 4발). 처리 순서: 수비(무적·미끼) → 포격 → 정찰 → 격침 판정."""
    s = [Side(10, rng), Side(10, rng)]; rounds = 0; have = [set(h) for h in haves]
    while s[0].alive() and s[1].alive():
        rounds += 1; plan = []
        for i in (0, 1):
            o = use_order(s[i], s[1 - i], have[i], rounds)
            k = 4 - (cost[o[0]] if o else 0)
            if o: have[i].discard(o[0])
            plan.append((o, list(aim(s[1 - i], k, "density")) if k else []))
        for i in (0, 1):
            for p in s[i].baits: s[i].baits[p] += bool(s[i].shot[p])
            if plan[i][0] and plan[i][0][0] == "bait": s[i].baits = dict.fromkeys(plan[i][0][1], 0)
        for i in (0, 1):
            t = s[1 - i]; o, cells = plan[i]; real = np.any(t.ships, 0)
            solid = real.copy()
            solid[list(t.baits)] = True
            if plan[1 - i][0] and plan[1 - i][0][0] == "guard": cells = []; o = o if o and o[0] == "scout" else None
            if o and o[0] == "bolt": cells = cells + list(np.flatnonzero(o[1]))
            if o and o[0] == "torp":
                for p in o[1]:
                    if t.shot[p]: continue
                    if solid[p]: cells = cells + [p]; break
                    t.empty[p] = True
            cells = np.unique(np.array(cells, int))
            t.fire(cells)
            if o and o[0] == "scout":
                t.spot |= o[1] & solid; t.empty |= o[1] & ~solid
    a = [x.alive() for x in s]
    return rounds, None if a[0] == a[1] else int(a[1] > a[0])


KO = dict(bolt="견적필살", scout="정찰 비행", guard="덕돌무적", torp="어뢰", bait="국수 미끼")


def job(a):
    haves, seed, games, c = a
    rng = np.random.default_rng(seed)
    return [duel(haves, rng, {**COST, **c}) for _ in range(games)]


def orders(games):
    """작은 묶음으로 나눠 CPU마다 돌린다."""
    from multiprocessing import Pool
    cases = [(f"{KO[k]} (값 {c}발)", ({k}, ()), {k: c}) for k in SKILLS for c in (COST[k], COST[k] + 1)]
    cases += [("다섯 어명 모두 대 맨손", (SKILLS, ()), {}), ("어명 없는 판", ((), ()), {}), ("양쪽 모두 다섯 어명", (SKILLS, SKILLS), {})]
    parts = 8
    with Pool() as pool:
        out = pool.map(job, [(h, (i, j), games // parts, c) for i, (_, h, c) in enumerate(cases) for j in range(parts)], 1)
    print(f"{games}판씩 | 왼쪽 승률 (무승부 제외, 오차 약 ±{100/games**.5:.1f}%p) | 평균 라운드 (10~90%) | 무승부")
    for i, (name, h, c) in enumerate(cases):
        r = sum(out[i * parts:(i + 1) * parts], []); R = [x[0] for x in r]
        print(f"{name}: {np.mean([x[1] == 0 for x in r if x[1] is not None]):.1%} | {np.mean(R):.1f} "
              f"({np.percentile(R,10):.0f}~{np.percentile(R,90):.0f}) | {np.mean([x[1] is None for x in r]):.1%}")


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
    if sys.argv[1:2] == ["orders"]: return orders(int(sys.argv[2]) if len(sys.argv) > 2 else 1600)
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
