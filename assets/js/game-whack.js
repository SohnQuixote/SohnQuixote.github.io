/*
 * 놀이마당 「승호인 잡기」 (데모): 40초 두더지 잡기 (마지막 5초는 토후 연타). 기획: docs/GAME-WHACK.md
 *
 * 한 판의 장면(scene): intro(준비) → run(장독대) → cut(독이 깨지고 토후 등장, 시계 멈춤) → boss(연타) → win | lose → 결과 창
 * 독 아홉 개는 cells[0~8]이고, 한 독에는 한 번에 하나만 산다. 그 하나(e)의 상태(phase)는
 *   (헛들썩 feint는 lid만 하고 사라진다)
 *   lid(뚜껑 들썩) → up(나와 있음) → down(들어감)   또는   up → hit(맞음) → (가짜 임금이면) 아이템이 되어 다시 up
 *
 * 그림은 tools/pixel/whack.py가 만든다 (assets/img/pixel/whack-*.png). 숫자를 고치면 tools/whack_sim.py도 맞춘다.
 */
(function () {
  const C = window.GAME_CORE;
  const GAME = "whack", NAME = "승호인 잡기";

  /* ---------- 숫자 표 (난이도는 여기서 고친다. 시간 = 초) ---------- */
  const N = {
    length: 40,
    // 끝 시각, 새로 나오는 간격, 머무는 시간, 한꺼번에 최대
    stages: [[8, 0.60, 1.05, 3], [18, 0.42, 0.85, 4], [27, 0.31, 0.68, 5], [Infinity, 0.23, 0.55, 6]],
    cheer: ["", "빨라진다!", "더 빨리!", "총공세!"],          // 구간이 바뀔 때 외치는 말
    beat: [0.55, 0.3],                                   // 총공세 심장 박동 간격: 처음 → 토후 직전
    bag: { soldier: 14, gold: 2, duck: 4, feint: 5 },    // 이만큼 담은 주머니에서 하나씩 꺼낸다. 비면 다시 채워 섞는다
    feintFrom: 1,                                        // 헛들썩은 이 구간(0부터 셈)부터. 다른 것 대신이 아니라 덤으로 나온다
    point: { soldier: 1, gold: 3, king: 2, duck: -5 },
    goldStay: 0.75,                                      // 골든이 머무는 시간 배수
    kingAt: [6, 13, 20, 27], kingStay: 1.0, itemStay: 1.4,
    lid: 0.22, down: 0.15, hit: 0.3,
    stuck: 0.35, forgive: 0.3,                           // 헛손질하면 망치가 멈추는 시간, 방금 닫힌 독은 봐주는 시간
    extra: 3, freeze: 3, double: 5,                      // 모래시계, 얼음, 황금 망치
    duckTime: 2,                                         // 덕돌아를 때리면 줄어드는 시간
    boss: { time: 5, hp: 30, step: 5, bonus: 10, maxRate: 12 },   // 5번마다 +1, 항복 +10, 1초에 12번까지만 센다
    cut: 1.25, intro: 0.7, win: 1.9, lose: 1.5, lock: 0.7         // lock: 결과 창이 뜬 직후 연타로 눌리지 않게
  };
  // 이 숫자로 낼 수 있는 점수는 170점 안팎. 올리면 서버 최대 점수(submit_score, 250)도 함께 본다.

  const W = 240, H = 320, SCALE = 3;                     // 그림은 240×320으로 그리고, 글자가 또렷하게 3배로 키운다
  const COLX = [44, 120, 196], ROWY = [152, 230, 308];   // 독 가운데 x, 바닥 y (whack.py와 같다)
  const ROW = { soldier: 0, gold: 1, duck: 2, king: 3 }; // whack-chars.png의 줄
  const ITEMS = ["gong", "clock", "ice", "hammer"];      // whack-items.png의 순서
  const ITEM_NAME = { gong: "징~ 모두 잡기!", clock: `시간 +${N.extra}초!`, ice: "꽁꽁! 멈춰라", hammer: "황금 망치! 점수 두 배" };
  const HAT = 12;                                        // 가짜 임금 그림에서 익선관 높이

  window.UI.renderSubFrame(2, NAME, "game-whack.html");
  const $ = (id) => document.getElementById(id);
  const canvas = $("game"), ctx = canvas.getContext("2d");
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = false;
  const overlay = $("game-overlay"), banner = $("whack-banner"), hall = $("hall-list");
  const stage = canvas.closest(".game-stage");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const load = (n) => { const i = new Image(); i.src = `assets/img/pixel/whack-${n}.png`; return i; };
  const IMG = Object.fromEntries(["bg", "chars", "items", "jar", "hammer", "break", "hole", "emir"].map((n) => [n, load(n)]));

  /* ---------- 효과음 (음 적는 법은 game-core.js renderNotes) ---------- */

  const { tune, ring } = C;
  const SFX = {
    start: tune([523, 659, 784, 1047], 0.1, 0.13, "square", 0.07),
    beat: [{ f: 95, to: 50, d: 0.09, w: "sine", v: 0.34 }, { f: 80, to: 45, at: 0.11, d: 0.09, w: "sine", v: 0.24 }],   // 두근
    faster: tune([659, 880], 0.07, 0.09, "square", 0.06),
    lid: [{ f: 300, to: 240, d: 0.04, w: "triangle", v: 0.07 }],
    hit: [{ f: 900, to: 260, d: 0.08, w: "square", v: 0.08 }, { f: 1200, to: 1500, at: 0.05, d: 0.06, w: "sine", v: 0.1 }],   // 뿅
    gold: [{ f: 900, to: 260, d: 0.08, w: "square", v: 0.08 }, ...tune([1319, 1568, 2093], 0.06, 0.12, "triangle", 0.14).map((n) => ({ ...n, at: n.at + 0.05 }))],
    clang: [{ f: 1900, to: 1700, d: 0.16, w: "square", v: 0.05 }, { f: 2700, d: 0.22, w: "sine", v: 0.07 }],                 // 깡!
    duck: [{ f: 220, to: 110, d: 0.3, w: "sawtooth", v: 0.11 }, { f: 165, to: 82, at: 0.12, d: 0.3, w: "square", v: 0.06 }],
    king: [{ f: 700, to: 1400, d: 0.12, w: "square", v: 0.07 }, ...tune([988, 1319], 0.07, 0.1, "triangle", 0.13).map((n) => ({ ...n, at: n.at + 0.12 }))],
    gong: [{ f: 196, to: 180, d: 1.1, w: "triangle", v: 0.26 }, { f: 294, to: 280, d: 0.9, w: "sine", v: 0.14 }, { f: 523, d: 0.5, w: "sine", v: 0.07 }],
    clock: tune([880, 1175, 880, 1175], 0.07, 0.08, "triangle", 0.13),
    ice: tune([2093, 1760, 2349, 2794], 0.05, 0.2, "sine", 0.08),
    hammer: tune([523, 784, 1047, 1568], 0.06, 0.12, "square", 0.07),
    rumble: [0, 0.12, 0.24, 0.36].map((at) => ({ f: 70, to: 45, at, d: 0.13, w: "sawtooth", v: 0.16 })),
    smash: [2400, 1850, 3100, 1400, 2700, 950].map((f, i) => ({ f, to: f * 0.6, at: i * 0.035, d: 0.13, w: "square", v: 0.05 })),
    emir: [{ f: 98, d: 0.18, w: "triangle", v: 0.28 }, { f: 98, at: 0.2, d: 0.18, w: "triangle", v: 0.28 }, { f: 147, to: 131, at: 0.4, d: 0.4, w: "sawtooth", v: 0.1 }],
    tap: [{ f: 420, to: 210, d: 0.06, w: "square", v: 0.08 }],
    win: [...tune([523, 659, 784, 1047, 784, 1047, 1319], 0.11, 0.17, "square", 0.07), ...ring(0.66, 0.12)],
    laugh: tune([262, 220, 262, 220, 196], 0.13, 0.11, "sawtooth", 0.08)
  };
  const sfx = C.sfx(SFX);

  const BEST = `best:${GAME}:${N.length}`;                // 한 판 길이가 바뀌면 최고 기록을 새로 시작한다
  const BEST_KILL = `best:${GAME}-boss:${N.boss.hp}`;      // 토후 체력이 바뀌면 토벌 기록도 새로

  /* ---------- 상태 ---------- */

  let state = "ready";                                   // ready | play | paused | over (화면)
  let scene, sceneT;                                     // 장면과 그 장면에서 흐른 시간
  let cells, closedAt, score, clock, end, nextSpawn, bag, kings, drops;   // clock = 흐른 시간, end = 끝나는 시각(모래시계로 늘어난다)
  let frozenT, doubleT, stuckT, swing, floats, shakeT, animT, sayT, count, boss;
  let lossT;                                             // 시간이 깎였을 때 시간 막대가 번쩍이는 동안
  let level, beatT;                                      // 지금 구간(0~3), 다음 박동까지 남은 시간

  function newGame() {
    cells = Array(9).fill(null); closedAt = Array(9).fill(-9);
    score = 0; clock = 0; end = N.length; nextSpawn = 0.5; bag = [];
    kings = [...N.kingAt]; drops = shuffle([...ITEMS]);  // 네 가지가 순서만 바뀌어 한 번씩
    frozenT = doubleT = stuckT = shakeT = animT = sayT = 0;
    swing = null; floats = []; level = 0; beatT = 0; lossT = 0;
    count = { soldier: 0, gold: 0, king: 0, duck: 0, miss: 0 };
    boss = { hp: N.boss.hp, t: 0, taps: [], hurt: 0, time: null };
    setScene("intro"); say("준비!");
    updateHud();
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function setScene(s) { scene = s; sceneT = 0; }
  function say(text, sec) { banner.textContent = text || ""; banner.hidden = !text; sayT = sec || 0; }
  const left = () => Math.max(0, scene === "boss" || scene === "win" || scene === "lose" ? N.boss.time - boss.t : end - clock);
  function updateHud() {
    $("hud-score").textContent = score.toLocaleString();
    $("hud-time").textContent = Math.ceil(left() - 1e-6);
  }
  const float = (n, text, color) => floats.push({ x: COLX[n % 3], y: ROWY[Math.floor(n / 3)] - 74, text, color, t: 0 });

  function gain(kind, n) {
    const p = N.point[kind], got = p > 0 && doubleT > 0 ? p * 2 : p;
    score = Math.max(0, score + got);                    // 0 아래로는 내려가지 않는다 (서버도 음수를 거절한다)
    count[kind]++;
    float(n, (got > 0 ? "+" : "−") + Math.abs(got), got < 0 ? "#ff7a7a" : got > 1 ? "#ffe25a" : "#ffffff");
  }

  /* ---------- 나오기 ---------- */

  function put(kind, stay) {
    const free = cells.map((c, i) => i).filter((i) => !cells[i]);
    if (!free.length) return false;
    cells[free[Math.floor(Math.random() * free.length)]] = { kind, stay, phase: "lid", t: 0 };
    sfx("lid", { gap: 0.05 });
    return true;
  }

  function draw1() {                                     // 주머니에서 하나
    if (!bag.length) bag = shuffle(Object.entries(N.bag).flatMap(([k, n]) => Array(n).fill(k)));
    return bag.pop();
  }

  function spawn() {
    if (kings.length && clock >= kings[0] && put("king", N.kingStay)) kings.shift();
    if (clock < nextSpawn) return;
    const [, gap, stay, most] = N.stages.find((s) => clock < s[0]);
    nextSpawn = clock + gap;
    if (cells.filter((e) => e && e.kind !== "feint" && e.phase !== "hit" && e.phase !== "down").length >= most) return;
    if (cells.every(Boolean)) return;
    let kind = draw1();
    while (kind === "feint") {                           // 뚜껑만 들썩이고 아무도 안 나온다. 곧바로 진짜도 하나 꺼낸다
      if (level >= N.feintFrom) put("feint", 0);
      kind = draw1();
    }
    put(kind, stay * (kind === "gold" ? N.goldStay : 1));
  }

  // 구간이 바뀌면 외치고, 마지막 구간(총공세)에는 점점 빨라지는 심장 박동
  function urge(dt) {
    const now = N.stages.findIndex((s) => clock < s[0]);
    if (now !== level) { level = now; say(N.cheer[level], 0.7); sfx("faster"); }
    if (level < N.stages.length - 1 || (beatT -= dt) > 0) return;
    const from = N.stages[level - 1][0], q = Math.min(1, (clock - from) / (end - N.boss.time - from));
    beatT = N.beat[0] + (N.beat[1] - N.beat[0]) * q;
    sfx("beat");
  }

  function live(e, n, dt) {
    e.t += dt;
    if (e.kind === "feint") { if (e.t >= N.lid) cells[n] = null; }   // closedAt을 남기지 않아서, 속아서 치면 헛손질이 된다
    else if (e.phase === "lid" && e.t >= N.lid) { e.phase = "up"; e.t = 0; e.age = 0; }
    else if (e.phase === "up") {
      e.age += dt;
      if (frozenT > 0) e.t -= dt;                        // 얼어 있는 동안 머무는 시간이 줄지 않는다
      if (e.t >= e.stay) { e.phase = "down"; e.t = 0; }
    } else if (e.phase === "down" && e.t >= N.down) { cells[n] = null; closedAt[n] = clock; }
    else if (e.phase === "hit" && e.t >= N.hit) {
      if (e.drop) { cells[n] = { kind: "item", item: e.drop, stay: N.itemStay, phase: "up", t: 0, age: 0 }; }
      else { cells[n] = null; closedAt[n] = clock; }
    }
  }

  /* ---------- 치기 ---------- */

  function knock(e) { e.phase = "hit"; e.t = 0; }

  function whack(n) {
    if (scene !== "run" || stuckT > 0) return;
    const e = cells[n];
    swing = { n, t: 0 };
    if (!e) {
      if (clock - closedAt[n] < N.forgive) return;       // 간발의 차로 놓친 것은 벌하지 않는다
      stuckT = N.stuck; count.miss++; sfx("clang"); float(n, "깡!", "#cfd6e6");
      return;
    }
    if (e.phase !== "up") return;                        // 뚜껑이 들썩일 때 치는 것도 봐준다
    if (e.kind === "item") { cells[n] = null; closedAt[n] = clock; useItem(e.item); return; }
    gain(e.kind, n); knock(e);
    if (e.kind === "duck") {                             // 시간도 깎는다. 5초 아래로 남으면 바로 토후 차례가 된다 (step)
      end -= N.duckTime; lossT = 0.6;
      sfx("duck"); say(`무엄하다! 시간 −${N.duckTime}초`, 0.9); shakeT = 0.25;
    }
    else if (e.kind === "king") { e.drop = drops.pop(); sfx("king"); say("들켰다!", 0.8); }
    else sfx(e.kind === "gold" ? "gold" : "hit");
  }

  function useItem(item) {
    sfx(item); say(ITEM_NAME[item], 1.1);
    if (item === "clock") end += N.extra;
    else if (item === "ice") frozenT = N.freeze;
    else if (item === "hammer") doubleT = N.double;
    else {                                               // 징: 덕돌아와 아이템만 남는다. 가짜 임금은 점수만 준다
      shakeT = 0.2;
      cells.forEach((e, n) => { if (e && e.phase === "up" && N.point[e.kind] > 0) { gain(e.kind, n); knock(e); } });
    }
  }

  function tapBoss() {
    if (scene !== "boss") return;
    const now = performance.now();
    boss.taps = boss.taps.filter((t) => now - t < 1000);
    if (boss.taps.length >= N.boss.maxRate) return;      // 자동 클릭 막기
    boss.taps.push(now);
    boss.hp--; boss.hurt = 0.09; swing = { boss: true, t: 0, dx: Math.random() * 16 - 8 };
    const done = N.boss.hp - boss.hp;
    sfx("tap", { rate: 1 + done / N.boss.hp });
    if (done % N.boss.step === 0) { score++; floats.push({ x: 24 + done * 2, y: 122, text: "+1", color: "#ffe25a", t: 0 }); }
    if (boss.hp <= 0) {
      // 화면이 그려지는 사이에 친 것까지 재서 기록이 1/60초 단위로 뭉치지 않게 한다
      boss.time = Math.max(0.01, Math.min(N.boss.time, boss.t + Math.min(0.05, Math.max(0, (now - last) / 1000))));
      score += N.boss.bonus; sfx("win"); setScene("win");
      say(`토벌 성공! ${boss.time.toFixed(2)}초`);
      floats.push({ x: 120, y: 130, text: "+" + N.boss.bonus, color: "#ffe25a", t: -0.5 });
    }
    updateHud();
  }

  /* ---------- 진행 ---------- */

  function step(dt) {
    animT += dt; sceneT += dt;
    if (sayT > 0 && (sayT -= dt) <= 0) say("");
    if (swing && (swing.t += dt) > 0.16) swing = null;
    shakeT = Math.max(0, shakeT - dt); lossT = Math.max(0, lossT - dt);
    floats.forEach((f) => { f.t += dt; });
    floats = floats.filter((f) => f.t < 0.7);

    if (scene === "intro") { if (sceneT >= N.intro) { say(""); setScene("run"); } }
    else if (scene === "run") {
      clock += dt;
      stuckT = Math.max(0, stuckT - dt); doubleT = Math.max(0, doubleT - dt); frozenT = Math.max(0, frozenT - dt);
      cells.forEach((e, n) => { if (e) live(e, n, dt); });
      spawn(); urge(dt);
      if (end - clock <= N.boss.time) {                  // 남은 시간 5초: 나와 있던 것은 모두 달아나고 토후 차례
        clock = end - N.boss.time;
        cells.fill(null); frozenT = doubleT = stuckT = 0; swing = null;
        setScene("cut"); say("우르르…"); sfx("rumble");
      }
    } else if (scene === "cut") {                        // 시계는 멈춰 있다
      const p = cutPart(sceneT), was = cutPart(sceneT - dt);
      if (p !== was) {
        if (p === 1) { say("와장창!"); sfx("smash"); shakeT = 0.3; }
        if (p === 2) { say("덕돌침략자들을 소멸하라!"); sfx("emir"); shakeT = 0.35; }
      }
      if (sceneT >= N.cut) { setScene("boss"); say("마구 쳐라!", 1); }
    } else if (scene === "boss") {
      boss.t += dt; boss.hurt = Math.max(0, boss.hurt - dt);
      if (boss.t >= N.boss.time) { boss.t = N.boss.time; setScene("lose"); say("껄껄껄! 다음에 또 보자"); sfx("laugh"); }
    } else if (sceneT >= N[scene]) finish();
    updateHud();
  }
  const cutPart = (t) => (t < 0.42 ? 0 : t < 0.8 ? 1 : 2);   // 0 금 감, 1 터짐, 2 토후가 솟음

  /* ---------- 그리기 ---------- */

  const cut = (img, col, row, w, h, x, y, top = 0, hh = h) => {   // 그림표의 한 칸에서 top부터 hh 높이만 그린다
    if (hh > 0) ctx.drawImage(img, col * w, row * h + top, w, hh, Math.round(x), Math.round(y), w, hh);
  };

  function text(s, x, y, size, color, align = "center") {
    ctx.font = `900 ${size}px "Noto Serif KR", sans-serif`; ctx.textAlign = align; ctx.lineJoin = "round";
    ctx.lineWidth = size / 4; ctx.strokeStyle = "#1b1420"; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }

  function burst(x, y, r, color) {
    ctx.lineCap = "butt";
    [["#1b1420", 4, 0], [color, 2, 1]].forEach(([c, w, d]) => {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
      for (let a = 0; a < 8; a++) {
        const cx = Math.cos((a * Math.PI) / 4), sy = Math.sin((a * Math.PI) / 4);
        ctx.moveTo(x + cx * (r * 0.55 + d), y + sy * (r * 0.55 + d)); ctx.lineTo(x + cx * (r - d), y + sy * (r - d));
      }
      ctx.stroke();
    });
  }

  function drawCell(n) {
    const e = cells[n], cx = COLX[n % 3], by = ROWY[Math.floor(n / 3)], jx = cx - 26, jy = by - 42;
    ctx.fillStyle = "rgba(60,54,48,.35)"; ctx.beginPath(); ctx.ellipse(cx + 1, by - 1, 26, 4, 0, 0, 7); ctx.fill();
    if (!e || e.phase === "lid") {
      const wob = e ? (Math.floor(e.t * 30) % 2 ? 1 : -1) : 0;
      cut(IMG.jar, 0, 0, 52, 44, jx + wob, jy);
      if (e) {                                           // 들썩 표시
        ctx.strokeStyle = "#1b1420"; ctx.lineWidth = 1.2; ctx.beginPath();
        for (const s of [-1, 1]) { ctx.moveTo(cx + s * 26, jy + 1); ctx.lineTo(cx + s * 30, jy - 4); ctx.moveTo(cx + s * 27, jy + 7); ctx.lineTo(cx + s * 32, jy + 6); }
        ctx.stroke();
      }
      return;
    }
    cut(IMG.jar, 1, 0, 52, 44, jx, jy);
    const item = e.kind === "item", full = item ? 22 : 34;
    let up = 1;
    if (e.phase === "up") up = item ? 1 + Math.max(0, Math.sin(Math.min(1, e.age / 0.35) * Math.PI)) * 0.9 : Math.min(1, e.age / 0.08);
    if (e.phase === "down") up = 1 - e.t / N.down;
    if (e.phase === "hit") up = 0.74 - Math.max(0, e.t - 0.16) * 4;
    const rise = Math.max(0, Math.round(full * up)), y = jy + 14 - rise;
    if (item) cut(IMG.items, ITEMS.indexOf(e.item), 0, 24, 24, cx - 12, y, 0, Math.min(24, rise));
    else {
      const f = e.phase === "hit" ? 2 : e.phase === "up" && e.age > 0.12 ? 1 : 0;
      if (e.kind === "king" && e.phase === "hit") {      // 익선관이 벗겨져 날아간다
        cut(IMG.chars, 2, 3, 36, 40, cx - 18, y + HAT, HAT, rise - HAT);
      } else cut(IMG.chars, f, ROW[e.kind], 36, 40, cx - 18, y, 0, Math.min(40, rise));
    }
    cut(IMG.jar, 2, 0, 52, 44, jx, jy);
    if (e.phase === "hit" && e.kind === "king") {
      ctx.save(); ctx.translate(cx + e.t * 70, y + 6 - Math.sin(e.t / N.hit * 2.4) * 34); ctx.rotate(e.t * 9);
      ctx.drawImage(IMG.chars, 0, 3 * 40, 36, HAT, -18, -HAT / 2, 36, HAT); ctx.restore();
    }
    if (frozenT > 0 && e.phase === "up") {               // 얼음 막
      ctx.fillStyle = "rgba(170,228,255,.38)"; ctx.fillRect(cx - 17, y, 34, rise);
      ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fillRect(cx - 14, y + 4, 2, 9); ctx.fillRect(cx - 10, y + 4, 1, 5);
    }
    if (e.phase === "hit" && e.t < 0.14) burst(cx, by - 54, 23, e.kind === "duck" ? "#ff7a7a" : e.kind === "soldier" ? "#ffffff" : "#ffe25a");
  }

  function drawBoss() {
    const part = scene === "cut" ? cutPart(sceneT) : 2;
    const risen = part === 2;
    for (let n = 0; n < 9; n++) {
      if (risen && n === 7) continue;                    // 땅구멍 자리
      const popped = scene === "cut" && part === 1 && sceneT > 0.66;
      const wob = part === 0 && !calm.matches ? (Math.floor(sceneT * 28 + n) % 2 ? 1 : -1) : 0;
      cut(IMG.break, risen || popped ? 2 : part, 0, 76, 64, COLX[n % 3] - 38 + wob, ROWY[Math.floor(n / 3)] - 58);
    }
    ctx.fillStyle = "rgba(60,16,20,.27)"; ctx.fillRect(-9, -9, W + 18, H + 18);
    if (risen) {
      let up = 1, f = 0;
      if (scene === "cut") { const q = Math.min(1, (sceneT - 0.8) / 0.36); up = q + Math.sin(q * Math.PI) * 0.08; }
      if (scene === "lose") { up = 1 - Math.max(0, sceneT - 0.6) / 0.6; }
      if (scene === "boss" && boss.hurt > 0) f = 1;
      if (scene === "win") f = 2;
      const jx = 40, jy = 236, rise = Math.max(0, Math.min(112, Math.round(106 * up)));
      const laugh = scene === "lose" ? Math.round(Math.sin(sceneT * 24)) : 0;
      cut(IMG.hole, 0, 0, 160, 64, jx, jy);
      cut(IMG.emir, f, 0, 112, 112, 66 + (f === 1 ? 2 : 0), jy + 40 - rise + laugh + (f === 1 ? 4 : 0), 0, Math.max(0, rise - (f === 1 ? 4 : 0) - laugh));
      cut(IMG.hole, 1, 0, 160, 64, jx, jy);
      if (scene === "cut") {                             // 튀는 흙덩이
        const q = (sceneT - 0.8) / 0.45;
        for (let i = 0; i < 12; i++) {
          const a = Math.PI + (i + 0.5) * Math.PI / 12, r = 50 + q * (40 + i % 3 * 18);
          ctx.fillStyle = "#1b1420"; ctx.fillRect(Math.round(120 + Math.cos(a) * r) - 3, Math.round(266 + Math.sin(a) * r + q * q * 50) - 3, 6, 6);
          ctx.fillStyle = i % 2 ? "#b2b0a0" : "#866042"; ctx.fillRect(Math.round(120 + Math.cos(a) * r) - 2, Math.round(266 + Math.sin(a) * r + q * q * 50) - 2, 4, 4);
        }
      }
    }
    if (scene === "boss" || scene === "win") {           // 체력 막대와 토벌 시간
      ctx.fillStyle = "#1b1420"; ctx.fillRect(29, 66, 182, 12);
      ctx.fillStyle = "#5a4240"; ctx.fillRect(31, 68, 178, 8);
      const w = Math.round((178 * boss.hp) / N.boss.hp);
      ctx.fillStyle = "#d63034"; ctx.fillRect(31, 68, w, 8);
      ctx.fillStyle = "#fa9692"; ctx.fillRect(31, 69, w, 1);
      text(`${(boss.time == null ? boss.t : boss.time).toFixed(2)}초`, 206, 92, 11, "#ffffff", "right");
    }
  }

  // 화면 가장자리 붉은 빛. k = 세기(0~1)
  function glow(k) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 105, W / 2, H / 2, 205);
    g.addColorStop(0, "rgba(214,30,34,0)"); g.addColorStop(1, `rgba(214,30,34,${0.25 + 0.4 * k})`);
    ctx.fillStyle = g; ctx.fillRect(-9, -9, W + 18, H + 18);
  }

  function drawHammer() {
    const gold = doubleT > 0 ? 2 : 0;
    if (!swing) return;
    const down = swing.t < 0.09 ? 1 : 0;
    if (swing.boss) {
      if (down) burst(126, 172, 34, "#ffe25a");
      ctx.drawImage(IMG.hammer, down * 40, 0, 40, 40, 118 + swing.dx, down ? 120 : 100, 80, 80);
    } else {
      const cx = COLX[swing.n % 3], by = ROWY[Math.floor(swing.n / 3)];
      cut(IMG.hammer, gold + down, 0, 40, 40, Math.min(cx - 4, W - 40), by - 78 - (down ? 0 : 12));
    }
  }

  function draw() {
    ctx.save();
    if (shakeT > 0 && !calm.matches) ctx.translate(Math.round(Math.sin(animT * 90) * 3), Math.round(Math.cos(animT * 70) * 2));
    ctx.drawImage(IMG.bg, 0, 0);
    if (scene === "intro" || scene === "run") {
      for (let n = 0; n < 9; n++) drawCell(n);
      if (frozenT > 0) { ctx.fillStyle = "rgba(150,215,255,.16)"; ctx.fillRect(-9, -9, W + 18, H + 18); }
      if (level === N.stages.length - 1) glow(calm.matches ? 0.5 : Math.max(0, beatT / N.beat[0]));
    } else drawBoss();
    if (scene === "boss") glow(calm.matches ? 0.5 : 0.35 + 0.35 * Math.sin(boss.t * 14));
    drawHammer();
    ctx.restore();

    // 남은 시간 막대 (오른쪽 위는 버튼 자리라 비운다)
    const t = left(), hot = t <= N.boss.time + 0.01;
    ctx.fillStyle = "#1b1420"; ctx.fillRect(6, 7, 132, 9);
    ctx.fillStyle = lossT > 0 && Math.floor(lossT * 12) % 2 ? "#ffffff" : "#5a4240"; ctx.fillRect(8, 9, 128, 5);
    ctx.fillStyle = hot ? "#d63034" : "#eab842"; ctx.fillRect(8, 9, Math.round(128 * Math.min(1, t / N.length)), 5);
    // 켜진 아이템
    let x = 6;
    [["hammer", doubleT, N.double, "#eab842"], ["ice", frozenT, N.freeze, "#96d4f0"]].forEach(([k, v, max, c]) => {
      if (v <= 0) return;
      cut(IMG.items, ITEMS.indexOf(k), 0, 24, 24, x, 18);
      ctx.fillStyle = "#1b1420"; ctx.fillRect(x + 26, 28, 34, 6);
      ctx.fillStyle = c; ctx.fillRect(x + 27, 29, Math.round((32 * v) / max), 4);
      x += 66;
    });
    floats.forEach((f) => { if (f.t >= 0) text(f.text, Math.max(20, Math.min(W - 20, f.x)), f.y - f.t * 16, 17, f.color); });
  }

  let last = 0;
  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000) || 0);
    last = ts;
    if (state === "play") step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  /* ---------- 화면 전환 ---------- */

  let lockUntil = 0;                                     // 이때까지는 창의 버튼과 Space가 먹지 않는다
  function show(html) { overlay.innerHTML = html; overlay.hidden = false; overlay.scrollTop = 0; }
  const best = () => Number(C.recall(BEST) || 0);
  const bestKill = () => Number(C.recall(BEST_KILL) || 0);   // 토후 최단 토벌 시간(초). 0이면 기록 없음
  const face = (row, label) => `<li><i class="whack-face" style="--r:${row}"></i>${label}</li>`;

  function ready() {
    newGame(); say("");
    state = "ready";
    show(`
      <h3>${NAME}</h3>
      <ul class="whack-faces">
        ${face(0, "승호인<b>+1</b>")}${face(1, "골든<b>+3</b>")}${face(3, "가짜 임금<b>+2 · 아이템</b>")}${face(2, `덕돌아<b class="is-bad">−5 · −${N.duckTime}초</b>`)}
      </ul>
      <ul class="game-rules">
        <li>${N.length}초 동안 장독에서 나오는 <b>승호인</b>을 누른다</li>
        <li>들썩여도 <b>안 나올 수 있다</b>. 빈 독을 치면 망치가 멈춘다</li>
        <li><b>마지막 ${N.boss.time}초</b>: 토후를 마구 눌러 잡는다 (${N.boss.hp}번)</li>
      </ul>
      <button class="btn primary" type="button" data-act="start">시작 (Space)</button>
      <p class="game-best">내 최고 기록 <b>${best()}</b>점${bestKill() ? ` · 토벌 <b>${bestKill().toFixed(2)}</b>초` : ""}</p>`);
  }

  function play() { C.sound.unlock(); overlay.hidden = true; state = "play"; canvas.focus({ preventScroll: true }); canvas.scrollIntoView({ block: "nearest" }); }
  function start() { newGame(); play(); C.sound.unlock().then(() => sfx("start")); }
  function pause() {
    if (state !== "play") return;
    state = "paused";
    show(`<h3>잠시 멈춤</h3><button class="btn primary" type="button" data-act="resume">계속 (Space)</button>`);
  }
  function togglePause() { if (state === "play") pause(); else if (state === "paused") play(); }

  function finish() {
    if (state === "over") return;
    state = "over"; say("");
    lockUntil = performance.now() + N.lock * 1000;
    const isBest = score > best();
    if (isBest) C.remember(BEST, String(score));
    const kill = boss.time, old = bestKill(), fastest = kill != null && (!old || kill < old);
    if (fastest) C.remember(BEST_KILL, kill.toFixed(3));
    const badge = ' <span class="badge new">최고 기록</span>';
    show(`
      <p class="game-reason"${kill != null ? ' style="color:#ffe08a"' : ""}>${kill != null ? "승호인 토후를 토벌했다!" : `토후를 놓쳤다! 남은 체력 ${boss.hp}`}</p>
      <h3>${score}점${isBest ? badge : ""}</h3>
      ${kill != null ? `<p class="whack-kill">토벌 시간 <b>${kill.toFixed(2)}초</b>${fastest ? badge : ` <small>내 최고 ${old.toFixed(2)}초</small>`}</p>` : ""}
      <ul class="whack-faces">
        ${face(0, `승호인<b>${count.soldier}</b>`)}${face(1, `골든<b>${count.gold}</b>`)}${face(3, `가짜 임금<b>${count.king}/${N.kingAt.length}</b>`)}${face(2, `덕돌아<b class="${count.duck ? "is-bad" : ""}">${count.duck}</b>`)}
      </ul>
      <p class="game-stats">${count.duck ? `덕돌아를 때린 횟수 ${count.duck} (불경죄)` : "덕돌아를 한 번도 때리지 않았다 (충신)"} · 헛손질 ${count.miss}</p>
      ${C.submitHtml()}
      <div class="game-actions">
        <button class="btn" type="button" data-act="start">다시 하기 (Space)</button>
        <a class="btn" href="${C.bragUrl(`[놀이마당] ${NAME} ${score}점${kill != null ? ` · 토후 토벌 ${kill.toFixed(2)}초` : ""}`)}">자유게시판에 자랑하기</a>
      </div>`);
    C.bindSubmit(overlay, GAME, score, () => C.loadHall(hall, GAME, 7, 10));
  }

  /* ---------- 입력 ---------- */

  const locked = () => performance.now() < lockUntil;
  overlay.addEventListener("click", (e) => {             // 토후를 연타하던 손가락이 결과 창을 누르는 것을 막는다
    if (locked()) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  overlay.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b) ({ start, resume: play })[b.dataset.act]();
  });

  // 숫자패드는 독 배치와 같은 모양, 숫자패드가 없으면 QWE / ASD / ZXC
  const KEYS = {};
  ["Numpad7 Numpad8 Numpad9 Numpad4 Numpad5 Numpad6 Numpad1 Numpad2 Numpad3", "KeyQ KeyW KeyE KeyA KeyS KeyD KeyZ KeyX KeyC"]
    .forEach((row) => row.split(" ").forEach((k, i) => { KEYS[k] = i; }));
  addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const go = e.code === "Space" || e.code === "Enter";
    if (state === "play" && (go || e.code in KEYS)) {
      if (!e.repeat) { if (e.code in KEYS) whack(KEYS[e.code]); tapBoss(); }
    } else if (go) {
      if (e.repeat || locked()) { e.preventDefault(); return; }
      if (e.target.closest && e.target.closest("a, button")) return;     // 버튼에 포커스가 있으면 그 버튼이 눌린다
      if (state === "ready" || state === "over") start(); else if (state === "paused") play();
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state !== "play" && state !== "paused") return;
      togglePause();
    } else return;
    e.preventDefault();
  });

  stage.addEventListener("pointerdown", (e) => {
    if (state !== "play" || e.target.closest("button, a") || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (scene === "boss") { tapBoss(); return; }         // 토후는 아무 데나 쳐도 맞는다
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    if (x < 0 || x >= W || y < 72 || y >= H) return;     // 하늘을 누른 것은 세지 않는다
    whack(Math.floor(x / 80) + 3 * (y < ROWY[0] + 6 ? 0 : y < ROWY[1] + 6 ? 1 : 2));
  });

  C.pauseOnBlur(pause);
  C.setupStage(stage, { sound: true, ratio: W / H, orientation: "portrait", onPause: togglePause });

  ready();
  C.loadHall(hall, GAME, 7, 10);
  requestAnimationFrame(loop);

  // 테스트·디버그용 (화면 동작에는 쓰지 않음)
  window.__whack = { SFX, N, step, draw, start, whack, tapBoss, best, bestKill, hold() { state = "test"; }, resume() { state = "play"; },
    get s() { return { state, scene, cells, score, clock, end, count, boss, frozenT, doubleT, stuckT, drops, left: left() }; } };
})();
