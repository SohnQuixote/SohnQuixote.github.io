/*
 * 놀이마당 「덕돌질주」: MALMIZAL45가 만든 Unity 게임을 iframe으로 싣는 페이지.
 *
 * 게임 파일은 assets/games/deokdolrun_0.1a/에 받은 그대로 두고 고치지 않는다 (저작권은 제작자에게 있다).
 * 게임 쪽 board.js가 부모 창(이 페이지)의 window.SITE · GAME_CORE · STORE를 읽어 순위를 보여 주고 등록한다.
 * 그래서 게임은 반드시 같은 주소(origin)에 두어야 하고, 이 페이지가 config.js · store.js · game-core.js를 먼저 불러와야 한다.
 * 점수 저장 방식과 새 빌드로 바꾸는 방법은 docs/GAME-DEOKDOL-RUN.md.
 */
(function () {
  const GAME = "deokdol-run", NAME = "덕돌질주";
  const BUILD = "assets/games/deokdolrun_0.1a/index.html";          // 새 빌드를 받으면 폴더째 더하고 여기를 고친다
  const C = window.GAME_CORE;
  const $ = (id) => document.getElementById(id);

  window.UI.renderSubFrame(2, NAME, "game-deokdol-run.html");

  const loadHall = () => C.loadHall($("hall-list"), GAME, 7, 10);
  // 게임이 점수를 등록한 뒤 부른다 (이름은 board.js와의 약속). 다른 스테이지 순위는 이 상자에 없으므로 새로 읽지 않는다.
  window.refreshDeokdolHall = (slug) => { if (slug === GAME) loadHall(); };

  const stage = $("run-stage");
  C.setupStage(stage, { ratio: 16 / 9, orientation: "landscape" });
  // 소리·멈춤은 게임 안에 있으므로 전체 화면 단추만 남겨 게임 화면 밖(윗줄)으로 옮긴다.
  const tools = stage.querySelector(".game-tools");
  tools.querySelector('[data-tool="pause"]').remove();
  $("run-hud").appendChild(tools);

  /*
   * 0.1a 빌드의 터치 오류 피하기. JSPI(WebAssembly.promising)가 있는 브라우저(최신 크롬 등)에서 화면을 터치하면
   * Unity가 "trying to suspend without WebAssembly.promising" 오류를 내고 알림창까지 띄운다 (원본 빌드만 열어도 같다).
   * Unity는 이 기능이 없는 브라우저용 길을 따로 갖고 있으므로, 터치되는 기기에서는 iframe 안에서만 이 기능을 없는 것으로 만든다.
   * Unity 본체(unityFramework)가 실행되기 전이어야 하고, 늦었으면 건드리지 않는다 (중간에 없애면 게임이 멎는다).
   * 제작자가 고친 빌드를 주면 지운다.
   */
  function avoidTouchError(frame) {
    if (!navigator.maxTouchPoints) return;
    const timer = setInterval(() => {
      const w = frame.contentWindow;
      if (!w || !w.location.pathname.endsWith(BUILD)) return;        // 아직 빈 창이다
      clearInterval(timer);
      if (!("unityFramework" in w)) w.WebAssembly.promising = undefined;
    }, 20);
  }

  /* ---------- 휴대폰: 눕힌 전체 화면 ---------- */

  let frame = null;
  const upright = matchMedia("(orientation: portrait)");
  /*
   * 전체 화면은 늘 가로로 보인다. 안드로이드는 setupStage가 화면 방향을 고정하지만 아이폰은 그럴 수 없어,
   * 기기가 세로면 판을 90도 돌린다(is-turned). 기기를 눕히면 저절로 돌리지 않은 가로 화면이 된다.
   * 돌리기는 화면을 덮는 방식(is-fake-full)에서만 된다. 진짜 전체 화면은 브라우저가 transform을 막는다.
   */
  function layout() {
    const has = (c) => stage.classList.contains(c);
    const full = has("is-full"), portrait = upright.matches;
    const vv = window.visualViewport;
    const el = frame && frame.contentDocument && frame.contentDocument.activeElement;
    // 게임이 순위 창을 열 때 입력칸에 초점을 주므로, 초점만이 아니라 자판이 실제로 떠서 보이는 높이가 줄었는지까지 본다
    const typing = full && portrait && !!el && el.tagName === "INPUT" && !!vv && vv.scale < 1.1 && innerHeight - vv.height > 120;
    const turned = portrait && has("is-fake-full") && has("is-touch") && !typing;
    const set = (c, on) => { if (has(c) !== on) stage.classList.toggle(c, on); };   // 같은 값이면 건드리지 않는다 (감시가 되풀이된다)
    set("is-typing", typing);
    set("is-turned", turned);
    set("is-lying", full && (turned || !portrait));
    sharpen();
  }

  /*
   * 게임 그림은 480칸짜리 도트를 960칸으로 그린 것이다. 화면의 실제 점 수가 480의 배수면 또렷하게(pixelated),
   * 아니면 칸마다 굵기가 들쭉날쭉해지므로 부드럽게 늘린다. 파일은 고치지 않고 떠 있는 화면의 모양만 바꾼다.
   */
  function sharpen() {
    const canvas = frame && frame.contentDocument && frame.contentDocument.getElementById("game");
    if (!canvas) return;
    const times = (canvas.clientWidth * devicePixelRatio) / 480;
    canvas.style.imageRendering = times >= 1 && Math.abs(times - Math.round(times)) < 0.01 ? "pixelated" : "auto";
  }
  new MutationObserver(layout).observe(stage, { attributes: true, attributeFilter: ["class"] });
  addEventListener("resize", layout);
  upright.addEventListener("change", layout);
  if (window.visualViewport) visualViewport.addEventListener("resize", layout);

  /* ---------- 휴대폰: 조작판 ---------- */

  // 조작판을 누르고 있는 동안 게임에 그 키가 눌린 것으로 전한다. 손가락마다 따로 세어 두 단추를 겹쳐 눌러도 된다.
  const KEYS = { Space: [" ", 32], ArrowDown: ["ArrowDown", 40] };
  function press(type, code) {
    const w = frame && frame.contentWindow;
    if (!w || !w.deokdolUnity) return;
    // 전체 화면 단추 등을 눌러 초점이 게임 밖으로 나가 있으면 Unity가 키를 무시하므로 되돌린다
    if (type === "keydown" && document.activeElement !== frame) { w.focus(); w.document.getElementById("game").focus({ preventScroll: true }); }
    const e = new w.KeyboardEvent(type, { code, key: KEYS[code][0], keyCode: KEYS[code][1], which: KEYS[code][1], bubbles: true, cancelable: true, view: w });
    w.document.getElementById("game").dispatchEvent(e);
  }
  const releases = [];
  stage.querySelectorAll(".run-pad").forEach((pad) => {
    const fingers = new Set();
    const release = (id) => {
      if (!fingers.delete(id) || fingers.size) return;
      pad.classList.remove("is-down");
      press("keyup", pad.dataset.key);
    };
    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (fingers.size) press("keyup", pad.dataset.key);             // 다른 손가락으로 이어 누르면 새로 누른 것으로 친다
      fingers.add(e.pointerId);
      pad.classList.add("is-down");
      press("keydown", pad.dataset.key);
    });
    ["pointerup", "pointercancel"].forEach((ev) => pad.addEventListener(ev, (e) => release(e.pointerId)));
    releases.push(() => [...fingers].forEach(release));
  });
  const releaseAll = () => releases.forEach((f) => f());             // 눌린 채로 굳지 않게
  document.addEventListener("visibilitychange", releaseAll);
  addEventListener("pagehide", releaseAll);

  // 게임이 커서(약 32MB) 단추를 눌러야 받기 시작한다. 누른 덕분에 브라우저가 소리도 바로 허락한다.
  $("run-start").addEventListener("click", () => {
    frame = document.createElement("iframe");
    frame.title = NAME + " 게임 화면";
    frame.allow = "autoplay; fullscreen";
    frame.addEventListener("load", () => {                           // 바로 키보드로 조작할 수 있게 초점을 게임에 준다
      frame.contentWindow.focus();
      const canvas = frame.contentDocument.getElementById("game");
      if (canvas) canvas.focus({ preventScroll: true });
      layout();
    });
    frame.src = BUILD;
    $("game-overlay").remove();
    $("run-screen").appendChild(frame);
    stage.classList.add("is-playing");
    avoidTouchError(frame);
    // 결과 창 단추가 게임 화면 맨 아래에 있으므로, 게임 전체가 창 안에 들어오게 옮겨 준다.
    if (!stage.classList.contains("is-full")) stage.scrollIntoView({ block: "center" });
  });

  loadHall();
})();
