/*
 * 놀이마당 「뚝벤스보른」 (데모): 줄 선 40명을 가장 빨리 들여보내기. 기획: docs/GAME-LINE.md
 *
 * 한 판의 장면(scene): intro(준비, 시계 멈춤) → run → win(40명 완료) | lose(시간 초과) → 결과 창
 * 줄은 line[0~39]이고 at이 맨 앞 사람의 번호다. 한 사람은 셋 중 하나:
 *   { type: "cat", k }           같은 고양이 버튼
 *   { type: "duck", order }      order 순서대로 버튼. 틀리면 처음부터
 *   { type: "raider", hp }       승호인. 버튼이 아니라 캐릭터를 hp번 누르기
 * 맞게 누르면 at이 곧바로 늘어난다. 떠나는 모습(leavers)과 줄이 당겨지는 움직임(slideT)은
 * 보여 주기만 하고 다음 입력을 막지 않는다.
 *
 * 노래: 모든 입력은 박자에 맞아야 받아 준다. 어긋나면 맞는 버튼이어도 통과하지 못하고 그 박과 다음 박을 쉰다.
 * 고양이와 승호인은 정박, 덕돌아의 어명은 엇박(박과 박의 한가운데)이다. 누를 때는 targets()가 정한다.
 * 노래의 가락은 언제나 "누를 때"마다 음을 하나씩 낸다. 가락을 따라 누르면 맞는다. 덕돌아가 나오면 가락도 엇박으로 옮겨 간다.
 * 빠르기는 마디(10명)마다 조금씩 오른다. 맞게 누를 때마다 신명(spirit)이 쌓여 악기가 늘고, 틀리면 0으로 돌아가 가락만 남는다.
 * 음악의 시계(mus.t)는 "귀에 들리는 때"다. 소리가 늦게 나오는 기기에서는 그만큼 일찍 예약한다(sound.lag).
 * 화면을 그릴 때마다 조금 앞의 소리를 미리 예약하므로, 화면이 잠깐 끊겨도 노래가 흔들리지 않는다.
 *
 * 연습(practice): 제한 시간·기록·순위 없이 짧은 줄로 정박 → 엇박 → 승호인을 익힌다. 규칙과 판정은 본 게임과 같다.
 *
 * 그림은 tools/pixel/line.py가 만든다 (assets/img/pixel/line-*.png). 숫자를 고치면 tools/line_sim.py도 맞춘다.
 */
(function () {
  const C = window.GAME_CORE;
  const GAME = "line";
  const NAME = window.SITE.games.find((g) => g.slug === GAME).name;   // 이름은 config.js에서 고친다

  /* ---------- 숫자 표 (난이도는 여기서 고친다. 시간 = 초) ---------- */
  const N = {
    limit: 75,                 // 제한 시간
    stun: 0.4,                 // 틀리면 입력이 멈추는 시간
    raid: [0, 2, 2, 3],        // 마디마다 새치기하는 승호인 수
    hp: [0, 1, 2, 3],          // 그 승호인을 누르는 횟수
    decree: [3, 4, 5, 6],      // 마디 끝 어명의 길이. 다음 마디의 첫 고양이들을 미리 알려 준다 (마지막은 무작위)
    forgive: 0.35,             // 승호인을 무찌른 직후 남은 연타는 벌하지 않는 시간
    slide: 0.13, leave: 0.38,  // 줄이 당겨지는 시간, 떠나는 시간 (보여 주기용)
    beat: {
      bpm: [100, 108, 116, 124],                         // 마디(10명)마다 1분에 치는 박
      window: 0.15,                                      // 박자에서 이만큼까지 어긋나도 통과
      sharp: 0.06, bonus: 0.1,                           // 이만큼 안이면 "얼쑤": 기록에서 bonus초를 빼 준다
      rest: 1,                                           // 어긋나면 가까운 박을 놓치고, 이만큼의 박을 더 쉰다
      good: 7, plain: 4, off: -10, level: [0, 20, 50, 85], max: 100   // 신명: 얼쑤 / 통과 / 어긋남 / 단계가 시작되는 값
    },
    intro: 4, win: 1.3, lose: 1.3, lock: 0.6   // intro = 시작 전에 세는 박
  };
  const PART = 10, TOTAL = N.raid.length * PART;
  // 완주 = 10000 - 걸린 시간(0.01초 단위), 시간 초과 = 들여보낸 사람 × 10. config.js의 scoreText가 되돌린다.
  // 서버가 받는 최대 점수는 9000(10초)이다.
  const toScore = (cs, passed) => (cs != null ? Math.min(9000, 10000 - cs) : passed * 10);

  const W = 360, H = 480, SCALE = 2, FLOOR = 386, LANE = 377;   // FLOOR 아래는 버튼 자리, LANE = 박자 줄
  const CELL = 244, CW = 160, RW = 176;                  // 그림 한 칸: 높이, 고양이·덕돌아 너비, 승호인 너비
  const SPOT = [[112, 374, 1], [220, 342, 0.9], [300, 316, 0.8]];   // 줄 선 자리: 발바닥 x, y, 크기
  const SHADE = [null, "#4a3e5c", "#88809c"];            // 둘째·셋째 실루엣 색
  const BTN = [["#5c7ab2", "#8aa8e0"], ["#488c5c", "#76ba8a"], ["#c43a42", "#f26870"]];
  const CAT = ["설기", "인절미", "흑임자"];
  const INK = "#38181c";

  window.UI.renderSubFrame(2, NAME, "game-line.html");
  const $ = (id) => document.getElementById(id);
  const canvas = $("game"), ctx = canvas.getContext("2d");
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = false;
  const overlay = $("game-overlay"), banner = $("line-banner"), hall = $("hall-list");
  const stage = canvas.closest(".game-stage");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const load = (n) => { const i = new Image(); i.src = `assets/img/pixel/line-${n}.png`; return i; };
  const IMG = Object.fromEntries(["bg", "cats", "duck", "seungho", "icons"].map((n) => [n, load(n)]));

  /* ---------- 효과음 (음 적는 법은 game-core.js renderNotes) ---------- */

  const { tune, ring } = C;
  // 고양이마다 음이 달라서 소리로도 구별된다
  const meow = (f) => [{ f, to: f * 1.35, d: 0.07, w: "triangle", v: 0.2 }, { f: f * 1.35, to: f * 1.05, at: 0.07, d: 0.11, w: "triangle", v: 0.16 }];
  const SFX = {
    start: tune([392, 523, 659], 0.13, 0.12, "square", 0.07),
    cat0: meow(784), cat1: meow(587), cat2: meow(440),
    wrong: [{ f: 240, to: 150, d: 0.16, w: "sawtooth", v: 0.1 }, { f: 180, to: 110, at: 0.1, d: 0.2, w: "square", v: 0.05 }],
    raider: tune([233, 311, 233], 0.07, 0.08, "sawtooth", 0.08),
    hit: [{ f: 900, to: 260, d: 0.08, w: "square", v: 0.08 }, { f: 1200, to: 1500, at: 0.05, d: 0.06, w: "sine", v: 0.1 }],
    ko: [{ f: 1000, to: 180, d: 0.12, w: "square", v: 0.09 }, { f: 400, to: 1600, at: 0.08, d: 0.22, w: "triangle", v: 0.12 }],
    decree: [{ f: 98, d: 0.16, w: "triangle", v: 0.28 }],
    ok: [{ f: 523, d: 0.09, w: "triangle", v: 0.18 }],
    anger: [{ f: 220, to: 110, d: 0.3, w: "sawtooth", v: 0.11 }, { f: 165, to: 82, at: 0.12, d: 0.26, w: "square", v: 0.06 }],
    part: tune([659, 880, 1175], 0.06, 0.1, "square", 0.06),
    good: [{ f: 1568, d: 0.05, w: "sine", v: 0.1 }, { f: 2093, at: 0.04, d: 0.09, w: "sine", v: 0.1 }],
    off: [{ f: 210, to: 170, d: 0.07, w: "square", v: 0.05 }],
    up: tune([587, 784, 880, 1175], 0.05, 0.09, "square", 0.06),
    win: [...tune([523, 659, 784, 1047, 784, 1047, 1319], 0.11, 0.17, "square", 0.07), ...ring(0.66, 0.12)],
    lose: tune([392, 330, 262, 196], 0.16, 0.18, "triangle", 0.16)
  };
  const sfx = C.sfx(SFX);

  /* ---------- 노래 (한 박 = 네 칸, 네 박 = 한 소절, 16소절 = 한 곡) ---------- */

  const INST = ["가락", "베이스", "화음", "합창"];        // 신명 단계마다 하나씩 더해진다
  const STEP = 4;
  // 가락: 한 소절에 여덟 글자. 홀수째 글자(1·3·5·7)가 네 박이고 언제나 음이 있다. 짝수째는 사이에 들어가는 꾸밈음.
  // 소문자 = 낮은 음, 대문자 = 높은 음, "." = 쉼. 다섯 음(솔 라 시 레 미)만 쓴다.
  const SONG = [
    "b.bab.D.", "E.D.b.ab", "g.gag.e.", "a.b.a.d.",       // 가: 부르고
    "b.bab.D.", "E.G.E.Db", "a.bag.e.", "g.d.g.g.",       // 가': 받고
    "E.EDE.G.", "D.a.D.ab", "b.D.b.a.", "g.b.E.D.",       // 나: 높아졌다가
    "E.D.b.g.", "a.aba.D.", "G.E.D.b.", "a.b.a.d."        // 나': 돌아온다
  ].join("");
  const PITCH = { d: 293.7, e: 329.6, g: 392, a: 440, b: 493.9, D: 587.3, E: 659.3, G: 784 };
  // 소절마다 [베이스, 화음 두 음]
  const CH = { G: [98, 247, 294], Em: [82.4, 247, 330], C: [130.8, 262, 330], D: [146.8, 220, 294], Bm: [123.5, 247, 294] };
  const CHORDS = ["G", "Em", "C", "D", "G", "Em", "C", "G", "C", "D", "Bm", "Em", "C", "D", "G", "D"].map((c) => CH[c]);
  const KICK = { f: 150, to: 50, d: 0.14, w: "sine", v: 0.26 };
  const CLAP = [{ f: 1900, to: 700, d: 0.05, w: "square", v: 0.035 }, { f: 1330, to: 500, d: 0.07, w: "sawtooth", v: 0.035 }];
  const TICK = { f: 5200, d: 0.03, w: "square", v: 0.012 };
  const lead = (f, d, v) => [{ f, d, w: "square", v: v * 0.45 }, { f, d: d * 1.15, w: "triangle", v }];

  // n번째 칸(0부터)에 낼 음. len = 한 칸의 길이(초), mode = 0 정박 | 1 덕돌아가 바로 뒤에 있음(엇박 예고) | 2 엇박
  function notesAt(n, level, len, mode) {
    const i = n % STEP, beat = Math.floor(n / STEP), chord = CHORDS[Math.floor(beat / 4) % CHORDS.length];
    const eighth = (k) => PITCH[SONG[k % SONG.length]], main = eighth(beat * 2), out = [];
    if (i === 0) {
      out.push(KICK);
      if (level >= 1 || mode === 2) out.push({ f: chord[0], d: len * 3, w: "triangle", v: 0.2 });
      if (mode !== 2) {
        out.push(...lead(main, len * 3.4, 0.17));
        if (beat % 2) out.push(...CLAP);
        if (level >= 2) chord.slice(1).forEach((f) => out.push({ f, d: len * 3, w: "triangle", v: 0.055 }));
        if (level >= 3) out.push({ f: main * 2 * 0.94, to: main * 2, d: len * 3, w: "sine", v: 0.06 });
      }
    } else if (i === 2) {
      if (mode === 2) {                                   // 엇박: "쿵(박) - 짝(가락)". 누를 때는 "짝"이다
        out.push(...lead(main, len * 2.6, 0.2), ...CLAP);
        if (level >= 2) chord.slice(1).forEach((f) => out.push({ f, d: len * 2, w: "triangle", v: 0.055 }));
      } else {
        const f = eighth(beat * 2 + 1);
        if (f) out.push(...lead(f, len * 1.5, 0.07));     // 꾸밈음은 작게. 박자로 헷갈리지 않게
        out.push(TICK);
        if (mode === 1) out.push(...CLAP);
      }
    }
    return out;
  }
  const BEST = `best:${GAME}:${TOTAL}:song`;               // 줄 만드는 규칙이 바뀌면 끝 이름을 바꿔 새로 시작한다. 완주 최고 기록 (0.01초 단위 정수)

  /* ---------- 줄 만들기 (tools/line_sim.py의 make와 같은 규칙) ---------- */

  const rnd = (n) => Math.floor(Math.random() * n);
  // 고양이 n마리를 섞는다. 세 종류가 고르게(차이 1마리 이하) 나오고, 같은 고양이가 셋 이상 이어지지 않는다.
  // 되풀이되는 규칙은 없다. n은 4 이상이어야 한다 (3 이하는 조건을 채울 수 없어 끝나지 않는다).
  function mixCats(n) {
    const extra = rnd(3), sign = rnd(2) ? 1 : 2;          // 나누어떨어지지 않을 때 한 마리 더 나올 종류
    const a = Array.from({ length: n }, (_, i) => (extra + i * sign) % 3);
    do for (let i = n - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    while (a.some((k, i) => i > 1 && k === a[i - 1] && k === a[i - 2]) || a.every((k, i) => i < 3 || k === a[i - 3]));
    return a;
  }
  function makeLine() {
    const cats = N.raid.map((r) => mixCats(PART - 1 - r)), out = [];
    cats.forEach((c, m) => {
      const raid = new Set();
      while (raid.size < N.raid[m]) {                    // 마디의 첫 두 자리는 빼고, 승호인끼리 붙지 않게
        const p = 2 + rnd(PART - 3);
        if (![p - 1, p, p + 1].some((q) => raid.has(q))) raid.add(p);
      }
      for (let p = 0, i = 0; p < PART - 1; p++) {
        if (raid.has(p)) out.push({ type: "raider", hp: N.hp[m], max: N.hp[m] });
        else out.push({ type: "cat", k: c[i++] });
      }
      // 어명 = 다음 마디에 올 첫 고양이들의 순서. 게임에서는 알리지 않는 비밀이다.
      out.push({ type: "duck", order: (cats[m + 1] || mixCats(N.decree[m])).slice(0, N.decree[m]) });
    });
    return out;
  }

  // 연습용 줄: 정박 여섯 번 → 엇박 어명 → 정박으로 돌아오기 → 엇박 한 번 더 → 승호인
  function practiceLine() {
    const cat = (k) => ({ type: "cat", k }), duck = () => ({ type: "duck", order: mixCats(9).slice(0, 3) });
    const c = mixCats(9).map(cat);
    return [...c.slice(0, 6), duck(), ...c.slice(6, 8), duck(), { type: "raider", hp: 2, max: 2 }, c[8]];
  }

  /* ---------- 상태 ---------- */

  let state = "ready";                                   // ready | play | paused | over (화면)
  let scene, sceneT, line, at, done, clock, cs;          // done = 어명을 몇 개 눌렀나, cs = 완주 시간(0.01초)
  let stunT, slideT, hitT, forgiveT, sayT, animT, downT, down;
  let leavers, hearts, splits, wrongs;
  let mus, spirit, bonus, onBeat, offBeat, restUntil, claimed, cheers, goodT, upT;   // mus = 음악 시계, bonus = 빼 준 시간, claimed = 마지막으로 쓴 박의 시각, onBeat = 얼쑤 횟수, offBeat = 어긋난 횟수
  let practice = false, gaps;                            // gaps = 연습에서 어긋난 정도(초). 늦으면 +, 빠르면 -
  let last = 0;

  function newGame() {
    line = practice ? practiceLine() : makeLine(); gaps = []; at = 0; done = 0; clock = 0; cs = null;
    stunT = hitT = forgiveT = sayT = animT = downT = 0; slideT = 1; down = -1;
    leavers = []; hearts = []; splits = [];
    wrongs = { cat: 0, duck: 0, raider: 0 };
    mus = { t: -0.35, n: 0, next: 0, len: 60 / N.beat.bpm[0] / STEP, beats: [], gap: null, lag: 0 };   // 첫 박이 잘리지 않게 조금 일찍 시작
    spirit = 0; bonus = 0; onBeat = 0; offBeat = 0; restUntil = 0; claimed = -9; cheers = []; goodT = upT = 0;
    setScene("intro"); say("줄을 서시오!");
    updateHud();
  }
  function setScene(s) { scene = s; sceneT = 0; }
  function say(text, sec) { banner.textContent = text || ""; banner.hidden = !text; sayT = sec || 0; }
  const front = () => line[at];
  function updateHud() {
    $("hud-left").textContent = line.length - at;
    $("hud-time").textContent = (cs != null ? cs / 100 : Math.max(0, Math.min(practice ? Infinity : N.limit, clock - bonus))).toFixed(2);
  }

  // 지금 이 순간의 시간. 화면을 그리는 사이(1/60초)에 누른 것도 0.01초까지 가린다.
  const since = () => (last ? Math.max(0, Math.min(0.05, (performance.now() - last) / 1000)) : 0);
  const exact = () => clock + since() - bonus;            // 기록 = 흐른 시간 - 박자로 번 시간

  const level = () => N.beat.level.filter((v) => spirit >= v).length - 1;
  const nextBeat = () => mus.next + ((STEP - (mus.n % STEP)) % STEP) * mus.len;   // 아직 예약하지 않은 첫 박
  const duckAt = (i) => scene === "run" && !!line[i] && line[i].type === "duck";
  function music(dt) {
    mus.t += dt;
    // 소리 시계와 음악 시계의 차이. 화면 그리는 간격이 들쭉날쭉해도 박자가 고르게 들리도록 천천히 따라간다.
    const S = C.sound, raw = S.now - mus.t;
    mus.gap = !S.on ? null : mus.gap == null || Math.abs(raw - mus.gap) > 0.08 ? raw : mus.gap + (raw - mus.gap) * 0.05;
    if (Math.abs(S.lag - mus.lag) > 0.015) mus.lag = S.lag;
    while (mus.next < mus.t + 0.12 + mus.lag) {          // 0.12초 앞까지 미리 예약
      if (mus.n % STEP === 0) {                          // 빠르기는 박이 시작될 때만 바꾼다
        mus.len = 60 / N.beat.bpm[practice ? 0 : Math.min(N.beat.bpm.length - 1, Math.floor(at / PART))] / STEP;
        mus.beats.push(mus.next); if (mus.beats.length > 5) mus.beats.shift();
      }
      if (mus.gap != null && mus.next > mus.t - 0.05) S.play(notesAt(mus.n, level(), mus.len, duckAt(at) ? 2 : duckAt(at + 1) ? 1 : 0), mus.next + mus.gap - mus.lag);
      mus.next += mus.len; mus.n++;
    }
  }
  const offbeat = () => duckAt(at);
  // 눌러야 하는 시각들. 정박이면 박 그대로, 엇박이면 박과 박의 한가운데
  function targets() {
    const nb = nextBeat(), len = mus.len * STEP, a = [...mus.beats, nb, nb + len, nb + len * 2, nb + len * 3];
    return offbeat() ? a.slice(1).map((v, i) => (v + a[i]) / 2) : a;
  }
  // 지금과 가장 가까운 때. 이미 썼거나, 마지막으로 쓴 박보다 앞이면 null (정박을 일찍 누른 직후 지나간 엇박이 켜지지 않게)
  function nearBeat() {
    const t = mus.t + since();
    const b = targets().reduce((a, v) => (Math.abs(v - t) < Math.abs(a - t) ? v : a));
    return b - claimed < 0.1 ? null : { b, gap: Math.abs(b - t), late: t > b };
  }
  const resting = () => mus.t + since() < restUntil;
  const open = () => { const n = nearBeat(); return !!n && !resting() && n.gap <= N.beat.window; };   // 지금 누르면 받아 주는가

  // 누른 때를 판정한다. 받아 주면 어긋난 정도(초), 아니면 null. 한 박에 한 번만 받는다.
  function onTime() {
    if (resting()) return null;
    const n = nearBeat();
    if (!n) return null;                                 // 같은 박에 두 번 누른 것은 그냥 무시한다
    claimed = n.b; gaps.push(n.late ? n.gap : -n.gap);
    if (n.gap <= N.beat.window) return n.gap;
    offBeat++; restUntil = n.b + N.beat.rest * mus.len * STEP + N.beat.window;
    spirit = Math.max(0, spirit + N.beat.off);
    cheers = [{ text: "어긋남!", sub: n.late ? "늦었다" : "빨랐다", bad: true, t: 0 }];
    sfx("off");
    return null;
  }
  // 박자에 맞고 버튼도 맞았을 때
  function groove(gap) {
    const was = level(), sharp = gap <= N.beat.sharp;
    if (sharp) {
      onBeat++; bonus += N.beat.bonus; goodT = 0.2;
      cheers = [{ text: ["얼쑤!", "좋다!", "지화자!", "잘한다!"][onBeat % 4], sub: `−${N.beat.bonus}초`, t: 0 }];
      sfx("good");
    } else if (practice) cheers = [{ text: "통과", sub: gaps[gaps.length - 1] > 0 ? "조금 늦음" : "조금 빠름", t: 0 }];
    spirit = Math.min(N.beat.max, spirit + (sharp ? N.beat.good : N.beat.plain));
    if (level() > was) { upT = 0.5; sfx("up"); }
  }

  function pass(mood) {
    const p = front();
    leavers.push({ p, mood, t: 0 });
    at++; done = 0; slideT = 0; stunT = 0; hitT = 0;
    if (!practice && at % PART === 0) splits.push(exact());
    if (at === line.length) {
      cs = Math.round(exact() * 100);
      setScene("win"); say(practice ? "연습 끝!" : "모두 들어갔다!"); sfx("win");
    } else {
      const n = front();
      if (!practice && at % PART === 0) { say(`${at}명 통과!`, 0.7); sfx("part"); }
      else if (n.type === "raider") { say(practice ? "승호인을 직접 눌러라!" : "새치기다!", practice ? 1.8 : 0.6); sfx("raider"); }
      else if (n.type === "duck") { say(""); sfx("decree"); }   // 외침 띠가 어명을 가리지 않게
    }
    updateHud();
  }
  function wrong() {
    const p = front();
    stunT = N.stun; hitT = 0; wrongs[p.type]++; spirit = 0;
    if (p.type === "duck") { done = 0; sfx("anger"); } else sfx("wrong");
  }

  /* ---------- 입력 ---------- */

  function press(k) {
    if (state !== "play") return;
    down = k; downT = 0.1;
    if (scene !== "run" || stunT > 0) return;
    const p = front(), gap = onTime();
    if (gap == null) return;
    if (p.type === "raider") { wrong(); return; }
    if (k !== (p.type === "cat" ? p.k : p.order[done])) { wrong(); return; }
    groove(gap);
    if (p.type === "cat") {
      sfx("cat" + k);
      for (let i = 0; i < 4; i++) hearts.push({ x: SPOT[0][0] + 18 + i * 16, y: 176 - (i % 2) * 18, vx: 30 + i * 16, r: [11, 7, 9, 5][i], t: -i * 0.03 });
      pass(1);
    } else {
      done++;
      sfx("ok", { rate: 1 + done * 0.12 });
      if (done === p.order.length) pass(1);
    }
  }
  function tap() {
    if (state !== "play" || scene !== "run" || stunT > 0) return;
    const p = front();
    if (p.type !== "raider" && forgiveT > 0) return;     // 승호인을 막 무찌르고 남은 연타
    const gap = onTime();
    if (gap == null) return;
    if (p.type !== "raider") { wrong(); return; }        // 고양이·덕돌아를 때리면 틀린 것
    groove(gap);
    p.hp--; hitT = 0.14;
    if (p.hp > 0) { sfx("hit"); return; }
    sfx("ko"); pass(3); forgiveT = N.forgive;
  }

  /* ---------- 흐름 ---------- */

  function step(dt) {
    sceneT += dt; animT += dt;
    if (sayT > 0 && (sayT -= dt) <= 0) say("");
    slideT = Math.min(1, slideT + dt / N.slide);
    hitT = Math.max(0, hitT - dt); forgiveT = Math.max(0, forgiveT - dt); downT = Math.max(0, downT - dt);
    leavers.forEach((l) => { l.t += dt; }); leavers = leavers.filter((l) => l.t < N.leave);
    cheers.forEach((c) => { c.t += dt; }); cheers = cheers.filter((c) => c.t < 0.45);
    goodT = Math.max(0, goodT - dt); upT = Math.max(0, upT - dt);
    if (scene === "intro" || scene === "run") music(dt);
    hearts.forEach((h) => { h.t += dt; }); hearts = hearts.filter((h) => h.t < 0.7);
    if (scene === "intro") {
      const len = 60 / N.beat.bpm[0], i = Math.floor(mus.t / len);
      if (i >= 0) say(["하나", "둘", "셋", "넷!"][i] || "넷!");
      if (mus.t >= N.intro * len - N.beat.window - 0.02) { setScene("run"); if (practice) say("가락에 맞춰 같은 고양이!", 3); else say(""); }
    } else if (scene === "run") {
      stunT = Math.max(0, stunT - dt);
      clock += dt;
      if (!practice && clock - bonus >= N.limit) { setScene("lose"); say("시간이 다 되었다!"); sfx("lose"); }
      updateHud();
    } else if (sceneT >= (scene === "win" ? N.win : N.lose)) finish();
  }

  /* ---------- 그리기 ---------- */

  // 사람 → [그림, 칸 번호 x, 칸 번호 y, 칸 너비]. mood는 고양이·덕돌아 0 기본 1 웃음 2 화남, 승호인 0~3 동작
  const art = (p, mood) => (p.type === "cat" ? [IMG.cats, mood, p.k, CW] : p.type === "duck" ? [IMG.duck, mood, 0, CW] : [IMG.seungho, mood, 0, RW]);

  const shades = {};                                     // 실루엣은 한 번 만들어 두고 다시 쓴다
  function shade(p, i) {
    const key = `${p.type}${p.k}${i}`;
    if (!shades[key]) {
      const [img, sx, sy, w] = art(p, 0);
      if (!img.complete || !img.naturalWidth) return null;
      const one = C.canvas(w, CELL, (g) => g.drawImage(img, sx * w, sy * CELL, w, CELL, 0, 0, w, CELL));
      shades[key] = C.silhouette(one, SHADE[i]);
    }
    return shades[key];
  }
  function person(p, mood, x, y, spin) {
    const [img, sx, sy, w] = art(p, mood);
    if (!img.complete || !img.naturalWidth) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (spin) { ctx.translate(0, -100); ctx.rotate(spin); ctx.translate(0, 100); }
    ctx.drawImage(img, sx * w, sy * CELL, w, CELL, -w / 2, -CELL, w, CELL);
    ctx.restore();
  }
  function box(x, y, w, h, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); }
  function text(s, x, y, size, col, align) {
    ctx.font = `900 ${size}px "Noto Serif KR", serif`; ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  function shadow(x, y, k) { ctx.fillStyle = "rgba(90,60,30,.25)"; ctx.beginPath(); ctx.ellipse(x, y, 46 * k, 7 * k, 0, 0, Math.PI * 2); ctx.fill(); }

  // 누를 때와 누를 때 사이의 어디쯤인가 (0 = 지금이 누를 때, 1에 가까울수록 다음 박 직전)
  function phase() {
    const a = targets(), i = a.findIndex((v) => v > mus.t);
    return i > 0 ? (mus.t - a[i - 1]) / (a[i] - a[i - 1]) : 0;
  }
  // 줄 전체가 박자에 맞춰 들썩인다. 신명이 오를수록 높이 뛴다.
  const dancing = () => !calm.matches && state === "play" && (scene === "intro" || scene === "run");
  const hop = (i) => (dancing() ? Math.round(Math.sin(phase() * Math.PI) * (2 + level() * 2) * (i ? 0.8 : 1)) : 0);

  function drawLine() {
    const q = 1 - (1 - slideT) * (1 - slideT);           // 줄이 한 칸 당겨진 정도
    for (let i = 2; i >= 1; i--) {
      const p = line[at + i], s = p && shade(p, i);
      if (!s) continue;
      const a = SPOT[i], b = SPOT[i + 1] || [a[0] + 60, a[1] - 20, a[2] - 0.08];
      const x = b[0] + (a[0] - b[0]) * q, y = b[1] + (a[1] - b[1]) * q, k = a[2];
      shadow(x, y, k);
      ctx.drawImage(s, Math.round(x - (s.width * k) / 2), Math.round(y - CELL * k) - hop(i), Math.round(s.width * k), Math.round(CELL * k));
    }
    // 떠나는 사람은 새로 온 사람 뒤에 그린다. 다음 얼굴이 가려지면 안 된다.
    leavers.forEach((l) => {
      const e = l.t / N.leave, ko = l.p.type === "raider";
      person(l.p, l.mood, SPOT[0][0] - e * e * 130 - e * 110, SPOT[0][1] - (ko ? Math.sin(e * Math.PI) * 70 : Math.abs(Math.sin(e * Math.PI * 2)) * 10), ko && !calm.matches ? -e * 1.6 : 0);
    });
    const p = front();
    if (p) {
      let mood = 0, x = SPOT[1][0] + (SPOT[0][0] - SPOT[1][0]) * q, y = SPOT[1][1] + (SPOT[0][1] - SPOT[1][1]) * q;
      if (p.type === "raider") mood = hitT > 0 ? 2 : stunT > 0 || p.hp < p.max ? 1 : 0;
      else if (stunT > 0) mood = 2;
      if (stunT > 0 && !calm.matches) x += Math.round(Math.sin(animT * 60) * 3);
      if (hitT > 0) y += 4; else if (stunT <= 0) y -= hop(0);
      shadow(x, SPOT[0][1], 1);
      person(p, mood, x, y);
      if (hitT > 0) burst(84, 158);
      if (p.type === "raider") for (let i = 0; i < p.max; i++) { box(108 - p.max * 15 + i * 30, 112, 26, 10, 3, INK); box(110 - p.max * 15 + i * 30, 114, 22, 6, 2, i < p.hp ? "#e23c42" : "#605054"); }
    }
  }

  function drawOrder(order) {
    const w = order.length * 34 + 12, x0 = Math.min(190, W - 8 - w);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x0 + 12, 113); ctx.lineTo(x0 + 32, 113); ctx.lineTo(150, 136); ctx.fill();
    box(x0, 56, w, 60, 6, INK); box(x0 + 2, 58, w - 4, 56, 5, "#fcf4dc");
    text(stunT > 0 ? "무엄하다! 처음부터!" : "어명이다! 엇박으로!", x0 + w / 2, 69, 11, "#aa2428");
    order.forEach((k, i) => {
      const x = x0 + 9 + i * 34;
      if (i === done) box(x - 2, 80, 32, 32, 4, "#ffd65c");
      ctx.globalAlpha = i < done ? 0.45 : 1;
      ctx.drawImage(IMG.icons, k * 28, 0, 28, 26, x, 83, 28, 26);
      ctx.globalAlpha = 1;
      if (i < done) { ctx.strokeStyle = "#1f8a48"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 6, 97); ctx.lineTo(x + 12, 104); ctx.lineTo(x + 23, 88); ctx.stroke(); }
    });
  }
  function burst(x, y) {
    [[INK, 7, 19, 37], ["#fff096", 3, 21, 34]].forEach(([c, w, a, b]) => {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const r = (i * Math.PI) / 4; ctx.moveTo(x + Math.cos(r) * a, y + Math.sin(r) * a); ctx.lineTo(x + Math.cos(r) * b, y + Math.sin(r) * b); }
      ctx.stroke();
    });
  }
  const HEART = ["0110110", "1111111", "1111111", "1111111", "0111110", "0011100", "0001000"];   // 7×7 도트 하트
  function heart(x, y, r) {
    const u = Math.max(1, Math.round(r / 3.5));
    const put = (dx, dy, col) => { ctx.fillStyle = col; HEART.forEach((row, j) => [...row].forEach((c, i) => { if (c === "1") ctx.fillRect(Math.round(x) + (i - 3) * u + dx, Math.round(y) + (j - 3) * u + dy, u, u); })); };
    [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(([a, b]) => put(a, b, INK));
    put(0, 0, "#f05474");
  }

  // 악기 네 칸: 켜진 악기는 금색, 다음 악기는 차오르는 만큼
  function drawSpirit() {
    const lv = level(), from = N.beat.level;
    INST.forEach((name, i) => {
      const x = 8 + i * 50, on = i <= lv;
      box(x, 23, 47, 15, 2, INK);
      ctx.fillStyle = on ? (i === lv && upT > 0 ? "#ffffff" : "#eab842") : "#6a5254"; ctx.fillRect(x + 2, 25, 43, 11);
      if (i === lv + 1) { ctx.fillStyle = "#a8783c"; ctx.fillRect(x + 2, 25, Math.round((43 * (spirit - from[lv])) / (from[i] - from[lv])), 11); }
      text(name, x + 23.5, 31, 9, on ? INK : "#d8c8c0");
    });
  }
  // 박자 줄: 양쪽에서 오는 표시가 가운데 칸에 들어왔을 때만 통과한다 (소리를 꺼도 맞출 수 있다)
  function drawBeat() {
    ctx.fillStyle = "#2c1c1e"; ctx.fillRect(0, LANE, W, 20);
    const can = state === "play" && scene === "run" && stunT <= 0 && open(), half = Math.round(N.beat.window * 130);
    ctx.fillStyle = can ? "#6f8f4a" : resting() ? "#6a3034" : "#54393a"; ctx.fillRect(W / 2 - half, LANE, half * 2, 20);   // 이 안에 표시가 들어오면 누를 때
    if (scene === "intro" || scene === "run") {
      const off = offbeat();
      if (off) text("엇박", 24, LANE + 10, 13, "#8fd0ff");
      targets().forEach((b) => {
        const d = Math.round((b - mus.t) * 130);
        if (d < 0 || d > (off ? 130 : 170)) return;
        ctx.fillStyle = off ? "#8fd0ff" : "#eab842";     // 엇박은 하늘색
        ctx.fillRect(W / 2 - d - 2, LANE + 2, 4, 16); ctx.fillRect(W / 2 + d - 2, LANE + 2, 4, 16);
      });
    }
    const pulse = goodT > 0 ? 3 : state === "play" && phase() < 0.2 ? 1 : 0;
    box(W / 2 - 7 - pulse, LANE + 3 - pulse, 14 + pulse * 2, 14 + pulse * 2, 7, INK);
    box(W / 2 - 5 - pulse, LANE + 5 - pulse, 10 + pulse * 2, 10 + pulse * 2, 5, goodT > 0 ? "#fff6c0" : "#c43a42");
  }
  // 신명이 가득하면 꽃잎이 날린다
  function drawPetals() {
    if (level() < 3 || calm.matches) return;
    for (let i = 0; i < 22; i++) {
      const x = (i * 71 + Math.sin(animT * 2 + i) * 14) % W, y = 42 + ((i * 97 + animT * (50 + (i % 4) * 14)) % (FLOOR - 50));
      ctx.fillStyle = ["#ffd0dc", "#ffe58a", "#ffffff"][i % 3]; ctx.fillRect(Math.round(x), Math.round(y), 4, 3);
    }
  }

  function drawButtons() {
    ctx.fillStyle = "#48302e"; ctx.fillRect(0, FLOOR, W, H - FLOOR);
    const busy = stunT > 0 || (state === "play" && resting()), can = state === "play" && scene === "run" && !busy && open();
    BTN.forEach(([col, lit], i) => {
      const x = 10 + i * 116, dn = downT > 0 && down === i ? 5 : 0;
      box(x, 398, 108, 74, 9, can ? "#ffe25a" : INK);     // 누를 때가 되면 테두리가 켜진다
      box(x + 2, 400 + dn, 104, 64, 8, busy ? "#75686a" : col);
      if (!dn && !busy) { ctx.fillStyle = lit; ctx.fillRect(x + 10, 402, 88, 2); }
      ctx.globalAlpha = busy ? 0.5 : 1;
      ctx.drawImage(IMG.icons, i * 28, 0, 28, 26, x + 26, 406 + dn, 56, 52);
      ctx.globalAlpha = 1;
    });
  }

  function draw() {
    ctx.drawImage(IMG.bg, 0, 0);
    if (state !== "paused" && state !== "ready") {       // 멈춰 놓고 다음 순서를 외우지 못하게 줄을 가린다
      drawLine();
      hearts.forEach((h) => { if (h.t >= 0) { ctx.globalAlpha = Math.min(1, (0.7 - h.t) * 4); heart(h.x + h.vx * h.t, h.y - 90 * h.t, h.r); ctx.globalAlpha = 1; } });
      if (state === "play") drawPetals();
      cheers.forEach((c) => {
        ctx.globalAlpha = Math.min(1, (0.45 - c.t) * 6);
        const y = 132 - c.t * 30;                        // 왼쪽 위 빈 하늘·담 쪽에 띄워 얼굴과 어명을 가리지 않는다
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => text(c.text, 38 + a * 1.5, y + b * 1.5, 17, INK));
        text(c.text, 38, y, 17, c.bad ? "#ff9a9a" : "#ffe25a");
        text(c.sub, 38, y + 17, 12, "#ffffff");
        ctx.globalAlpha = 1;
      });
      if (front() && front().type === "duck") drawOrder(front().order);   // 어명은 하트에도 가리지 않게 맨 위에
    }
    // 마디 네 칸 (오른쪽 위는 버튼 자리라 비운다)
    for (let i = 0; i < N.raid.length; i++) {
      const x = 8 + i * 50;
      box(x, 8, 47, 11, 2, INK);
      ctx.fillStyle = "#6a5254"; ctx.fillRect(x + 2, 10, 43, 7);
      ctx.fillStyle = "#eab842"; ctx.fillRect(x + 2, 10, Math.round(43 * Math.max(0, Math.min(1, (practice ? (at / line.length) * N.raid.length : at / PART) - i))), 7);
    }
    drawSpirit();
    drawButtons();
    drawBeat();
  }

  function loop(ts) {
    // 시간 기록이 걸려 있어 느린 기기에서도 시계는 실제 시간대로 간다 (0.5초 넘게 끊긴 것만 자른다)
    const dt = Math.min(0.5, Math.max(0, (ts - last) / 1000) || 0);
    last = ts;
    if (state === "play") step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  /* ---------- 화면 전환 ---------- */

  let lockUntil = 0;                                     // 연타하던 손가락이 결과 창 버튼을 누르지 않게
  function show(html) { overlay.innerHTML = html; overlay.hidden = false; overlay.scrollTop = 0; }
  const best = () => Number(C.recall(BEST) || 0);        // 0이면 기록 없음
  const sec = (v) => (v / 100).toFixed(2) + "초";

  function ready() {
    practice = false;
    newGame(); say("");
    state = "ready";
    show(`
      <h3>${NAME}</h3>
      <p class="game-stats">줄 선 ${TOTAL}명을 가장 빨리 들여보내라!</p>
      <ul class="line-who">
        <li><span>${CAT.map((n, i) => `<i class="line-cat" style="--k:${i}" title="${n}"></i>`).join("")}</span><div><b>고양이</b><br>같은 고양이 버튼</div></li>
        <li><i class="line-face is-duck"></i><div><b>덕돌아</b><br>어명 순서대로, <b>엇박</b>(쿵<b>짝</b>)에 버튼</div></li>
        <li><i class="line-face is-raider"></i><div><b>승호인</b><br>버튼 말고 <b>직접 눌러</b> 무찌르기</div></li>
      </ul>
      <p class="game-stats"><b class="line-beat">노래에 맞춰</b> 눌러야만 통과한다!<br>어긋나면 한 박 쉰다 · 제한 시간 ${N.limit}초</p>
      <div class="game-actions">
        <button class="btn primary" type="button" data-act="start">시작 (Space)</button>
        <button class="btn" type="button" data-act="drill">연습하기</button>
      </div>
      <p class="game-best">내 최고 기록 <b>${best() ? sec(best()) : "없음"}</b></p>`);
  }
  function play() { C.sound.unlock(); overlay.hidden = true; state = "play"; canvas.focus({ preventScroll: true }); canvas.scrollIntoView({ block: "nearest" }); }
  function start() { begin(false); }
  function drill() { begin(true); }
  function begin(p) { practice = p; newGame(); play(); C.sound.unlock().then(() => sfx("start")); }
  function pause() {
    if (state !== "play") return;
    state = "paused";
    show(`<h3>잠시 멈춤</h3><button class="btn primary" type="button" data-act="resume">계속 (Space)</button>${practice ? '<button class="btn" type="button" data-act="ready">연습 그만하기</button>' : ""}`);
  }
  function togglePause() { if (state === "play") pause(); else if (state === "paused") play(); }

  // 연습 결과: 기록은 남기지 않고, 박자보다 빨리 누르는지 늦게 누르는지를 알려 준다
  function drillResult() {
    const mid = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] || 0, ok = Math.abs(mid) <= N.beat.sharp / 2;
    show(`
      <p class="game-reason" style="color:#ffe08a">연습 끝!</p>
      <h3>얼쑤! ${onBeat}번</h3>
      <p class="game-stats">어긋남 ${offBeat}번 · 틀림 ${wrongs.cat + wrongs.duck + wrongs.raider}번</p>
      <p class="game-stats">${ok ? '<b class="line-beat">박자에 딱 맞게</b> 누르고 있다!' : `박자보다 <b class="line-beat">${Math.abs(mid).toFixed(2)}초 ${mid > 0 ? "늦게" : "빨리"}</b> 누르는 편이다.<br>조금 ${mid > 0 ? "서둘러" : "기다렸다가"} 눌러 보자.`}</p>
      <div class="game-actions">
        <button class="btn primary" type="button" data-act="start">진짜 시작 (Space)</button>
        <button class="btn" type="button" data-act="drill">한 번 더 연습</button>
      </div>`);
  }
  function finish() {
    if (state === "over") return;
    state = "over"; say("");
    lockUntil = performance.now() + N.lock * 1000;
    if (practice) { drillResult(); return; }
    const won = cs != null, old = best(), isBest = won && (!old || cs < old);
    if (isBest) C.remember(BEST, String(cs));
    const total = wrongs.cat + wrongs.duck + wrongs.raider;
    const worst = Object.keys(wrongs).sort((a, b) => wrongs[b] - wrongs[a])[0];
    const result = won ? sec(cs) : `${at}명`;
    show(`
      <p class="game-reason"${won ? ' style="color:#ffe08a"' : ""}>${won ? `${TOTAL}명을 모두 들여보냈다!` : `시간 초과! ${TOTAL - at}명이 남았다`}</p>
      <h3>${result}${isBest ? ' <span class="badge new">최고 기록</span>' : ""}</h3>
      <p class="game-stats">얼쑤! <b class="line-beat">${onBeat}번</b> (−${bonus.toFixed(1)}초) · 어긋남 ${offBeat}번</p>
      ${old && !isBest ? `<p class="game-best">내 최고 기록 <b>${sec(old)}</b></p>` : ""}
      <ul class="line-splits">${N.raid.map((_, i) => `<li>${i * PART + 1}~${(i + 1) * PART}<b>${splits[i] != null ? (splits[i] - (splits[i - 1] || 0)).toFixed(2) : "–"}</b></li>`).join("")}</ul>
      <p class="game-stats">${total ? `틀린 횟수 ${total} · 가장 많이 틀린 상대: ${{ cat: "고양이", duck: "덕돌아", raider: "승호인" }[worst]} (${wrongs[worst]})` : "한 번도 틀리지 않았다!"}</p>
      ${C.submitHtml()}
      <div class="game-actions">
        <button class="btn" type="button" data-act="start">다시 하기 (Space)</button>
        <a class="btn" href="${C.bragUrl(`[놀이마당] ${NAME} ${won ? `${TOTAL}명 ${result}` : `${result} 통과`}`)}">자유게시판에 자랑하기</a>
      </div>`);
    C.bindSubmit(overlay, GAME, toScore(cs, at), () => C.loadHall(hall, GAME, 7, 10));
  }

  /* ---------- 조작 ---------- */

  const locked = () => performance.now() < lockUntil;
  overlay.addEventListener("click", (e) => { if (locked()) { e.preventDefault(); e.stopPropagation(); } }, true);
  overlay.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b) ({ start, drill, ready, resume: play })[b.dataset.act]();
  });

  const KEYS = { KeyA: 0, KeyS: 1, KeyD: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 };
  addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const go = e.code === "Space" || e.code === "Enter";
    if (state === "play" && (go || e.code in KEYS)) {
      if (!e.repeat) { if (go) tap(); else press(KEYS[e.code]); }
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
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    if (x < 0 || x >= W || y >= H) return;
    if (y >= FLOOR) press(Math.floor(x / (W / 3)));
    else if (y >= 100 && x < W * 2 / 3) tap();           // 하늘이나 뒷줄을 건드린 것은 세지 않는다
  });

  C.pauseOnBlur(pause);
  C.setupStage(stage, { sound: true, ratio: W / H, orientation: "portrait", onPause: togglePause });

  ready();
  C.loadHall(hall, GAME, 7, 10);
  requestAnimationFrame(loop);

  // 테스트·디버그용 (화면 동작에는 쓰지 않음)
  window.__line = { N, SFX, open, notesAt, step, start, drill, press, tap, makeLine, toScore, best, hold() { state = "test"; }, resume() { state = "play"; },
    get s() { return { state, scene, line, at, done, clock, cs, stunT, splits, wrongs, spirit, bonus, onBeat, offBeat, mus, level: level(), phase: phase(), practice, gaps }; } };
})();
