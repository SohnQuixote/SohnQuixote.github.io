/*
 * 놀이마당 2번 게임: 덕돌아 서바이버 (데모 · 1스테이지).
 * 덕돌아는 움직이기만 하고 무기는 저절로 나간다. 몰려오는 승호인 병사를 쓰러뜨리고 엽전을 모아 레벨을 올린다.
 * 2:00 중간 보스(승호인 조종사), 4:00 최종 보스(승호인 토후). 토후를 쓰러뜨리면 클리어, 덕돌아 체력이 0이 되면 끝.
 *
 * 화면은 384×216(가로 16:9) 작은 캔버스에 그리고 CSS로 키운다. 카메라가 덕돌아를 따라간다.
 * 수치는 survivor-data.js, 그림은 survivor-art.js, 공통 도구는 game-core.js.
 */
(function () {
  const C = window.GAME_CORE, A = window.SURVIVOR_ART, D = window.SURVIVOR_DATA;
  const { renderSubFrame } = window.UI;
  const GAME = "survivor";
  // 화면 크기: PC·휴대폰 가로는 384×216, 휴대폰을 세로로 들면 216×384 (보이는 넓이는 같다). applyShape()가 바꾼다.
  let W = 384, H = 216;
  const CELL = 32;

  renderSubFrame(2, "덕돌아 서바이버", "game-survivor.html");

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const $ = (id) => document.getElementById(id);
  const overlay = $("game-overlay"), banner = $("surv-banner"), bossBar = $("surv-boss"), slots = $("surv-slots");
  const hud = { hp: $("hud-hp"), hpText: $("hud-hptext"), lv: $("hud-lv"), xp: $("hud-xp"), kills: $("hud-kills"), score: $("hud-score"), time: $("hud-time"), bossName: $("boss-name"), bossHp: $("boss-hp") };
  const hallList = $("hall-list");
  const stage = canvas.closest(".game-stage");

  const hero = new Image();
  hero.src = "assets/img/pixel/duckdol-sprite.png";
  const floorPattern = ctx.createPattern(A.floor, "repeat");
  const iconUrl = {};
  const icon = (key) => iconUrl[key] || (iconUrl[key] = A.img[key].toDataURL());

  /* ---------- 효과음 (음 적는 법은 game-core.js renderNotes) ---------- */

  // 자주 나는 소리(때리기·처치·엽전·무기)는 작게, 부를 때 gap으로 겹침을 막는다
  const { tune, ring } = C;
  const SFX = {
    start: tune([262, 330, 392, 523], 0.12, 0.16, "square", 0.07),
    swing: [{ f: 300, to: 130, d: 0.09, w: "triangle", v: 0.07 }],
    throw: [{ f: 520, to: 860, d: 0.07, w: "triangle", v: 0.05 }],
    seal: [{ f: 150, to: 45, d: 0.22, w: "triangle", v: 0.2 }],
    hit: [{ f: 240, to: 170, d: 0.04, w: "square", v: 0.025 }],
    kill: [{ f: 420, to: 110, d: 0.09, w: "square", v: 0.04 }],
    coin: [{ f: 880, to: 1175, d: 0.05, w: "square", v: 0.035 }],
    hurt: [{ f: 210, to: 80, d: 0.18, w: "sawtooth", v: 0.13 }],
    heal: tune([523, 659, 880], 0.07, 0.12, "triangle", 0.16),
    magnet: [{ f: 260, to: 1300, d: 0.3, w: "triangle", v: 0.14 }],
    stamp: ring(0, 0.16),
    level: tune([523, 659, 784, 1047], 0.07, 0.14, "square", 0.07),
    pick: [{ f: 660, to: 990, d: 0.09, w: "triangle", v: 0.14 }],
    chest: tune([392, 523, 659, 784], 0.08, 0.14, "triangle", 0.16),
    evolve: [...tune([523, 659, 784, 1047, 1319], 0.09, 0.18, "square", 0.07), ...ring(0.45, 0.16)],
    boss: tune([196, 185, 196, 185], 0.2, 0.18, "sawtooth", 0.1),
    shout: [{ f: 160, to: 300, d: 0.3, w: "sawtooth", v: 0.1 }],
    dive: [{ f: 900, to: 260, d: 0.45, w: "triangle", v: 0.12 }],
    over: tune([392, 330, 262, 196], 0.18, 0.24, "triangle", 0.18),
    clear: [...tune([523, 659, 784, 1047, 784, 1047], 0.12, 0.18, "square", 0.07), ...ring(0.72, 0.14)]
  };
  const sfx = C.sfx(SFX);

  /* ---------- 상태 ---------- */

  let state = "ready";       // ready | play | pause | levelup | over
  let t, kills, stamps, level, xp, pending, P, enemies, shots, ebullets, pickups, effects, floats;
  let owned, nextWave, flags, boss, god = false, cleared, clearTime, bannerT;
  let grid = new Map();

  function reset() {
    t = 0; kills = 0; stamps = 0; level = 1; xp = 0; pending = 0;
    P = { x: 0, y: 0, hp: D.PLAYER.hp, ax: 1, ay: 0, face: 1, inv: 0, walk: 0, moving: false };
    enemies = []; shots = []; ebullets = []; pickups = []; effects = []; floats = [];
    owned = { weapons: { club: { lv: 1, cd: 0.3, evo: false } }, passives: {} };
    nextWave = D.WAVES.map((w) => w[0]);
    flags = { mid: false, boss: false, enraged: false, summoned: false };
    boss = null; cleared = false; clearTime = 0; bannerT = 0;
    banner.hidden = true; bossBar.hidden = true;
    renderSlots();
  }

  // 패시브를 합친 능력치
  function stats() {
    const lv = (k) => owned.passives[k] || 0;
    return {
      maxHp: D.PLAYER.hp + lv("robe") * D.PASSIVES.robe.per.hp,
      armor: lv("robe") * D.PASSIVES.robe.per.armor,
      cd: Math.max(0.5, 1 - lv("hat") * D.PASSIVES.hat.per.cd),
      area: 1 + lv("glasses") * D.PASSIVES.glasses.per.area,
      speed: D.PLAYER.speed * (1 + lv("shoes") * D.PASSIVES.shoes.per.speed),
      pickup: D.PLAYER.pickup * (1 + lv("pouch") * D.PASSIVES.pouch.per.pickup)
    };
  }
  function wstat(id) {
    const w = owned.weapons[id], def = D.WEAPONS[id];
    return w.evo ? def.evo.stat : def.lv[w.lv - 1];
  }
  const curScore = () => D.score({ kills, time: t, cleared, clearTime, stamps });

  /* ---------- 공간 격자: 가까운 적만 빨리 찾기 ---------- */

  function buildGrid() {
    grid = new Map();
    for (const e of enemies) {
      const k = Math.floor(e.x / CELL) + "," + Math.floor(e.y / CELL);
      let a = grid.get(k);
      if (!a) grid.set(k, (a = []));
      a.push(e);
    }
  }
  function near(x, y, r, fn) {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const a = grid.get(cx + "," + cy);
      if (a) for (const e of a) if (e.hp > 0) fn(e);
    }
  }
  function nearest(x, y, n) {
    return enemies.filter((e) => e.hp > 0 && Math.abs(e.x - P.x) < W / 2 + 20 && Math.abs(e.y - P.y) < H / 2 + 20)
      .map((e) => [e, (e.x - x) ** 2 + (e.y - y) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, n).map((a) => a[0]);
  }

  /* ---------- 적 ---------- */

  function spawn(kind, x, y) {
    const def = D.ENEMIES[kind];
    if (x == null) {
      const a = Math.random() * Math.PI * 2, d = 230 + Math.random() * 30;
      x = P.x + Math.cos(a) * d; y = P.y + Math.sin(a) * d;
    }
    const hp = def.boss ? def.hp : Math.round(def.hp * (1 + D.HP_GROW * t));
    const e = { kind, def, art: A.mobs[kind], x, y, hp, maxHp: hp, r: def.r, speed: def.speed * (0.9 + Math.random() * 0.2), anim: Math.random(), flash: 0, orbCd: 0, shoot: (def.ranged ? def.ranged.every * Math.random() : 0), mode: "chase", modeT: 3, tx: 0, ty: 0, shout: 5 };
    enemies.push(e);
    return e;
  }

  function showBanner(text, sec) {
    banner.textContent = text;
    banner.hidden = false;
    bannerT = sec || 2.5;
  }

  function spawnBoss(kind) {
    const a = Math.random() * Math.PI * 2;
    boss = spawn(kind, P.x + Math.cos(a) * 200, P.y + Math.sin(a) * 120);
    hud.bossName.textContent = boss.def.name;
    bossBar.hidden = false;
  }

  function hurt(e, dmg, kx, ky) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    sfx("hit", { gap: 0.09 });
    e.flash = 0.08;
    if (!e.def.boss && (kx || ky)) { e.x += kx; e.y += ky; }
    if (floats.length < 50) floats.push({ x: e.x, y: e.y - e.r - 4, text: String(Math.round(dmg)), color: "#fff", t: 0 });
    if (e.hp <= 0) kill(e);
  }

  function kill(e) {
    kills++;
    sfx("kill", { gap: 0.08 });
    dropCoin(e.x, e.y, e.def.xp);
    if (e.def.boss) {
      pickups.push({ type: "chest", x: e.x, y: e.y });
      if (e === boss) { boss = null; bossBar.hidden = true; }
      if (e.kind === "emir") { cleared = true; clearTime = t; showBanner("승호인 토후 격파!", 2); sfx("clear"); setTimeout(() => end(), 1200); }
      return;
    }
    const r = Math.random();
    if (e.def.drop) {
      if (r < 0.4) pickups.push({ type: "yakgwa", x: e.x + 6, y: e.y });
      else if (r < 0.55) pickups.push({ type: "magnet", x: e.x + 6, y: e.y });
    } else if (r < D.DROPS.stamp) pickups.push({ type: "stamp", x: e.x, y: e.y });
    else if (r < D.DROPS.stamp + D.DROPS.yakgwa) pickups.push({ type: "yakgwa", x: e.x, y: e.y });
    else if (r < D.DROPS.stamp + D.DROPS.yakgwa + D.DROPS.magnet) pickups.push({ type: "magnet", x: e.x, y: e.y });
  }

  function coinImg(v) { return v >= 25 ? "coin3" : v >= 5 ? "coin2" : "coin1"; }
  function dropCoin(x, y, v) {
    const coins = pickups.filter((p) => p.type === "coin");
    if (coins.length > 280) { // 엽전이 너무 많으면 아무 엽전에 값을 합친다
      const c = coins[Math.floor(Math.random() * coins.length)];
      c.v += v; c.img = coinImg(c.v);
      return;
    }
    pickups.push({ type: "coin", x: x + (Math.random() * 6 - 3), y: y + (Math.random() * 6 - 3), v, img: coinImg(v) });
  }

  function hurtPlayer(dmg) {
    if (P.inv > 0 || god || state !== "play") return;
    const s = stats();
    dmg = Math.max(1, dmg - s.armor);
    P.hp -= dmg;
    if (P.hp > 0) sfx("hurt");
    P.inv = D.PLAYER.iframe;
    floats.push({ x: P.x, y: P.y - 30, text: "-" + dmg, color: "#ff6b6b", t: 0 });
    if (P.hp <= 0) { P.hp = 0; end(); }
  }

  /* ---------- 무기 ---------- */

  function fire(id, st, s) {
    const area = s.area;
    if (id !== "seal") sfx(id === "club" ? "swing" : "throw", { gap: 0.12 });   // 옥새는 찍히는 순간에 낸다
    if (id === "club") {
      const range = st.range * area;
      // 가장 가까운 적 쪽으로 휘두른다 (도망치는 중에도 등 뒤 적을 칠 수 있게). 근처에 없으면 바라보는 쪽.
      let ax = P.ax, ay = P.ay;
      const tgt = nearest(P.x, P.y - 8, 1)[0];
      if (tgt && Math.hypot(tgt.x - P.x, tgt.y - P.y) < range * 1.6) {
        const d = Math.hypot(tgt.x - P.x, tgt.y - (P.y - 8)) || 1;
        ax = (tgt.x - P.x) / d; ay = (tgt.y - (P.y - 8)) / d;
      }
      effects.push({ type: "swing", t: 0, life: 0.18, range, full: !!st.full, ax, ay });
      near(P.x, P.y - 8, range, (e) => {
        const dx = e.x - P.x, dy = e.y - (P.y - 8), d = Math.hypot(dx, dy) || 1;
        if (d > range + e.r) return;
        if (!st.full && (dx * ax + dy * ay) / d < -0.15) return;
        hurt(e, st.dmg, (dx / d) * 6, (dy / d) * 6);
      });
    } else if (id === "scroll") {
      const targets = nearest(P.x, P.y - 8, st.count);
      for (let i = 0; i < st.count; i++) {
        const e = targets[i % Math.max(1, targets.length)];
        let dx = P.ax, dy = P.ay;
        if (e) { dx = e.x - P.x; dy = e.y - (P.y - 8); }
        const d = Math.hypot(dx, dy) || 1, sp = 175;
        const spread = targets.length ? 0 : (i - (st.count - 1) / 2) * 0.25;
        const a = Math.atan2(dy / d, dx / d) + spread;
        shots.push({ type: "scroll", x: P.x, y: P.y - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.5, dmg: st.dmg, pierce: st.pierce, hit: new Set(), r: 5 * area });
      }
    } else if (id === "shell") {
      for (let i = 0; i < st.count; i++) {
        const a = Math.atan2(P.ay, P.ax) + (i - (st.count - 1) / 2) * 0.7;
        shots.push({ type: "shell", x: P.x, y: P.y - 8, dx: Math.cos(a), dy: Math.sin(a), t: 0, back: false, dmg: st.dmg, hit: new Set(), r: 7 * area });
      }
    } else if (id === "seal") {
      const pool = nearest(P.x, P.y, 25);
      for (let i = 0; i < st.count; i++) {
        const e = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
        const x = e ? e.x : P.x + (Math.random() * 120 - 60), y = e ? e.y : P.y + (Math.random() * 80 - 40);
        effects.push({ type: "seal", x, y, t: 0, life: 0.85, delay: 0.5, done: false, radius: st.radius * area, dmg: st.dmg });
      }
    }
  }

  function updateWeapons(dt, s) {
    for (const id in owned.weapons) {
      const w = owned.weapons[id], st = wstat(id);
      if (id === "orb") continue;
      w.cd -= dt;
      if (w.cd <= 0) { fire(id, st, s); w.cd = st.cd * s.cd; }
    }
    // 용보 수호: 늘 돌고 있으니 매 프레임 닿는 적을 확인한다
    if (owned.weapons.orb) {
      const st = wstat("orb"), rad = st.radius * s.area;
      for (let i = 0; i < st.count; i++) {
        const a = t * st.spin + (i * Math.PI * 2) / st.count;
        const ox = P.x + Math.cos(a) * rad, oy = P.y - 8 + Math.sin(a) * rad;
        near(ox, oy, 10, (e) => {
          if (e.orbCd > 0 || Math.hypot(e.x - ox, e.y - oy) > e.r + 5) return;
          e.orbCd = 0.45;
          hurt(e, st.dmg, Math.cos(a) * 4, Math.sin(a) * 4);
        });
      }
    }
  }

  function updateShots(dt) {
    for (const s of shots) {
      if (s.type === "scroll") {
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
        near(s.x, s.y, 20, (e) => {
          if (s.pierce <= 0 || s.hit.has(e) || Math.hypot(e.x - s.x, e.y - s.y) > e.r + s.r) return;
          s.hit.add(e); s.pierce--;
          hurt(e, s.dmg, s.vx * 0.02, s.vy * 0.02);
        });
        if (s.pierce <= 0) s.life = 0;
      } else if (s.type === "shell") {
        s.t += dt;
        if (!s.back && s.t > 0.75) { s.back = true; s.hit.clear(); }
        if (!s.back) {
          const sp = 170 * (1 - s.t / 0.85);
          s.x += s.dx * sp * dt; s.y += s.dy * sp * dt;
        } else {
          const dx = P.x - s.x, dy = P.y - 8 - s.y, d = Math.hypot(dx, dy) || 1;
          const sp = Math.min(220, 60 + (s.t - 0.75) * 260);
          s.x += (dx / d) * sp * dt; s.y += (dy / d) * sp * dt;
          if (d < 8 || s.t > 3) s.life = 0;
        }
        near(s.x, s.y, 24, (e) => {
          if (s.hit.has(e) || Math.hypot(e.x - s.x, e.y - s.y) > e.r + s.r) return;
          s.hit.add(e);
          hurt(e, s.dmg, s.dx * 5, s.dy * 5);
        });
      }
    }
    shots = shots.filter((s) => s.life == null || s.life > 0);
  }

  /* ---------- 한 걸음 ---------- */

  function input() {
    let x = 0, y = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) x--;
    if (keys.has("ArrowRight") || keys.has("KeyD")) x++;
    if (keys.has("ArrowUp") || keys.has("KeyW")) y--;
    if (keys.has("ArrowDown") || keys.has("KeyS")) y++;
    if (joy) {
      const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
      if (d > 3) { const m = Math.min(1, d / 18); x = (dx / d) * m; y = (dy / d) * m; }
    }
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    return [x, y];
  }

  function step(dt) {
    t += dt;
    const s = stats();
    if (P.hp > s.maxHp) P.hp = s.maxHp;

    // 덕돌아 이동
    const [mx, my] = input();
    P.moving = mx !== 0 || my !== 0;
    if (P.moving) {
      P.x += mx * s.speed * dt; P.y += my * s.speed * dt;
      const d = Math.hypot(mx, my);
      P.ax = mx / d; P.ay = my / d;
      if (Math.abs(mx) > 0.2) P.face = mx > 0 ? 1 : -1;
      P.walk += dt;
    }
    P.inv = Math.max(0, P.inv - dt);

    // 시간표: 보스, 광폭화, 몹 등장
    if (!flags.mid && t >= D.STAGE.midBossAt) { flags.mid = true; spawnBoss("pilot"); showBanner("승호인 조종사 출격!", 2.5); sfx("boss"); }
    if (!flags.boss && t >= D.STAGE.bossAt) {
      flags.boss = true;
      if (boss) { boss.hp = 0; kill(boss); }
      spawnBoss("emir");
      showBanner("덕돌침략자들을 소멸하라!", 3); sfx("boss");
    }
    if (!flags.enraged && t >= D.STAGE.enrageAt && boss && boss.kind === "emir") {
      flags.enraged = true; boss.speed *= 1.6;
      showBanner("토후가 분노했다!", 2.5); sfx("boss");
    }
    D.WAVES.forEach((w, i) => {
      if (t < w[0] || t >= w[1] || t < nextWave[i]) return;
      nextWave[i] = t + w[3] * (flags.enraged ? 0.6 : 1);
      const cap = D.STAGE.enemyCap(t);
      for (let k = 0; k < w[4] && enemies.length < cap; k++) spawn(w[2]);
    });

    buildGrid();
    updateEnemies(dt);
    buildGrid();
    updateWeapons(dt, s);
    updateShots(dt);
    updateEffects(dt);
    updatePickups(dt, s);
    enemies = enemies.filter((e) => e.hp > 0);

    for (const f of floats) { f.t += dt; f.y -= 18 * dt; }
    floats = floats.filter((f) => f.t < 0.6);
    if (bannerT > 0 && (bannerT -= dt) <= 0) banner.hidden = true;

    if (pending > 0 && state === "play") levelUp();
  }

  function updateEnemies(dt) {
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      e.anim += dt; e.flash = Math.max(0, e.flash - dt); e.orbCd = Math.max(0, e.orbCd - dt);
      let dx = P.x - e.x, dy = P.y - 4 - e.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      let sp = e.speed;

      if (e.kind === "pilot") {
        e.modeT -= dt;
        if (e.mode === "chase" && e.modeT <= 0) { e.mode = "aim"; e.modeT = 1.0; e.tx = P.x; e.ty = P.y; }
        else if (e.mode === "aim") { sp = 0; if (e.modeT <= 0) { e.mode = "dive"; e.modeT = 2; sfx("dive"); } }
        if (e.mode === "dive") {
          const tx = e.tx - e.x, ty = e.ty - e.y, td = Math.hypot(tx, ty);
          if (td < 6 || e.modeT <= 0) { e.mode = "chase"; e.modeT = 4.5; effects.push({ type: "dust", x: e.x, y: e.y, t: 0, life: 0.3 }); }
          else { dx = tx / td; dy = ty / td; sp = 230; }
        }
      } else if (e.kind === "emir") {
        e.shout -= dt;
        if (e.shout <= 0) {
          e.shout = flags.enraged ? 3.5 : 6;
          effects.push({ type: "ring", x: e.x, y: e.y, r: 4, max: 140, speed: 120, dmg: 16, hit: false, t: 0, life: 99 });
          showBanner("소멸하라!", 1.2); sfx("shout");
        }
        if (!flags.summoned && e.hp < e.maxHp / 2) {
          flags.summoned = true;
          for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; spawn("soldier", e.x + Math.cos(a) * 40, e.y + Math.sin(a) * 40); }
          showBanner("승호인 근위대, 앞으로!", 2);
        }
      } else if (e.def.ranged) {
        const R = e.def.ranged;
        if (d < R.keep - 10) sp = -e.speed * 0.6;
        else if (d < R.keep + 25) sp = 0;
        e.shoot -= dt;
        if (e.shoot <= 0 && d < 200) {
          e.shoot = R.every;
          ebullets.push({ x: e.x, y: e.y - 4, vx: dx * R.speed, vy: dy * R.speed, life: 3, dmg: R.dmg });
        }
      }

      e.x += dx * sp * dt; e.y += dy * sp * dt;

      // 너무 멀어진 졸병은 앞쪽으로 다시 데려온다
      if (!e.def.boss && d > 420) {
        const a = Math.atan2(P.ay, P.ax) + (Math.random() - 0.5) * 1.6;
        e.x = P.x + Math.cos(a) * 240; e.y = P.y + Math.sin(a) * 240;
      }
      if (d < e.r + 7) hurtPlayer(e.def.dmg);
    }
    // 서로 겹치지 않게 살짝 밀어낸다
    for (const a of grid.values()) {
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        const p = a[i], q = a[j];
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), m = p.r + q.r - 2;
        if (d > 0 && d < m) {
          const push = (m - d) / 2 / d;
          if (!p.def.boss) { p.x -= dx * push; p.y -= dy * push; }
          if (!q.def.boss) { q.x += dx * push; q.y += dy * push; }
        }
      }
    }
    for (const b of ebullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (Math.hypot(b.x - P.x, b.y - (P.y - 8)) < 7) { b.life = 0; hurtPlayer(b.dmg); }
    }
    ebullets = ebullets.filter((b) => b.life > 0);
  }

  function updateEffects(dt) {
    for (const f of effects) {
      f.t += dt;
      if (f.type === "seal" && !f.done && f.t >= f.delay) {
        f.done = true;
        sfx("seal", { gap: 0.1 });
        near(f.x, f.y, f.radius + 20, (e) => { if (Math.hypot(e.x - f.x, e.y - f.y) < f.radius + e.r) hurt(e, f.dmg, 0, 0); });
      } else if (f.type === "ring") {
        f.r += f.speed * dt;
        if (f.r > f.max) f.life = 0;
        if (!f.hit && Math.abs(Math.hypot(P.x - f.x, P.y - 6 - f.y) - f.r) < 7) { f.hit = true; hurtPlayer(f.dmg); }
      }
    }
    effects = effects.filter((f) => f.t < f.life);
  }

  function updatePickups(dt, s) {
    for (const p of pickups) {
      const dx = P.x - p.x, dy = P.y - 8 - p.y, d = Math.hypot(dx, dy) || 1;
      if (p.pull || d < s.pickup) {
        p.pull = true;
        p.sp = Math.min(260, (p.sp || 60) + 400 * dt);
        p.x += (dx / d) * p.sp * dt; p.y += (dy / d) * p.sp * dt;
      }
      if (d < 9) { p.got = true; collect(p, s); }
    }
    pickups = pickups.filter((p) => !p.got);
  }

  function collect(p, s) {
    if (p.type === "coin") {
      xp += p.v;
      sfx("coin", { gap: 0.05, rate: p.v >= 25 ? 1.5 : p.v >= 5 ? 1.2 : 1 });   // 비싼 엽전일수록 높은 소리
      let need = D.xpNeed(level);
      while (xp >= need) { xp -= need; level++; pending++; need = D.xpNeed(level); }
    } else if (p.type === "yakgwa") {
      P.hp = Math.min(s.maxHp, P.hp + D.HEAL);
      floats.push({ x: P.x, y: P.y - 30, text: "+" + D.HEAL, color: "#7ec850", t: 0 });
      sfx("heal");
    } else if (p.type === "magnet") {
      sfx("magnet");
      for (const c of pickups) if (c.type === "coin") c.pull = true;
    } else if (p.type === "stamp") {
      stamps++; sfx("stamp");
      floats.push({ x: P.x, y: P.y - 30, text: "승호우표 +100", color: "#eab842", t: 0 });
    } else if (p.type === "chest") {
      openChest();
    }
  }

  /* ---------- 레벨업과 보물 상자 ---------- */

  function choices() {
    const out = [], L = D.LIMITS;
    const nW = Object.keys(owned.weapons).length, nP = Object.keys(owned.passives).length;
    for (const id in D.WEAPONS) {
      const w = owned.weapons[id];
      if (w) { if (!w.evo && w.lv < L.maxLevel) out.push({ kind: "weapon", id, lv: w.lv + 1 }); }
      else if (nW < L.weapons) out.push({ kind: "weapon", id, lv: 1 });
    }
    for (const id in D.PASSIVES) {
      const lv = owned.passives[id] || 0;
      if (lv) { if (lv < L.maxLevel) out.push({ kind: "passive", id, lv: lv + 1 }); }
      else if (nP < L.passives) out.push({ kind: "passive", id, lv: 1 });
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    const pick = out.slice(0, 3);
    if (!pick.length) pick.push({ kind: "heal", id: "yakgwa" });
    return pick;
  }

  function cardHtml(c, i) {
    let name, desc, img, tag;
    if (c.kind === "heal") { name = "약과"; desc = "체력을 " + D.HEAL + " 채운다."; img = "yakgwa"; tag = "회복"; }
    else {
      const def = c.kind === "weapon" ? D.WEAPONS[c.id] : D.PASSIVES[c.id];
      name = def.name; desc = def.desc; img = def.icon;
      tag = c.lv === 1 ? "새로 얻음" : "Lv." + (c.lv - 1) + " → " + c.lv;
      if (c.kind === "weapon" && c.lv > 1) {
        const a = def.lv[c.lv - 2], b = def.lv[c.lv - 1];
        desc = Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => ({ dmg: "피해", cd: "재사용", count: "개수", pierce: "관통", range: "범위", radius: "범위", spin: "회전" }[k] + " " + a[k] + "→" + b[k])).join(", ");
      }
    }
    return `<button class="surv-card" type="button" data-act="pick" data-i="${i}">
      <img src="${icon(img)}" alt="" width="40" height="40">
      <span><small>${tag}</small><strong>${name}</strong><em>${desc}</em></span>
      <kbd>${i + 1}</kbd></button>`;
  }

  let offer = [];
  function levelUp() {
    state = "levelup";
    pending--; sfx("level");
    offer = choices();
    offerAt = performance.now();
    showOverlay(`<h3>레벨 ${level - pending}!</h3><p class="game-rules">하나를 고르세요${C.isTouch() ? "" : " (숫자 키 1·2·3)"}</p>
      <div class="surv-cards">${offer.map(cardHtml).join("")}</div>`);
  }

  function apply(c) {
    if (c.kind === "heal") P.hp = Math.min(stats().maxHp, P.hp + D.HEAL);
    else if (c.kind === "weapon") {
      if (owned.weapons[c.id]) owned.weapons[c.id].lv = c.lv;
      else owned.weapons[c.id] = { lv: 1, cd: 0.2, evo: false };
    } else {
      const before = stats().maxHp;
      owned.passives[c.id] = c.lv;
      P.hp += stats().maxHp - before; // 곤룡포로 늘어난 체력만큼 채워 준다
    }
    renderSlots();
  }

  // 레벨업 창이 뜬 직후 0.35초는 고르지 않는다 (끌던 손가락이 카드를 잘못 누르거나 길게 누르기가 되는 것 방지)
  let offerAt = 0;
  function take(i, force) {
    const c = offer[i];
    if (!c) return;
    if (!force && performance.now() - offerAt < 350) return;
    offer = [];
    apply(c); sfx("pick");
    if (pending > 0) levelUp(); else resume();
  }

  function openChest() {
    state = "levelup";
    let html;
    const evo = Object.keys(owned.weapons).find((id) => {
      const w = owned.weapons[id], def = D.WEAPONS[id];
      return def.evo && !w.evo && w.lv >= D.LIMITS.maxLevel && owned.passives[def.evo.need];
    });
    sfx(evo ? "evolve" : "chest");
    if (evo) {
      const def = D.WEAPONS[evo];
      owned.weapons[evo].evo = true;
      html = `<div class="surv-card is-evo"><img src="${icon(def.icon)}" alt="" width="40" height="40"><span><small>진화!</small><strong>${def.name} → ${def.evo.name}</strong><em>${def.evo.desc}</em></span></div>`;
    } else {
      const c = choices()[0];
      apply(c);
      html = cardHtml(c, 0).replace("<kbd>1</kbd>", "").replace('data-act="pick"', "disabled");
      html += `<p class="game-rules">무기를 5레벨까지 올리고 짝이 되는 패시브를 가지면 상자에서 <b>진화</b>합니다.</p>`;
    }
    renderSlots();
    showOverlay(`<h3>보물 상자</h3><div class="surv-cards">${html}</div>
      <div class="game-actions"><button class="btn primary" type="button" data-act="resume">계속하기</button></div>`);
  }

  function renderSlots() {
    const w = Object.keys(owned.weapons).map((id) => {
      const o = owned.weapons[id], def = D.WEAPONS[id];
      return `<span title="${o.evo ? def.evo.name : def.name}"${o.evo ? ' class="is-evo"' : ""}><img src="${icon(def.icon)}" alt="" width="20" height="20"><b>${o.evo ? "★" : o.lv}</b></span>`;
    });
    const p = Object.keys(owned.passives).map((id) => `<span title="${D.PASSIVES[id].name}"><img src="${icon(D.PASSIVES[id].icon)}" alt="" width="20" height="20"><b>${owned.passives[id]}</b></span>`);
    slots.innerHTML = w.join("") + (p.length ? "<i></i>" + p.join("") : "");
  }

  /* ---------- 그리기 ---------- */

  function draw() {
    const cx = Math.round(P.x - W / 2), cy = Math.round(P.y - H / 2);
    ctx.save();
    ctx.translate(-cx, -cy);
    ctx.fillStyle = floorPattern;
    ctx.fillRect(cx, cy, W, H);

    const onScreen = (x, y, m) => x > cx - m && x < cx + W + m && y > cy - m && y < cy + H + m;

    for (const p of pickups) {
      if (!onScreen(p.x, p.y, 12)) continue;
      const img = A.img[p.type === "coin" ? p.img : p.type];
      ctx.drawImage(img, Math.round(p.x - img.width / 2), Math.round(p.y - img.height / 2 + (p.type === "chest" ? 0 : Math.sin(t * 5 + p.x) * 1)));
    }

    // 바닥에 깔리는 것: 옥새 예고, 조종사 그림자
    for (const f of effects) {
      if (f.type === "seal") {
        const k = Math.min(1, f.t / f.delay);
        if (!f.done) {
          ctx.strokeStyle = "rgba(196,38,44,.8)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(Math.round(f.x), Math.round(f.y), f.radius * (1.4 - k * 0.4), 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(196,38,44,${0.45 * (1 - (f.t - f.delay) / (f.life - f.delay))})`;
          ctx.beginPath(); ctx.arc(Math.round(f.x), Math.round(f.y), f.radius, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    for (const e of enemies) {
      if (e.kind !== "pilot") continue;
      if (e.mode === "aim" || e.mode === "dive") {
        ctx.fillStyle = "rgba(196,38,44,.35)";
        ctx.beginPath(); ctx.ellipse(e.tx, e.ty, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 14, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 적과 덕돌아를 y 순서로 그린다
    const list = enemies.filter((e) => onScreen(e.x, e.y, 50));
    list.push(P);
    list.sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (e === P) { drawHero(); continue; }
      const right = P.x > e.x;
      const fr = Math.floor(e.anim * (e.def.boss ? 4 : 6)) % 2;
      const set = e.flash > 0 ? (right ? e.art.flashR : e.art.flashL) : (right ? e.art.right : e.art.left);
      const img = set[fr];
      const lift = e.kind === "pilot" ? 12 : 0;
      ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(e.y - img.height + 4 - lift));
    }

    // 적 총알: 빨간 꼬리 + 깜빡이는 빨간 테두리로 엽전(금색)과 구분
    for (const b of ebullets) {
      const sp = Math.hypot(b.vx, b.vy) || 1;
      ctx.strokeStyle = "rgba(224,38,44,.55)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(b.x - (b.vx / sp) * 9, b.y - (b.vy / sp) * 9); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = Math.floor(t * 10) % 2 ? "rgba(255,60,60,.45)" : "rgba(255,60,60,.2)";
      ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(A.img.bullet, Math.round(b.x - 2), Math.round(b.y - 2));
    }
    for (const s of shots) {
      const img = A.img[s.type];
      ctx.save();
      ctx.translate(Math.round(s.x), Math.round(s.y));
      if (s.type === "shell") ctx.rotate(Math.floor(s.t * 16) * (Math.PI / 2));
      ctx.drawImage(img, -Math.floor(img.width / 2), -Math.floor(img.height / 2));
      ctx.restore();
    }
    if (owned.weapons.orb) {
      const st = wstat("orb"), rad = st.radius * stats().area;
      for (let i = 0; i < st.count; i++) {
        const a = t * st.spin + (i * Math.PI * 2) / st.count;
        ctx.drawImage(A.img.orb, Math.round(P.x + Math.cos(a) * rad - 4), Math.round(P.y - 8 + Math.sin(a) * rad - 4));
      }
    }

    for (const f of effects) {
      if (f.type === "swing") {
        const k = f.t / f.life, a0 = Math.atan2(f.ay, f.ax);
        ctx.strokeStyle = `rgba(234,184,66,${1 - k})`; ctx.lineWidth = 3;
        ctx.beginPath();
        if (f.full) ctx.arc(P.x, P.y - 8, f.range * (0.6 + k * 0.4), 0, Math.PI * 2);
        else ctx.arc(P.x, P.y - 8, f.range * (0.6 + k * 0.4), a0 - 1.4, a0 + 1.4);
        ctx.stroke();
        if (!f.full) ctx.drawImage(A.img.i_club, Math.round(P.x + Math.cos(a0 - 1.4 + k * 2.8) * f.range * 0.7 - 5), Math.round(P.y - 8 + Math.sin(a0 - 1.4 + k * 2.8) * f.range * 0.7 - 5));
      } else if (f.type === "seal" && f.done && f.t - f.delay < 0.2) {
        ctx.drawImage(A.img.seal, Math.round(f.x - 5), Math.round(f.y - 9));
      } else if (f.type === "ring") {
        ctx.strokeStyle = "rgba(196,38,44,.9)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke();
      } else if (f.type === "dust") {
        ctx.fillStyle = `rgba(120,100,70,${0.6 * (1 - f.t / f.life)})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, 10 + f.t * 40, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.font = "bold 8px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    for (const f of floats) {
      ctx.globalAlpha = 1 - f.t / 0.6;
      ctx.fillStyle = "#000"; ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 화면 밖 보스 방향 표시
    if (boss && !onScreen(boss.x, boss.y, -10)) {
      const a = Math.atan2(boss.y - P.y, boss.x - P.x);
      const x = W / 2 + Math.cos(a) * (W / 2 - 10), y = H / 2 + Math.sin(a) * (H / 2 - 10);
      ctx.fillStyle = "#c4262c";
      ctx.beginPath(); ctx.arc(Math.round(Math.max(8, Math.min(W - 8, x))), Math.round(Math.max(8, Math.min(H - 8, y))), 4, 0, Math.PI * 2); ctx.fill();
    }
    if (joy) {
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 18, 0, Math.PI * 2); ctx.stroke();
      const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy), m = Math.min(d, 18) / (d || 1);
      ctx.fillStyle = "rgba(255,255,255,.6)";
      ctx.beginPath(); ctx.arc(joy.ox + dx * m, joy.oy + dy * m, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawHero() {
    const s = stats();
    if (P.inv > 0 && Math.floor(P.inv * 20) % 2) return;
    const fr = P.moving ? 2 + (Math.floor(P.walk * 8) % 2) : Math.floor(t * 2) % 2;
    const x = Math.round(P.x - 12), y = Math.round(P.y - 26);
    ctx.fillStyle = "rgba(0,0,0,.2)";
    ctx.beginPath(); ctx.ellipse(P.x, P.y + 3, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    if (hero.complete && hero.naturalWidth) {
      if (P.face < 0) {
        ctx.save(); ctx.translate(x + 24, y); ctx.scale(-1, 1);
        ctx.drawImage(hero, fr * 24, 0, 24, 30, 0, 0, 24, 30);
        ctx.restore();
      } else ctx.drawImage(hero, fr * 24, 0, 24, 30, x, y, 24, 30);
    }
    ctx.fillStyle = "#1b1420"; ctx.fillRect(x + 1, y + 32, 22, 3);
    ctx.fillStyle = "#c4262c"; ctx.fillRect(x + 2, y + 33, Math.round(20 * P.hp / s.maxHp), 1);
  }

  /* ---------- 점수판(HTML) ---------- */

  const last = {};
  function set(el, key, v) { if (last[key] !== v) { last[key] = v; el.textContent = v; } }
  function setW(el, key, v) { if (last[key] !== v) { last[key] = v; el.style.width = v; } }
  const mmss = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

  function updateHud() {
    const s = stats();
    setW(hud.hp, "hp", Math.round((100 * P.hp) / s.maxHp) + "%");
    set(hud.hpText, "hpt", Math.ceil(P.hp) + "/" + s.maxHp);
    set(hud.lv, "lv", String(level));
    setW(hud.xp, "xp", Math.round((100 * xp) / D.xpNeed(level)) + "%");
    set(hud.kills, "kills", kills.toLocaleString());
    set(hud.score, "score", curScore().toLocaleString());
    set(hud.time, "time", mmss(t));
    if (boss) setW(hud.bossHp, "boss", Math.max(0, Math.round((100 * boss.hp) / boss.maxHp)) + "%");
  }

  /* ---------- 진행 ---------- */

  let lastTs = 0, turbo = 1; // turbo: 밸런스 시험용 빨리 감기 배수
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    for (let i = 0; i < turbo && state === "play"; i++) step(dt);
    draw();
    updateHud();
    requestAnimationFrame(loop);
  }

  function showOverlay(html) { overlay.innerHTML = html; overlay.hidden = false; }

  function ready() {
    state = "ready";
    reset();
    const best = Number(C.recall("survivor-best") || 0);
    showOverlay(`
      <h3>덕돌아 서바이버</h3>
      <p class="surv-stage">${D.STAGE.name} · 데모</p>
      <img class="game-portrait" src="assets/img/pixel/duckdol-portrait.png" alt="" width="96" height="120">
      <p class="game-rules">움직이기만 하면 무기는 저절로 나갑니다. 엽전을 모아 레벨을 올리세요.<br>
        <b>2:00</b> 승호인 조종사 · <b>4:00</b> 승호인 토후 — 토후를 쓰러뜨리면 클리어!</p>
      ${best ? `<p class="game-best">내 최고 점수 ${best.toLocaleString()}</p>` : ""}
      <div class="game-actions"><button class="btn primary" type="button" data-act="start">시작하기</button></div>`);
  }

  function start() {
    reset();
    C.sound.unlock().then(() => sfx("start"));
    state = "play";
    overlay.hidden = true;
    canvas.focus({ preventScroll: true });
    // 휴대폰 가로 화면처럼 세로가 좁으면 점수판까지 한 화면에 들어오게 맞춘다
    const r = stage.getBoundingClientRect();
    if (!stage.classList.contains("is-full") && (r.top < 0 || r.bottom > innerHeight)) stage.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function pause() {
    if (state !== "play") return;
    state = "pause";
    keys.clear(); joy = null;
    showOverlay(`<h3>잠시 멈춤</h3><p class="game-rules">${mmss(t)} 버팀 · 처치 ${kills}</p>
      <div class="game-actions"><button class="btn primary" type="button" data-act="resume">계속하기</button>
      <button class="btn" type="button" data-act="quit">그만하기</button></div>`);
  }
  function resume() {
    C.sound.unlock();
    state = "play";
    overlay.hidden = true;
    lastTs = performance.now();
    canvas.focus();
  }

  function end() {
    if (state === "over") return;
    state = "over";
    if (!cleared) sfx("over");
    keys.clear(); joy = null;
    banner.hidden = true; bossBar.hidden = true;
    const score = curScore();
    const best = Number(C.recall("survivor-best") || 0);
    if (score > best) C.remember("survivor-best", score);
    const title = cleared ? "승호인 토후국 평정!" : "덕돌아 쓰러지다";
    showOverlay(`
      <h3>${title}</h3>
      ${cleared ? `<div class="surv-clear"><img src="assets/img/survivor-stamp.jpg" alt="승호인 토후국 기념우표" width="120" height="181"><span>무효</span></div>` : ""}
      <p class="game-stats">버틴 시간 ${mmss(cleared ? clearTime : t)} · 처치 ${kills.toLocaleString()} · 승호우표 ${stamps} · 레벨 ${level}</p>
      <p class="game-score">${score.toLocaleString()}<small>점</small></p>
      ${score > best ? `<p class="game-best">최고 기록!</p>` : `<p class="game-best">내 최고 점수 ${best.toLocaleString()}</p>`}
      ${C.submitHtml()}
      <div class="game-actions">
        <button class="btn primary" type="button" data-act="start">다시 하기</button>
        <a class="btn" href="${C.bragUrl(`[놀이마당] 덕돌아 서바이버 ${score.toLocaleString()}점${cleared ? " (토후국 평정)" : ""}`)}">자유게시판에 자랑하기</a>
      </div>`);
    C.bindSubmit(overlay, GAME, score, () => C.loadHall(hallList, GAME, 7, 10));
  }

  overlay.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "start") start();
    else if (act === "resume") { if (pending > 0) levelUp(); else resume(); }
    else if (act === "quit") { state = "play"; end(); }
    else if (act === "pick") take(Number(b.dataset.i));
  });

  /* ---------- 입력 ---------- */

  const keys = new Set();
  const MOVE = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"];
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    if (MOVE.includes(e.code)) {
      if (state === "play") { keys.add(e.code); e.preventDefault(); }
      return;
    }
    if (e.code === "Escape" || e.code === "KeyP") {
      if (state === "play") pause(); else if (state === "pause") resume();
      e.preventDefault();
    } else if (state === "levelup" && /^Digit[123]$/.test(e.code) && offer.length) {
      take(Number(e.code.slice(5)) - 1);
      e.preventDefault();
    } else if ((e.code === "Enter" || e.code === "Space") && (state === "ready" || state === "over") && document.activeElement === canvas) {
      start();
      e.preventDefault();
    }
  });
  addEventListener("keyup", (e) => keys.delete(e.code));

  // 휴대폰: 화면 아무 데나 누르고 끌면 그 자리에 가상 조이스틱이 생긴다
  let joy = null;
  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "play") return;
    const [x, y] = toCanvas(e);
    joy = { ox: x, oy: y, x, y, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!joy || e.pointerId !== joy.id) return;
    [joy.x, joy.y] = toCanvas(e);
  });
  const release = () => { joy = null; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  C.pauseOnBlur(pause);
  const stageOpts = {
    sound: true, ratio: 16 / 9, orientation: "landscape",
    onPause: () => { if (state === "play") pause(); else if (state === "pause") resume(); }
  };
  C.setupStage(stage, stageOpts);

  // 휴대폰을 세로로 들고 있으면 세로 화면으로 바꾼다 (게임 중에 돌려도 된다).
  function applyShape() {
    const portrait = C.isTouch() && innerHeight > innerWidth;
    const w = portrait ? 216 : 384, h = portrait ? 384 : 216;
    stage.classList.toggle("is-portrait", portrait);
    stageOpts.ratio = w / h;
    stageOpts.orientation = portrait ? null : "landscape";
    stage.style.setProperty("--game-ratio", w / h);
    if (w === W && h === H && canvas.width === w) return;
    W = w; H = h;
    canvas.width = W; canvas.height = H;
    ctx.imageSmoothingEnabled = false;
  }
  applyShape();
  addEventListener("resize", applyShape);
  addEventListener("orientationchange", () => setTimeout(applyShape, 200));
  addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") applyShape(); }, true);

  // 테스트·밸런스 확인용 손잡이 (브라우저 콘솔에서 __surv.setTime(235) 같은 식으로 쓴다)
  window.__surv = {
    get state() { return state; }, get t() { return t; }, get P() { return P; }, get enemies() { return enemies; },
    get level() { return level; }, get offer() { return offer; }, get kills() { return kills; }, get owned() { return owned; }, get boss() { return boss; },
    score: curScore, start, take: (i) => take(i, true), end, spawn,
    setTime(s) { t = s; nextWave = nextWave.map((n) => Math.min(n, s)); },
    god(on) { god = on !== false; },
    turbo(n) { turbo = Math.max(1, Math.min(20, n | 0)); },
    giveXp(v) { collect({ type: "coin", v }, stats()); },
    grant(id, lv) {
      if (D.WEAPONS[id]) owned.weapons[id] = { lv: lv || 1, cd: 0, evo: false }; else owned.passives[id] = lv || 1;
      renderSlots();
    },
    chest() { collect({ type: "chest" }, stats()); }
  };

  ready();
  C.loadHall(hallList, GAME, 7, 10);
  requestAnimationFrame(loop);
})();
