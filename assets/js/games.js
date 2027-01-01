/*
 * 놀이마당: 게임 목록 카드(통째로 접기·펼치기) + 게임별 명예의 전당(최근 7일 / 역대 / 예전 버전, 닉네임별 최고 점수 10위). 앞의 두 탭은 지금 버전 점수만.
 * 게임 목록은 config.js의 SITE.games에서 읽는다.
 */
(function () {
  const S = window.SITE;
  const ST = window.STORE;
  const { esc, oldTag, fmtDate, renderSubFrame } = window.UI;

  function syncFrame() {
    const hall = location.hash === "#hall";
    renderSubFrame(2, hall ? "명예의 전당" : "게임 목록", hall ? "games.html#hall" : "games.html");
  }
  syncFrame();
  addEventListener("hashchange", syncFrame);

  const cards = document.getElementById("game-cards");
  cards.innerHTML = S.games.map((g) => `
    <li>
      <a class="game-card" href="${g.href}">
        <img src="${g.thumb}" alt="" width="64" height="80">
        <div><strong>${esc(g.name)}</strong><p>${esc(g.desc)}</p><span class="btn primary">하러 가기</span></div>
      </a>
    </li>`).join("");

  // ---- 게임 목록 접기·펼치기 ----
  // 목록을 통째로 숨기고 제목줄만 남긴다. 접은 상태는 이 브라우저에 기억한다 (처음에는 펼침).
  const FOLD_KEY = "games-folded";
  const foldBtn = document.getElementById("list-fold");
  function recall() { try { return localStorage.getItem(FOLD_KEY) === "1"; } catch (e) { return false; } }
  function remember(folded) { try { localStorage.setItem(FOLD_KEY, folded ? "1" : "0"); } catch (e) { /* 무시 */ } }
  function setFold(folded) {
    cards.hidden = folded;
    foldBtn.setAttribute("aria-expanded", String(!folded));
    foldBtn.textContent = folded ? `펼치기 (${S.games.length})` : "접기";
  }
  setFold(recall());
  foldBtn.addEventListener("click", () => {
    const folded = !cards.hidden;
    setFold(folded);
    remember(folded);
  });

  const boards = document.getElementById("hall-boards");
  function load(days, old) {
    if (!ST.enabled) {
      boards.innerHTML = `<p class="empty">글 저장소가 연결되면 순위가 보입니다.</p>`;
      return;
    }
    const ranked = S.games.filter((g) => g.hall !== false);
    boards.innerHTML = ranked.map((g) => `
      <div class="hall-board"><h3>${esc(g.name)}</h3><ol class="hall-list" id="hall-${g.slug}"><li class="empty">불러오는 중…</li></ol></div>`).join("");
    ranked.forEach((g) => {
      const box = document.getElementById("hall-" + g.slug);
      ST.topScores(g.slug, days || null, 10, old).then((rows) => {
        box.innerHTML = rows.length ? rows.map((r, i) => `
          <li><b>${i + 1}</b><span>${esc(r.nickname)}</span>${oldTag(g.slug, r)}<em>${esc(g.scoreText ? g.scoreText(Number(r.score)) : Number(r.score).toLocaleString())}</em><time>${fmtDate(r.created_at)}</time></li>`).join("")
          : `<li class="empty">${old ? "예전 버전 기록이 없습니다." : "아직 기록이 없습니다."}</li>`;
      }).catch((e) => { box.innerHTML = `<li class="error">불러오지 못했습니다. (${esc(e.message)})</li>`; });
    });
  }

  document.querySelectorAll(".hall-tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".hall-tabs button").forEach((x) => {
      x.classList.toggle("is-active", x === b);
      x.setAttribute("aria-selected", String(x === b));
    });
    load(Number(b.dataset.days) || null, b.hasAttribute("data-old"));
  }));
  load(7);
})();
