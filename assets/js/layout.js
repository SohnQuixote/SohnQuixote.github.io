/*
 * 공통 레이아웃과 유틸리티.
 * github.io는 서버 측 include가 없어서, 헤더/푸터를 페이지마다 복사하는 대신 JS로 그린다.
 * 각 HTML은 <div id="site-header">, <div id="site-footer">만 두고 이 파일을 불러온다.
 */
(function () {
  const S = window.SITE;

  /* ---------- 유틸 ---------- */

  // 게시글 제목/작성자처럼 외부에서 들어온 문자열은 반드시 이스케이프해서 넣는다.
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  // 오늘 쓴 글은 시각, 그 외에는 날짜만 보여 주는 게시판 관례를 따른다.
  function fmtDate(iso, full) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    const now = new Date();
    const ymd = d.getFullYear() + "." + pad(d.getMonth() + 1) + "." + pad(d.getDate());
    const hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
    if (full) return ymd + " " + hm;
    return d.toDateString() === now.toDateString() ? hm : ymd;
  }

  function isNew(iso) {
    return Date.now() - new Date(iso).getTime() < 1000 * 60 * 60 * 48;
  }

  function boardName(slug) {
    const b = S.boards.find((x) => x.slug === slug);
    return b ? b.name : slug;
  }

  function qs(name) {
    return new URLSearchParams(location.search).get(name);
  }

  // 글 목록은 store.js가 가져온다. store.js를 안 불러온 페이지(소개 등)에서는 쓰지 않는다.
  function loadPosts() {
    return window.STORE.loadPosts();
  }

  function newPostUrl(slug) {
    return "write.html" + (slug ? "?cat=" + encodeURIComponent(slug) : "");
  }

  /* ---------- 아이콘 ---------- */

  // 각진 선 아이콘. 끝과 모서리를 직각으로 두려고 CSS에서 stroke-linecap: square, stroke-linejoin: miter를 준다.
  const ICONS = {
    home: "M3 11 12 3l9 8M5 9v12h5v-6h4v6h5V9",
    pen: "M15 4l5 5L9 20H4v-5zM12.5 6.5l5 5",
    menu: "M3 6h18M3 12h18M3 18h18",
    search: "M4 4h11v11H4zM15 15l6 6",
    list: "M9 6h12M9 12h12M9 18h12M3 6h2M3 12h2M3 18h2",
    top: "M5 15l7-7 7 7",
    up: "M12 3l8 8h-5v10H9V11H4z",
    trash: "M4 7h16M9 7V3h6v4M6 7l1 14h10l1-14",
    comment: "M3 4h18v13h-9l-5 4v-4H3z",
    eye: "M2 12l5-6h10l5 6-5 6H7zM10 10h4v4h-4z",
    image: "M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 8h2v2h-2z",
    crown: "M3 18V7l5 5 4-7 4 7 5-5v11zM3 21h18",
    lock: "M5 11h14v10H5zM8 11V6h8v5",
    next: "M9 5l7 7-7 7",
    close: "M5 5l14 14M19 5 5 19",
    mail: "M3 5h18v14H3zM3 5l9 8 9-8"
  };
  function icon(name) {
    return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ""}"/></svg>`;
  }

  /* ---------- 비밀번호 창 ---------- */

  // 수정·삭제 전에 비밀번호를 묻는다. 취소하면 null.
  function askPassword(title, hint) {
    return new Promise((resolve) => {
      const dlg = document.createElement("dialog");
      dlg.className = "pw-dialog";
      dlg.innerHTML = `
        <form method="dialog">
          <h3>${icon("lock")} ${esc(title)}</h3>
          <p>${esc(hint || "글을 쓸 때 정한 비밀번호를 입력하세요. 관리자 비밀번호도 됩니다.")}</p>
          <input type="password" name="pw" required minlength="4" autocomplete="current-password" aria-label="비밀번호">
          <div class="pw-actions">
            <button class="btn" type="button" value="cancel">취소</button>
            <button class="btn primary" type="submit" value="ok">확인</button>
          </div>
        </form>`;
      document.body.appendChild(dlg);
      const input = dlg.querySelector("input");
      let result = null;
      dlg.querySelector('[value="cancel"]').addEventListener("click", () => dlg.close());
      dlg.querySelector("form").addEventListener("submit", () => { result = input.value; });
      dlg.addEventListener("close", () => { dlg.remove(); resolve(result); });
      dlg.showModal();
      input.focus();
    });
  }

  /* ---------- 헤더 ---------- */

  // "DuckDol.Wiki"처럼 점이 있으면 점 뒤를 <i>로 감싸 다른 색으로 보이게 한다 (CSS .logo-text strong i).
  function logoName() {
    const i = S.name.lastIndexOf(".");
    if (i < 1) return esc(S.name);
    return esc(S.name.slice(0, i)) + "<i>" + esc(S.name.slice(i)) + "</i>";
  }

  function renderHeader() {
    const el = document.getElementById("site-header");
    if (!el) return;
    const path = location.pathname.split("/").pop() || "index.html";

    // 대메뉴마다 링크(PC용)와 접기 단추(모바일 서랍용)를 함께 그리고, 화면 폭에 따라 CSS가 하나만 보여 준다.
    // 서랍은 모두 접힌 채로 시작하되, 지금 보는 페이지가 속한 대메뉴만 펼쳐 둔다 (.is-open).
    const gnb = S.menu.map((m, i) => {
      const here = [m].concat(m.children || []).some((x) => x.href.split(/[?#]/)[0] === path);
      const on = m.href.split("?")[0] === path ? " is-active" : "";
      const sub = (m.children || []).map((c) =>
        `<li><a href="${c.href}">${esc(c.label)}</a></li>`).join("");
      return `<li class="gnb-item${on}${sub ? " has-sub" : ""}${here ? " is-open" : ""}">
          <a class="gnb-link" href="${m.href}">${esc(m.label)}</a>
          ${sub ? `<button class="gnb-fold" type="button" aria-expanded="${here}" aria-controls="gnb-sub-${i}">${esc(m.label)}</button>
          <ul class="gnb-sub" id="gnb-sub-${i}">${sub}</ul>` : ""}
        </li>`;
    }).join("");

    const all = S.menu.map((m) => `
        <div class="allmenu-col">
          <h3><a href="${m.href}">${esc(m.label)}</a></h3>
          <ul>${(m.children || []).map((c) => `<li><a href="${c.href}">${esc(c.label)}</a></li>`).join("")}</ul>
        </div>`).join("");

    const now = new Date();
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    const today = now.getFullYear() + "." + pad(now.getMonth() + 1) + "." + pad(now.getDate()) + " (" + days[now.getDay()] + ")";

    el.innerHTML = `
      <a class="skip" href="#content">본문 바로가기</a>
      <div class="utilbar">
        <div class="container utilbar-in">
          <div class="util-left">
            <a href="index.html" aria-label="홈">${icon("home")} HOME</a>
            <span class="util-date">${today}</span>
          </div>
          <ul class="util-right">
            <li><a href="${newPostUrl()}">${icon("pen")} 글쓰기</a></li>
            <li><a href="guide.html#write">이용 안내</a></li>
            <li><a href="about.html#contact">${icon("mail")} 문의하기</a></li>
          </ul>
        </div>
      </div>

      <div class="brandbar">
        <div class="container brandbar-in">
          <a class="logo" href="index.html">
            <span class="logo-mark" aria-hidden="true"><img src="assets/img/king-face.jpg" alt=""></span>
            <span class="logo-text"><strong>${logoName()}</strong><em>${esc(S.tagline)}</em></span>
          </a>
          <form class="topsearch" action="board.html" method="get" role="search">
            <input type="search" name="q" placeholder="게시글 검색" aria-label="검색어">
            <button type="submit" aria-label="검색">${icon("search")}</button>
          </form>
          <button class="hamburger" type="button" aria-label="메뉴 열기" aria-expanded="false">${icon("menu")}</button>
        </div>
      </div>

      <nav class="gnb" aria-label="주 메뉴">
        <div class="container gnb-in">
          <button class="allmenu-btn" type="button" aria-expanded="false">${icon("menu")} 전체메뉴</button>
          <ul class="gnb-list">${gnb}</ul>
          <a class="gnb-write" href="${newPostUrl()}">${icon("pen")} 글쓰기</a>
        </div>
        <div class="allmenu" hidden>
          <div class="container allmenu-in">${all}</div>
        </div>
      </nav>
      <div class="drawer-dim" hidden></div>`;

    // 전체메뉴: 데스크톱에서는 GNB 아래로 펼쳐지는 패널.
    const btn = el.querySelector(".allmenu-btn");
    const panel = el.querySelector(".allmenu");
    btn.addEventListener("click", () => {
      const open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    });

    // 모바일: 햄버거를 누르면 GNB 전체가 오른쪽 서랍으로 바뀐다 (CSS가 .drawer-open을 본다).
    const ham = el.querySelector(".hamburger");
    const dim = el.querySelector(".drawer-dim");
    function setDrawer(open) {
      document.body.classList.toggle("drawer-open", open);
      ham.setAttribute("aria-expanded", String(open));
      dim.hidden = !open;
    }
    ham.addEventListener("click", () => setDrawer(!document.body.classList.contains("drawer-open")));
    dim.addEventListener("click", () => setDrawer(false));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { setDrawer(false); panel.hidden = true; }
    });

    // 서랍 안의 대메뉴 접기·펼치기. 여러 개를 함께 펼쳐 둘 수 있다.
    el.querySelectorAll(".gnb-fold").forEach((b) => b.addEventListener("click", () => {
      const open = b.closest(".gnb-item").classList.toggle("is-open");
      b.setAttribute("aria-expanded", String(open));
    }));

    showTurns(el);

    // 검색창에 현재 검색어를 되살려 둔다.
    const q = qs("q");
    if (q) el.querySelector(".topsearch input").value = q;
  }

  // 덕돌해전 대전에서 내 차례인 방이 있으면 로고 옆에 알린다. 참가한 방이 없는 브라우저는 서버에 묻지 않는다.
  function showTurns(el) {
    let rooms = [];
    try { rooms = JSON.parse(localStorage.getItem("haejeon-rooms")) || []; } catch (e) { /* 저장소를 못 쓰는 브라우저 */ }
    if (!rooms.length || !window.STORE || !window.STORE.enabled) return;
    window.STORE.haejeon("mine", { p_keys: rooms.map((r) => ({ code: r.code, token: r.token })) }).then((list) => {
      const turn = list.filter((r) => r.turn), logo = el.querySelector(".logo");
      if (turn.length && logo) logo.insertAdjacentHTML("afterend", `<a class="turn-badge" href="game-haejeon.html?s=${esc(turn[0].code)}">덕돌해전 내 차례 ${turn.length}</a>`);
    }).catch(() => { /* 알림일 뿐이라 실패해도 조용히 넘어간다 */ });
  }

  /* ---------- 푸터 ---------- */

  function renderFooter() {
    const el = document.getElementById("site-footer");
    if (!el) return;
    el.innerHTML = `
      <div class="footer-links">
        <div class="container">
          <a href="about.html">사이트 소개</a>
          <a href="guide.html#rules">운영 원칙</a>
          <a href="guide.html#privacy"><strong>개인정보처리방침</strong></a>
          <a href="about.html#contact">문의하기</a>
          <a class="to-top" href="#top">${icon("top")} TOP</a>
        </div>
      </div>
      <div class="footer-info">
        <div class="container footer-info-in">
          <div class="footer-logo">${esc(S.name)}</div>
          <address>
            운영: ${esc(S.owner)} · 가입 없이 닉네임과 비밀번호로 참여하는 게시판<br>
            소스: <a href="https://github.com/${S.owner}/${S.repo}" target="_blank" rel="noopener">github.com/${S.owner}/${S.repo}</a>
          </address>
          <p class="copy">© ${new Date().getFullYear()} ${esc(S.name)}. All rights reserved.</p>
        </div>
      </div>`;
  }

  /* ---------- 서브 페이지 틀 (서브 비주얼 + LNB + 경로) ---------- */

  // menuIndex: S.menu에서 몇 번째 대메뉴에 속한 페이지인지. activeHref: LNB에서 강조할 항목.
  function renderSubFrame(menuIndex, title, activeHref) {
    const m = S.menu[menuIndex];
    const vis = document.getElementById("subvisual");
    if (vis) {
      vis.innerHTML = `
        <div class="container">
          <p class="subvisual-eyebrow">${esc(m.label)}</p>
          <h1>${esc(title)}</h1>
        </div>`;
    }
    const lnb = document.getElementById("lnb");
    if (lnb) {
      lnb.innerHTML = `
        <h2>${esc(m.label)}</h2>
        <ul>${(m.children || []).map((c) => {
          const on = c.href === activeHref ? ' class="is-active" aria-current="page"' : "";
          return `<li><a href="${c.href}"${on}>${esc(c.label)}</a></li>`;
        }).join("")}</ul>`;
    }
    const bc = document.getElementById("breadcrumb");
    if (bc) {
      bc.innerHTML = `<a href="index.html">홈</a><span>›</span><a href="${m.href}">${esc(m.label)}</a><span>›</span><strong>${esc(title)}</strong>`;
    }
    document.title = title + " | " + S.name;
  }

  // 순위표 줄(top_scores의 한 줄)이 지금 버전보다 먼저 세운 기록이면 딱지 HTML, 아니면 빈 글. 기준 시각은 config.js games의 since.
  function oldTag(slug, row) {
    const g = S.games.find((v) => v.slug === slug);
    return g && g.since && new Date(row.created_at) < new Date(g.since)
      ? `<i class="old-tag" title="게임이 업데이트되기 전에 세운 기록입니다">예전 버전</i>` : "";
  }

  window.UI = { esc, oldTag, fmtDate, isNew, boardName, qs, loadPosts, newPostUrl, renderSubFrame, icon, askPassword };

  renderHeader();
  renderFooter();

  // HTML에 직접 적은 아이콘 자리(<i data-icon="pen"></i>)를 SVG로 바꾼다.
  document.querySelectorAll("[data-icon]").forEach((n) => { n.outerHTML = icon(n.dataset.icon); });
})();
