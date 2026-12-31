"""
「뚝벤스보른」 숫자를 정하는 모의실험. 규칙 설명: docs/GAME-LINE.md

  python3 tools/line_sim.py

봇: see = 처음 보는 얼굴을 알아보고 누르는 시간, know = 다음이 무엇인지 알 때 누르는 시간, miss = 잘못 누를 확률,
secret = 어명이 다음 고양이들의 순서임을 아는가.
사람의 속도는 짐작한 값이다. 설정끼리 견주는 용도로만 본다.
"""
import random
import statistics as st

LIMIT = 60                       # 제한 시간(초)
STUN = 0.4                       # 틀리면 버튼이 멈추는 시간
DECREE = [3, 4, 5, 6]            # 마디 끝 어명의 길이 = 다음 마디에서 미리 알 수 있는 고양이 수 (마지막은 무작위)
RAID = [0, 2, 2, 3]              # 마디마다 새치기하는 승호인 수
HP = [0, 1, 2, 3]                # 그 승호인을 눌러야 하는 횟수
BPM, LEVEL = [120, 130, 140, 150], [0, 20, 50, 85]     # 신명 단계마다 빠르기와 시작 값
WINDOW, BONUS, STREAK = 0.075, 0.1, 0.25   # 박자로 쳐 주는 폭, 빼 주는 시간, 연달아 맞추면 빼 주는 시간
GOOD, PLAIN = 7, 1               # 신명: 박자에 맞음 / 그냥 맞음
MOVE, TAP = 0.12, 0.17           # 손가락을 버튼에서 캐릭터로 옮기는 시간, 연타 간격


def mix(rng, n):
    """고양이 n마리: 세 종류가 고르게, 같은 고양이가 셋 이상 이어지지 않게, 되풀이 없이 섞는다."""
    kinds = rng.sample(range(3), 3)
    a = [kinds[i % 3] for i in range(n)]
    while True:
        rng.shuffle(a)
        if not any(a[i] == a[i - 1] == a[i - 2] for i in range(2, n)) and any(a[i] != a[i - 3] for i in range(3, n)):
            return a


def make(rng):
    """40명 줄을 만든다. 마디 = 고양이와 승호인 9명 + 덕돌아. 어명은 다음 마디의 첫 고양이들이다."""
    cats, line = [mix(rng, 9 - r) for r in RAID], []
    for m in range(4):
        raid = set()
        while len(raid) < RAID[m]:                                   # 승호인끼리 붙지 않고, 마디 첫머리에는 안 나온다
            p = rng.randrange(2, 9)
            if not raid & {p - 1, p, p + 1}:
                raid.add(p)
        i = 0
        for p in range(9):
            if p in raid:
                line.append(("승호인", HP[m]))
            else:
                line.append(("고양이", cats[m][i], m > 0 and i < DECREE[m - 1])); i += 1
        line.append(("덕돌아", (cats[m + 1] if m < 3 else mix(rng, DECREE[m]))[:DECREE[m]]))
    return line


class Beat:
    """장단. 빠르기는 신명을 따라 바뀐다. 시각 t에 맞게 눌렀을 때 박자에 맞았는지 센다."""
    def __init__(self):
        self.prev, self.spirit, self.hits, self.claimed, self.saved, self.run = 0.0, 0, 0, -9, 0.0, 0

    def span(self):
        return 60 / BPM[sum(self.spirit >= v for v in LEVEL) - 1]

    def next(self, t):
        while self.prev + self.span() <= t:
            self.prev += self.span()
        return self.prev + self.span()

    def press(self, t):
        n = self.next(t)
        b = n if n - t < t - self.prev else self.prev
        ok = abs(b - t) <= WINDOW and abs(b - self.claimed) > .1
        if ok:
            self.claimed = b; self.hits += 1; self.saved += STREAK if self.run else BONUS
        self.run = self.run + 1 if ok else 0
        self.spirit = min(100, self.spirit + (GOOD if ok else PLAIN))


def play(rng, see, know, miss, secret, ride=0, off=.03):
    """(기록, 틀린 횟수, 들여보낸 수, 박자 맞춘 횟수). 기록 = 흐른 시간 - 박자로 번 시간"""
    t, wrong, done, beat = 0.0, 0, 0, Beat()
    r = lambda v: v * rng.uniform(.8, 1.3)

    def good(t):
        n = beat.next(t)
        if n - t < ride:
            t = max(t, n + rng.gauss(0, off))
        beat.press(t)
        return t
    for who in make(rng):
        if who[0] == "고양이":
            t += r(know if secret and who[2] else see)
            while rng.random() < miss:
                t += STUN + r(see * .6); wrong += 1; beat.spirit = beat.run = 0
            t = good(t)
        elif who[0] == "승호인":
            t += r(see) + MOVE
            if rng.random() < miss * 2:                              # 무심코 버튼을 누름
                t += STUN; wrong += 1; beat.spirit = beat.run = 0
            for i in range(who[1]):
                t = good(t + (r(TAP) if i else 0))
            t += MOVE
        else:
            i = 0
            t += r(see) * 1.3
            while i < len(who[1]):
                t += r(know)
                if rng.random() < miss:
                    t += STUN; wrong += 1; i = 0; beat.spirit = beat.run = 0    # 처음부터 다시
                else:
                    t = good(t); i += 1
        if t - beat.saved >= LIMIT:
            return LIMIT, wrong, done, beat.hits
        done += 1
    return t - beat.saved, wrong, done, beat.hits


def mash(rng):
    """보지 않고 세 버튼과 캐릭터를 아무렇게나 누르는 봇 (0.08초 간격)"""
    t, done = 0.0, 0
    for who in make(rng):
        need = [who[1]] if who[0] == "고양이" else [3] * who[1] if who[0] == "승호인" else who[1]
        i = 0
        while i < len(need):
            t += .08
            if rng.randrange(4) == need[i]:
                i += 1
            else:
                t += STUN
                i = 0 if who[0] == "덕돌아" else i
            if t >= LIMIT:
                return LIMIT, 0, done, 0
        done += 1
    return t, 0, done, 0


BOTS = [("처음 하는 사람", .80, .60, .10, False), ("익숙한 사람", .52, .34, .05, False), ("익숙한 사람 + 박자", .52, .34, .05, False, .25, .04),
        ("고수", .38, .20, .025, False), ("고수 + 박자", .38, .20, .025, False, .2), ("고수 + 박자 + 비밀", .38, .20, .025, True, .2),
        ("실수 없는 봇", .30, .13, 0, True), ("실수 없는 봇 + 박자", .30, .13, 0, True, .2, .01)]

if __name__ == "__main__":
    def show(name, runs):
        ok = [t for t, _, d, _ in runs if d == 40]
        s = sorted(ok)
        print(f"{name:16s} 완주 {len(ok) / len(runs):4.0%}", f"중앙값 {st.median(s):5.1f}초  최고 {s[0]:5.1f}초" if s else "-",
              f" 틀림 {st.mean(w for _, w, *_ in runs):.1f}번  통과 {st.mean(d for *_, d, _ in runs):.0f}명  박자 {st.mean(h for *_, h in runs):.0f}번")
    rng = random.Random(1)
    for name, *b in BOTS:
        show(name, [play(rng, *b) for _ in range(2000)])
    for s in (0, .2, .4, .6):
        STUN = s
        show(f"마구 누르기({s}초 벌)", [mash(rng) for _ in range(500)])
    line = make(random.Random(7))
    print(" ".join("설인흑"[w[1]] if w[0] == "고양이" else f"승{w[1]}" if w[0] == "승호인" else "덕(" + "".join("설인흑"[i] for i in w[1]) + ")\n" for w in line))
