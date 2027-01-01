/*
 * 놀이마당 「덕돌해전」 규칙과 봇. 화면을 모르는 순수한 계산만 둔다 (화면: game-haejeon.js, 기획: docs/GAME-HAEJEON.md).
 * 비실시간 대전은 서버가 같은 규칙으로 판정한다 (supabase/migrate-012의 _hj_order·_hj_resolve).
 * check·resolve·seen을 고치면 둘 다 고치고 tools/haejeon_test.js와 tools/haejeon_db_test.js를 돌린다.
 *
 * 칸 번호 p = 행 * 10 + 열 (0~99). 쪽(side) 0 = 나, 1 = 상대.
 * 판 전체(game)는 JSON으로 저장할 수 있는 값만 갖는다.
 *   game = { level, round, over: null | 0 | 1 | "draw", sides: [side, side] }        over는 이긴 쪽
 *   side = { ships: [{ r, c, v }], shot: [0|1 × 100], spot: [...], empty: [...], baits: [{ p, hit, open }], used: [bool × 5] }
 *     shot = 이 바다에 떨어진 포탄, spot·empty = 상대가 정찰·어뢰로 알아낸 배 칸·빈 칸, used = 이미 쓴 어명
 *   order = { cells: [포탄 칸], skill: null | { i, at } }                            i는 SHIPS 순서
 *     at: 견적필살·정찰 = 가운데 칸, 어뢰 = { line, axis: "r"|"c", back }, 미끼 = [칸, 칸], 덕돌무적 = 없음
 */
(function (root) {
  const SIZE = 10, CELLS = 100, SHOTS = 4;
  const SHIPS = [
    { n: 5, skill: "bolt", cost: 1 },     // 대전함: 견적필살 - 십자 5칸 포격
    { n: 4, skill: "scout", cost: 1 },    // 항모: 정찰 비행 - 3×3칸을 들여다봄
    { n: 3, skill: "guard", cost: 1 },    // 순양함: 덕돌무적 - 이번 라운드의 포탄을 모두 쳐냄
    { n: 3, skill: "torp", cost: 1 },     // 잠수함: 어뢰 - 한 줄로 나아가 처음 만난 배를 맞힘
    { n: 2, skill: "bait", cost: 0 }      // 구축함: 미끼 - 빈 칸 두 곳. 맞으면 명중으로 보임
  ];

  /* ---------- 배와 칸 ---------- */

  const cellsOf = (i, s) => Array.from({ length: SHIPS[i].n }, (_, k) => (s.v ? (s.r + k) * SIZE + s.c : s.r * SIZE + s.c + k));
  const inside = (i, s) => s.r >= 0 && s.c >= 0 && (s.v ? s.r + SHIPS[i].n <= SIZE && s.c < SIZE : s.c + SHIPS[i].n <= SIZE && s.r < SIZE);
  // 배 i를 s에 놓을 수 있는지. ships에서 i번과 빈 자리는 무시한다 (배치 중에도 쓴다).
  function fits(ships, i, s) {
    if (!inside(i, s)) return false;
    const mine = new Set(cellsOf(i, s));
    return ships.every((o, k) => k === i || !o || cellsOf(k, o).every((p) => !mine.has(p)));
  }
  function randomFleet(rnd) {
    const ships = [null, null, null, null, null];
    for (let i = 0; i < SHIPS.length; i++) {
      do { ships[i] = { r: Math.floor(rnd() * SIZE), c: Math.floor(rnd() * SIZE), v: rnd() < 0.5 }; } while (!fits(ships, i, ships[i]));
    }
    return ships;
  }
  const validFleet = (ships) => ships.length === SHIPS.length && ships.every((s, i) => s && fits(ships, i, s));

  const zeros = () => new Array(CELLS).fill(0);
  const newSide = (ships) => ({ ships: ships.map((s) => ({ r: s.r, c: s.c, v: !!s.v })), shot: zeros(), spot: zeros(), empty: zeros(), baits: [], used: SHIPS.map(() => false) });
  const newGame = (level, mine, foe) => ({ level, round: 1, over: null, sides: [newSide(mine), newSide(foe)] });

  // 대전에서는 아직 격침하지 못한 상대 배의 자리가 null로 온다
  const shipAt = (side, p) => side.ships.findIndex((s, i) => s && cellsOf(i, s).includes(p));
  const isSunk = (side, i) => !!side.ships[i] && cellsOf(i, side.ships[i]).every((p) => side.shot[p]);
  const alive = (side) => SHIPS.filter((_, i) => !isSunk(side, i)).length;
  const baitAt = (side, p) => side.baits.find((b) => b.p === p);

  // 쏘는 쪽이 이 바다에서 보는 것. 배의 자리는 여기서 나오는 것 말고는 상대에게 알려 주지 않는다.
  //   "" 모름, "miss", "hit", "sunk", "spot" 정찰로 본 배, "empty" 빈 것을 안 칸, "bait" 들통난 미끼
  function seen(side) {
    const out = new Array(CELLS).fill("");
    const ship = new Array(CELLS).fill(-1);
    side.ships.forEach((s, i) => cellsOf(i, s).forEach((p) => { ship[p] = i; }));
    for (let p = 0; p < CELLS; p++) {
      const b = baitAt(side, p);
      if (side.shot[p]) out[p] = ship[p] >= 0 ? (isSunk(side, ship[p]) ? "sunk" : "hit") : b ? (b.open ? "bait" : "hit") : "miss";
      else if (side.spot[p]) out[p] = "spot";
      else if (side.empty[p]) out[p] = "empty";
    }
    return out;
  }

  /* ---------- 명령 ---------- */

  const crossCells = (p) => {
    const r = Math.floor(p / SIZE), c = p % SIZE;
    return [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => [r + a, c + b])
      .filter(([a, b]) => a >= 0 && b >= 0 && a < SIZE && b < SIZE).map(([a, b]) => a * SIZE + b);
  };
  const clampMid = (v) => Math.min(SIZE - 2, Math.max(1, v));
  // 가장자리를 눌러도 아홉 칸이 모두 판 안에 들어오게 안쪽으로 민다
  const squareCells = (p) => {
    const r = clampMid(Math.floor(p / SIZE)), c = clampMid(p % SIZE), out = [];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) out.push((r + a) * SIZE + c + b);
    return out;
  };
  const lineCells = (at) => {
    const out = Array.from({ length: SIZE }, (_, k) => (at.axis === "c" ? k * SIZE + at.line : at.line * SIZE + k));
    return at.back ? out.reverse() : out;
  };

  const canUse = (side, i) => !side.used[i] && !isSunk(side, i);
  // 어명을 쓸 때 골라야 하는 포탄 수 (남은 칸이 모자라면 그만큼만)
  const need = (foe, i) => Math.min(SHOTS - (i == null ? 0 : SHIPS[i].cost), foe.shot.filter((v) => !v).length);
  const isCell = (p) => Number.isInteger(p) && p >= 0 && p < CELLS;

  // 명령이 규칙에 맞는지. 맞으면 "", 아니면 까닭.
  function check(game, who, order) {
    const me = game.sides[who], foe = game.sides[1 - who], k = order.skill;
    if (game.over != null) return "이미 끝난 판입니다.";
    if (k) {
      if (!SHIPS[k.i]) return "없는 어명입니다.";
      if (!canUse(me, k.i)) return "지금은 쓸 수 없는 어명입니다.";
      const kind = SHIPS[k.i].skill, at = k.at;
      if ((kind === "bolt" || kind === "scout") && !isCell(at)) return "어명을 내릴 칸을 골라 주세요.";
      if (kind === "torp" && !(at && (at.axis === "r" || at.axis === "c") && Number.isInteger(at.line) && at.line >= 0 && at.line < SIZE)) return "어뢰를 쏠 줄을 골라 주세요.";
      if (kind === "bait" && !(Array.isArray(at) && at.length === 2 && at[0] !== at[1] && at.every((p) => isCell(p) && !me.shot[p] && shipAt(me, p) < 0))) return "미끼를 띄울 빈 칸 두 곳을 골라 주세요.";
    }
    const n = need(foe, k ? k.i : null);
    if (order.cells.length !== n) return `포탄 ${n}발을 골라 주세요.`;
    if (new Set(order.cells).size !== n || !order.cells.every((p) => isCell(p) && !foe.shot[p])) return "쏠 수 없는 칸이 있습니다.";
    return "";
  }

  /* ---------- 판정 ---------- */

  // 두 명령을 한꺼번에 처리하고 game을 다음 라운드로 넘긴다.
  // 순서: 지난 라운드에 맞은 미끼가 들통남 → 덕돌무적·미끼 → 포격·견적필살·어뢰 → 정찰 → 격침·승패
  // 돌려주는 값 [0이 쏜 결과, 1이 쏜 결과] = { skill, at, guarded, shots: [{ p, hit, by }], path, scout: [{ p, ship }], sunk: [배 번호], exposed: [미끼 칸] }
  function resolve(game, orders) {
    for (const who of [0, 1]) { const e = check(game, who, orders[who]); if (e) throw new Error(e); }
    const before = game.sides.map((s) => SHIPS.map((_, i) => isSunk(s, i)));
    const kinds = orders.map((o) => (o.skill ? SHIPS[o.skill.i].skill : null));
    const out = [0, 1].map((who) => ({ skill: kinds[who], at: orders[who].skill ? orders[who].skill.at : null, guarded: false, shots: [], path: [], scout: [], sunk: [], exposed: [] }));

    for (const who of [0, 1]) {
      const me = game.sides[who];
      for (const b of me.baits) if (b.hit && !b.open) { b.open = true; out[1 - who].exposed.push(b.p); }
      if (orders[who].skill) me.used[orders[who].skill.i] = true;
      if (kinds[who] === "bait") orders[who].skill.at.forEach((p) => me.baits.push({ p, hit: false, open: false }));
    }

    for (const who of [0, 1]) {
      const sea = game.sides[1 - who], res = out[who], at = res.at;
      const solid = (p) => shipAt(sea, p) >= 0 || !!baitAt(sea, p);
      const aims = orders[who].cells.map((p) => ({ p, by: "shell" }));
      if (kinds[who] === "bolt") crossCells(at).forEach((p) => aims.push({ p, by: "bolt" }));
      res.guarded = kinds[1 - who] === "guard";
      if (kinds[who] === "torp" && !res.guarded) {
        for (const p of lineCells(at)) {
          if (sea.shot[p]) { res.path.push(p); continue; }               // 이미 맞은 칸은 그냥 지나간다
          if (solid(p)) { aims.push({ p, by: "torp" }); break; }
          res.path.push(p); sea.empty[p] = 1;
        }
      }
      const done = new Set();
      for (const a of aims) {
        if (done.has(a.p) || sea.shot[a.p]) continue;
        done.add(a.p);
        res.shots.push({ p: a.p, by: a.by, hit: res.guarded ? null : solid(a.p) });     // null = 쳐냄. 맞았는지 모른다
      }
      if (!res.guarded) for (const s of res.shots) {
        sea.shot[s.p] = 1;
        const b = baitAt(sea, s.p);
        if (b) b.hit = true;
      }
    }

    for (const who of [0, 1]) {
      const sea = game.sides[1 - who], res = out[who];
      if (kinds[who] === "scout") for (const p of squareCells(res.at)) {
        if (sea.shot[p]) continue;
        const ship = shipAt(sea, p) >= 0 || !!baitAt(sea, p);
        sea.spot[p] = ship ? 1 : 0; sea.empty[p] = ship ? 0 : 1;
        res.scout.push({ p, ship });
      }
      res.sunk = SHIPS.map((_, i) => i).filter((i) => isSunk(sea, i) && !before[1 - who][i]);
    }

    const left = game.sides.map(alive);
    if (!left[0] || !left[1]) game.over = !left[0] && !left[1] ? "draw" : left[0] ? 0 : 1;
    else game.round++;
    return out;
  }

  /* ---------- 봇: seen()으로 보이는 것만 쓴다 ---------- */

  const PLACES = SHIPS.map((s, i) => {
    const out = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) for (const v of [false, true]) if (inside(i, { r, c, v })) out.push(cellsOf(i, { r, c, v }));
    return out;
  });
  const around = (p) => [p - SIZE, p + SIZE, p % SIZE ? p - 1 : -1, p % SIZE < SIZE - 1 ? p + 1 : -1].filter((q) => q >= 0 && q < CELLS);
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

  // 남은 배가 놓일 수 있는 자리 [{ cells, w }]. 명중 칸을 많이 지나는 자리일수록 무겁다.
  function spots(foe, view) {
    const hit = view.map((v) => v === "hit" || v === "spot"), dead = view.map((v) => v === "miss" || v === "sunk" || v === "bait" || v === "empty");
    const out = [];
    SHIPS.forEach((_, i) => {
      if (isSunk(foe, i)) return;                                        // 격침된 배의 이름은 공개된 정보다
      for (const cells of PLACES[i]) {
        let n = 0, ok = true;
        for (const p of cells) { if (dead[p]) { ok = false; break; } if (hit[p]) n++; }
        if (ok) out.push({ cells, w: Math.pow(30, n) });
      }
    });
    return out;
  }
  function heat(list, view, flat) {
    const d = new Array(CELLS).fill(0);
    for (const s of list) for (const p of s.cells) d[p] += flat ? 1 : s.w;
    return d.map((v, p) => (view[p] === "" || view[p] === "spot" ? v : 0));
  }
  const best = (score, rnd) => { let b = -1, k = -1; score.forEach((v, i) => { const s = v + rnd() * 1e-3; if (s > b) { b = s; k = i; } }); return k; };

  const AIM = [
    // 수병: 아무 데나 쏘다가 맞으면 그 옆을 쏜다
    function (foe, view, n, rnd) {
      const near = new Set(); view.forEach((v, p) => { if (v === "hit") around(p).forEach((q) => near.add(q)); });
      return view.map((_, p) => p).filter((p) => !foe.shot[p]).map((p) => [p, (view[p] === "spot" ? 20 : near.has(p) ? 10 : view[p] === "empty" ? -5 : 0) + rnd()])
        .sort((a, b) => b[1] - a[1]).slice(0, n).map((a) => a[0]);
    },
    // 함장: 한 칸씩 건너 찾고, 두 칸이 나란히 맞으면 그 줄을 따라 쏜다
    function (foe, view, n, rnd) {
      const hit = (p) => p >= 0 && p < CELLS && view[p] === "hit";
      const score = (p) => {
        if (view[p] === "spot") return 50;
        let s = (Math.floor(p / SIZE) + p) % 2 ? 0 : 2;
        for (const q of around(p)) if (hit(q)) { const far = 2 * q - p, same = Math.abs(q - p) === SIZE || Math.floor(far / SIZE) === Math.floor(p / SIZE); s += hit(far) && same ? 30 : 10; }
        return view[p] === "empty" ? s - 9 : s;
      };
      return view.map((_, p) => p).filter((p) => !foe.shot[p]).map((p) => [p, score(p) + rnd()]).sort((a, b) => b[1] - a[1]).slice(0, n).map((a) => a[0]);
    },
    // 토후: 배가 놓일 수 있는 자리를 모두 세어 가장 유력한 칸을 쏜다
    function (foe, view, n, rnd) {
      const list = spots(foe, view), out = [];
      while (out.length < n) {
        const d = heat(list, view).map((v, p) => (foe.shot[p] || out.includes(p) ? -1 : v)), p = best(d, rnd);
        out.push(p);
        for (const s of list) if (s.cells.includes(p)) s.w /= 2;          // 같은 배에만 몰아 쏘지 않게
      }
      return out;
    }
  ];
  const WILL = [0.3, 0.6, 1];                                            // 어명을 쓸 만한 때에 정말 쓸 확률

  function botSkill(game, who, rnd) {
    const me = game.sides[who], foe = game.sides[1 - who], lv = game.level, can = (k) => { const i = SHIPS.findIndex((s) => s.skill === k); return canUse(me, i) ? i : -1; };
    if (rnd() > WILL[lv]) return null;
    const view = seen(foe);
    let i = can("guard");
    if (i >= 0 && SHIPS.some((_, k) => !isSunk(me, k) && cellsOf(k, me.ships[k]).some((p) => me.shot[p]))) return { i, at: null };
    if (lv > 0 && view.some((v) => v === "hit" || v === "spot")) return null;     // 쫓는 배가 있으면 포탄으로 마무리한다
    if ((i = can("bait")) >= 0) {
      const free = me.shot.map((_, p) => p).filter((p) => !me.shot[p] && shipAt(me, p) < 0 && !me.empty[p]);
      if (free.length > 1) { const a = pick(free, rnd); return { i, at: [a, pick(free.filter((p) => p !== a), rnd)] }; }
    }
    const d = heat(spots(foe, view), view, true), sum = (cells) => cells.reduce((s, p) => s + d[p], 0), all = d.map((_, p) => p);
    const choose = (list, f) => (lv === 2 ? list[best(list.map(f), rnd)] : pick(list, rnd));
    if ((i = can("torp")) >= 0) {
      const lines = []; for (let line = 0; line < SIZE; line++) for (const axis of ["r", "c"]) for (const back of [false, true]) lines.push({ line, axis, back });
      return { i, at: choose(lines, (l) => sum(lineCells(l))) };
    }
    const mids = all.filter((p) => p % SIZE > 0 && p % SIZE < SIZE - 1 && p >= SIZE && p < CELLS - SIZE);
    if ((i = can("scout")) >= 0) return { i, at: choose(mids, (p) => sum(squareCells(p))) };
    if ((i = can("bolt")) >= 0) return { i, at: choose(mids, (p) => sum(crossCells(p))) };
    return null;
  }
  function botOrder(game, who, rnd) {
    const foe = game.sides[1 - who], skill = botSkill(game, who, rnd);
    return { cells: AIM[game.level](foe, seen(foe), need(foe, skill ? skill.i : null), rnd), skill };
  }

  /*
   * 혼자 하기 점수. 숫자 하나에 상대·승패·라운드를 담아 순위를 매기고, config.js의 scoreText가 글로 되돌린다.
   *   승리 = 난이도(수병 1, 함장 2, 토후 3) × 1000 + (60 - 라운드) × 10   → 센 상대가 먼저, 같은 상대면 빠를수록 위
   *   패배 = 난이도 × 100 + 격침한 배 × 10 (0~4척),  공멸 = 난이도 × 100 + 90   → 진 판은 언제나 이긴 판보다 아래
   */
  function toScore(level, over, rounds, sunkFoe) {
    const k = level + 1;
    return over === 0 ? k * 1000 + (60 - Math.min(59, Math.max(1, rounds))) * 10 : k * 100 + (over === 1 ? Math.min(4, sunkFoe) * 10 : 90);
  }

  const api = { SIZE, CELLS, SHOTS, SHIPS, cellsOf, inside, fits, randomFleet, validFleet, newGame, shipAt, isSunk, alive, baitAt, seen, crossCells, squareCells, lineCells, canUse, need, check, resolve, botOrder, toScore };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HAEJEON = api;
})(typeof window !== "undefined" ? window : globalThis);
