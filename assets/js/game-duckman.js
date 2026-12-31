/*
 * 놀이마당 「덕맨」 (데모): 팩맨을 오마주한 미로 술래잡기. 기획: docs/GAME-DUCKMAN.md
 * 덕돌아를 움직여 엽전을 모두 모으면 클리어(맵 한 장 = 한 판), 방울이에게 세 번 잡히면 끝.
 *
 * 움직임의 기본: 덕돌아도 방울이도 "지금 칸(cx, cy) + 방향(dir) + 다음 칸까지 간 정도(p, 0~1)"로 산다.
 * 방향은 칸 한가운데(p = 0)에서만 정하므로 담에 끼거나 어긋나는 일이 없다.
 *
 * 그림·길은 tools/pixel/duckman.py가 만든다 (assets/img/pixel/duckman-*.png, assets/js/duckman-map.js).
 */
(function () {
  const C = window.GAME_CORE, MAP = window.DUCKMAN_MAP;
  const GAME = "duckman", NAME = "덕맨";

  /* ---------- 숫자 표 (난이도는 여기서 고친다. 속도 = 1초에 가는 칸 수, 시간 = 초) ---------- */
  const N = {
    lives: 3,
    duckSpeed: 5.8,
    // 조작감: 누른 방향을 기억하는 시간(초), 모퉁이를 지나친 뒤에도 꺾어 주는 거리·미리 꺾는 거리(칸),
    // 꺾을 때 그림이 따라붙는 시간(초), 밀기로 인정하는 거리(px)와 방향이 뚜렷해야 하는 정도
    memory: 0.6, lateTurn: 0.5, earlyTurn: 0.35, glide: 0.08, swipe: 10, swipeClear: 1.3,
    bellSpeed: 4.6, bellSpeedLate: 5, lateCoins: 40,   // 엽전이 40개 아래로 남으면 방울이가 빨라진다
    scaredSpeed: 3, tunnelSpeed: 3, eyesSpeed: 12,
    scaredTime: 7, blinkTime: 2,
    release: [0, 2, 6, 10],                              // 방울이가 선물상자에서 나오는 시각
    phases: [7, 14, 7, 14, 5, 14, 5],                           // 흩어지기 → 쫓기 → … (끝나면 계속 쫓기)
    ambush: 4, shy: 6, moody: 8,                         // 솔방울 앞지르는 칸, 금방울 부끄러운 거리, 밤방울 변덕 주기
    hit: 0.62,                                           // 이 거리(칸)보다 가까우면 닿은 것
    ready: 1.6, eatPause: 0.45, dying: 1.4, clear: 1.6,
    coin: 10, bell: 50, catch: [200, 400, 800, 1600],
    allFour: 3000, allFourPause: 1.5,                    // 방울 한 번에 넷을 다 잡으면 "메리 크리스마스"
    streak: { gap: 1, every: 20, step: 100, cap: 500 },  // 1초 넘게 안 쉬고 먹으면 20개마다 +100, +200, … (최대 +500)
    snackTime: 9,
    snacks: [{ at: 40, item: 2, score: 100 }, { at: 80, item: 3, score: 300 }, { at: 120, item: 4, score: 500 }],
    lifeBonus: 500, timeLimit: 180, timeBonus: 10        // 클리어: 남은 목숨 × 500 + (180 − 걸린 초) × 10
  };
  // 이 숫자로 낼 수 있는 최고 점수는 33,000 미만. 올리면 서버 최대 점수(submit_score, 35000)도 함께 본다.

  const T = 16, SPR = 20, TOP = 32;                      // 한 칸, 캐릭터 그림, 위쪽 목숨 줄 (픽셀)
  const COLS = MAP.rows[0].length, ROWS = MAP.rows.length;
  const W = COLS * T, H = ROWS * T + TOP;
  const DIR = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
  const BACK = { R: "L", L: "R", U: "D", D: "U" };
  const ORDER = "RLUD";                                  // 그림 파일의 방향 순서
  const DOOR = [9, 8], HOME_Y = 10;                      // 선물상자 문 앞 칸, 상자 안 높이
  const BELLS = [
    { name: "홍방울", corner: [17, 1], homeX: 9 },
    { name: "솔방울", corner: [1, 1], homeX: 9 },
    { name: "금방울", corner: [1, 18], homeX: 8.1 },
    { name: "밤방울", corner: [17, 18], homeX: 9.9 }
  ];

  window.UI.renderSubFrame(2, NAME, "game-duckman.html");
  const $ = (id) => document.getElementById(id);
  const canvas = $("game"), ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;
  const overlay = $("game-overlay"), banner = $("duck-banner"), hall = $("hall-list");
  const stage = canvas.closest(".game-stage");

  const load = (n) => { const i = new Image(); i.src = `assets/img/pixel/duckman-${n}.png`; return i; };
  const IMG = { map: load("map"), duck: load("duckdol"), bells: load("bells"), items: load("items") };

  /* ---------- 효과음 (음 적는 법은 game-core.js renderNotes) ---------- */

  const { tune, ring } = C;
  const SFX = {
    start: tune([392, 523, 659, 587, 784], 0.13, 0.16, "square", 0.07),
    coinA: [{ f: 520, to: 700, d: 0.055, w: "square", v: 0.045 }],     // 엽전은 두 음을 번갈아 "또각또각"
    coinB: [{ f: 700, to: 520, d: 0.055, w: "square", v: 0.045 }],
    bell: [...ring(0, 0.16), ...ring(0.12, 0.13), ...ring(0.24, 0.1)],
    warn: [{ f: 988, d: 0.06, w: "triangle", v: 0.09 }],               // 겁먹음이 풀리기 직전 똑딱
    snack: tune([659, 880, 1175], 0.06, 0.1, "triangle", 0.16),
    catch: [{ f: 330, to: 1320, d: 0.2, w: "square", v: 0.08 }, { f: 1568, at: 0.2, d: 0.14, w: "triangle", v: 0.16 }],
    caught: [{ f: 620, to: 90, d: 0.75, w: "sawtooth", v: 0.09 }, { f: 110, to: 55, at: 0.75, d: 0.3, w: "triangle", v: 0.22 }],
    over: tune([392, 330, 262, 196], 0.18, 0.24, "triangle", 0.18),
    streak: tune([784, 988, 1319], 0.05, 0.1, "square", 0.07),
    // 넷 다 잡기: 새로 지은 짧은 겨울 가락 + 방울
    xmas: [...tune([784, 1047, 988, 1047, 1319, 1175, 1568], 0.13, 0.2, "triangle", 0.15), ...ring(0, 0.1), ...ring(0.39, 0.1), ...ring(0.78, 0.13)],
    clear: [...tune([523, 659, 784, 1047, 784, 1047], 0.12, 0.18, "square", 0.07), ...ring(0.72, 0.14)]
  };
  const sfx = C.sfx(SFX);

  /* ---------- 길 ---------- */

  const wrap = (x) => (x + COLS) % COLS;                 // 양옆 통로는 이어진다
  const isRoad = (x, y) => "._o".includes((MAP.rows[y] || "")[wrap(x)] || "#");
  const canGo = (e, d) => isRoad(e.cx + DIR[d][0], e.cy + DIR[d][1]);

  // 문 앞까지의 거리 (모든 칸). 잡힌 방울이가 가장 짧은 길로 돌아갈 때 쓴다.
  const homeDist = (() => {
    const dist = { [DOOR]: 0 }, q = [DOOR];
    while (q.length) {
      const [x, y] = q.shift();
      for (const d of ORDER) {
        const n = [wrap(x + DIR[d][0]), y + DIR[d][1]];
        if (isRoad(...n) && dist[n] == null) { dist[n] = dist[[x, y]] + 1; q.push(n); }
      }
    }
    return dist;
  })();

  /* ---------- 상태 ---------- */

  let state = "ready";                                   // ready | play | paused | over (화면)
  let scene, sceneT;                                     // play 안의 장면: intro | run | eat | dying | clear
  let duck, bells, coins, total, eaten, score, lives, clock, runT, phase, phaseT, scaredT, chain, caught, snack, floats, animT, streak, streakT, bestStreak, allFours;

  function newGame() {
    coins = new Map();
    MAP.rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === "." || c === "o") coins.set(y * COLS + x, c); }));
    total = coins.size;
    eaten = 0; score = 0; lives = N.lives; clock = 0; caught = 0; animT = 0; bestStreak = 0; allFours = 0;
    floats = []; snack = null;
    placeAll();
  }

  // 판 시작과 잡힌 뒤: 엽전은 그대로 두고 모두 제자리로
  function placeAll() {
    duck = { cx: MAP.start[0], cy: MAP.start[1], dir: "L", p: 0, moving: false, bite: 0, ox: 0, oy: 0 };
    press = null;
    bells = BELLS.map((b, i) => ({
      i, cx: DOOR[0], cy: DOOR[1], dir: "L", p: 0, scared: false,
      mode: i === 0 ? "out" : "home",                    // home → leave → out → (잡히면) eyes → enter → leave
      x: b.homeX, y: HOME_Y
    }));
    runT = 0; phase = 0; phaseT = N.phases[0]; scaredT = 0; chain = 0; streak = 0; streakT = 0;
    setScene("intro", N.ready);
    say("준비!");
    updateHud();
  }

  function setScene(s, t) { scene = s; sceneT = t || 0; }
  function say(text) { banner.textContent = text || ""; banner.hidden = !text; }
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  function updateHud() {
    $("hud-score").textContent = score.toLocaleString();
    $("hud-coins").textContent = coins.size;
    $("hud-time").textContent = mmss(clock);
  }

  // 덕돌아는 꺾는 순간의 어긋남(ox, oy)이 0으로 줄어들며 부드럽게 따라붙는다
  const duckPos = () => { const [x, y] = pos(duck); return [x + duck.ox, y + duck.oy]; };
  const pos = (e) => (e.mode && e.mode !== "out" && e.mode !== "eyes"
    ? [e.x, e.y] : [e.cx + DIR[e.dir][0] * e.p, e.cy + DIR[e.dir][1] * e.p]);
  const float = (x, y, text) => floats.push({ x, y, text, t: 0 });

  /* ---------- 움직임 ---------- */

  // dist칸 만큼 나아간다. 칸 한가운데마다 decide(e)가 다음 방향을 정하고, false면 멈춘다.
  function advance(e, dist, decide) {
    while (dist > 1e-9) {
      if (e.p === 0 && decide(e) === false) return false;
      const go = Math.min(dist, 1 - e.p);
      e.p += go; dist -= go;
      if (e.p > 1 - 1e-9) {
        e.cx = wrap(e.cx + DIR[e.dir][0]); e.cy += DIR[e.dir][1]; e.p = 0;
        if (e.onCell) e.onCell();
      }
    }
    return true;
  }

  function turnBack(e) {
    if (e.p > 0) { e.cx = wrap(e.cx + DIR[e.dir][0]); e.cy += DIR[e.dir][1]; e.p = 1 - e.p; }
    e.dir = BACK[e.dir];
  }

  /* 방향 입력은 두 가지로 나눠 기억한다.
   *   press: 방금 누른(민) 방향. 0.6초 동안만 기억해서, 한참 뒤 엉뚱한 곳에서 꺾이지 않게 한다.
   *   held : 지금 누르고 있는 방향들(마지막에 누른 것이 앞). 길이 열리는 칸마다 꺾는다.
   * press가 늘 먼저다. 그래서 →를 누른 채 ↑를 톡 치면 위로 꺾고, 다음 길에서 다시 오른쪽으로 간다. */
  let press = null;
  let heldKeys = [], swipeDir = null, swipe = null;
  const held = () => (swipeDir ? [swipeDir, ...heldKeys] : heldKeys);
  function steer(d) { press = { d, t: N.memory }; }

  // 꺾는 칸으로 옮기고, 그림은 있던 자리에서부터 따라오게 한다
  function cutCorner(cx, cy, d) {
    const [x, y] = duckPos();
    Object.assign(duck, { cx, cy, dir: d, p: 0, justCut: true });
    duck.ox = x - cx; duck.oy = y - cy;
    press = null;
  }

  function moveDuck(dt) {
    const k = Math.max(0, 1 - dt / N.glide);
    duck.ox = Math.abs(duck.ox * k) < 0.02 ? 0 : duck.ox * k;
    duck.oy = Math.abs(duck.oy * k) < 0.02 ? 0 : duck.oy * k;

    if (press && duck.p > 0) {
      const d = press.d, next = { cx: wrap(duck.cx + DIR[duck.dir][0]), cy: duck.cy + DIR[duck.dir][1] };
      if (d === duck.dir) press = null;
      else if (d === BACK[duck.dir]) { turnBack(duck); press = null; }                       // 뒤로 돌기는 언제든
      else if (duck.p <= N.lateTurn && canGo(duck, d)) cutCorner(duck.cx, duck.cy, d);       // 조금 늦게 눌러도 꺾는다
      else if (1 - duck.p <= N.earlyTurn && canGo(next, d)) cutCorner(next.cx, next.cy, d);  // 모퉁이 직전이면 바로 꺾는다
    }
    duck.moving = advance(duck, N.duckSpeed * dt, (e) => {
      if (e.justCut) { e.justCut = false; return true; }                 // 방금 꺾었으면 누르고 있던 키가 덮어쓰지 않게
      if (press && canGo(e, press.d)) { e.dir = press.d; press = null; }
      else {
        const d = held().find((h) => h !== BACK[e.dir] && canGo(e, h));
        if (d) e.dir = d;
      }
      return canGo(e, e.dir);
    });
    if (press && (press.t -= dt) <= 0) press = null;
    if (duck.moving) duck.bite += dt * 14;
    // 칸의 절반을 넘어서면 그 칸의 것을 먹는다
    const half = duck.p > 0.5 ? DIR[duck.dir] : [0, 0];
    eatAt(wrap(duck.cx + half[0]), duck.cy + half[1]);
  }

  function eatAt(x, y) {
    if (snack && snack.x === x && snack.y === y) {
      score += snack.score; sfx("snack"); float(x, y, "+" + snack.score); snack = null;
    }
    const key = y * COLS + x, c = coins.get(key);
    if (!c) return;
    coins.delete(key); eaten++;
    if (c === "o") {
      score += N.bell; scaredT = N.scaredTime; chain = 0; sfx("bell");
      float(x, y, "딸랑!");
      bells.forEach((b) => {
        if (b.mode === "eyes" || b.mode === "enter") return;
        if (b.mode === "out" && !b.scared) turnBack(b);
        b.scared = true;
      });
    } else {
      score += N.coin;
      sfx(eaten % 2 ? "coinA" : "coinB", { rate: 1 + Math.min(streak, 100) / 200 });   // 이어 먹을수록 음이 높아진다
    }
    // 쉬지 않고 먹기
    streak++; streakT = N.streak.gap; bestStreak = Math.max(bestStreak, streak);
    if (streak % N.streak.every === 0) {
      const got = Math.min(N.streak.cap, (streak / N.streak.every) * N.streak.step);
      score += got; sfx("streak");
      float(x, y - 0.8, `${streak}연속 +${got}`);
    }
    const s = N.snacks.find((k) => k.at === eaten);
    if (s) snack = { ...s, x: MAP.snack[0], y: MAP.snack[1], t: N.snackTime };
  }

  // 방울이마다 노리는 칸 (성격)
  function target(b) {
    const corner = BELLS[b.i].corner;
    if (phase < N.phases.length && phase % 2 === 0) return corner;       // 흩어지는 시간
    const ahead = [duck.cx + DIR[duck.dir][0] * N.ambush, duck.cy + DIR[duck.dir][1] * N.ambush];
    const at = [duck.cx, duck.cy];
    if (b.i === 1) return ahead;
    if (b.i === 2) return Math.hypot(b.cx - duck.cx, b.cy - duck.cy) < N.shy ? corner : at;
    if (b.i === 3) return Math.floor(runT / N.moody) % 2 ? ahead : at;
    return at;
  }

  function decideBell(b) {
    if (b.mode === "eyes") {
      if (b.cx === DOOR[0] && b.cy === DOOR[1]) return false;
      b.dir = [...ORDER].filter((d) => canGo(b, d)).sort((a, c) => near(a) - near(c))[0];
      return true;
    }
    function near(d) { return homeDist[[wrap(b.cx + DIR[d][0]), b.cy + DIR[d][1]]]; }
    const ways = [...ORDER].filter((d) => d !== BACK[b.dir] && canGo(b, d));
    if (b.scared) { b.dir = ways[Math.floor(Math.random() * ways.length)]; return true; }
    const [tx, ty] = target(b);
    const far = (d) => Math.hypot(b.cx + DIR[d][0] - tx, b.cy + DIR[d][1] - ty);
    b.dir = ways.sort((a, c) => far(a) - far(c))[0];
    return true;
  }

  // 상자 안팎을 드나들 때: 담과 상관없이 (tx, ty)로 곧장. 다 가면 true
  function glide(b, tx, ty, dist) {
    const dx = tx - b.x, dy = ty - b.y, len = Math.hypot(dx, dy);
    if (len <= dist) { b.x = tx; b.y = ty; return true; }
    b.x += (dx / len) * dist; b.y += (dy / len) * dist;
    b.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U");
    return false;
  }

  function moveBell(b, dt) {
    const base = coins.size <= N.lateCoins ? N.bellSpeedLate : N.bellSpeed;
    if (b.mode === "home") {
      b.dir = "D"; b.y = HOME_Y + Math.sin(runT * 5 + b.i) * 0.08;
      if (runT >= N.release[b.i]) b.mode = "leave";
    } else if (b.mode === "leave") {
      const d = 3 * dt;
      if (Math.abs(b.x - DOOR[0]) > 0.01) glide(b, DOOR[0], b.y, d);
      else if (glide(b, DOOR[0], DOOR[1], d)) Object.assign(b, { mode: "out", cx: DOOR[0], cy: DOOR[1], p: 0, dir: Math.random() < 0.5 ? "L" : "R" });
    } else if (b.mode === "enter") {
      if (glide(b, DOOR[0], HOME_Y, 6 * dt)) b.mode = "leave";
    } else if (b.mode === "eyes") {
      if (!advance(b, N.eyesSpeed * dt, decideBell)) Object.assign(b, { mode: "enter", x: DOOR[0], y: DOOR[1] });
    } else {
      const inTunnel = b.cy === HOME_Y && (b.cx < 3 || b.cx > COLS - 4);
      advance(b, (b.scared ? N.scaredSpeed : inTunnel ? N.tunnelSpeed : base) * dt, decideBell);
    }
  }

  /* ---------- 진행 ---------- */

  function step(dt) {
    animT += dt;
    floats.forEach((f) => { f.t += dt; });
    floats = floats.filter((f) => f.t < 0.9);
    if (scene !== "run") {
      sceneT -= dt;
      if (sceneT > 0) return;
      if (scene === "intro") { say(""); setScene("run"); }
      else if (scene === "eat") { say(""); setScene("run"); }
      else if (scene === "dying") { if (lives <= 0) end(false); else placeAll(); }
      else if (scene === "clear") end(true);
      return;
    }

    clock += dt; runT += dt;
    // 겁먹은 동안에는 흩어지기·쫓기 시계가 멈춘다
    if (scaredT > 0) {
      const tick = Math.ceil(scaredT * 3);
      scaredT -= dt;
      if (scaredT > 0 && scaredT < N.blinkTime && Math.ceil(scaredT * 3) !== tick) sfx("warn");
      if (scaredT <= 0) bells.forEach((b) => { b.scared = false; });
    } else if (phase < N.phases.length && (phaseT -= dt) <= 0) {
      phaseT = N.phases[++phase];
      bells.forEach((b) => { if (b.mode === "out") turnBack(b); });
    }
    if (snack && (snack.t -= dt) <= 0) snack = null;
    if (streakT > 0 && (streakT -= dt) <= 0) streak = 0;

    moveDuck(dt);
    bells.forEach((b) => moveBell(b, dt));
    updateHud();
    if (!coins.size) { setScene("clear", N.clear); sfx("clear"); say("클리어!"); return; }

    const [dx, dy] = duckPos();
    for (const b of bells) {
      if (b.mode !== "out") continue;
      const [x, y] = pos(b);
      if (Math.hypot(x - dx, y - dy) > N.hit) continue;
      if (b.scared) {
        const got = N.catch[Math.min(chain++, 3)];
        score += got; caught++; sfx("catch");
        float(x, y, "+" + got);
        b.scared = false; b.mode = "eyes";
        // 칸 사이에서 잡혀도 그대로 다음 칸까지 간 뒤 집으로 방향을 잡는다
        if (chain === 4) {
          score += N.allFour; allFours++;
          say(`메리 크리스마스! +${N.allFour.toLocaleString()}`); sfx("xmas");
        }
        updateHud(); setScene("eat", chain === 4 ? N.allFourPause : N.eatPause);
      } else {
        lives--; snack = null; sfx("caught");
        setScene("dying", N.dying);
      }
      return;
    }
  }

  /* ---------- 그리기 ---------- */

  function put(img, col, row, size, x, y) {              // x, y = 칸 좌표. 통로 끝에서는 반대편에도 그린다
    const px = Math.round(x * T + T / 2 - size / 2), py = Math.round(y * T + T / 2 - size / 2) + TOP;
    for (const sx of [px, px - W, px + W])
      if (sx > -size && sx < W) ctx.drawImage(img, col * size, row * size, size, size, sx, py, size, size);
  }

  function draw() {
    ctx.fillStyle = "#100e1c";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(IMG.map, 0, TOP);
    const blink = Math.floor(animT * 4) % 2;
    if (scene === "clear" && blink) { ctx.fillStyle = "rgba(255,240,190,.16)"; ctx.fillRect(0, TOP, W, H - TOP); }
    coins.forEach((c, key) => {
      if (c === "o" && blink && scene === "run") return; // 황금 방울은 깜빡여서 눈에 띄게
      put(IMG.items, c === "o" ? 1 : 0, 0, T, key % COLS, Math.floor(key / COLS));
    });
    if (snack && (snack.t > 2 || blink)) put(IMG.items, snack.item, 0, T, snack.x, snack.y);

    if (scene !== "dying" && scene !== "clear") bells.forEach((b) => {
      const [x, y] = pos(b), foot = Math.floor(animT * 6) % 2, d = ORDER.indexOf(b.dir);
      if (b.mode === "eyes" || b.mode === "enter") put(IMG.bells, 4 + d, 4, SPR, x, y);
      else if (b.scared) put(IMG.bells, foot + (scaredT < N.blinkTime && blink ? 2 : 0), 4, SPR, x, y);
      else put(IMG.bells, d * 2 + foot, b.i, SPR, x, y);
    });
    const [x, y] = duckPos();
    // 기억하고 있는 방향을 작은 화살표로: 입력이 먹었는지 바로 보인다
    const next = press ? press.d : held()[0];
    if (next && next !== duck.dir && (scene === "run" || scene === "intro")) {
      const [ax, ay] = DIR[next], px = Math.round((x + ax * 0.9) * T + T / 2), py = Math.round((y + ay * 0.9) * T + T / 2) + TOP;
      ctx.fillStyle = "#fff3c4";
      for (let i = 0; i < 4; i++) {
        const w = 7 - i * 2, s = i;
        if (ax) ctx.fillRect(px + ax * s, py - (w >> 1), 1, w); else ctx.fillRect(px - (w >> 1), py + ay * s, w, 1);
      }
    }
    if (scene === "dying") put(IMG.duck, Math.min(3, Math.max(0, Math.floor((1 - sceneT / N.dying) * 5) - 1)), 4, SPR, x, y);
    else put(IMG.duck, scene === "intro" ? 0 : Math.floor(duck.bite) % 4, ORDER.indexOf(duck.dir), SPR, x, y);

    for (let i = 0; i < lives; i++) ctx.drawImage(IMG.duck, SPR, 0, SPR, SPR, 6 + i * 23, 6, SPR, SPR);
    if (scaredT > 0) {                                   // 겁먹은 시간 막대
      ctx.fillStyle = "#2b2f4e"; ctx.fillRect(86, 7, 80, 5);
      ctx.fillStyle = scaredT < N.blinkTime && blink ? "#ffffff" : "#6e9cf6";
      ctx.fillRect(86, 7, Math.round((80 * scaredT) / N.scaredTime), 5);
    }
    ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
    if (streak >= 5) {                                   // 남은 시간이 줄수록 흐려진다
      ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, streakT / N.streak.gap);
      ctx.fillStyle = "#ffe08a"; ctx.fillText(`${streak}연속`, 126, 25);
      ctx.globalAlpha = 1;
    }
    floats.forEach((f) => {
      const fx = Math.max(16, Math.min(W - 16, f.x * T + 8)), fy = Math.round(f.y * T + TOP - 5 - f.t * 14);
      ctx.fillStyle = "#000"; ctx.fillText(f.text, fx + 1, fy + 1);
      ctx.fillStyle = "#ffe08a"; ctx.fillText(f.text, fx, fy);
    });
  }

  let last = 0;
  function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (state === "play") step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  /* ---------- 화면 전환 ---------- */

  function show(html) { overlay.innerHTML = html; overlay.hidden = false; overlay.scrollTop = 0; }
  const best = () => Number(C.recall("best:" + GAME) || 0);

  function ready() {
    newGame(); say("");
    state = "ready";
    show(`
      <div class="duckman-vs">
        <img class="game-portrait" src="assets/img/pixel/duckdol-portrait.png" alt="덕돌아"><b>VS</b>
        <img class="game-portrait" src="assets/img/pixel/bell-portrait.png" alt="방울이">
      </div>
      <h3>${NAME}</h3>
      <ul class="game-rules">
        <li><b>엽전을 모두</b> 먹으면 클리어 (방향키·밀기)</li>
        <li>방울이에게 세 번 잡히면 끝</li>
        <li><b>황금 방울</b>: ${N.scaredTime}초 역전, 넷 다 잡으면 <b>+${N.allFour.toLocaleString()}</b></li>
        <li>쉬지 않고 먹으면 <b>${N.streak.every}개마다</b> 보너스</li>
        <li>빨리 깰수록, 목숨이 남을수록 보너스</li>
      </ul>
      <button class="btn primary" type="button" data-act="start">시작 (Space)</button>
      <p class="game-best">내 최고 기록 <b>${best().toLocaleString()}</b>점</p>`);
  }

  // 시작하면 미로가 화면 밖으로 잘리지 않게 끌어온다 (게임 위에서는 손가락 스크롤이 막혀 있어서)
  function play() { C.sound.unlock(); overlay.hidden = true; state = "play"; canvas.focus({ preventScroll: true }); canvas.scrollIntoView({ block: "nearest" }); }
  function start() { newGame(); play(); C.sound.unlock().then(() => sfx("start")); }
  function pause() {
    if (state !== "play") return;
    state = "paused"; letGo();
    show(`<h3>잠시 멈춤</h3><button class="btn primary" type="button" data-act="resume">계속 (Space)</button>`);
  }
  function togglePause() { if (state === "play") pause(); else if (state === "paused") play(); }

  function end(cleared) {
    if (state === "over") return;                        // 보너스가 두 번 더해지지 않게
    state = "over"; say(""); letGo();
    if (!cleared) sfx("over");
    const lifeB = cleared ? lives * N.lifeBonus : 0;
    const timeB = cleared ? Math.max(0, N.timeLimit - Math.floor(clock)) * N.timeBonus : 0;
    score += lifeB + timeB;
    updateHud();
    const isBest = score > best();
    if (isBest) C.remember("best:" + GAME, String(score));
    show(`
      <p class="game-reason"${cleared ? ' style="color:#ffe08a"' : ""}>${cleared ? "엽전을 모두 모았다!" : `방울이에게 잡혔다! 남은 엽전 ${coins.size}개`}</p>
      <h3>${score.toLocaleString()}점${isBest ? ' <span class="badge new">최고 기록</span>' : ""}</h3>
      <p class="game-stats">시간 ${mmss(clock)} · 엽전 ${eaten}/${total} · 잡은 방울이 ${caught}</p>
      <p class="game-stats">최고 ${bestStreak}연속${allFours ? ` · 메리 크리스마스 ×${allFours}` : ""}</p>
      ${cleared ? `<p class="game-stats">목숨 보너스 +${lifeB.toLocaleString()} · 시간 보너스 +${timeB.toLocaleString()}</p>` : ""}
      ${C.submitHtml()}
      <div class="game-actions">
        <button class="btn" type="button" data-act="start">다시 하기 (Space)</button>
        <a class="btn" href="${C.bragUrl(`[놀이마당] ${NAME} ${score.toLocaleString()}점${cleared ? " 클리어" : ""}`)}">자유게시판에 자랑하기</a>
      </div>`);
    C.bindSubmit(overlay, GAME, score, () => C.loadHall(hall, GAME, 7, 10));
  }

  /* ---------- 입력 ---------- */

  overlay.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b) ({ start, resume: play })[b.dataset.act]();
  });

  const KEYS = { ArrowRight: "R", KeyD: "R", ArrowLeft: "L", KeyA: "L", ArrowUp: "U", KeyW: "U", ArrowDown: "D", KeyS: "D" };
  addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS[e.code]) {                                  // e.code라서 한글 입력 상태에서도 WASD가 된다
      if (state !== "play") return;
      if (!e.repeat) {
        const d = KEYS[e.code];
        heldKeys = [d, ...heldKeys.filter((h) => h !== d)];
        steer(d);
      }
    } else if (e.code === "Space" || e.code === "Enter") {
      if (e.target.closest && e.target.closest("a, button")) return;     // 버튼에 포커스가 있으면 그 버튼이 눌린다
      if (state === "ready" || state === "over") start(); else if (state === "paused") play();
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state !== "play" && state !== "paused") return;
      togglePause();
    } else return;
    e.preventDefault();
  });

  addEventListener("keyup", (e) => {
    const d = KEYS[e.code];
    if (!d || !heldKeys.includes(d)) return;
    heldKeys = heldKeys.filter((h) => h !== d);
    // ←를 누른 채 →를 잠깐 눌렀다 떼면 다시 ←로 돌아선다
    if (!press && heldKeys[0] === BACK[duck.dir]) steer(heldKeys[0]);
  });
  function letGo() { heldKeys = []; swipeDir = null; swipe = null; press = null; }
  addEventListener("blur", () => { heldKeys = []; });    // 창을 옮기면 keyup이 오지 않는다

  // 밀기: 손가락을 떼지 않고도 계속 방향을 바꿀 수 있다. 화면 아래 빈 곳에서 밀어도 된다.
  stage.addEventListener("pointerdown", (e) => {
    if (state === "play" && !swipe && !e.target.closest("button")) swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener("pointermove", (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    const big = Math.max(Math.abs(dx), Math.abs(dy)), small = Math.min(Math.abs(dx), Math.abs(dy));
    if (big < N.swipe || big < small * N.swipeClear) return;             // 너무 짧거나 비스듬하면 더 움직일 때까지 기다린다
    const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U");
    if (d !== swipeDir) { swipeDir = d; steer(d); }
    swipe.x = e.clientX; swipe.y = e.clientY;
  });
  const release = (e) => { if (swipe && e.pointerId === swipe.id) { swipe = null; swipeDir = null; } };
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);

  C.pauseOnBlur(pause);
  C.setupStage(stage, { sound: true, ratio: W / H, orientation: "portrait", onPause: togglePause });

  ready();
  C.loadHall(hall, GAME, 7, 10);
  requestAnimationFrame(loop);

  // 테스트·디버그용 (화면 동작에는 쓰지 않음)
  window.__duckman = { SFX, steer, duckPos, get press() { return press; }, step, draw, start, isRoad, N, get s() { return { state, scene, duck, bells, coins, score, lives, clock, scaredT, snack, caught, bestStreak, allFours }; }, pos,
    hold() { state = "test"; }, resume() { state = "play"; } };
})();
