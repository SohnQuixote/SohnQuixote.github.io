"""
「뚝벤스보른」 숫자를 정하는 모의실험. 규칙 설명: docs/GAME-LINE.md

  python3 tools/line_sim.py

봇: see = 처음 보는 얼굴을 알아보고 누르는 시간, know = 다음이 무엇인지 알 때 누르는 시간, miss = 잘못 누를 확률,
learn = 규칙을 써먹는가(0 안 씀, 1 두 바퀴 보면 외움, 2 어명이 다음 마디의 규칙임을 앎).
사람의 속도는 짐작한 값이다. 설정끼리 견주는 용도로만 본다.
"""
import random
import statistics as st

LIMIT = 60                       # 제한 시간(초)
STUN = 0.4                       # 틀리면 버튼이 멈추는 시간
UNIT = [3, 3, 4, 4]              # 마디마다 되풀이되는 규칙의 길이 (세 고양이가 다 나와야 하므로 3 이상)
RAID = [0, 2, 2, 3]              # 마디마다 새치기하는 승호인 수
HP = [0, 1, 2, 3]                # 그 승호인을 눌러야 하는 횟수
LAST = 6                         # 마지막 어명의 길이
MOVE, TAP = 0.12, 0.17           # 손가락을 버튼에서 캐릭터로 옮기는 시간, 연타 간격


def make(rng):
    """40명 줄을 만든다. 마디 = 고양이와 승호인 9명 + 덕돌아. 어명은 다음 마디의 규칙이다."""
    units = []
    for n in UNIT:
        u = [0]
        while len(set(u)) < 3 or (units and u in [units[-1][i:] + units[-1][:i] for i in range(4)]):   # 세 고양이가 모두 나오고, 앞 마디와 (돌려 봐도) 다르게
            u = [rng.randrange(3) for _ in range(n)]
        units.append(u)
    line = []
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
                line.append(("고양이", units[m][i % UNIT[m]], i >= UNIT[m] * 2, m > 0)); i += 1
        nxt = units[m + 1] if m < 3 else [rng.randrange(3) for _ in range(LAST)]
        line.append(("덕돌아", nxt))
    return line


def play(rng, see, know, miss, learn):
    t, wrong, done = 0.0, 0, 0
    r = lambda v: v * rng.uniform(.8, 1.3)
    for who in make(rng):
        if who[0] == "고양이":
            sure = (learn >= 1 and who[2]) or (learn == 2 and who[3])
            t += r(know if sure else see)
            while rng.random() < miss:
                t += STUN + r(see * .6); wrong += 1
        elif who[0] == "승호인":
            t += r(see) + MOVE + (who[1] - 1) * r(TAP) + MOVE
            if rng.random() < miss * 2:                              # 무심코 버튼을 누름
                t += STUN; wrong += 1
        else:
            i = 0
            t += r(see) * 1.3
            while i < len(who[1]):
                t += r(know)
                if rng.random() < miss:
                    t += STUN; wrong += 1; i = 0                     # 처음부터 다시
                else:
                    i += 1
        if t >= LIMIT:
            return LIMIT, wrong, done
        done += 1
    return t, wrong, done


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
                return LIMIT, 0, done
        done += 1
    return t, 0, done


BOTS = [("처음 하는 사람", .80, .60, .10, 0), ("익숙한 사람", .52, .34, .05, 1), ("고수", .38, .20, .025, 1),
        ("고수 + 어명의 비밀을 앎", .38, .20, .025, 2), ("실수 없는 봇", .30, .13, 0, 2)]

if __name__ == "__main__":
    def show(name, runs):
        ok = [t for t, _, d in runs if d == 40]
        s = sorted(ok)
        print(f"{name:16s} 완주 {len(ok) / len(runs):4.0%}", f"중앙값 {st.median(s):5.1f}초  최고 {s[0]:5.1f}초" if s else "-",
              f" 틀림 {st.mean(w for _, w, _ in runs):.1f}번  통과 {st.mean(d for *_, d in runs):.0f}명")
    rng = random.Random(1)
    for name, *b in BOTS:
        show(name, [play(rng, *b) for _ in range(2000)])
    for s in (0, .2, .4, .6):
        STUN = s
        show(f"마구 누르기({s}초 벌)", [mash(rng) for _ in range(500)])
    line = make(random.Random(7))
    print(" ".join("설인흑"[w[1]] if w[0] == "고양이" else f"승{w[1]}" if w[0] == "승호인" else "덕(" + "".join("설인흑"[i] for i in w[1]) + ")\n" for w in line))
