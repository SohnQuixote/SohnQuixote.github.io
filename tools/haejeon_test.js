/*
 * 「덕돌해전」 규칙 시험 + 봇 대전. 실행: node tools/haejeon_test.js [판 수=300]
 * 서버 함수를 만들 때도 아래 규칙 시험과 같은 답이 나와야 한다.
 */
const assert = require("assert");
const H = require("../assets/js/haejeon-rules.js");
const fleet = () => [{ r: 0, c: 0 }, { r: 2, c: 0 }, { r: 4, c: 0 }, { r: 6, c: 0 }, { r: 8, c: 0 }].map((s) => ({ ...s, v: false }));   // 0~4, 20~23, 40~42, 60~62, 80~81
const game = () => H.newGame(2, fleet(), fleet());
const shoot = (...cells) => ({ cells, skill: null });
const use = (i, at, ...cells) => ({ cells, skill: { i, at } });
const idle = (g, who) => { const f = g.sides[1 - who], c = []; for (let p = 99; c.length < 4; p--) if (!f.shot[p]) c.push(p); return shoot(...c); };
const tests = {
  "배치: 겹침·벗어남을 막고 붙이는 것은 된다"() {
    const f = fleet(); assert(H.validFleet(f));
    f[1] = { r: 0, c: 3, v: false }; assert(!H.validFleet(f));
    f[1] = { r: 0, c: 7, v: false }; assert(!H.validFleet(f));
    f[1] = { r: 1, c: 0, v: false }; assert(H.validFleet(f));
    for (let i = 0; i < 200; i++) assert(H.validFleet(H.randomFleet(Math.random)));
  },
  "포격: 명중·빗나감, 같은 칸·개수 틀림은 거절"() {
    const g = game(), o = H.resolve(g, [shoot(0, 1, 10, 11), idle(g, 1)]);
    assert.deepStrictEqual(o[0].shots.map((s) => s.hit), [true, true, false, false]);
    assert.strictEqual(g.round, 2);
    for (const bad of [shoot(0, 5, 6, 7), shoot(5, 5, 6, 7), shoot(5, 6, 7), shoot(5, 6, 7, 100)]) assert(H.check(g, 0, bad));
  },
  "격침: 배가 드러나고 그 배의 어명이 사라진다"() {
    const g = game(), o = H.resolve(g, [shoot(80, 81, 98, 99), idle(g, 1)]);
    assert.deepStrictEqual(o[0].sunk, [4]); assert.strictEqual(H.seen(g.sides[1])[80], "sunk");
    assert(!H.canUse(g.sides[1], 4)); assert(H.check(g, 1, use(4, [50, 51], 90, 91, 92, 93)));
  },
  "같은 라운드에 격침되는 배의 어명은 효과가 난다"() {
    const g = game(); H.resolve(g, [shoot(40, 41, 98, 99), idle(g, 1)]);
    const o = H.resolve(g, [shoot(42, 90, 91, 92), use(3, { axis: "r", line: 2, back: false }, 70, 71, 72)]);
    assert.deepStrictEqual(o[0].sunk, [2]); assert(o[1].shots.some((s) => s.p === 20 && s.hit && s.by === "torp"));
  },
  "견적필살: 십자 5칸 + 포탄 3발, 한 번만"() {
    const g = game(), o = H.resolve(g, [use(0, 11, 90, 91, 92), idle(g, 1)]);
    assert.deepStrictEqual(o[0].shots.filter((s) => s.by === "bolt").map((s) => s.p).sort((a, b) => a - b), [1, 10, 11, 12, 21]);
    assert(H.check(g, 0, use(0, 55, 93, 94, 95)));
  },
  "정찰: 포탄이 떨어진 뒤의 3×3칸, 덕돌무적도 못 막는다"() {
    const g = game(), o = H.resolve(g, [use(1, 0, 0, 90, 91), use(2, null, 90, 91, 92)]);
    assert.strictEqual(o[0].guarded, true); assert.strictEqual(o[0].scout.length, 9);
    const v = H.seen(g.sides[1]); assert.strictEqual(v[0], "spot"); assert.strictEqual(v[10], "empty"); assert.strictEqual(v[21], "spot"); assert.strictEqual(v[90], "");
  },
  "덕돌무적: 포탄·견적필살·어뢰를 막고 결과를 숨긴다"() {
    const g = game(), o = H.resolve(g, [use(0, 11, 0, 90, 91), use(2, null, 90, 91, 92)]);
    assert(o[0].shots.every((s) => s.hit === null)); assert(g.sides[1].shot.every((v) => !v));
    const h = game(), q = H.resolve(h, [use(3, { axis: "r", line: 0, back: true }, 90, 91, 92), use(2, null, 90, 91, 92)]);
    assert.strictEqual(q[0].path.length, 0); assert(h.sides[1].empty.every((v) => !v));
  },
  "어뢰: 빈 칸을 지나 처음 만난 안 맞은 배, 맞은 칸은 통과"() {
    const g = game(); H.resolve(g, [shoot(4, 97, 98, 99), idle(g, 1)]);
    const o = H.resolve(g, [use(3, { axis: "r", line: 0, back: true }, 90, 91, 92), idle(g, 1)]);
    assert.deepStrictEqual(o[0].path, [9, 8, 7, 6, 5, 4]); assert(o[0].shots.some((s) => s.p === 3 && s.by === "torp"));
    assert.strictEqual(H.seen(g.sides[1])[9], "empty");
  },
  "미끼: 공짜, 명중으로 보이다가 다음 라운드에 들통"() {
    const g = game(); assert(H.check(g, 1, use(4, [0, 55], 90, 91, 92, 93)));
    H.resolve(g, [shoot(55, 97, 98, 99), use(4, [55, 56], 90, 91, 92, 93)]);
    assert.strictEqual(H.seen(g.sides[1])[55], "hit");
    const o = H.resolve(g, [idle(g, 0), idle(g, 1)]);
    assert.deepStrictEqual(o[0].exposed, [55]); assert.strictEqual(H.seen(g.sides[1])[55], "bait"); assert.strictEqual(H.alive(g.sides[1]), 5);
  },
  "승패와 공멸"() {
    for (const both of [false, true]) {
      const g = game();
      for (const side of g.sides) side.ships.forEach((s, i) => H.cellsOf(i, s).forEach((p) => { side.shot[p] = 1; }));
      g.sides[0].shot[0] = 0; g.sides[1].shot[0] = 0;
      H.resolve(g, [shoot(0, 97, 98, 99), both ? shoot(0, 97, 98, 99) : shoot(96, 97, 98, 99)]);
      assert.strictEqual(g.over, both ? "draw" : 0);
    }
  },
  "점수: 글로 되돌리면 같고, 센 상대·빠른 승리가 위, 진 판은 아래"() {
    global.window = global.window || {}; require("../assets/js/config.js");
    const show = window.SITE.games.find((g) => g.slug === "haejeon").scoreText, LV = ["수병", "함장", "토후"];
    for (let l = 0; l < 3; l++) {
      for (let r = 1; r < 60; r++) assert.strictEqual(show(H.toScore(l, 0, r, 5)), `${LV[l]} ${r}라운드`);
      for (let n = 0; n < 5; n++) assert.strictEqual(show(H.toScore(l, 1, 12, n)), `${LV[l]} 패배(${n}척 격침)`);
      assert.strictEqual(show(H.toScore(l, "draw", 12, 5)), `${LV[l]} 공멸`);
    }
    assert(H.toScore(2, 0, 59, 5) > H.toScore(1, 0, 1, 5)); assert(H.toScore(0, 0, 59, 5) > H.toScore(2, "draw", 9, 5));
    assert.strictEqual(H.toScore(2, 0, 1, 5), 3590);                                     // DB submit_score의 최대 점수와 같아야 한다
  },
  "저장했다 불러와도 같다"() {
    const g = game(); H.resolve(g, [use(4, [55, 56], 0, 1, 2, 3), idle(g, 1)]);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(g)), g);
  }
};
let bad = 0;
for (const [name, f] of Object.entries(tests)) try { f(); console.log("  ok  " + name); } catch (e) { bad++; console.log("  실패 " + name + "\n" + e.stack); }

// 봇 대전: 강한 봇이 이기는지, 라운드 수가 모의실험(haejeon_sim.py)과 비슷한지. 명령은 모두 check를 거친다.
const N = Number(process.argv[2]) || 300, LV = ["수병", "함장", "토후"];
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
function match(a, b) {
  const g = H.newGame(0, H.randomFleet(rnd), H.randomFleet(rnd));
  while (g.over == null) { const o = [0, 1].map((w) => { g.level = [a, b][w]; return H.botOrder(g, w, rnd); }); H.resolve(g, o); assert(g.round < 60); }
  return g;
}
for (const [a, b] of [[2, 1], [1, 0], [2, 0], [0, 0], [1, 1], [2, 2]]) {
  const r = Array.from({ length: N }, () => match(a, b)), dec = r.filter((g) => g.over !== "draw");
  console.log(`  ${LV[a]} 대 ${LV[b]}: ${LV[a]} 승률 ${(dec.filter((g) => g.over === 0).length / dec.length * 100).toFixed(0)}%, 평균 ${(r.reduce((s, g) => s + g.round, 0) / N).toFixed(1)}라운드, 무승부 ${((N - dec.length) / N * 100).toFixed(0)}%`);
}
process.exit(bad ? 1 : 0);
