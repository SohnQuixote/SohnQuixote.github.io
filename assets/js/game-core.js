/*
 * 놀이마당 게임 공통 도구. 게임마다 똑같이 필요한 것들을 모아 둔다.
 *   - 글자 지도 → 작은 캔버스(도트 그림), 좌우 뒤집기, 맞았을 때 하얗게 번쩍이는 그림
 *   - 브라우저 저장(최고 기록, 닉네임)
 *   - 결과 창의 "명예의 전당 등록" 폼과 "자유게시판에 자랑하기" 링크
 *   - 명예의 전당 목록 그리기
 *   - 휴대폰: 글자 선택 막기, 멈춤 버튼, 전체 화면, 휴대폰에서는 포커스를 잃어도 멈추지 않기
 *   - 효과음: 파일 없이 브라우저가 음을 만들어 낸다. 소리 끄기 버튼과 설정 기억 (모든 게임이 씀)
 * 덕돌아 서바이버·덕맨·승호인 잡기는 전부 쓰고, 상소문 받기는 휴대폰 부분(setupStage, pauseOnBlur)과 효과음만 쓴다.
 *
 * window.GAME_CORE
 */
(function () {
  const esc = (s) => window.UI.esc(s);

  // 글자 지도 한 글자 = 한 픽셀. colors[글자] = 색, "."은 투명. swap으로 일부 색만 바꿔 다른 몹을 만든다.
  function sprite(map, colors, swap) {
    const rows = map.trim().split("\n").map((r) => r.trim());
    const c = document.createElement("canvas");
    c.width = Math.max(...rows.map((r) => r.length));
    c.height = rows.length;
    const g = c.getContext("2d");
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === "." || ch === " ") return;
      const col = (swap && swap[ch]) || colors[ch];
      if (!col) return;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }));
    return c;
  }

  // 빈 캔버스에 그리기 함수로 그림을 만든다 (보스처럼 큰 그림).
  function canvas(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    draw(g, px(g));
    return c;
  }

  // 픽셀 붓: 안티에일리어싱 없이 사각형·원·선을 칠한다.
  function px(g) {
    return {
      rect(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); },
      disc(cx, cy, rx, ry, col) {
        g.fillStyle = col;
        ry = ry == null ? rx : ry;
        for (let y = -ry; y <= ry; y++) {
          const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))));
          g.fillRect(cx - half, cy + y, half * 2 + 1, 1);
        }
      },
      line(x0, y0, x1, y1, col) {
        g.fillStyle = col;
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
        for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
      }
    };
  }

  function flip(src) {
    return canvas(src.width, src.height, (g) => { g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); });
  }

  // 맞았을 때 잠깐 보여 줄 단색 실루엣
  function silhouette(src, color) {
    return canvas(src.width, src.height, (g) => {
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = color || "#ffffff";
      g.fillRect(0, 0, src.width, src.height);
    });
  }

  function recall(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function remember(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* 무시 */ } }

  function bragUrl(title) { return "write.html?cat=free&title=" + encodeURIComponent(title); }

  // 결과 창에 넣을 등록 폼 HTML. 넣은 뒤 bindSubmit을 부른다.
  function submitHtml() {
    const ST = window.STORE;
    if (!ST || !ST.enabled) return `<p class="game-submit-msg">글 저장소가 연결되면 명예의 전당에 올릴 수 있습니다.</p>`;
    return `
      <form class="game-submit" data-score-form>
        <input name="nick" maxlength="20" required placeholder="닉네임" aria-label="닉네임" value="${esc(recall("nick") || "")}">
        <button class="btn primary" type="submit">명예의 전당 등록</button>
      </form>
      <p class="game-submit-msg" data-score-msg></p>`;
  }

  function bindSubmit(root, game, score, onDone) {
    const form = root.querySelector("[data-score-form]");
    if (!form) return;
    const msg = root.querySelector("[data-score-msg]");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const nick = form.nick.value.trim();
      if (!nick) return;
      const btn = form.querySelector("button");
      btn.disabled = true;
      window.STORE.submitScore(game, nick, score).then((rank) => {
        remember("nick", nick);
        form.remove();
        msg.innerHTML = `등록했습니다. 이번 점수는 최근 7일 <b>${rank}위</b>!`;
        if (onDone) onDone();
      }).catch((err) => {
        msg.textContent = err.message;
        btn.disabled = false;
      });
    });
  }

  function loadHall(listEl, game, days, limit) {
    const ST = window.STORE;
    if (!ST || !ST.enabled) { listEl.innerHTML = `<li class="empty">글 저장소가 연결되면 순위가 보입니다.</li>`; return; }
    const g = window.SITE.games.find((v) => v.slug === game);
    const show = (g && g.scoreText) || ((n) => n.toLocaleString());        // 시간으로 겨루는 게임은 config.js의 scoreText로 바꿔 보여 준다
    ST.topScores(game, days, limit || 10).then((rows) => {
      listEl.innerHTML = rows.length
        ? rows.map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.nickname)}</span>${window.UI.oldTag(game, r)}<em>${esc(show(Number(r.score)))}</em></li>`).join("")
        : `<li class="empty">아직 기록이 없습니다. 첫 1등이 되어 보세요!</li>`;
    }).catch((e) => { listEl.innerHTML = `<li class="error">순위를 불러오지 못했습니다. (${esc(e.message)})</li>`; });
  }


  /* ---------- 효과음 ---------- */

  // 음 하나 = { f: 높이(Hz), to: 끝날 때 높이, at: 시작(초), d: 길이(초), w: 파형, v: 크기(0~1) }.
  // 소리 하나 = 음 여러 개의 배열. notes를 ctx의 t0 시각부터 out으로 울린다.
  // w가 "noise"면 음 대신 쉭·쾅 하는 잡음을 낸다. 이때 f → to는 소리의 밝기(이 높이보다 높은 소리를 깎는다)다.
  const hiss = new WeakMap();                                         // 소리판(ctx)마다 1초짜리 잡음을 한 번만 만든다
  function noiseOf(ctx) {
    if (!hiss.has(ctx)) {
      const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      hiss.set(ctx, b);
    }
    return hiss.get(ctx);
  }
  function renderNotes(ctx, out, notes, t0) {
    notes.forEach((n) => {
      const noisy = n.w === "noise", o = noisy ? ctx.createBufferSource() : ctx.createOscillator(), g = ctx.createGain();
      const t = t0 + (n.at || 0), end = t + n.d;
      let pitch = o.frequency, head = o;
      if (noisy) {
        o.buffer = noiseOf(ctx); o.loop = true;
        head = ctx.createBiquadFilter(); head.type = "lowpass"; pitch = head.frequency;
        o.connect(head);
      } else o.type = n.w || "square";
      pitch.setValueAtTime(n.f, t);
      if (n.to) pitch.exponentialRampToValueAtTime(n.to, end);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(n.v || 0.1, t + 0.005);   // 톡 튀는 잡음이 없게 아주 짧게 키우고
      g.gain.exponentialRampToValueAtTime(0.0001, end);             // 끝까지 줄인다
      head.connect(g); g.connect(out);
      o.start(t); o.stop(end + 0.01);
    });
  }

  const sound = (() => {
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx = null, muted = recall("mute") === "1";
    return {
      get muted() { return muted; },
      setMuted(v) { muted = v; remember("mute", v ? "1" : "0"); },
      // 브라우저는 누르기 전에는 소리를 막는다. 시작·계속 버튼을 누를 때마다 부른다 (전화 등으로 끊긴 소리도 되살아난다).
      unlock() {
        if (!AC) return Promise.resolve();
        if (!ctx) ctx = new AC();
        return ctx.state === "running" ? Promise.resolve() : ctx.resume().catch(() => { /* 소리 없이 진행 */ });
      },
      get now() { return ctx ? ctx.currentTime : 0; },
      get on() { return !muted && !!ctx && ctx.state === "running"; },
      // 소리를 내라고 한 뒤 귀에 들리기까지 걸리는 시간(초). 휴대폰·블루투스에서 길다. 브라우저가 알려 주지 않으면 0
      get lag() { return ctx ? Math.min(0.3, ctx.outputLatency || ctx.baseLatency || 0) : 0; },
      // t0: 소리 시계(now)로 언제부터 낼지. 안 적으면 지금
      play(notes, t0) { if (this.on) renderNotes(ctx, ctx.destination, notes, Math.max(ctx.currentTime, t0 || 0)); }
    };
  })();

  // 같은 간격으로 이어지는 가락
  const tune = (freqs, gap, d, w, v) => freqs.map((f, i) => ({ f, at: i * gap, d, w, v }));
  // 방울 소리: 높은 음 몇 개를 겹쳐 쇳소리를 낸다
  const ring = (at, v) => [2093, 3140, 4400].map((f, i) => ({ f, at, d: 0.45 - i * 0.1, w: "sine", v: v / (i + 1) }));

  // 소리 표 { 이름: 음 배열 }를 받아 sfx(이름, { gap, rate })를 돌려준다.
  // gap: 같은 소리를 다시 낼 때까지 최소 간격(초). 적 수십 마리가 한꺼번에 맞아도 시끄럽지 않게. rate: 음 높이 배수
  function sfx(table) {
    const lastAt = {};
    return (name, opt) => {
      const { gap = 0, rate = 1 } = opt || {};
      const now = sound.now;
      if (gap && lastAt[name] != null && now - lastAt[name] < gap) return;
      lastAt[name] = now;
      if (window.__sfxLog) window.__sfxLog.push(name);             // 테스트용 기록 (평소에는 없음)
      sound.play(rate === 1 ? table[name] : table[name].map((n) => ({ ...n, f: n.f * rate, to: n.to && n.to * rate })));
    };
  }

  /* ---------- 휴대폰에서 쓰기 편하게 ---------- */

  // 터치로 하고 있는지. 손가락 화면이거나 한 번이라도 손가락으로 누르면 true.
  let touched = matchMedia("(pointer: coarse)").matches;
  addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") touched = true; }, true);
  const isTouch = () => touched;

  const ICON_FULL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const ICON_EXIT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1v4H1M15 5h-4V1M11 15v-4h4M1 11h4v4" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h3v12H4zM9 2h3v12H9z" fill="currentColor"/></svg>';

  const ICON_SOUND = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6h3l4-4v12l-4-4H1z" fill="currentColor"/><path d="M10.5 5v6M13.5 3v10" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const ICON_MUTE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6h3l4-4v12l-4-4H1z" fill="currentColor"/><path d="M10 5.5l5 5M15 5.5l-5 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

  // 게임 판(.game-stage)에 붙인다.
  //   - 글자 선택·길게 누르기 메뉴·끌어 놓기를 막는다 (닉네임 입력칸은 예외)
  //   - 화면 오른쪽 위에 전체 화면 버튼, 터치 기기에는 멈춤 버튼
  // opts.ratio: 게임 화면 가로/세로 비율, opts.orientation: 전체 화면일 때 돌려 고정할 방향("landscape"|"portrait"),
  // opts.onPause: 멈춤 버튼을 눌렀을 때 (멈춤↔계속은 게임이 정한다), opts.sound: true면 소리 끄기 버튼과 M 키를 단다
  /*
   * 게임 화면의 폭은 화면 높이에서 나온다 (세로로 한눈에 들어오게). 그런데 100vh를 그대로 쓰면, 스크롤할 때 주소창이 숨고
   * 나타나며 창 높이를 바꾸는 휴대폰 브라우저(앱 안 브라우저 등)에서 게임이 커졌다 작아졌다 한다.
   * 그래서 처음 잰 높이를 --game-vh로 붙잡아 두고, 손으로 만지는 기기에서는 폭이 바뀔 때(화면을 돌릴 때)만 다시 잰다.
   */
  function holdHeight() {
    const root = document.documentElement; let wide = 0;
    const measure = () => {
      if (isTouch() && innerWidth === wide) return;
      wide = innerWidth;
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;top:0;width:0;height:100vh;visibility:hidden";
      root.appendChild(probe); root.style.setProperty("--game-vh", probe.offsetHeight + "px"); probe.remove();
    };
    measure(); addEventListener("resize", measure);
  }

  function setupStage(stage, opts) {
    holdHeight();
    stage.classList.add("game-guard");
    stage.style.setProperty("--game-ratio", opts.ratio);
    const notInput = (e) => !(e.target.closest && e.target.closest("input, textarea"));
    ["contextmenu", "selectstart", "dragstart"].forEach((ev) =>
      stage.addEventListener(ev, (e) => { if (notInput(e)) e.preventDefault(); }));
    // 아이폰 사파리는 위 CSS·이벤트만으로는 길게 누르기 글자 선택을 다 못 막는다.
    // (1) 게임 화면·점수판에서 손가락을 대는 순간(touchstart) 기본 동작을 막는다. 포인터 이벤트(조작)는 그대로 온다.
    //     버튼·링크·입력칸과 결과 창(스크롤해야 할 수 있음)은 빼야 눌린다.
    const interactive = (t) => t.closest && t.closest("button, a, input, textarea, select, label");
    stage.addEventListener("touchstart", (e) => {
      if (interactive(e.target)) return;
      // 결과·레벨업 창은 내용이 넘쳐 스크롤해야 할 때만 기본 동작을 남긴다
      const ov = e.target.closest && e.target.closest(".game-overlay");
      if (ov && ov.scrollHeight > ov.clientHeight + 2) return;
      e.preventDefault();
    }, { passive: false });
    // (2) 그래도 선택이 생기면 바로 지운다 (닉네임 입력 중은 빼고).
    document.addEventListener("selectionchange", () => {
      const sel = getSelection();
      if (!sel || sel.isCollapsed) return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
      if (stage.classList.contains("is-full") || stage.contains(sel.anchorNode)) sel.removeAllRanges();
    });

    const tools = document.createElement("div");
    tools.className = "game-tools";
    tools.innerHTML = `
      ${opts.sound ? '<button type="button" class="game-tool" data-tool="sound"></button>' : ""}
      <button type="button" class="game-tool" data-tool="pause" aria-label="잠시 멈춤" title="잠시 멈춤">${ICON_PAUSE}</button>
      <button type="button" class="game-tool" data-tool="full" aria-label="전체 화면" title="전체 화면">${ICON_FULL}</button>`;
    stage.querySelector(".game-screen").appendChild(tools);
    const fullBtn = tools.querySelector('[data-tool="full"]');
    const soundBtn = tools.querySelector('[data-tool="sound"]');
    function toggleSound(flip) {
      if (!soundBtn) return;
      if (flip) sound.setMuted(!sound.muted);
      soundBtn.innerHTML = sound.muted ? ICON_MUTE : ICON_SOUND;
      soundBtn.title = sound.muted ? "소리 켜기" : "소리 끄기";
      soundBtn.setAttribute("aria-label", soundBtn.title);
    }
    toggleSound(false);
    addEventListener("keydown", (e) => {
      if (e.code !== "KeyM" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !notInput(e)) return;
      toggleSound(true);
    });
    const syncTouch = () => stage.classList.toggle("is-touch", isTouch());
    syncTouch();
    stage.addEventListener("pointerdown", syncTouch);

    const d = document;
    const nativeEl = () => d.fullscreenElement || d.webkitFullscreenElement;
    function mark(on, fake) {
      stage.classList.toggle("is-full", on);
      stage.classList.toggle("is-fake-full", !!(on && fake));
      d.documentElement.classList.toggle("game-full-lock", !!(on && fake));
      fullBtn.innerHTML = on ? ICON_EXIT : ICON_FULL;
      fullBtn.setAttribute("aria-label", on ? "전체 화면 끝내기" : "전체 화면");
      fullBtn.title = fullBtn.getAttribute("aria-label");
    }
    const onNative = () => mark(nativeEl() === stage, false);
    d.addEventListener("fullscreenchange", onNative);
    d.addEventListener("webkitfullscreenchange", onNative);

    function toggleFull() {
      if (nativeEl()) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
      if (stage.classList.contains("is-fake-full")) { mark(false); return; }
      const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
      // 아이폰 사파리는 진짜 전체 화면을 지원하지 않아서, 화면을 덮는 방식으로 대신한다.
      if (!req) { mark(true, true); return; }
      Promise.resolve(req.call(stage, { navigationUI: "hide" })).then(() => {
        const so = screen.orientation;
        if (opts.orientation && so && so.lock) so.lock(opts.orientation).catch(() => { /* 안 되는 기기는 그냥 둔다 */ });
      }).catch(() => mark(true, true));
    }

    tools.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tool]");
      if (!b) return;
      if (b.dataset.tool === "full") toggleFull();
      else if (b.dataset.tool === "sound") toggleSound(true);
      else if (opts.onPause) opts.onPause();
    });
    return { toggleFull };
  }

  // 창이 포커스를 잃으면 멈출지: PC는 멈추고(다른 창을 누른 것), 휴대폰은 멈추지 않는다
  // (휴대폰은 길게 누르기·알림 등으로도 포커스가 빠지기 때문. 앱 전환은 visibilitychange가 잡는다).
  function pauseOnBlur(pause) {
    addEventListener("blur", () => { if (!isTouch()) pause(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  }

  window.GAME_CORE = { isTouch, setupStage, pauseOnBlur, sound, renderNotes, tune, ring, sfx, sprite, canvas, px, flip, silhouette, recall, remember, bragUrl, submitHtml, bindSubmit, loadHall };
})();
