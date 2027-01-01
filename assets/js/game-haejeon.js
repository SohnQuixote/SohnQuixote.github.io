/*
 * 놀이마당 「덕돌해전」 화면. 규칙과 봇은 haejeon-rules.js, 둘이 하는 대전의 방과 통신은 haejeon-match.js, 기획은 docs/GAME-HAEJEON.md.
 *
 * 상태(phase): title(시작 창) → deploy(함대 배치) → play(명령 고르기 ↔ busy면 포격 장면) → over(결과) ↔ look(끝난 바다 보기)
 *   대전(net이 있을 때)은 watch(관전)가 더 있고, 판정은 서버가 한다. load()가 받은 판을 보이고 rewind()로 한 라운드 되감아 포격 장면을 튼다.
 * 바다 번호: 0 = 내 바다, 1 = 적의 바다 (game.sides와 같다). main이 큰 판에 보이는 바다, 작은 판은 나머지.
 *
 * 화면은 game.sides를 바로 그리지 않고 marks·sunk·(내 배)만 그린다. 판정은 한 번에 끝나지만 화면은 한 발씩 보여 줘야 해서다.
 * 장면이 끝나면 sync()가 game에서 다시 만들어 어긋남이 남지 않는다. 적의 배는 격침되거나 판이 끝날 때만 그린다.
 * 판은 라운드마다 브라우저에 저장한다. 판정을 마친 뒤 장면을 보여 주기 전에 저장하므로 새로고침으로 무를 수 없다.
 *
 * 그림은 tools/pixel/haejeon.py가 만든다 (assets/img/pixel/haejeon-*.png).
 */
(function () {
  const SONGS = window.HAEJEON_MUSIC, H = window.HAEJEON, C = window.GAME_CORE, GAME = "haejeon", NAME = window.SITE.games.find((g) => g.slug === GAME).name;
  const SAVE = "haejeon-save", REC = "haejeon-rec", MUTE = "haejeon-music-off";
  const W = 360, TOP = 20, LEFT = 28, CELL = 32, BH = 346, SCALE = 2;
  const SHELL = 270, CUT = 1150, PAUSE = 550;                      // 장면 길이(1/1000초): 포탄 하나, 컷인, 숨 고르기

  const PIX = "assets/img/pixel/haejeon-";
  const SHIP = [["덕돌대전함", "토후대전함"], ["연꽃항모", "돌고래항모"], ["거북순양함", "철갑순양함"], ["수달잠수함", "주둥이잠수함"], ["국수구축함", "조개구축함"]];
  const ORDER = [
    { name: "견적필살", short: "필살", cut: "otter", help: "십자 모양 5칸을 포격합니다.", how: "적의 바다에서 십자의 가운데 칸을 누르세요." },
    { name: "정찰 비행", short: "정찰", cut: "plane", help: "3×3칸을 들여다봅니다. 맞히지는 않습니다.", how: "적의 바다에서 들여다볼 곳의 가운데를 누르세요." },
    { name: "덕돌무적", short: "무적", fx: 2, help: "이번 라운드에 날아온 포탄을 모두 쳐냅니다. 정찰은 막지 못합니다.", how: "이번 라운드에 날아온 포탄을 모두 쳐냅니다." },
    { name: "어뢰", short: "어뢰", ship: 3, help: "한 줄로 나아가 처음 만난 배를 맞힙니다.", how: "출발할 판 끝 쪽을 누르세요. 위아래 끝은 세로줄, 양옆 끝은 가로줄입니다." },
    { name: "미끼", short: "미끼", fx: 4, help: "내 바다에 국수 두 접시를 띄웁니다. 맞으면 적에게 명중으로 보이고, 다음 라운드에 들통납니다. 포탄이 들지 않습니다.", how: "내 바다의 빈 칸 두 곳을 누르세요. 포탄은 그대로 4발입니다." }
  ];
  const LEVEL = [
    { name: "승호인 수병", desc: "아무 데나 쏘다가 맞으면 둘레를 쏜다" },
    { name: "승호인 함장", desc: "한 칸씩 건너 찾고 줄을 따라 쏜다" },
    { name: "승호인 토후", desc: "배가 있을 만한 자리를 모두 계산한다" }
  ];

  window.UI.renderSubFrame(2, NAME, "game-haejeon.html");
  const $ = (id) => document.getElementById(id);
  const canvas = $("game"), mini = $("hj-mini"), stage = canvas.closest(".game-stage"), overlay = $("game-overlay"), cutBox = $("hj-cut");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  canvas.width = W * SCALE; canvas.height = BH * SCALE;
  mini.width = mini.height = 320;
  const big = canvas.getContext("2d"), small = mini.getContext("2d");
  const load = (n) => { const i = new Image(); i.onload = () => { dirty = true; }; i.src = PIX + n + ".png"; return i; };
  let dirty = true;
  const IMG = { fleet: load("fleet"), fx: load("fx") };
  ["otter", "plane", "seungho", "chef", "flag"].forEach((n) => load("cut-" + n));     // 컷인이 늦게 뜨지 않게 미리 받아 둔다

  /* ---------- 효과음 (음 적는 법은 game-core.js renderNotes) ---------- */

  const { tune, ring } = C;
  const noise = (f, to, d, v, at) => ({ f, to, d, v, at: at || 0, w: "noise" });
  const low = (f, to, d, v, at) => ({ f, to, d, v, at: at || 0, w: "sine" });
  const boomNotes = (v, at) => [noise(2600, 120, 0.42, v, at), low(150, 38, 0.38, v * 1.3, at), noise(6000, 2000, 0.05, v * 0.6, at)];   // 쾅: 터지는 소리 + 낮은 울림 + 첫 파열음
  const SFX = {
    pick: [{ f: 1040, d: 0.03, w: "square", v: 0.04 }, noise(5000, 2500, 0.03, 0.05)], undo: [{ f: 620, to: 420, d: 0.06, w: "square", v: 0.04 }],
    bad: [{ f: 180, to: 130, d: 0.09, w: "square", v: 0.06 }, { f: 170, to: 120, at: 0.11, d: 0.11, w: "square", v: 0.06 }],
    place: [noise(1100, 300, 0.2, 0.16), low(210, 90, 0.16, 0.22)], turn: [{ f: 420, to: 640, d: 0.07, w: "triangle", v: 0.14 }, noise(2000, 900, 0.06, 0.05)],
    go: [{ f: 147, d: 0.85, w: "sawtooth", v: 0.07 }, { f: 220, d: 0.85, w: "sawtooth", v: 0.05 }, { f: 147, at: 0.95, d: 0.5, w: "sawtooth", v: 0.07 }, { f: 220, at: 0.95, d: 0.5, w: "sawtooth", v: 0.05 }],   // 뱃고동 두 번
    fire: [0, 0.07, 0.15, 0.24].flatMap((at, i) => boomNotes(0.13 - i * 0.015, at)),                       // 네 포문이 잇달아
    fall: [{ f: 1900, to: 620, d: 0.14, w: "sine", v: 0.05 }], foeFall: [{ f: 1300, to: 380, d: 0.14, w: "sine", v: 0.07 }],   // 포탄이 떨어지는 휘파람
    hit: boomNotes(0.24), hurt: [...boomNotes(0.26), { f: 880, at: 0.1, d: 0.06, w: "square", v: 0.04 }, { f: 880, at: 0.2, d: 0.06, w: "square", v: 0.04 }],   // 내 배가 맞으면 경보가 섞인다
    miss: [noise(900, 3200, 0.14, 0.12), noise(3000, 500, 0.3, 0.1, 0.1), low(340, 110, 0.14, 0.1)],         // 솟았다 쏟아지는 물보라
    block: [...ring(0, 0.1), { f: 1500, to: 2600, d: 0.12, w: "triangle", v: 0.12 }, noise(7000, 3000, 0.06, 0.08)],
    scout: [0, 0.16, 0.32].map((at) => ({ f: 1480, d: 0.13, at, w: "sine", v: 0.12 })), foeScout: [0, 0.16, 0.32].map((at) => ({ f: 740, d: 0.13, at, w: "sine", v: 0.13 })),
    torp: [{ f: 240, to: 420, d: 0.07, w: "triangle", v: 0.13 }, noise(700, 1500, 0.08, 0.05)],
    // 어명마다 다른 소리. 배 순서와 같다
    order0: [{ f: 90, to: 210, d: 0.22, w: "sawtooth", v: 0.13 }, { f: 210, to: 70, at: 0.22, d: 0.5, w: "sawtooth", v: 0.15 }, noise(900, 2600, 0.24, 0.09), noise(2600, 300, 0.5, 0.12, 0.22), ...boomNotes(0.16, 0.66)],   // 수달의 포효
    order1: [...Array.from({ length: 16 }, (_, i) => ({ f: 105 + i * 2, at: i * 0.055, d: 0.045, w: "sawtooth", v: 0.08 + 0.1 * Math.sin((i / 15) * Math.PI) })), noise(600, 1200, 0.9, 0.09)],   // 다가왔다 멀어지는 프로펠러
    order2: [...ring(0, 0.14), ...ring(0.28, 0.1), low(98, 92, 0.8, 0.22), ...tune([392, 523, 784], 0.1, 0.25, "triangle", 0.1)],
    order3: [noise(500, 2400, 0.4, 0.12), ...[0.35, 0.6, 0.85].map((at) => ({ f: 1180, to: 1120, at, d: 0.2, w: "sine", v: 0.11 }))],
    order4: [...tune([523, 659, 523, 784], 0.09, 0.08, "square", 0.08), noise(1400, 500, 0.16, 0.16, 0.42), noise(1400, 500, 0.16, 0.13, 0.6)],   // 살금살금, 퐁당퐁당
    foeOrder: [low(82, 78, 0.5, 0.26), ...tune([330, 311, 247], 0.12, 0.2, "sawtooth", 0.055)],
    sink: [...boomNotes(0.26), ...boomNotes(0.2, 0.18), noise(500, 90, 1.0, 0.13, 0.3), ...[0.5, 0.62, 0.72, 0.85, 0.95].map((at, i) => ({ f: 260 + (i % 3) * 110, to: 520 + (i % 3) * 120, at, d: 0.07, w: "sine", v: 0.08 })), ...tune([523, 659, 784, 1047], 0.1, 0.15, "square", 0.045)],   // 꼬르륵
    lost: [...boomNotes(0.26), ...boomNotes(0.2, 0.2), noise(400, 70, 1.1, 0.14, 0.3), ...tune([330, 294, 247, 196], 0.18, 0.24, "triangle", 0.15)],
    bait: tune([784, 622, 784, 622, 466], 0.07, 0.07, "square", 0.08),
    win: [...[0, 0.18, 0.36].map((at) => noise(3000, 1400, 0.08, 0.06, at)), ...tune([659, 784, 880, 1047, 880, 1047, 1319], 0.16, 0.26, "square", 0.05), ...tune([330, 392, 440, 523, 440, 523, 659], 0.16, 0.26, "triangle", 0.1), ...ring(1.0, 0.1), low(110, 105, 0.7, 0.18, 0.96)],
    lose: [...tune([440, 392, 330, 294, 220], 0.26, 0.34, "triangle", 0.15), low(73, 70, 1.3, 0.16, 0.5)],
    draw: [...ring(0, 0.1), ...tune([440, 523, 440, 523, 494], 0.2, 0.26, "triangle", 0.13)]
  };
  const sfx = C.sfx(SFX);
  const music = SONGS.player(C.sound);                                                      // 노래 (악보는 haejeon-music.js)
  music.on = C.recall(MUTE) !== "1";
  // 지금 화면에 맞는 노래로 바꾼다. 화면에 보인 격침만 센다 (판정이 먼저 끝나 결과를 미리 알려 주지 않게)
  function retune() {
    const fight = phase === "play" || phase === "watch", few = fight && sunk.some((s) => s.size >= 3);
    music.play(phase === "title" || phase === "deploy" ? "sail" : fight ? "battle" : null, few);
    music.soften(busy ? 0.55 : 1);
  }
  const batchim = (w) => (w.charCodeAt(w.length - 1) - 0xac00) % 28 > 0;       // 받침이 있는지
  const eul = (w) => w + (batchim(w) ? "을" : "를");
  const foeOrderName = (i) => (i === 2 ? "토후무적" : ORDER[i].name);

  let phase = "title", game = null, level = 1, busy = false, skip = false, run = 0;    // run: 판을 그만두면 늘어나 남은 장면을 멈춘다
  let main = 1, cursor = 44, hover = -1, focused = false;
  let marks = [[], []], sunk = [new Set(), new Set()], fx = [], shake = 0;
  let cells = [], skill = null, armed = null, torpDir = 0, torpCell = 0;              // 이번 라운드의 명령
  let fleet = [null, null, null, null, null], turned = [false, false, false, false, false], sel = 0, drag = null;
  let stat = null;
  let net = null, sent = false, last = null;                                            // 대전: haejeon-match.js의 창구, 이번 라운드 명령을 보냈는지, 마지막 라운드 결과
  const watching = () => !!net && !!net.view && net.view.watching;

  /* ---------- 저장과 전적 ---------- */

  const read = (key) => { try { return JSON.parse(C.recall(key)); } catch (e) { return null; } };
  function saved() { const s = read(SAVE); return s && s.v === 1 && s.game && s.game.over == null ? s : null; }
  const save = () => C.remember(SAVE, JSON.stringify({ v: 1, game, stat }));
  const record = () => { const r = read(REC); return LEVEL.map((_, i) => Object.assign({ w: 0, l: 0, d: 0, best: 0 }, r && r[i])); };
  function addRecord(key, rounds) {
    const r = record(), me = r[game.level], first = key === "w" && (!me.best || rounds < me.best);
    me[key]++; if (first) me.best = rounds;
    C.remember(REC, JSON.stringify(r)); showRecord();
    return first;
  }
  function showRecord() {
    $("hj-record").innerHTML = record().map((r, i) => `<li><span>${LEVEL[i].name}</span><span>${r.w}승 ${r.l}패 ${r.d}무${r.best ? ` · 최단 ${r.best}라운드` : ""}</span></li>`).join("");
  }

  /* ---------- 그리기 ---------- */

  function sprite(g, i, foe, s, x, y) {
    const w = H.SHIPS[i].n * CELL;
    g.save(); g.translate(x + s.c * CELL, y + s.r * CELL);
    if (s.v) { g.translate(CELL, 0); g.rotate(Math.PI / 2); }
    g.drawImage(IMG.fleet, foe ? 160 : 0, i * CELL, w, CELL, 0, 0, w, CELL);
    g.restore();
  }
  const icon = (g, k, p, x, y, scale, alpha) => {
    const s = CELL * (scale || 1), d = (CELL - s) / 2;
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.drawImage(IMG.fx, k * CELL, 0, CELL, CELL, x + (p % 10) * CELL + d, y + Math.floor(p / 10) * CELL + d, s, s);
    g.globalAlpha = 1;
  };
  const box = (g, p, x, y, color, fill) => {
    const a = x + (p % 10) * CELL, b = y + Math.floor(p / 10) * CELL;
    if (fill) { g.fillStyle = fill; g.fillRect(a + 1, b + 1, CELL - 1, CELL - 1); }
    if (color) { g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(a + 2, b + 2, CELL - 3, CELL - 3); }
  };

  function paintSea(g, sea, x, y, isMain) {
    for (let p = 0; p < 100; p++) { g.fillStyle = (p + Math.floor(p / 10)) % 2 ? "#183c48" : "#143642"; g.fillRect(x + (p % 10) * CELL, y + Math.floor(p / 10) * CELL, CELL, CELL); }
    g.strokeStyle = "#1e4854"; g.lineWidth = 1; g.beginPath();                          // 짧은 물결
    for (let k = 0; k < 60; k++) { const a = x + ((k * 73) % 300) + 4, b = y + ((k * 127) % 306) + 8; g.moveTo(a, b); g.quadraticCurveTo(a + 3, b - 4, a + 6, b); g.quadraticCurveTo(a + 9, b - 4, a + 12, b); }
    g.stroke();
    g.strokeStyle = "#2a545e"; g.beginPath();
    for (let i = 0; i <= 10; i++) { g.moveTo(x + i * CELL + 0.5, y); g.lineTo(x + i * CELL + 0.5, y + 320); g.moveTo(x, y + i * CELL + 0.5); g.lineTo(x + 320, y + i * CELL + 0.5); }
    g.stroke();

    const ships = phase === "deploy" ? fleet : game ? game.sides[sea].ships : [];
    ships.forEach((s, i) => {
      if (!s || (phase === "deploy" && drag && drag.i === i && drag.at)) return;
      const down = sunk[sea].has(i), show = sea === 0 || down || phase === "look" || phase === "over" || watching();
      if (!show) return;
      g.globalAlpha = down ? 0.55 : sea === 1 ? 0.75 : 1; sprite(g, i, sea === 1, s, x, y); g.globalAlpha = 1;
    });
    (marks[sea] || []).forEach((m, p) => {
      if (m === "empty") { g.fillStyle = "#a8c878"; g.fillRect(x + (p % 10) * CELL + 13, y + Math.floor(p / 10) * CELL + 13, 6, 6); }
      else if (m === "hit") icon(g, 0, p, x, y);
      else if (m === "miss") icon(g, 1, p, x, y);
      else if (m === "sunk") icon(g, 7, p, x, y);
      else if (m === "spot") icon(g, 3, p, x, y);
      else if (m === "bait") icon(g, sea === 0 ? 4 : 5, p, x, y);
      else if (m === "baithit") { icon(g, 4, p, x, y); icon(g, 0, p, x, y, 0.55); }
    });

    if (phase === "play" && !busy && game) {                                                     // 고른 명령 미리 보기
      if (sea === 1) {
        if (skill && skill.i === 0) H.crossCells(skill.at).forEach((p) => box(g, p, x, y, "#e24c2c", "rgba(226,76,44,.35)"));
        if (skill && skill.i === 1) H.squareCells(skill.at).forEach((p) => box(g, p, x, y, "#a8c878", "rgba(168,200,120,.22)"));
        if (skill && skill.i === 3) {
          const l = H.lineCells(skill.at); l.forEach((p) => box(g, p, x, y, null, "rgba(232,176,78,.28)"));
          g.save(); g.translate(x + (l[0] % 10) * CELL + 16, y + Math.floor(l[0] / 10) * CELL + 16); g.rotate([0, Math.PI, Math.PI / 2, -Math.PI / 2][torpDir]);
          g.fillStyle = "#e8b04e"; g.beginPath(); g.moveTo(13, 0); g.lineTo(-7, -10); g.lineTo(-7, 10); g.fill(); g.restore();
        }
        cells.forEach((p) => icon(g, 6, p, x, y));
      } else if (armed === 4 || (skill && skill.i === 4)) (skill ? skill.at : []).forEach((p) => icon(g, 4, p, x, y));
    }
    if (phase === "deploy" && drag && drag.at) {
      const ok = H.fits(fleet, drag.i, drag.at);
      H.cellsOf(drag.i, drag.at).forEach((p) => box(g, p, x, y, ok ? "#a8c878" : "#e24c2c", ok ? null : "rgba(226,76,44,.3)"));
      g.globalAlpha = 0.85; sprite(g, drag.i, false, drag.at, x, y); g.globalAlpha = 1;
    }
    if (!isMain) return;
    if (!busy && (phase === "play" || phase === "deploy")) {
      if (armed === 3 && (hover >= 0 || focused)) {                                        // 누르기 전에 어느 줄이 될지 보여 준다
        const p = hover >= 0 ? hover : cursor, col = nearDir(p) >= 2;
        H.lineCells({ axis: col ? "c" : "r", line: col ? p % 10 : Math.floor(p / 10) }).forEach((q) => box(g, q, x, y, null, "rgba(232,176,78,.16)"));
      }
      if (hover >= 0 && !drag) box(g, hover, x, y, null, "rgba(236,214,174,.16)");
      if (focused) box(g, cursor, x, y, "#a8c878");
    }
    const now = performance.now();
    fx = fx.filter((f) => now < f.t + f.d);
    for (const f of fx) {
      const k = Math.max(0, Math.min(1, (now - f.t) / f.d));
      if (f.sea !== sea || now < f.t) continue;
      if (f.kind === "aim") icon(g, 6, f.p, x, y, 2 - k, k);
      else icon(g, f.icon, f.p, x, y, 1 + Math.sin(k * Math.PI) * 0.7, f.fade ? 1 - k * k : 1);
    }
  }

  function draw() {
    requestAnimationFrame(draw);
    if (!dirty && !fx.length && !shake) return;
    dirty = false;
    big.setTransform(SCALE, 0, 0, SCALE, 0, 0); big.imageSmoothingEnabled = false;
    big.fillStyle = "#28282a"; big.fillRect(0, 0, W, BH);
    big.font = '12px "Noto Sans KR", sans-serif'; big.fillStyle = phase === "play" && !busy && main === 1 && (armed === 3 || (skill && skill.i === 3)) ? "#ffe08a" : "#c8a472"; big.textAlign = "center"; big.textBaseline = "middle";
    for (let i = 0; i < 10; i++) { big.fillText("가나다라마바사아자차"[i], LEFT + i * CELL + 16, 11); big.fillText(i + 1, 14, TOP + i * CELL + 17); }
    if (shake > 0) { shake = calm.matches ? 0 : shake - 1; big.translate((shake % 3 - 1) * 2, (shake % 2) * 2); }
    paintSea(big, phase === "deploy" ? 0 : main, LEFT, TOP, true);
    big.strokeStyle = phase !== "deploy" && main === 1 ? "#e24c2c" : "#c8a472"; big.lineWidth = 2; big.strokeRect(LEFT - 1, TOP - 1, 322, 322);
    if (phase !== "deploy" && !$("hj-foot").hidden) { small.setTransform(1, 0, 0, 1, 0, 0); small.imageSmoothingEnabled = false; paintSea(small, 1 - main, 0, 0, false); }
    if (shake || fx.length) dirty = true;
  }

  /* ---------- 글과 단추 ---------- */

  const say = (t) => { $("hj-say").textContent = t; };
  const tip = (t) => { $("hj-tip").textContent = t; };
  const shipHtml = (i, foe, k, cls) => `<i class="hj-ship ${cls || ""}" style="--i:${i};--f:${foe ? 1 : 0};--n:${H.SHIPS[i].n};--k:${k}"></i>`;
  // 어명 그림의 style. 잠수함은 도감 그림에서 잘라 쓸 수 없어 배 조각(hj-ship)으로 따로 그린다
  const orderIcon = (o) => (o.cut ? `background-image:url(${PIX}cut-${o.cut}.png)` : `background-image:url(${FX_URL[o.fx]})`);
  const FX_URL = {};
  function cutIcons() {                                                                  // 표시 그림을 한 칸씩 잘라 둔다
    for (const k of [2, 4, 5]) FX_URL[k] = C.canvas(32, 32, (g) => g.drawImage(IMG.fx, -32 * k, 0)).toDataURL();
    FX_URL.sub = C.canvas(96, 32, (g) => g.drawImage(IMG.fleet, 0, -96)).toDataURL();
    FX_URL.foeSub = C.canvas(96, 32, (g) => g.drawImage(IMG.fleet, -160, -96)).toDataURL();
  }
  const iconStyle = (i) => (i === 3 ? `background-image:url(${FX_URL.sub})` : orderIcon(ORDER[i]));

  const quota = () => H.need(game.sides[1], skill ? skill.i : null);
  function refresh() {
    dirty = true; retune();
    const dep = phase === "deploy";
    $("hj-deploy").hidden = !dep; $("hj-foot").hidden = $("hj-orders").hidden = dep;
    if (dep) return refreshDeploy();
    if (!game) return;
    if (!busy) $("hj-round").textContent = `${game.round}라운드`;                          // 장면이 끝나야 다음 라운드로 넘긴다
    const n = quota(), left = n - cells.length;
    $("hj-ammo").textContent = phase === "play" && !busy ? "포탄 " + "●".repeat(left > 0 ? left : 0) + "○".repeat(Math.max(0, H.SHOTS - Math.max(0, left))) : "";
    const me = game.sides[watching() ? main : 0];                                        // 관전자에게는 보고 있는 바다의 어명을 보여 준다
    [...$("hj-orders").children].forEach((b, i) => {
      const can = H.canUse(me, i), gone = H.isSunk(me, i) && !me.used[i], on = armed === i || (skill && skill.i === i);
      b.disabled = phase !== "play" || busy || sent || !can;
      b.classList.toggle("is-on", !!on); b.setAttribute("aria-pressed", String(!!on));
      b.lastElementChild.textContent = busy || can ? ORDER[i].short : gone ? "침몰" : "씀";
      b.title = `${ORDER[i].name} (${SHIP[i][0]}): ${ORDER[i].help}`;
      b.setAttribute("aria-label", b.title + (can ? "" : gone ? " 배가 침몰했습니다." : " 이미 썼습니다."));
    });
    $("hj-mini-name").textContent = net ? `${net.name(1 - main)}의 바다 ⇄` : main === 1 ? "내 바다 (눌러서 크게)" : "적의 바다 (눌러서 크게)";
    $("hj-left").innerHTML = H.SHIPS.map((_, i) => shipHtml(i, !watching() || main === 1, 0.4, sunk[watching() ? main : 1].has(i) ? "is-sunk" : "")).join("");
    $("hj-left").title = "적의 함대. 격침한 배는 어둡게 보입니다";
    $("hj-turn").hidden = !(phase === "play" && !busy && !sent && skill && skill.i === 3);
    if (net && !busy && phase !== "look") $("hj-ammo").textContent = watching() ? `${net.name(main)}의 바다` : sent ? "명령 보냄" : $("hj-ammo").textContent;
    const fire = $("hj-fire");
    if (phase === "look") { fire.disabled = false; fire.textContent = "결과 보기"; }
    else if (busy) { fire.disabled = true; fire.textContent = "포격 중"; }
    else if (phase === "watch") { fire.disabled = true; fire.textContent = "관전 중"; }
    else if (sent) { fire.disabled = true; fire.textContent = "상대 기다리는 중"; }
    else if (armed != null) { fire.disabled = true; fire.textContent = armed === 4 ? `빈 칸 ${2 - (skill ? skill.at.length : 0)}곳 고르기` : "자리 고르기"; }
    else { fire.disabled = left > 0; fire.textContent = left > 0 ? `포탄 ${left}발 더` : "발사!"; }
  }

  // game에서 화면에 보일 것을 다시 만든다
  function sync() {
    const me = game.sides[0], foe = game.sides[1];
    const own = (side) => side.shot.map((v, p) => {                                      // 배와 미끼를 다 아는 쪽이 보는 표시
      const b = H.baitAt(side, p), ship = H.shipAt(side, p);
      if (b) return v ? "baithit" : "bait";
      return v ? (ship >= 0 ? (H.isSunk(side, ship) ? "sunk" : "hit") : "miss") : "";
    });
    marks = [own(me), watching() ? own(foe) : foe.view ? foe.view.slice() : H.seen(foe)];
    sunk = [me, foe].map((s) => new Set(H.SHIPS.map((_, i) => i).filter((i) => H.isSunk(s, i))));
  }

  /* ---------- 함대 배치 ---------- */

  function deploy(lv) {
    level = lv; phase = "deploy"; game = null; busy = false; run++;
    fleet = [null, null, null, null, null]; turned = turned.map(() => false); sel = 0; drag = null; marks = [[], []]; sunk = [new Set(), new Set()];
    overlay.hidden = true; cutBox.hidden = true;
    $("hj-round").textContent = "함대 배치"; $("hj-ammo").textContent = "";
    $("hj-tray").innerHTML = H.SHIPS.map((s, i) => `<button type="button" data-i="${i}">${shipHtml(i, false, 0.6)}<span>${SHIP[i][0]} ${s.n}칸</span></button>`).join("");
    tip("배를 바다로 끌어다 놓으세요. 놓은 배를 한 번 누르면 돌아갑니다.");
    refresh(); show2();
  }
  const show2 = () => { canvas.focus({ preventScroll: true }); stage.scrollIntoView({ block: "nearest" }); };
  function refreshDeploy() {
    [...$("hj-tray").children].forEach((b, i) => { b.classList.toggle("is-on", i === sel); b.classList.toggle("is-placed", !!fleet[i]); b.setAttribute("aria-pressed", String(i === sel)); });
    const left = fleet.filter((s) => !s).length, go = $("hj-go");
    go.disabled = left > 0; go.textContent = left ? `${left}척 남음` : "출항!";
  }
  const describe = (i) => `${SHIP[i][0]}의 어명은 「${ORDER[i].name}」. ${ORDER[i].help}`;
  const keepIn = (i, s) => ({ v: s.v, r: Math.max(0, Math.min(s.r, 10 - (s.v ? H.SHIPS[i].n : 1))), c: Math.max(0, Math.min(s.c, 10 - (s.v ? 1 : H.SHIPS[i].n))) });
  function place(i, s) {
    if (!H.fits(fleet, i, s)) { sfx("bad"); tip("그 자리에는 놓을 수 없습니다. 다른 배와 겹칩니다."); refresh(); return false; }
    const fresh = !fleet[i];
    fleet[i] = s; turned[i] = s.v; sfx("place"); tip(describe(i));
    if (fresh) { const next = fleet.findIndex((f) => !f); sel = next < 0 ? i : next; } else sel = i;
    refresh(); return true;
  }
  // 누른 칸을 축으로 돌린다. 좁으면 가까운 자리로 조금 밀어 본다
  function rotate(i, pivot) {
    const s = fleet[i];
    if (!s) { turned[i] = !turned[i]; sfx("turn"); tip(`${eul(SHIP[i][0])} ${turned[i] ? "세로" : "가로"}로 놓습니다. 바다를 눌러 주세요.`); return; }
    const k = pivot == null ? 0 : s.v ? Math.floor(pivot / 10) - s.r : (pivot % 10) - s.c;
    const base = s.v ? { r: s.r + k, c: s.c - k, v: false } : { r: s.r - k, c: s.c + k, v: true };
    for (let d = 0; d < 10; d++) for (const [a, b] of [[0, d], [0, -d], [d, 0], [-d, 0]]) {
      const t = keepIn(i, { r: base.r + a, c: base.c + b, v: base.v });
      if (H.fits(fleet, i, t)) { fleet[i] = t; turned[i] = t.v; sel = i; sfx("turn"); tip(describe(i)); refresh(); return; }
    }
    sfx("bad"); tip("돌릴 자리가 없습니다. 먼저 배를 옮겨 주세요.");
  }

  function cellAt(e) {
    const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W - LEFT, y = ((e.clientY - r.top) / r.height) * BH - TOP;
    return x < 0 || y < 0 || x >= 320 || y >= 320 ? -1 : Math.floor(y / CELL) * 10 + Math.floor(x / CELL);
  }
  // 끌고 있는 배의 자리. 손가락이 잡은 칸(grab)이 그대로 손가락 밑에 오게 한다
  function dragTo(p) {
    const v = drag.v, r = Math.floor(p / 10) - (v ? drag.grab : 0), c = (p % 10) - (v ? 0 : drag.grab);
    drag.at = keepIn(drag.i, { r, c, v });
  }
  $("hj-tray").addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button"); if (!b || phase !== "deploy") return;
    const i = Number(b.dataset.i); sel = i; tip(describe(i));
    if (b.hasPointerCapture && b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
    drag = { i, v: turned[i], grab: Math.floor(H.SHIPS[i].n / 2), start: -2, at: null, moved: false };
    refresh();
  });
  $("hj-tray").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && phase === "deploy") { sel = Number(b.dataset.i); tip(describe(sel)); refresh(); } });
  function deployDown(p) {
    const i = fleet.findIndex((s, k) => s && H.cellsOf(k, s).includes(p));
    if (i >= 0) { const s = fleet[i]; sel = i; drag = { i, v: s.v, grab: s.v ? Math.floor(p / 10) - s.r : (p % 10) - s.c, start: p, at: null, moved: false }; refresh(); return; }
    if (fleet[sel]) { const n = fleet.findIndex((f) => !f); if (n < 0) return; sel = n; }
    drag = { i: sel, v: turned[sel], grab: 0, start: -1, at: null, moved: true };
    dragTo(p); dirty = true;
  }
  addEventListener("pointermove", (e) => {
    if (drag) {
      const p = cellAt(e);
      if (p < 0) { if (drag.at) { drag.at = null; dirty = true; } return; }
      if (p !== drag.start) drag.moved = true;
      if (drag.moved) { dragTo(p); dirty = true; }
    } else if (e.pointerType === "mouse") { const p = e.target === canvas ? cellAt(e) : -1; if (p !== hover) { hover = p; dirty = true; } }
  });
  addEventListener("pointerup", () => {
    if (!drag) return;
    const d = drag; drag = null; dirty = true;
    if (d.at) place(d.i, d.at); else if (d.start >= 0 && !d.moved) rotate(d.i, d.start);
  });
  addEventListener("pointercancel", () => { drag = null; dirty = true; });

  function depart() {
    if (!H.validFleet(fleet)) return;
    if (net) {
      const go = $("hj-go"); go.disabled = true; sfx("go");
      net.place(fleet).catch((e) => { go.disabled = false; sfx("bad"); tip(e.message); });
      return;
    }
    game = H.newGame(level, fleet, H.randomFleet(Math.random));
    stat = { shots: 0, hits: 0 };
    save(); begin(); sfx("go");
    say("적의 바다에서 4칸을 고르고 발사하세요. 위의 어명을 하나 섞을 수 있습니다.");
  }
  function begin() { phase = "play"; busy = false; run++; main = 1; clearOrder(); sync(); overlay.hidden = true; cutBox.hidden = true; refresh(); show2(); }
  function clearOrder() { cells = []; skill = null; armed = null; }

  /* ---------- 명령 고르기 ---------- */

  function trim() { const n = quota(); if (cells.length > n) cells.length = n; }
  function chooseOrder(i) {
    if (phase !== "play" || busy || sent || !H.canUse(game.sides[0], i)) return;
    if (armed === i || (skill && skill.i === i)) {                                        // 한 번 더 누르면 물린다
      armed = null; skill = null; main = 1; sfx("undo"); say(`${eul(ORDER[i].name)} 아껴 둡니다.`); refresh(); return;
    }
    skill = null; armed = null; sfx("pick");
    if (i === 2) { skill = { i, at: null }; main = 1; trim(); say(ORDER[2].how + " 포탄은 3발만 고릅니다."); }
    else { armed = i; main = i === 4 ? 0 : 1; if (i === 4) skill = { i: 4, at: [] }; say(ORDER[i].how + (i === 4 ? "" : " 포탄 1발을 대신 씁니다.")); }
    refresh();
  }
  // 어뢰 겨누기. 누른 칸에서 가장 가까운 판 끝에서 출발한다: 왼쪽·오른쪽 끝이면 가로줄, 위·아래 끝이면 세로줄
  function nearDir(p) { const r = Math.floor(p / 10), c = p % 10, d = [c, 9 - c, r, 9 - r]; return d.indexOf(Math.min(...d)); }
  // 판 둘레의 글자(가~차)와 숫자(1~10)를 누르면 그 줄로 겨눈다. 같은 줄을 다시 누르면 반대쪽에서 출발한다
  function tapLabel(e) {
    if (phase !== "play" || busy || sent || main !== 1 || !(armed === 3 || (skill && skill.i === 3))) return;
    const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W - LEFT, y = ((e.clientY - r.top) / r.height) * BH - TOP;
    const col = y < 0 && x >= 0 && x < 320, row = x < 0 && y >= 0 && y < 320;
    if (!col && !row) return;
    const line = Math.floor((col ? x : y) / CELL), same = skill && skill.i === 3 && skill.at.axis === (col ? "c" : "r") && skill.at.line === line;
    torpDir = (col ? 2 : 0) + (same && torpDir % 2 === 0 ? 1 : 0);
    torpCell = col ? Math.floor(torpCell / 10) * 10 + line : line * 10 + (torpCell % 10);
    setTorp();
  }
  function setTorp() { aimTorp(); armed = null; trim(); sfx("pick"); say("화살표에서 출발합니다. 둘레의 글자나 숫자를 누르면 줄이 바뀝니다. 포탄 3발을 고르세요."); refresh(); }
  function aimTorp() { skill = { i: 3, at: { axis: torpDir < 2 ? "r" : "c", back: torpDir % 2 === 1, line: torpDir < 2 ? Math.floor(torpCell / 10) : torpCell % 10 } }; }
  function bad(t) { sfx("bad"); say(t); }

  function tapSea(p) {
    if (phase !== "play" || busy || sent) return;
    const me = game.sides[0], foe = game.sides[1];
    if (armed === 4) {
      if (main !== 0) return;
      const at = skill.at, k = at.indexOf(p);
      if (k >= 0) { at.splice(k, 1); sfx("undo"); }
      else if (me.shot[p] || H.shipAt(me, p) >= 0) return bad("포탄이 떨어지지 않은 빈 칸에만 띄울 수 있습니다.");
      else { at.push(p); sfx("pick"); }
      if (at.length === 2) { armed = null; main = 1; say("국수를 띄웁니다. 이제 적의 바다에서 포탄 4발을 고르세요."); }
      refresh(); return;
    }
    if (main === 0) return bad("여기는 내 바다입니다. 작은 판을 눌러 적의 바다로 바꾸세요.");
    if (armed === 3) { torpCell = p; torpDir = nearDir(p); setTorp(); return; }
    if (armed != null) {
      skill = { i: armed, at: p }; armed = null; sfx("pick");
      if (skill.i === 0) { const cross = H.crossCells(p); cells = cells.filter((q) => !cross.includes(q)); }
      trim(); say(`${ORDER[skill.i].name} 준비. 포탄 3발을 고르세요. 어명 단추를 다시 누르면 물립니다.`); refresh(); return;
    }
    const k = cells.indexOf(p);
    if (k >= 0) { cells.splice(k, 1); sfx("undo"); refresh(); return; }
    if (foe.shot[p]) return bad("이미 포탄이 떨어진 칸입니다.");
    if (skill && skill.i === 0 && H.crossCells(skill.at).includes(p)) return bad("견적필살이 떨어질 칸입니다. 다른 칸을 고르세요.");
    if (cells.length >= quota()) return bad("포탄을 다 골랐습니다. 바꾸려면 고른 칸을 눌러 빼세요.");
    cells.push(p); sfx("pick");
    if (cells.length === quota()) say("준비 끝. 발사하면 적의 포탄도 함께 날아옵니다.");
    refresh();
  }

  /* ---------- 포격 장면 ---------- */

  const sleep = (ms) => new Promise((ok) => {
    const t0 = performance.now(), id = setInterval(() => { if (skip || performance.now() - t0 >= ms) { clearInterval(id); ok(); } }, 16);
  });
  function boom(sea, p, icon, fade) { if (!skip) fx.push({ sea, p, icon, fade, t: performance.now(), d: 320 }); dirty = true; }

  async function cut(o) {                                                                // o = { img, icon, title, sub, foe, sound }
    if (skip) return;
    cutBox.className = "hj-cut" + (o.foe ? " is-foe" : "");
    cutBox.innerHTML = `<div><i class="${o.icon ? "is-icon" : ""}" style="background-image:url(${o.icon || PIX + "cut-" + o.img + ".png"})"></i><b class="${o.title.length > 5 ? "is-long" : ""}">${o.title}</b><small>${o.sub}</small></div>`;
    cutBox.hidden = false; sfx(o.sound);
    await sleep(CUT); cutBox.hidden = true;
  }
  function orderCut(who, i) {
    const o = ORDER[i], foe = who === 1, name = foe ? foeOrderName(i) : o.name;
    if (watching() && foe && i === 2) return cut({ icon: fleetIcon(2), title: name + "!", sub: `${net.name(1)}의 함대 · ${SHIP[i][1]}의 어명`, foe, sound: "foeOrder" });
    const art = foe ? [{ icon: fleetIcon(0) }, { img: "plane" }, { icon: fleetIcon(2) }, { icon: FX_URL.foeSub }, { icon: FX_URL[5] }][i]
      : i === 3 ? { icon: FX_URL.sub } : i === 4 ? { img: "chef" } : o.cut ? { img: o.cut } : { icon: FX_URL[o.fx] };
    return cut({ ...art, title: name + "!", sub: watching() ? `${net.name(who)}의 함대 · ${SHIP[i][who]}의 어명` : foe && i === 4 ? "적이 미끼를 띄웠다. 명중이 거짓일 수 있다" : `${SHIP[i][who]}의 어명`, foe, sound: foe ? "foeOrder" : "order" + i });
  }
  const fleetIcon = (i) => C.canvas(H.SHIPS[i].n * 32, 32, (g) => g.drawImage(IMG.fleet, -160, -32 * i)).toDataURL();

  // who가 쏜 결과를 상대 바다에 한 발씩 보여 준다
  async function playShots(who, res, mine) {
    const sea = 1 - who, M = marks[sea], W = watching(), whose = net ? net.name(who) : "적", other = net ? net.name(sea) : "적";   // W면 두 바다를 다 아는 눈으로 적는다
    main = sea; refresh();
    if (res.exposed.length) {
      if (W) { res.exposed.forEach((p) => boom(sea, p, who === 0 ? 5 : 4)); say(`${whose}의 함대가 미끼에 속았다는 것을 알아챘습니다.`); }
      else if (who === 0) { res.exposed.forEach((p) => { M[p] = "bait"; boom(1, p, 5); }); sfx("bait"); say("명중인 줄 알았는데 조개였습니다! 속았습니다."); }
      else { res.exposed.forEach((p) => boom(0, p, 4)); say("적이 국수 접시였다는 것을 알아챘습니다."); }
      await sleep(900); if (run !== mine) return;
    }
    if (res.skill === "torp" && !res.guarded) for (const p of res.path) {
      if (who === 0 && !W && !M[p]) M[p] = "empty";
      boom(sea, p, 1, true); sfx("torp"); await sleep(75); if (run !== mine) return;
    }
    say(W ? (res.guarded ? `${other}의 함대가 모두 쳐냅니다!` : `${whose}의 함대가 발사!`) : who === 0 ? (res.guarded ? "적이 모두 쳐냅니다!" : "발사!") : res.guarded ? "덕돌무적! 모두 쳐냅니다." : "적의 포탄이 날아옵니다!");
    let hits = 0;
    for (const s of res.shots) {
      if (!skip) fx.push({ sea, p: s.p, kind: "aim", t: performance.now(), d: SHELL * 0.55 });
      if (!skip) sfx(who === 0 ? "fall" : "foeFall");
      await sleep(SHELL * 0.55); if (run !== mine) return;
      if (s.hit === null) { boom(sea, s.p, 2, true); if (!skip) sfx("block"); }
      else if (s.hit) { hits++; M[s.p] = (sea === 0 || W) && H.baitAt(game.sides[sea], s.p) ? "baithit" : "hit"; boom(sea, s.p, 0); shake = 7; if (!skip) sfx(sea === 0 && M[s.p] === "hit" ? "hurt" : "hit"); }
      else { M[s.p] = "miss"; boom(sea, s.p, 1); if (!skip) sfx("miss"); }
      await sleep(SHELL * 0.45); if (run !== mine) return;
    }
    if (who === 0 && !res.guarded && stat) { stat.shots += res.shots.length; stat.hits += hits; }
    if (res.scout.length || (who === 1 && res.skill === "scout")) {
      if (W) { H.squareCells(res.at).forEach((p) => boom(sea, p, 3, true)); say(`${whose}의 함대가 바다를 들여다보았습니다. 배가 ${res.scout.filter((s) => s.ship).length}칸 보였습니다.`); }
      else if (who === 0) { res.scout.forEach((s) => { M[s.p] = s.ship ? "spot" : "empty"; }); const n = res.scout.filter((s) => s.ship).length; say(n ? `정찰 결과, 배가 ${n}칸 보입니다!` : "정찰 결과, 아무것도 없습니다."); }
      else { H.squareCells(res.at).forEach((p) => boom(0, p, 3, true)); say("적이 내 바다를 들여다보았습니다."); }
      sfx(who === 0 ? "scout" : "foeScout"); dirty = true; await sleep(900); if (run !== mine) return;
    }
    for (const i of res.sunk) {
      sunk[sea].add(i); H.cellsOf(i, game.sides[sea].ships[i]).forEach((p) => { M[p] = "sunk"; });
      shake = 16; refresh();
      const lost = game.sides[sea].used[i] ? "" : ` · ${sea === 1 ? foeOrderName(i) : ORDER[i].name}도 사라졌다`;
      await cut(W ? { img: who === 0 ? "seungho" : "flag", title: "격침!", sub: `${net.name(sea)}의 ${SHIP[i][sea]}${lost}`, foe: who === 1, sound: "sink" } : who === 0 ? { img: "seungho", title: "격침!", sub: SHIP[i][1] + lost, sound: "sink" } : { img: "flag", title: "침몰…", sub: SHIP[i][0] + lost, foe: true, sound: "lost" });
      if (run !== mine) return;
    }
    await sleep(PAUSE);
  }

  // sync()로 만든 지금 모습을, 마지막 라운드의 포격이 떨어지기 전으로 되감는다 (대전에서 장면을 틀 때). 장면이 끝나면 sync()가 바로잡는다
  function rewind(out) {
    out.forEach((res, who) => {
      const sea = 1 - who, M = marks[sea], known = sea === 0 || watching(), side = game.sides[sea];
      res.sunk.forEach((i) => { sunk[sea].delete(i); H.cellsOf(i, side.ships[i]).forEach((p) => { M[p] = "hit"; }); });
      if (!res.guarded) res.shots.forEach((s) => { M[s.p] = known && H.baitAt(side, s.p) ? "bait" : !known && side.spot[s.p] ? "spot" : ""; });
      if (!known) { res.exposed.forEach((p) => { M[p] = "hit"; }); [...res.path, ...res.scout.map((s) => s.p)].forEach((p) => { if (M[p] === "empty" || M[p] === "spot") M[p] = ""; }); }
    });
  }
  // 대전: 마지막 라운드의 포격 장면. 끝나면 true, 그사이 판을 떠났으면 false
  async function replay() {
    const mine = ++run, out = last.out, kind = (o) => H.SHIPS.findIndex((s) => s.skill === o.skill);
    busy = true; skip = false; overlay.hidden = true; fx = []; sync(); rewind(out); main = 1; refresh(); sfx("fire");
    $("hj-round").textContent = `${last.round}라운드`;
    for (const who of [0, 1]) if (run === mine && out[who].skill) await orderCut(who, kind(out[who]));
    for (const who of [0, 1]) if (run === mine) await playShots(who, out[who], mine);
    if (run !== mine) return false;
    busy = false; skip = false; fx = []; main = 1; sync(); refresh();
    return true;
  }
  function summary() {
    const count = (o) => o.shots.filter((s) => s.hit).length;
    if (watching()) return [0, 1].map((w) => `${net.name(w)}: ${last.out[w].guarded ? "막힘" : `명중 ${count(last.out[w])}`}`).join(", ") + "\n";
    const hurt = last.out[1].shots.filter((s) => s.hit && H.shipAt(game.sides[0], s.p) >= 0).length;
    return (last.out[0].guarded ? "상대가 모두 쳐냈습니다. " : `명중 ${count(last.out[0])}. `) + (last.out[1].guarded ? "날아온 포탄은 쳐냈습니다. " : `내 배는 ${hurt}칸 맞았습니다. `);
  }
  // 대전: 서버가 보낸 판을 화면에 올린다. fresh면 아직 못 본 마지막 라운드의 장면부터 튼다
  async function loadMatch(n, v, fresh) {
    const same = net === n && game && (phase === "play" || phase === "watch") && game.round === v.game.round && v.state === "play" && !fresh;
    net = n; last = v.last; sent = !v.watching && v.ordered[0];
    if (same) {                                                                          // 상대가 명령했다는 소식뿐이면 고르던 것을 건드리지 않는다
      if (sent && v.order) { cells = v.order.cells; skill = v.order.skill; armed = null; }
      if (!busy) { say(net.status()); refresh(); }
      return;
    }
    game = v.game; stat = null; drag = null; clearOrder(); phase = v.watching ? "watch" : "play"; cutBox.hidden = true;
    if (sent && v.order) { cells = v.order.cells; skill = v.order.skill; if (skill && skill.i === 3) torpDir = (skill.at.axis === "c" ? 2 : 0) + (skill.at.back ? 1 : 0); }
    if (fresh) { show2(); if (!(await replay())) return; } else { run++; busy = false; main = 1; overlay.hidden = true; sync(); refresh(); show2(); }
    if (net.view && net.view.state === "over") {
      phase = "over"; refresh();
      if (fresh) sfx(v.over === "draw" ? "draw" : v.over === 0 || v.watching ? "win" : "lose");
      net.end(); return;
    }
    say((fresh ? summary() : "") + net.status());
  }

  async function sendOrder(order) {
    sent = true; sfx("fire"); say("명령을 보내는 중…"); refresh();
    try { await net.order(game.round, order); } catch (e) { sent = false; refresh(); bad(e.message); }
  }

  async function fire() {
    if (phase === "look") { if (net) { phase = "over"; refresh(); net.end(); } else finish(true); return; }
    if (phase !== "play" || busy || sent || armed != null) return;
    const order = { cells: cells.slice(), skill }, why = H.check(game, 0, order);
    if (why) return bad(why);
    if (net) return sendOrder(order);
    const foeOrder = H.botOrder(game, 1, Math.random), out = H.resolve(game, [order, foeOrder]);
    const mine = run, before = { ...stat };
    const good = out[0].shots.filter((s) => s.hit).length;
    if (!out[0].guarded) { before.shots += out[0].shots.length; before.hits += good; }
    { const keep = stat; stat = before; save(); stat = keep; }                            // 장면 전에 저장 (통계는 장면이 끝난 뒤의 값으로)
    busy = true; skip = false; clearOrder(); C.sound.unlock(); refresh(); sfx("fire");
    if (order.skill) await orderCut(0, order.skill.i);
    if (run === mine && foeOrder.skill) await orderCut(1, foeOrder.skill.i);
    if (run === mine) await playShots(0, out[0], mine);
    if (run === mine) await playShots(1, out[1], mine);
    if (run !== mine) return;
    stat = before; busy = false; skip = false; fx = []; main = 1; sync();
    if (game.over != null) { finish(false); return; }
    const got = out[0].guarded ? "적이 포탄을 모두 쳐냈습니다." : `명중 ${good}, 빗나감 ${out[0].shots.length - good}.`;
    const hurt = out[1].shots.filter((s) => s.hit && H.shipAt(game.sides[0], s.p) >= 0).length;
    const took = out[1].guarded ? "적의 포탄은 모두 쳐냈습니다." : hurt ? `내 배는 ${hurt}칸 맞았습니다.` : "내 배는 무사합니다.";
    say(`${got} ${took} 다음 명령을 내리세요.`); refresh();
  }

  /* ---------- 창 ---------- */

  function show(html, title) { overlay.classList.toggle("is-title", !!title); overlay.innerHTML = html; overlay.hidden = false; overlay.scrollTop = 0; }
  function title() {
    phase = "title"; net = null; sent = false; last = null; run++; busy = false; cutBox.hidden = true; retune();
    const s = saved();
    show(`
      <h3>${NAME}</h3>
      <div class="hj-levels">
        ${s ? `<button type="button" class="is-main" data-act="resume"><span><b>이어하기</b>${LEVEL[s.game.level].name} · ${s.game.round}라운드</span></button>` : ""}
        ${LEVEL.map((l, i) => `<button type="button" data-act="level" data-lv="${i}"><span><b>${l.name}</b>${l.desc}</span></button>`).join("")}
        ${window.STORE && window.STORE.enabled ? `<button type="button" class="is-vs" data-act="lobby"><span><b>둘이 겨루기</b>친구와 비실시간 대전 · 관전</span></button>` : ""}
      </div>
      <div class="hj-pair"><button type="button" class="btn" data-act="help">하는 법</button><button type="button" class="btn" data-act="music">${musicText()}</button></div>`, true);
  }
  const musicText = () => (music.on ? "노래 끄기" : "노래 켜기");
  let helpFrom = "title";
  function help() {
    helpFrom = phase === "title" ? "title" : "menu";
    show(`
      <p class="game-stats"><b>둘이 동시에 쏜다.</b> 한 라운드에 4칸을 골라 쏘고,<br>적함 다섯 척을 먼저 모두 가라앉히면 이긴다.</p>
      <ul class="hj-rules">${ORDER.map((o, i) => `<li><i style="${iconStyle(i)}"></i><span><b>${o.name}</b> (${SHIP[i][0]}, ${H.SHIPS[i].n}칸)<br>${o.help}</span></li>`).join("")}</ul>
      <p class="game-stats">어명은 배마다 한 번, 한 라운드에 하나만.<br>포탄 1발을 대신 쓰고(미끼는 공짜),<br>배가 가라앉으면 못 쓴다.</p>
      <button type="button" class="btn primary" data-act="back">알겠다</button>`);
  }
  function menu() {
    if (!overlay.hidden) { if (phase === "play" || phase === "deploy" || phase === "look" || phase === "watch") overlay.hidden = true; return; }
    if (phase === "look") { fire(); return; }
    show(`<p class="game-reason" style="color:#ecd6ae">잠시 멈춤</p>
      <div class="hj-levels">
        <button type="button" class="is-main" data-act="close"><b>계속하기</b></button>
        <button type="button" data-act="help"><b>하는 법</b></button>
        <button type="button" data-act="music"><b>${musicText()}</b></button>
        ${net ? (last && !busy && phase !== "deploy" ? '<button type="button" data-act="replay"><b>지난 포격 다시 보기</b></button>' : "") + net.menu(phase === "play") : ""}
        ${net ? "" : `<button type="button" data-act="title">${phase === "play" ? "<span><b>처음 화면으로</b>판은 저장되어 이어할 수 있다</span>" : "<b>처음 화면으로</b>"}</button>`}
        ${!net && phase === "play" && !busy ? '<button type="button" data-act="resign"><span><b>항복하기</b>1패로 적힌다</span></button>' : ""}
      </div>`);
  }
  let result = null;
  function finish(again, resigned) {
    if (!again) {
      const over = resigned ? 1 : game.over, key = over === 0 ? "w" : over === 1 ? "l" : "d";
      result = { over, resigned, first: addRecord(key, game.round) };
      C.remember(SAVE, ""); run++; busy = false;
      sfx(over === 0 ? "win" : over === 1 ? "lose" : "draw");
    }
    phase = "over"; cutBox.hidden = true; refresh();
    const { over, resigned: gave, first } = result, score = H.toScore(game.level, over, game.round, 5 - H.alive(game.sides[1]));
    const foe = LEVEL[game.level].name, rate = stat.shots ? Math.round((stat.hits / stat.shots) * 100) : 0;
    const head = over === 0 ? ["수장 완료!", `${foe}의 함대를 모두 가라앉혔다`] : over === 1 ? [gave ? "항복" : "패배", gave ? "백기를 올렸다" : `${foe}에게 함대를 모두 잃었다`] : ["공멸!", "두 함대가 같은 라운드에 함께 가라앉았다"];
    show(`
      <p class="game-reason"${over === 0 ? ' style="color:#ffe08a"' : ""}>${head[1]}</p>
      <h3>${head[0]}</h3>
      ${gave ? "" : `<p class="hj-score"><b>${score.toLocaleString()}점</b></p>`}
      <p class="game-stats"><b>${game.round}라운드</b>${first ? ' <span class="badge new">최단 기록</span>' : ""} · 명중률 ${rate}%<br>격침 ${5 - H.alive(game.sides[1])}척 · 남은 내 배 ${H.alive(game.sides[0])}척</p>
      <div class="hj-levels">
        <button type="button" class="is-main" data-act="level" data-lv="${game.level}"><b>다시 하기</b></button>
        <button type="button" data-act="look"><b>바다 보기</b></button>
        <button type="button" data-act="title"><b>상대 바꾸기</b></button>
      </div>
      ${gave ? `<p class="game-submit-msg">항복한 판은 점수가 없습니다.</p>` : result.sent ? `<p class="game-submit-msg">명예의 전당에 올린 판입니다.</p>` : C.submitHtml()}
      ${over === 0 ? `<a class="btn" href="${C.bragUrl(`[놀이마당] ${NAME} ${eul(foe)} ${game.round}라운드 만에 수장 (${score.toLocaleString()}점)`)}">자유게시판에 자랑하기</a>` : ""}`);
    C.bindSubmit(overlay, GAME, score, () => { result.sent = true; C.loadHall($("hall-list"), GAME, 7, 10); });
  }
  const ACT = {
    level: (b) => { C.sound.unlock(); deploy(Number(b.dataset.lv)); },
    resume: () => { const s = saved(); if (!s) { title(); return; } C.sound.unlock(); game = s.game; stat = s.stat; level = game.level; begin(); say("이어서 합니다. 포탄을 고르세요."); },
    help, title,
    music: (b) => { music.on = !music.on; C.remember(MUTE, music.on ? "0" : "1"); (b.querySelector("b") || b).textContent = musicText(); },   // 효과음은 그대로 둔다. 모든 소리는 위의 스피커 단추
    back: () => { if (helpFrom === "title") title(); else { overlay.hidden = true; menu(); } },
    close: () => { overlay.hidden = true; canvas.focus({ preventScroll: true }); },
    resign: () => { finish(false, true); },
    lobby: () => api.lobby(), replay: () => { api.replay(); },
    look: () => { phase = "look"; overlay.hidden = true; main = 1; sync(); say((net ? net.name(1) + "의" : "적의") + " 함대가 있던 자리입니다. 작은 판을 누르면 다른 바다를 볼 수 있습니다."); refresh(); }
  };
  overlay.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) ACT[b.dataset.act](b); });

  /* ---------- 조작 ---------- */

  const swap = () => { if (busy || armed != null || (phase !== "play" && phase !== "look" && phase !== "watch")) return; main = 1 - main; sfx("pick"); refresh(); };
  $("hj-orders").innerHTML = ORDER.map(() => `<button type="button"><i></i><span></span></button>`).join("");
  $("hj-orders").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) chooseOrder([...$("hj-orders").children].indexOf(b)); });
  $("hj-swap").addEventListener("click", swap);
  $("hj-fire").addEventListener("click", fire);
  $("hj-turn").addEventListener("click", () => { torpDir = (torpDir + 1) % 4; aimTorp(); sfx("turn"); refresh(); });
  $("hj-rotate").addEventListener("click", () => rotate(sel));
  $("hj-random").addEventListener("click", () => { fleet = H.randomFleet(Math.random); sfx("place"); tip("마음에 들 때까지 눌러도 됩니다. 배를 끌어서 고칠 수도 있습니다."); refresh(); });
  $("hj-go").addEventListener("click", depart);

  // 포격 장면은 화면 아무 데나 누르면 넘어간다. 메뉴·소리 단추는 빼고
  let born = 0;
  stage.addEventListener("pointerdown", () => C.sound.unlock());                         // 브라우저는 처음 누르기 전에는 소리를 막는다
  stage.addEventListener("click", () => C.sound.unlock());
  $("hj-ui").addEventListener("pointerdown", () => { if (busy && performance.now() - born > 350) skip = true; });
  $("hj-fire").addEventListener("pointerup", () => { born = performance.now(); });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = cellAt(e); if (p < 0) return tapLabel(e);
    cursor = p; focused = false; dirty = true;
    if (phase === "deploy") deployDown(p); else tapSea(p);
  });
  canvas.addEventListener("focus", () => { focused = canvas.matches(":focus-visible"); dirty = true; });
  canvas.addEventListener("blur", () => { focused = false; dirty = true; });

  addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Escape") { if (phase !== "title" && phase !== "over") { menu(); e.preventDefault(); } return; }
    if (!overlay.hidden) return;
    const step = { ArrowUp: -10, ArrowDown: 10, ArrowLeft: -1, ArrowRight: 1 }[e.code], go = e.code === "Enter" || e.code === "Space";
    if (busy) { if (go) { skip = true; e.preventDefault(); } return; }
    if (go && e.target.closest && e.target.closest("button, a")) return;
    if (phase !== "play" && phase !== "deploy" && phase !== "look") return;
    if (step) { const n = cursor + step; if (n >= 0 && n < 100 && (Math.abs(step) > 1 || Math.floor(n / 10) === Math.floor(cursor / 10))) cursor = n; focused = true; dirty = true; canvas.focus({ preventScroll: true }); }
    else if (go) {
      if (e.repeat) { e.preventDefault(); return; }
      if (phase === "play") tapSea(cursor);
      else if (phase === "deploy") {                                                     // 빈 바다 = 놓기, 놓인 배 = 들어 올리기
        const i = fleet.findIndex((s, k) => s && H.cellsOf(k, s).includes(cursor));
        if (i >= 0) { fleet[i] = null; sel = i; sfx("undo"); tip(`${eul(SHIP[i][0])} 들어 올렸습니다. 놓을 칸에서 Enter를 누르세요.`); refresh(); }
        else if (!fleet[sel]) place(sel, keepIn(sel, { r: Math.floor(cursor / 10), c: cursor % 10, v: turned[sel] }));
      }
    } else if (e.code === "KeyR" && phase === "deploy") rotate(sel);
    else if (e.code === "KeyR" && !$("hj-turn").hidden) $("hj-turn").click();
    else if (e.code === "KeyT") swap();
    else if (e.code === "KeyF" && phase !== "deploy") fire();
    else if (/^Digit[1-5]$/.test(e.code)) { const i = Number(e.code[5]) - 1; if (phase === "deploy") { sel = i; tip(describe(i)); refresh(); } else chooseOrder(i); }
    else return;
    e.preventDefault();
  });

  C.setupStage(stage, { sound: true, ratio: 9 / 16, orientation: "portrait", onPause: menu });
  const menuBtn = stage.querySelector('[data-tool="pause"]');                            // 시간이 흐르지 않는 게임이라 멈춤 대신 메뉴로 쓴다
  menuBtn.title = "메뉴"; menuBtn.setAttribute("aria-label", "메뉴");
  menuBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12v2H2zM2 7h12v2H2zM2 11h12v2H2z" fill="currentColor"/></svg>';

  // 대전(haejeon-match.js)이 쓰는 창구
  const api = window.HAEJEON_UI = {
    overlay, show, say, title, load: loadMatch,
    lobby() {},                                                                          // haejeon-match.js가 채운다
    close() { net = null; sent = false; last = null; run++; busy = false; skip = false; fx = []; cutBox.hidden = true; phase = "title"; refresh(); },
    closeBoard() { run++; busy = false; cutBox.hidden = true; phase = "over"; retune(); },
    deploy(n) { if (net === n && phase === "deploy") return; net = n; deploy(level); },
    // 다시 보기. 고르던 명령은 그대로 둔다
    async replay() { if (busy || !last) return; const over = net.view.state === "over"; phase = over ? "over" : watching() ? "watch" : "play"; if (!(await replay())) return; if (net.view.state === "over") net.end(); else say(net.status()); }
  };

  showRecord(); C.loadHall($("hall-list"), GAME, 7, 10); title();
  Promise.all([IMG.fleet, IMG.fx].map((i) => i.decode())).then(() => {
    cutIcons(); [...$("hj-orders").children].forEach((b, i) => { b.firstElementChild.style.cssText = iconStyle(i); }); dirty = true;
  }).catch(() => { /* 그림 없이도 진행은 된다 */ });
  requestAnimationFrame(draw);

  // 테스트·디버그용 (화면 동작에는 쓰지 않음)
  window.__haejeon = { get s() { return { phase, game, busy, cells, skill, armed, main, marks, sunk, fleet, stat, level, sent, last }; }, SFX, music, tapSea, chooseOrder, fire, setGame(g) { game = g; stat = { shots: 0, hits: 0 }; begin(); }, skip() { skip = true; } };
})();
