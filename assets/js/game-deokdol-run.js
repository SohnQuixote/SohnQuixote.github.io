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

  // 게임이 커서(약 32MB) 단추를 눌러야 받기 시작한다. 누른 덕분에 브라우저가 소리도 바로 허락한다.
  $("run-start").addEventListener("click", () => {
    const frame = document.createElement("iframe");
    frame.title = NAME + " 게임 화면";
    frame.allow = "autoplay; fullscreen";
    frame.addEventListener("load", () => {                           // 바로 키보드로 조작할 수 있게 초점을 게임에 준다
      frame.contentWindow.focus();
      const canvas = frame.contentDocument.getElementById("game");
      if (canvas) canvas.focus({ preventScroll: true });
    });
    frame.src = BUILD;
    $("game-overlay").remove();
    $("run-screen").appendChild(frame);
    avoidTouchError(frame);
    // 결과 창 단추가 게임 화면 맨 아래에 있으므로, 게임 전체가 창 안에 들어오게 옮겨 준다.
    if (!stage.classList.contains("is-full")) stage.scrollIntoView({ block: "center" });
  });

  loadHall();
})();
