"""
「뚝벤스보른」 숫자를 정하는 모의실험. 규칙 설명: docs/GAME-LINE.md

  python3 tools/line_sim.py

봇: see = 처음 보는 얼굴을 알아보고 누르는 시간, know = 다음이 무엇인지 알 때 누르는 시간, miss = 잘못 누를 확률,
secret = 어명이 다음 고양이들의 순서임을 아는가.
off = 박자에서 어긋나는 정도(표준편차, 초). 박자에 맞아야만 통과하므로, 알아본 뒤 오는 박에 누른다.
사람의 속도는 짐작한 값이다. 설정끼리 견주는 용도로만 본다.
"""
import random
import statistics as st

LIMIT = 75                       # 제한 시간(초)
STUN = 0.4                       # 틀리면 버튼이 멈추는 시간
DECREE = [3, 4, 5, 6]            # 마디 끝 어명의 길이 = 다음 마디에서 미리 알 수 있는 고양이 수 (마지막은 무작위)
RAID = [0, 2, 2, 3]              # 마디마다 새치기하는 승호인 수
HP = [0, 1, 2, 3]                # 그 승호인을 눌러야 하는 횟수
BPM, LEVEL = [120, 130, 140, 150], [0, 20, 50, 85]     # 신명 단계마다 빠르기와 시작 값
WINDOW, SHARP = 0.12, 0.05       # 통과시켜 주는 폭, 얼쑤로 쳐 주는 폭
BONUS = 0.1                      # 얼쑤이면 기록에서 빼 주는 시간
REST = 1                         # 어긋나면 가까운 박을 놓치고, 그 뒤로 이만큼의 박을 더 쉰다
GOOD, PLAIN, OFF = 7, 4, -10     # 신명: 얼쑤 / 통과 / 어긋남
MOVE = 0.12                      # 손가락을 버튼에서 캐릭터로 옮기는 시간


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
    """장단. 빠르기는 신명을 따라 바뀐다. 박자를 벗어나 누르면 통과하지 못하고 가까운 박을 놓친다."""
    def __init__(self):
        self.prev, self.spirit, self.sharp, self.used, self.offs, self.lock = 0.0, 0, 0, -9, 0, 0.0
        self.half, self.last = False, 0.0

    def span(self):
        return 60 / BPM[sum(self.spirit >= v for v in LEVEL) - 1]

    def next(self, t):
        """t 다음에 누를 때. self.last에는 그 바로 앞의 때를 적어 둔다. 덕돌아 앞에서는 엇박(half)이다."""
        while self.prev + self.span() <= t:
            self.prev += self.span()
        s = self.span()
        self.last = self.prev + s * (0 if not self.half else .5 if t >= self.prev + s / 2 else -.5)
        return self.last + s

    def press(self, t):
        """통과하면 True"""
        if t < self.lock:
            return False
        n = self.next(t)
        b = n if n - t < t - self.last else self.last
        if abs(b - self.used) < .1:                                  # 이미 쓴 박: 헛누름
            return False
        self.used = b
        if abs(b - t) > WINDOW:
            self.spirit = max(0, self.spirit + OFF); self.offs += 1
            self.lock = b + REST * self.span() + WINDOW              # 쉬는 동안에는 눌러도 소용없다
            return False
        sharp = abs(b - t) <= SHARP
        self.sharp += sharp
        self.spirit = min(100, self.spirit + (GOOD if sharp else PLAIN))
        return True


def play(rng, see, know, miss, secret, off):
    """(기록, 틀린 횟수, 들여보낸 수, 어긋난 횟수). 기록 = 흐른 시간 - 얼쑤로 번 시간"""
    t, wrong, done, beat = 0.0, 0, 0, Beat()
    r = lambda v: v * rng.uniform(.8, 1.3)

    def hit(ready):
        """ready부터 누를 수 있다 → 그다음 박에 맞춰 누른다. 통과한 시각을 돌려준다."""
        while True:
            n = beat.next(ready)
            if ready - beat.last < .06 and abs(beat.last - beat.used) > .1:   # 박을 아주 조금 지났으면 바로 누른다
                n = ready
            at = max(ready, n + rng.gauss(0, off * (1.4 if beat.half else 1)))      # 엇박은 더 어긋나기 쉽다고 본다
            if beat.press(at):
                return at
            ready = max(at + .1, beat.lock)
    for who in make(rng):
        beat.half = who[0] == "덕돌아"
        if who[0] == "고양이":
            t += r(know if secret and who[2] else see)
            while rng.random() < miss:
                t = hit(t) + STUN + r(see * .3); wrong += 1; beat.spirit = 0
            t = hit(t)
        elif who[0] == "승호인":
            t += r(see) + MOVE
            for i in range(who[1]):
                t = hit(t + (.1 if i else 0))
        else:
            i = 0
            t += r(see) * 1.3
            while i < len(who[1]):
                t = hit(t + r(know))
                if rng.random() < miss:
                    t += STUN; wrong += 1; i = 0; beat.spirit = 0    # 처음부터 다시
                else:
                    i += 1
        if t - beat.sharp * BONUS >= LIMIT:
            return LIMIT, wrong, done, beat.offs
        done += 1
    return t - beat.sharp * BONUS, wrong, done, beat.offs


def mash(rng, gap):
    """누구인지는 바로 알아보지만 박자는 무시하고 맞는 버튼을 gap초마다 두드리는 봇"""
    t, done, beat = 0.0, 0, Beat()
    for who in make(rng):
        beat.half = who[0] == "덕돌아"
        need = 1 if who[0] == "고양이" else who[1] if who[0] == "승호인" else len(who[1])
        while need:
            t += gap * rng.uniform(.8, 1.2)
            need -= beat.press(t)
            if t - beat.sharp * BONUS >= LIMIT:
                return LIMIT, 0, done, beat.offs
        done += 1
    return t - beat.sharp * BONUS, 0, done, beat.offs


BOTS = [("처음 하는 사람", .70, .55, .08, False, .07), ("익숙한 사람", .45, .30, .04, False, .05),
        ("고수", .33, .20, .02, False, .035), ("고수 + 비밀", .33, .20, .02, True, .035), ("실수 없는 봇", .25, .13, 0, True, .01)]


if __name__ == "__main__":
    def show(name, runs):
        ok = [t for t, _, d, _ in runs if d == 40]
        s = sorted(ok)
        print(f"{name:16s} 완주 {len(ok) / len(runs):4.0%}", f"중앙값 {st.median(s):5.1f}초  최고 {s[0]:5.1f}초" if s else "-",
              f" 틀림 {st.mean(w for _, w, *_ in runs):.1f}번  통과 {st.mean(d for *_, d, _ in runs):.0f}명  어긋남 {st.mean(h for *_, h in runs):.0f}번")
    rng = random.Random(1)
    for name, *b in BOTS:
        show(name, [play(rng, *b) for _ in range(2000)])
    for g in (.08, .15, .25, .35):
        show(f"박자 무시 {g}초마다", [mash(rng, g) for _ in range(500)])
    line = make(random.Random(7))
    print(" ".join("설인흑"[w[1]] if w[0] == "고양이" else f"승{w[1]}" if w[0] == "승호인" else "덕(" + "".join("설인흑"[i] for i in w[1]) + ")\n" for w in line))
