#!/usr/bin/env node
/*
 * 상소문 받기 모의실험. 사용법: node tools/sangso_sim.js [판 수(기본 1000)]
 * 옛 규칙과 지금 규칙을 봇에게 시켜 "운이 얼마나 큰가"를 잰다. 게임은 이 파일을 쓰지 않는다.
 * 숫자는 assets/js/game-sangso.js에서 옮겨 적은 것이라, 그쪽을 고치면 RULES도 함께 고친다.
 * 한계: 봇은 돌을 너무 잘 피한다. 돌 난이도는 사람이 해 보고 정한다.
 */
const W = 240, GROUND = 296, FH = 30, ROUND = 60, R = Math.random;
const SIZE = { scroll: [12, 7], shell: [10, 9], gold: [10, 9], rock: [10, 8] };
const VALUE = { scroll: 10, shell: 30, gold: 100 };
const RULES = {
  "옛 규칙": { speed: 150 },
  "지금 규칙": { speed: 200, reach: 1.5, bag: true, combo: 10, cap: 5 }
};
const BOTS = { "초보": { think: 0.4, err: 24 }, "고수": { think: 0.15, err: 4 } }; // 판단 간격(초), 조준 오차(px)

function spawner(o) {
  let bag = [], prev = null;
  return (t, gold) => {
    const rockP = Math.min(0.18 + t * 0.004, 0.38);
    let kind;
    if (gold) kind = "gold";
    else if (o.bag) {
      if (!bag.length) {
        const n = Math.round(rockP * 10);
        bag = [...Array(n).fill("rock"), "shell", "shell", ...Array(8 - n).fill("scroll")];
        for (let i = 9; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      }
      kind = bag.pop();
    } else { const r = R(); kind = r < 0.03 ? "gold" : r < 0.03 + rockP ? "rock" : r < 0.18 + rockP ? "shell" : "scroll"; }
    const [w, h] = SIZE[kind];
    const vy = (55 + t * 2.2) * (0.85 + R() * 0.3) * (kind === "gold" ? 1.25 : 1);
    const at = t + (GROUND - FH + 4) / vy, gone = t + (GROUND + 2) / vy;
    let lo = 4, hi = W - 4 - w;
    if (o.reach && kind !== "rock" && prev) {
      const far = Math.max(20, Math.abs(at - prev.at) * o.speed * o.reach);
      lo = Math.max(lo, prev.cx - w / 2 - far); hi = Math.min(hi, prev.cx - w / 2 + far);
    }
    const x = lo + R() * (hi - lo), cx = x + w / 2;
    if (kind !== "rock") prev = { cx, at };
    return { kind, x, y: -h, w, h, vy, at, gone, cx, sway: kind === "scroll" ? R() * 6.28 : null };
  };
}
const gap = (t) => Math.max(0.32, 0.95 - t * 0.011) * (0.7 + R() * 0.6);

// 돌을 무시하고 완벽하게 움직여도 놓칠 수밖에 없는 좋은 물건의 비율.
// (황금 조개가 없는 것으로 치고, 좋은 물건을 차례로 받을 때 각 자리에 닿는 가장 빠른 때를 이어 계산한다.)
function impossible(o) {
  const next = spawner(o), goods = [];
  for (let t = 0.6; t < ROUND; t += gap(t)) { const it = next(t); if (it.kind !== "rock" && it.gone < ROUND) goods.push(it); }
  goods.sort((a, b) => a.at - b.at);
  let from = [[120, 0]], bad = 0;
  for (const it of goods) {
    const to = [];
    for (let x = Math.max(12, it.cx - 10); x <= Math.min(228, it.cx + 10); x += 2) {
      const when = Math.max(it.at, Math.min(...from.map(([q, s]) => s + Math.abs(q - x) / o.speed)));
      if (when <= it.gone - 8 / it.vy) to.push([x, when]);
    }
    if (to.length) from = to; else bad++;
  }
  return bad / goods.length;
}

function play(o, bot) {
  const next = spawner(o), dt = 1 / 60;
  let items = [], x = 120, goal = 120, wait = 0.6, think = 0, score = 0, combo = 0, best = 0, lives = 3, safe = 0, gold = 0, due = 0;
  for (let t = 0; t < ROUND && lives > 0; t += dt) {
    if ((wait -= dt) <= 0) {
      const it = next(t, due > 0);
      if (due > 0) due--;
      if (it.kind === "gold") gold++;
      it.err = (R() - 0.5) * bot.err; items.push(it); wait = gap(t);
    }
    if ((think -= dt) <= 0) {
      think = bot.think;
      let pick = null, top = -1;
      for (const it of items) {
        if (it.kind === "rock" || it.y < 30) continue;
        const left = (GROUND - 8 - it.y) / it.vy;
        if (Math.max(0, Math.abs(it.x + it.w / 2 - x) - 8) / o.speed > left) continue;
        const want = (it.kind === "gold" ? 3 : it.kind === "shell" ? 1.5 : 1) / (0.25 + left);
        if (want > top) { top = want; pick = it; }
      }
      if (pick) goal = pick.x + pick.w / 2 + pick.err;
      for (const it of items) { // 곧 떨어질 돌이 길을 막으면 비켜선다
        if (it.kind !== "rock" || it.y >= GROUND - 10 || (GROUND - FH - it.y - it.h) / it.vy >= 0.45) continue;
        const c = it.x + it.w / 2;
        if (Math.abs(c - goal) < 13 || (c - x) * (c - goal) < 0) goal = Math.abs(c - x) < 13 ? (x < c ? c - 15 : c + 15) : x;
      }
      goal = Math.max(12, Math.min(228, goal));
    }
    x += Math.sign(goal - x) * Math.min(Math.abs(goal - x), o.speed * dt);
    safe -= dt;
    for (const it of items) {
      it.y += it.vy * dt;
      if (it.sway != null) { it.sway += dt * 3; it.x += Math.sin(it.sway) * 12 * dt; }
      const bottom = it.y + it.h;
      if (bottom >= GROUND - FH + 4 && it.y <= GROUND - 6 && Math.abs(it.x + it.w / 2 - x) <= 10) {
        it.dead = true;
        if (it.kind !== "rock") {
          best = Math.max(best, ++combo);
          score += VALUE[it.kind] * (combo >= 20 ? 3 : combo >= 10 ? 2 : 1);
          if (o.combo && combo % o.combo === 0 && gold + due < o.cap) due++;
        } else if (safe <= 0) { lives--; combo = 0; safe = 1.2; }
      } else if (bottom >= GROUND + 2) { it.dead = true; if (it.kind !== "rock") combo = 0; }
    }
    items = items.filter((it) => !it.dead);
  }
  return { score, best, gold };
}

const N = Number(process.argv[2]) || 1000;
const run = (f) => Array.from({ length: N }, f);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const pct = (v) => (v * 100).toFixed(1) + "%";
const spread = (a) => { const s = [...a].sort((p, q) => p - q); return [0.1, 0.5, 0.9, 1].map((p) => s[Math.floor(p * (N - 1))]).join("/"); };
for (const [name, o] of Object.entries(RULES)) {
  console.log(`\n[${name}] 받을 수 없는 물건 ${pct(mean(run(() => impossible(o))))}  (점수·황금은 하위10%/중간/상위10%/최대)`);
  const scores = Object.entries(BOTS).map(([who, bot]) => {
    const g = run(() => play(o, bot));
    console.log(`  ${who}: 점수 ${spread(g.map((r) => r.score))} · 10연속 ${pct(mean(g.map((r) => +(r.best >= 10))))} · 20연속 ${pct(mean(g.map((r) => +(r.best >= 20))))} · 황금 ${spread(g.map((r) => r.gold))}`);
    return g.map((r) => r.score);
  });
  console.log(`  고수가 초보를 이길 확률 ${pct(mean(scores[1].map((s, i) => +(s > scores[0][i]))))}`);
}
