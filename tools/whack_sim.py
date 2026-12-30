"""
「승호인 잡기」 난이도 숫자를 정하는 모의실험. 규칙 설명: docs/GAME-WHACK.md

  python3 tools/whack_sim.py

봇은 뚜껑이 열리고 react초쯤(사람처럼 들쭉날쭉) 지나면 반응하고, 한 번 치는 데 swing초가 든다.
tap = 토후를 1초에 연타하는 횟수. miss = 헛손질할 확률. 헛치면 망치가 STUCK초 동안 멈춘다.
mistake = 덕돌아를 승호인으로 잘못 보고 칠 확률. 헛들썩에 속아 빈 독을 칠 확률로도 쓴다. 사람과 다르므로 설정끼리 견주는 용도로만 본다.
"""
import random

# 끝 시각(초), 나오는 간격, 머무는 시간, 한꺼번에 최대
STAGES = [(8, 0.60, 1.05, 3), (18, 0.42, 0.85, 4), (27, 0.31, 0.68, 5), (999, 0.23, 0.55, 6)]
LENGTH, GOLD_STAY = 40, 0.75                     # 한 판(초), 골든이 머무는 시간 배수
BAG = ["승호인"] * 14 + ["골든"] * 2 + ["덕돌아"] * 4 + ["헛들썩"] * 5   # 25장 주머니. 다 뽑으면 다시 채워 섞는다
FEINT_FROM = 8                                   # 헛들썩(뚜껑만 흔들림)은 이 시각부터, 다른 것에 덤으로 나온다
KING_AT, KING_STAY = [6, 13, 20, 27], 1.0        # 가짜 임금이 나오는 시각과 머무는 시간. 잡으면 아이템을 떨군다
ITEM_STAY = 1.4                                  # 떨군 아이템이 머무는 시간. 네 가지가 순서만 바뀌어 한 번씩
POINT = {"승호인": 1, "골든": 3, "가짜": 2, "덕돌아": -5}
STUCK = 0.35                                     # 빈 독을 치면 망치가 멈추는 시간
DUCK_TIME = 2                                    # 덕돌아를 때리면 줄어드는 시간(초)
BOSS_TIME, BOSS_HP = 5, 30                       # 토후: 마지막 5초(등장 연출 동안은 시계가 멈춤), 30번 치면 항복
BOSS_STEP, BOSS_BONUS = 5, 10                    # 5번 칠 때마다 +1, 항복시키면 +10
LID, CLOSE = 0.22, 0.15                          # 뚜껑 들썩(예고), 닫히는 시간
FREEZE, DOUBLE, EXTRA = 3, 5, 3                  # 얼음(초), 황금 망치(초), 모래시계(+초)


def play(react, swing, mistake, miss, tap, rng, items=True):
    t, end, score, next_spawn, busy = 0.0, LENGTH, 0, 0.5, 0.0
    ups, bag, order, due = [], [], rng.sample(["징", "시계", "얼음", "망치"], 4), list(KING_AT)
    frozen = doubled = -1.0
    seen = {k: 0 for k in (*POINT, "아이템", "헛들썩")}
    dt = 0.01
    while t < end - BOSS_TIME:                   # 모래시계는 토후가 나오는 때도 함께 늦춘다
        gap, stay, most = next((g, s, m) for e, g, s, m in STAGES if t < e)
        slow = 0.0 if t < frozen else 1.0        # 얼음: 나와 있는 것은 그대로 멈추고, 새로 나오기는 계속
        for u in ups:
            u["left"] -= dt * slow if u["open"] <= t else 0
        ups = [u for u in ups if u["left"] > 0]
        if due and t >= due[0] and len(ups) < 9:
            due.pop(0)
            ups.append(dict(kind="가짜", open=t + LID, left=KING_STAY + CLOSE, sure=True, lag=react * rng.uniform(.7, 1.6))); seen["가짜"] += 1
        if t >= next_spawn:
            next_spawn = t + gap
            if len(ups) < most:
                k = "헛들썩"
                while k == "헛들썩":
                    if not bag:
                        bag = rng.sample(BAG, len(BAG))
                    k = bag.pop()
                    if k == "헛들썩" and t >= FEINT_FROM:
                        seen[k] += 1
                        if t >= busy and rng.random() < mistake:   # 속아서 빈 독을 침
                            busy = t + LID + swing + STUCK
                seen[k] += 1
                ups.append(dict(kind=k, open=t + LID, left=(stay * (GOLD_STAY if k == "골든" else 1)) + CLOSE,
                                sure=k != "덕돌아" or rng.random() < mistake, lag=react * rng.uniform(.7, 1.6)))
        if t >= busy:
            can = [u for u in ups if u["sure"] and t >= u["open"] + u["lag"]]
            if can and rng.random() < miss:
                busy = t + swing + STUCK
            elif can:                              # 비싼 것부터, 같으면 곧 사라질 것부터
                u = min(can, key=lambda u: (-POINT.get(u["kind"], 9), u["left"]))
                ups.remove(u); busy = t + swing
                mul = 2 if t < doubled else 1
                k = u["kind"]
                if k == "징":
                    score += sum(POINT[v["kind"]] * mul for v in ups if POINT.get(v["kind"], 0) > 0 and v["open"] <= t)
                    ups = [v for v in ups if POINT.get(v["kind"], 0) <= 0 or v["open"] > t]
                elif k == "시계": end += EXTRA
                elif k == "얼음": frozen = t + FREEZE
                elif k == "망치": doubled = t + DOUBLE
                else: score = max(0, score + POINT[k] * (mul if POINT[k] > 0 else 1))
                if k == "덕돌아":
                    end -= DUCK_TIME
                if k == "가짜" and items:
                    seen["아이템"] += 1
                    ups.append(dict(kind=order.pop(), open=t, left=ITEM_STAY, sure=True, lag=react * rng.uniform(.7, 1.6)))
        t += dt
    hits = min(BOSS_HP, int(tap * rng.uniform(.85, 1.15) * BOSS_TIME))
    seen["토후 항복"] = int(hits == BOSS_HP)
    return score + hits // BOSS_STEP + BOSS_BONUS * (hits == BOSS_HP), seen


if __name__ == "__main__":
    rng = random.Random(1)
    for name, *skill in (("처음 하는 사람", .55, .50, .30, .20, 4.5), ("익숙한 사람", .42, .38, .10, .10, 6), ("고수", .30, .28, .03, .04, 7.5), ("완벽(이론)", 0, 0, 0, 0, 12)):
        for items in (False, True):
            r = [play(*skill, rng, items) for _ in range(200)]
            s = sorted(x for x, _ in r)
            print(f"{name:9} 아이템 {'O' if items else 'X'}  평균 {sum(s) / 200:5.1f}  하위10% {s[20]:3}  상위10% {s[180]:3}  최고 {s[-1]}  토후 항복 {sum(x[1]['토후 항복'] for x in r) / 2:.0f}%")
    print("한 판에 나오는 수(평균):", {k: round(sum(x[1][k] for x in r) / 200, 1) for k in r[0][1]})
