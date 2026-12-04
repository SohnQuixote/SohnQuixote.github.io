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

  // posts.json은 페이지마다 한 번만 받는다. GitHub Actions가 배포 때마다 새로 만든다.
  let postsPromise = null;
  function loadPosts() {
    if (!postsPromise) {
      postsPromise = fetch("data/posts.json", { cache: "no-cache" })
        .then((r) => {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        })
        .then((j) => {
          j.posts.sort((a, b) => b.no - a.no);
          return j;
        });
    }
    return postsPromise;
  }

  function newPostUrl(slug) {
    const base = "https://github.com/" + S.owner + "/" + S.repo + "/discussions/new";
    return base + "?category=" + encodeURIComponent(slug || "general");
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

    const gnb = S.menu.map((m) => {
      const on = m.href.split("?")[0] === path ? " is-active" : "";
      const sub = (m.children || []).map((c) =>
        `<li><a href="${c.href}">${esc(c.label)}</a></li>`).join("");
      return `<li class="gnb-item${on}">
          <a class="gnb-link" href="${m.href}">${esc(m.label)}</a>
          ${sub ? `<ul class="gnb-sub">${sub}</ul>` : ""}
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
            <a href="index.html" aria-label="홈">⌂ HOME</a>
            <span class="util-date">${today}</span>
          </div>
          <ul class="util-right">
            <li><a href="https://github.com/login" target="_blank" rel="noopener">로그인</a></li>
            <li><a href="https://github.com/signup" target="_blank" rel="noopener">회원가입</a></li>
            <li><a href="guide.html#write">글쓰기 안내</a></li>
            <li><a href="about.html#contact">문의하기</a></li>
          </ul>
        </div>
      </div>

      <div class="brandbar">
        <div class="container brandbar-in">
          <a class="logo" href="index.html">
            <span class="logo-mark" aria-hidden="true">${esc(S.name.charAt(0))}</span>
            <span class="logo-text"><strong>${logoName()}</strong><em>${esc(S.tagline)}</em></span>
          </a>
          <form class="topsearch" action="board.html" method="get" role="search">
            <input type="search" name="q" placeholder="게시글 검색" aria-label="검색어">
            <button type="submit">검색</button>
          </form>
          <button class="hamburger" type="button" aria-label="메뉴 열기" aria-expanded="false">
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>

      <nav class="gnb" aria-label="주 메뉴">
        <div class="container gnb-in">
          <button class="allmenu-btn" type="button" aria-expanded="false">☰ 전체메뉴</button>
          <ul class="gnb-list">${gnb}</ul>
          <a class="gnb-write" href="${newPostUrl()}" target="_blank" rel="noopener">✎ 글쓰기</a>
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

    // 검색창에 현재 검색어를 되살려 둔다.
    const q = qs("q");
    if (q) el.querySelector(".topsearch input").value = q;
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
          <a class="to-top" href="#top">▲ TOP</a>
        </div>
      </div>
      <div class="footer-info">
        <div class="container footer-info-in">
          <div class="footer-logo">${esc(S.name)}</div>
          <address>
            운영: ${esc(S.owner)} · 게시판: GitHub Discussions 기반<br>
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

  window.UI = { esc, fmtDate, isNew, boardName, qs, loadPosts, newPostUrl, renderSubFrame };

  renderHeader();
  renderFooter();
})();
