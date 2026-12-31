/*
 * 놀이마당 1번 게임: 상소문 받기.
 * 덕돌아를 좌우로 움직여 떨어지는 상소문(+10)·조개(+30)·황금 조개(+100)를 받고 돌멩이는 피한다.
 * 60초가 지나거나 목숨 3개를 다 잃으면 끝. 연속으로 받으면 배수(10개 ×2, 20개 ×3), 놓치면 연속이 끊긴다.
 * 운보다 실력이 점수를 정하도록: 좋은 물건은 갈 수 있는 거리에만, 물건 비율은 10개 묶음으로, 황금 조개는 연속 10개마다 나온다.
 * 아래 숫자를 바꾸면 tools/sangso_sim.js(모의실험)와 docs/MINIGAME.md 규칙표도 함께 고친다.
 *
 * 그림은 240×320 작은 캔버스에 1픽셀 단위로 그리고, CSS로 키우면서 image-rendering: pixelated로 선명하게 둔다.
 * 덕돌아는 assets/img/pixel/duckdol-sprite.png(24×30 × 4프레임), 나머지 물건은 아래 글자 지도로 그린다.
 * 글자, 점수판(HUD), 결과 창은 한글이 깨지지 않도록 캔버스가 아니라 HTML로 그린다.
 */
(function () {
  const S = window.SITE;
  const ST = window.STORE;
  const { esc, renderSubFrame } = window.UI;
  const GAME = "sangso";
  const W = 240, H = 320, GROUND = 296; // 땅 높이(발이 닿는 y)
  const ROUND = 60;                     // 한 판 시간(초)
  const LIVES = 3;
  const SPEED = 200;                    // 덕돌아 이동 속도(px/초)
  const REACH = 1.5;                    // 다음 좋은 물건까지의 거리 한도 = 그 사이에 걸어갈 수 있는 거리의 몇 배
  const REACH_MIN = 20;                 // 거의 동시에 떨어질 때의 거리 한도(px)
  const GOLD_COMBO = 10;                // 연속 몇 개마다 황금 조개가 하나 나오는가
  const GOLD_MAX = 5;                   // 한 판에 나오는 황금 조개 최대 개수

  renderSubFrame(2, "상소문 받기", "game-sangso.html");

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const $ = (id) => document.getElementById(id);
  const hud = { score: $("hud-score"), time: $("hud-time"), lives: $("hud-lives"), combo: $("hud-combo") };
  const overlay = $("game-overlay");

  function recall(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function remember(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* 무시 */ } }

  /* ---------- 그림 (글자 지도 → 작은 캔버스) ---------- */

  const COLORS = {
    K: "#1b1420", C: "#f4efe2", R: "#c4262c", y: "#b07f22", Y: "#eab842",
    P: "#f2a6a0", p: "#d97a78", g: "#9aa0ab", G: "#c9ced6", d: "#6c7280",
    w: "#ffffff", o: "#f6d77a", O: "#d9a73a"
  };
  function sprite(map, swap) {
    const rows = map.trim().split("\n").map((r) => r.trim());
    const c = document.createElement("canvas");
    c.width = rows[0].length;
    c.height = rows.length;
    const g = c.getContext("2d");
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === ".") return;
      g.fillStyle = (swap && swap[ch]) || COLORS[ch];
      g.fillRect(x, y, 1, 1);
    }));
    return c;
  }
  const SCROLL = sprite(`
    .KK......KK.
    KyyKKKKKKyyK
    KyyCCRRCCyyK
    KyyCCRRCCyyK
    KyyCCCCCCyyK
    KyyKKKKKKyyK
    .KK......KK.`);
  const SHELL_MAP = `
    ...KKKK...
    ..KPPPPK..
    .KPpPPpPK.
    KPPpPPpPPK
    KPpPPPPpPK
    KPpPPPPpPK
    .KKPPPPKK.
    ..KKyyKK..
    ...KKKK...`;
  const SHELL = sprite(SHELL_MAP);
  const GOLD = sprite(SHELL_MAP, { P: COLORS.o, p: COLORS.O, y: COLORS.y });
  const ROCK = sprite(`
    ..KKKKK...
    .KgggggKK.
    KgGGgggggK
    KgGgggggdK
    KggggggddK
    KgggggdddK
    .KdddddddK
    ..KKKKKKK.`);

  /* ---------- 효과음 (음 적는 법은 game-core.js renderNotes) ---------- */

  const { tune, ring } = window.GAME_CORE;
  const SFX = {
    start: tune([523, 659, 784], 0.12, 0.16, "square", 0.07),
    scroll: [{ f: 600, to: 840, d: 0.08, w: "square", v: 0.055 }],
    shell: tune([880, 1175], 0.05, 0.1, "triangle", 0.15),
    gold: [...tune([1047, 1319, 1568], 0.06, 0.12, "triangle", 0.14), ...ring(0.18, 0.12)],
    rock: [{ f: 190, to: 60, d: 0.28, w: "sawtooth", v: 0.14 }, { f: 95, to: 45, d: 0.3, w: "triangle", v: 0.2 }],
    mult: tune([784, 988, 1319], 0.06, 0.12, "square", 0.07),        // 배수가 오를 때
    miss: [{ f: 330, to: 220, d: 0.16, w: "triangle", v: 0.12 }],     // 배수가 붙은 연속이 끊길 때
    tick: [{ f: 988, d: 0.06, w: "triangle", v: 0.12 }],              // 마지막 5초
    over: tune([392, 330, 262, 196], 0.18, 0.24, "triangle", 0.18),
    finish: tune([523, 659, 784, 1047], 0.12, 0.2, "square", 0.07)
  };
  const sfx = window.GAME_CORE.sfx(SFX);

  const KINDS = {
    scroll: { img: SCROLL, value: 10, good: true },
    shell: { img: SHELL, value: 30, good: true },
    gold: { img: GOLD, value: 100, good: true },
    rock: { img: ROCK, value: 0, good: false }
  };

  const hero = new Image();
  hero.src = "assets/img/pixel/duckdol-sprite.png";
  const FW = 24, FH = 30;

  // 배경은 한 번만 그려 두고 매 프레임 복사한다: 밤하늘, 별, 궁궐 지붕 그림자, 박석 마당.
  const bg = document.createElement("canvas");
  bg.width = W; bg.height = H;
  (function paintBg() {
    const g = bg.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, "#0b1630");
    sky.addColorStop(1, "#2a4170");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, GROUND);
    let seed = 7;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    g.fillStyle = "#e3c77c";
    for (let i = 0; i < 40; i++) g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * 200), 1, 1);
    // 초승달: 동그라미를 그리고, 오른쪽 위로 비켜 선 하늘색 동그라미로 파낸다
    const disc = (cx, cy, r) => {
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r + r) g.fillRect(cx + x, cy + y, 1, 1);
    };
    g.fillStyle = "#f6e7b0";
    disc(200, 32, 7);
    g.fillStyle = "#0e1a36";
    disc(204, 29, 6);
    // 궁궐 지붕: 처마 끝이 올라간 실루엣
    g.fillStyle = "#1a2b52"; // 덕돌아의 검은 익선관이 묻히지 않게 하늘보다 조금만 어둡게
    const roofY = 236;
    g.fillRect(30, roofY + 14, 180, GROUND - roofY - 14);       // 몸채
    g.fillRect(40, roofY + 2, 160, 12);                          // 지붕
    g.fillRect(24, roofY + 8, 192, 6);                           // 처마
    g.fillRect(20, roofY + 4, 6, 4); g.fillRect(214, roofY + 4, 6, 4); // 처마 끝 올라감
    g.fillRect(70, roofY - 4, 100, 6);                           // 용마루
    g.fillStyle = "#7a1d24";
    for (let x = 44; x < 200; x += 16) g.fillRect(x, roofY + 18, 2, GROUND - roofY - 18); // 붉은 기둥
    // 박석 마당
    g.fillStyle = "#cdbf9f";
    g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = "#a99b7c";
    for (let y = GROUND; y < H; y += 6) g.fillRect(0, y, W, 1);
    for (let y = GROUND, row = 0; y < H; y += 6, row++)
      for (let x = (row % 2) * 8; x < W; x += 16) g.fillRect(x, y, 1, 6);
  })();

  /* ---------- 상태 ---------- */

  let state = "ready"; // ready | play | paused | over
  let player, items, floats, dust, score, lives, combo, bestCombo, elapsed, spawnIn, invuln, shake, caught;
  const keys = { left: false, right: false };
  let pointerX = null;

  let bag, lastGood, goldDue, goldMade; // 남은 묶음, 앞선 좋은 물건 {cx, at}, 나올 황금 조개, 나온 황금 조개

  function reset() {
    player = { x: W / 2, vx: 0, frameT: 0, frame: 0 };
    items = []; floats = []; dust = [];
    score = 0; lives = LIVES; combo = 0; bestCombo = 0; caught = 0;
    elapsed = 0; spawnIn = 0.6; invuln = 0; shake = 0;
    bag = []; lastGood = null; goldDue = 0; goldMade = 0;
    updateHud();
  }

  const mult = () => (combo >= 20 ? 3 : combo >= 10 ? 2 : 1);

  function updateHud() {
    hud.score.textContent = score.toLocaleString();
    hud.time.textContent = Math.max(0, Math.ceil(ROUND - elapsed));
    hud.lives.textContent = "♥".repeat(lives) + "♡".repeat(LIVES - lives);
    hud.combo.textContent = combo >= 2 ? `${combo}연속${mult() > 1 ? " ×" + mult() : ""}` : "";
  }

  /* ---------- 진행 ---------- */

  // 물건 10개 묶음. 돌은 2개에서 시작해 최대 4개, 조개는 늘 2개, 나머지는 상소문. 순서만 섞는다.
  function fillBag() {
    const rocks = Math.round(Math.min(0.18 + elapsed * 0.004, 0.38) * 10);
    bag = [...Array(rocks).fill("rock"), "shell", "shell", ...Array(8 - rocks).fill("scroll")];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }

  function nextKind() {
    if (goldDue > 0) { goldDue--; goldMade++; return "gold"; }
    if (!bag.length) fillBag();
    return bag.pop();
  }

  // 떨어질 자리(왼쪽 끝 x). 돌은 아무 데나, 좋은 물건은 앞선 좋은 물건을 받고 나서 갈 만한 곳에만.
  function pickX(kind, img, vy) {
    let lo = 4, hi = W - 4 - img.width;
    if (kind === "rock") return lo + Math.random() * (hi - lo);
    const at = elapsed + (GROUND - FH + 4) / vy; // 머리에 닿는 때(초)
    if (lastGood) {
      const far = Math.max(REACH_MIN, Math.abs(at - lastGood.at) * SPEED * REACH);
      const mid = lastGood.cx - img.width / 2;
      lo = Math.max(lo, mid - far);
      hi = Math.min(hi, mid + far);
    }
    const x = lo + Math.random() * (hi - lo);
    lastGood = { cx: x + img.width / 2, at };
    return x;
  }

  function spawn() {
    const kind = nextKind();
    const img = KINDS[kind].img;
    const vy = (55 + elapsed * 2.2) * (0.85 + Math.random() * 0.3) * (kind === "gold" ? 1.25 : 1);
    items.push({
      kind, img, vy,
      x: pickX(kind, img, vy),
      y: -img.height,
      sway: kind === "scroll" ? Math.random() * Math.PI * 2 : null
    });
  }

  function addFloat(x, y, text, color) { floats.push({ x, y, text, color, t: 0 }); }

  function step(dt) {
    const secs = Math.ceil(ROUND - elapsed);
    elapsed += dt;
    const left5 = Math.ceil(ROUND - elapsed);
    if (left5 !== secs && left5 >= 1 && left5 <= 5) sfx("tick");

    // 이동: 키보드 또는 손가락/마우스가 있는 곳을 따라간다.
    let dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (!dir && pointerX != null && Math.abs(pointerX - player.x) > 2) dir = Math.sign(pointerX - player.x);
    player.vx = dir * SPEED;
    player.x = Math.max(FW / 2, Math.min(W - FW / 2, player.x + player.vx * dt));
    if (pointerX != null && !keys.left && !keys.right && Math.abs(pointerX - player.x) < 3) player.x = pointerX;

    // 걷는 중에는 왼발·오른발(2,3), 서 있을 때는 숨쉬기(0,1)
    player.frameT += dt;
    const moving = player.vx !== 0;
    const period = moving ? 0.12 : 0.5;
    if (player.frameT >= period) {
      player.frameT = 0;
      player.frame = moving ? (player.frame === 2 ? 3 : 2) : (player.frame === 0 ? 1 : 0);
    }

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawn();
      spawnIn = Math.max(0.32, 0.95 - elapsed * 0.011) * (0.7 + Math.random() * 0.6);
    }

    // 받는 범위: 덕돌아 몸통(가로 20px, 머리 위부터)
    const top = GROUND - FH, left = player.x - 10, right = player.x + 10;
    invuln = Math.max(0, invuln - dt);
    shake = Math.max(0, shake - dt);

    for (const it of items) {
      it.y += it.vy * dt;
      if (it.sway != null) { it.sway += dt * 3; it.x += Math.sin(it.sway) * 12 * dt; }
      const cx = it.x + it.img.width / 2;
      const bottom = it.y + it.img.height;
      if (bottom >= top + 4 && it.y <= GROUND - 6 && cx >= left && cx <= right) {
        it.dead = true;
        const k = KINDS[it.kind];
        if (k.good) {
          combo++; caught++;
          if (combo % GOLD_COMBO === 0 && goldMade + goldDue < GOLD_MAX) goldDue++; // 다음 물건이 황금 조개
          if (combo === 10 || combo === 20) sfx("mult");
          else sfx(it.kind, { rate: it.kind === "scroll" ? 1 + Math.min(combo, 20) / 50 : 1 });
          bestCombo = Math.max(bestCombo, combo);
          const got = k.value * mult();
          score += got;
          addFloat(cx, top - 4, "+" + got, it.kind === "gold" ? "#f6d77a" : "#ffffff");
        } else if (invuln <= 0) {
          sfx("rock"); lives--; combo = 0; invuln = 1.2; shake = 0.3;
          addFloat(cx, top - 4, "아야!", "#ff8a8a");
          if (lives <= 0) return end();
        }
      } else if (bottom >= GROUND + 2) {
        it.dead = true;
        if (KINDS[it.kind].good && combo >= 10) sfx("miss");
        if (KINDS[it.kind].good) combo = 0; // 놓치면 연속 끊김
        for (let i = 0; i < 4; i++) dust.push({ x: cx, y: GROUND, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30, t: 0 });
      }
    }
    items = items.filter((it) => !it.dead);
    for (const f of floats) { f.t += dt; f.y -= 18 * dt; }
    floats = floats.filter((f) => f.t < 0.8);
    for (const d of dust) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 120 * dt; }
    dust = dust.filter((d) => d.t < 0.4);

    updateHud();
    if (elapsed >= ROUND) end();
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));
    ctx.drawImage(bg, 0, 0);
    for (const it of items) ctx.drawImage(it.img, Math.round(it.x), Math.round(it.y));
    ctx.fillStyle = "#cdbf9f";
    for (const d of dust) ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 1);
    // 다친 직후에는 깜빡인다
    const blink = invuln > 0 && Math.floor(invuln * 10) % 2 === 0;
    if (hero.complete && !blink) {
      ctx.drawImage(hero, player.frame * FW, 0, FW, FH, Math.round(player.x - FW / 2), GROUND - FH, FW, FH);
    }
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    for (const f of floats) {
      ctx.globalAlpha = 1 - f.t / 0.8;
      ctx.fillStyle = "#000";
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.restore();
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

  function showOverlay(html) {
    overlay.innerHTML = html;
    overlay.hidden = false;
  }

  function ready() {
    state = "ready";
    reset();
    showOverlay(`
      <img class="game-portrait" src="assets/img/pixel/duckdol-portrait.png" alt="" width="96" height="120">
      <h3>상소문 받기</h3>
      <ul class="game-rules">
        <li>←→ 키 또는 화면을 눌러 덕돌아를 움직인다</li>
        <li>상소문 <b>+10</b> · 조개 <b>+30</b> · 황금 조개 <b>+100</b></li>
        <li>돌멩이에 맞으면 ♥ 하나를 잃는다</li>
        <li>연속으로 받으면 10개 ×2, 20개 ×3</li>
        <li><b>${GOLD_COMBO}개 연속</b>마다 황금 조개가 나온다 (한 판 최대 ${GOLD_MAX}개)</li>
      </ul>
      <button class="btn primary" type="button" data-act="start">시작 (Space)</button>
      <p class="game-best">내 최고 기록 <b>${Number(recall("best:" + GAME) || 0).toLocaleString()}</b>점</p>`);
  }

  function start() {
    reset();
    overlay.hidden = true;
    state = "play";
    canvas.focus();
    window.GAME_CORE.sound.unlock().then(() => sfx("start"));
  }

  function pause() {
    if (state !== "play") return;
    state = "paused";
    showOverlay(`<h3>잠시 멈춤</h3><button class="btn primary" type="button" data-act="resume">계속 (Space)</button>`);
  }

  function resume() {
    window.GAME_CORE.sound.unlock();
    overlay.hidden = true;
    state = "play";
    canvas.focus();
  }

  function end() {
    if (state === "over") return;
    state = "over";
    sfx(lives <= 0 ? "over" : "finish");
    keys.left = keys.right = false;
    pointerX = null;
    const prevBest = Number(recall("best:" + GAME) || 0);
    const isBest = score > prevBest;
    if (isBest) remember("best:" + GAME, String(score));
    const reason = lives <= 0 ? "돌멩이에 세 번 맞았다!" : "시간이 다 되었다!";
    const brag = "write.html?cat=free&title=" + encodeURIComponent(`[놀이마당] 상소문 받기 ${score.toLocaleString()}점`);
    showOverlay(`
      <p class="game-reason">${reason}</p>
      <h3>${score.toLocaleString()}점${isBest ? ' <span class="badge new">최고 기록</span>' : ""}</h3>
      <p class="game-stats">받은 물건 ${caught}개 · 최고 연속 ${bestCombo}</p>
      ${ST.enabled ? `
      <form class="game-submit" id="score-form">
        <input name="nick" maxlength="20" required placeholder="닉네임" aria-label="닉네임" value="${esc(recall("nick") || "")}">
        <button class="btn primary" type="submit">명예의 전당 등록</button>
      </form>
      <p class="game-submit-msg" id="score-msg"></p>` : `<p class="game-submit-msg">글 저장소가 연결되면 명예의 전당에 올릴 수 있습니다.</p>`}
      <div class="game-actions">
        <button class="btn" type="button" data-act="start">다시 하기 (Space)</button>
        <a class="btn" href="${brag}">자유게시판에 자랑하기</a>
      </div>`);
    const form = $("score-form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const nick = form.nick.value.trim();
        if (!nick) return;
        const btn = form.querySelector("button");
        btn.disabled = true;
        ST.submitScore(GAME, nick, score).then((rank) => {
          remember("nick", nick);
          form.remove();
          $("score-msg").innerHTML = `등록했습니다. 이번 점수는 최근 7일 <b>${rank}위</b>!`;
          loadHall();
        }).catch((err) => {
          $("score-msg").textContent = err.message;
          btn.disabled = false;
        });
      });
    }
  }

  /* ---------- 입력 ---------- */

  overlay.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    ({ start, resume })[b.dataset.act]();
  });

  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  addEventListener("keydown", (e) => {
    if (typing(e)) return;
    const k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = true;
    else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = true;
    else if (k === " " || k === "Enter") {
      if (state === "ready" || state === "over") start();
      else if (state === "paused") resume();
    } else if (k === "Escape" || k === "p" || k === "P") {
      if (state === "play") pause(); else if (state === "paused") resume();
      else return;
    } else return;
    pointerX = null;
    e.preventDefault(); // 방향키·스페이스로 화면이 스크롤되지 않게
  });
  addEventListener("keyup", (e) => {
    const k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = false;
    if (k === "ArrowRight" || k === "d" || k === "D") keys.right = false;
  });

  // 손가락·마우스: 누르고 있는 곳으로 덕돌아가 따라간다.
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * W;
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "play") return;
    canvas.setPointerCapture(e.pointerId);
    pointerX = toWorld(e);
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => { if (pointerX != null && state === "play") pointerX = toWorld(e); });
  const release = () => { pointerX = null; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  // 다른 탭으로 가면 멈춘다. PC는 다른 창을 눌러도 멈추고, 휴대폰은 앱을 바꿀 때만 멈춘다.
  // 글자 선택 막기, 멈춤 버튼, 전체 화면은 game-core.js의 공통 도구를 쓴다.
  const C = window.GAME_CORE;
  C.pauseOnBlur(pause);
  C.setupStage(canvas.closest(".game-stage"), {
    sound: true, ratio: 3 / 4, orientation: "portrait",
    onPause: () => { if (state === "play") pause(); else if (state === "paused") resume(); }
  });

  /* ---------- 명예의 전당 (오른쪽 상자) ---------- */

  function loadHall() {
    const box = $("hall-list");
    if (!ST.enabled) { box.innerHTML = `<li class="empty">글 저장소가 연결되면 순위가 보입니다.</li>`; return; }
    ST.topScores(GAME, 7, 10).then((rows) => {
      box.innerHTML = rows.length
        ? rows.map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.nickname)}</span><em>${Number(r.score).toLocaleString()}</em></li>`).join("")
        : `<li class="empty">아직 기록이 없습니다. 첫 1등이 되어 보세요!</li>`;
    }).catch((e) => { box.innerHTML = `<li class="error">순위를 불러오지 못했습니다. (${esc(e.message)})</li>`; });
  }

  ready();
  loadHall();
  requestAnimationFrame(loop);

  // 테스트·디버그용 (화면 동작에는 쓰지 않음)
  window.__sangso = { get state() { return state; }, get score() { return score; }, get lives() { return lives; },
    get items() { return items; }, get player() { return player; }, get combo() { return combo; }, get goldMade() { return goldMade; }, end, start, setElapsed: (t) => { elapsed = t; } };
})();
