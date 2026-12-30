/*
 * 놀이마당: 게임 목록 카드(접기·펼치기) + 게임별 명예의 전당(최근 7일 / 역대, 닉네임별 최고 점수 10위).
 * 게임 목록은 config.js의 SITE.games에서 읽는다.
 */
(function () {
  const S = window.SITE;
  const ST = window.STORE;
  const { esc, fmtDate, renderSubFrame } = window.UI;

  function syncFrame() {
    const hall = location.hash === "#hall";
    renderSubFrame(2, hall ? "명예의 전당" : "게임 목록", hall ? "games.html#hall" : "games.html");
  }
  syncFrame();
  addEventListener("hashchange", syncFrame);

  // ---- 게임 목록 접기·펼치기 ----
  // 접으면 그림(작게)·이름만 남은 한 줄이 된다. 접은 상태에서도 줄을 누르면 게임으로 간다.
  // 접어 둔 게임의 slug를 이 브라우저에 쉼표로 이어 기억한다. 기록이 없는 게임(새 게임)은 펼친 채로 보인다.
  const FOLD_KEY = "games-folded";
  function recall() { try { return localStorage.getItem(FOLD_KEY) || ""; } catch (e) { return ""; } }
  function remember(v) { try { localStorage.setItem(FOLD_KEY, v); } catch (e) { /* 무시 */ } }

  const cards = document.getElementById("game-cards");
  const foldAll = document.getElementById("fold-all");
  const folded = new Set(recall().split(","));

  cards.innerHTML = S.games.map((g) => `
    <li class="game-card" data-slug="${g.slug}">
      <a class="game-card-link" href="${g.href}">
        <img src="${g.thumb}" alt="" width="64" height="80">
        <div><strong>${esc(g.name)}</strong><p>${esc(g.desc)}</p><span class="btn primary">하러 가기</span></div>
      </a>
      <button type="button" class="game-fold"><span class="skip">${esc(g.name)} 설명</span></button>
    </li>`).join("");

  // folded 집합대로 화면을 맞춘다. 상태는 집합 하나에만 두고 화면은 늘 여기서만 바꾼다.
  function syncFold() {
    cards.querySelectorAll(".game-card").forEach((li) => {
      const off = folded.has(li.dataset.slug);
      const b = li.querySelector(".game-fold");
      li.classList.toggle("is-folded", off);
      b.setAttribute("aria-expanded", String(!off));
      b.title = off ? "펼치기" : "접기";
    });
    foldAll.textContent = allFolded() ? "모두 펼치기" : "모두 접기";
  }
  function allFolded() { return S.games.every((g) => folded.has(g.slug)); }
  function saveFold() {
    remember(S.games.map((g) => g.slug).filter((s) => folded.has(s)).join(","));
    syncFold();
  }

  cards.addEventListener("click", (e) => {
    const b = e.target.closest(".game-fold");
    if (!b) return;
    const slug = b.closest(".game-card").dataset.slug;
    if (!folded.delete(slug)) folded.add(slug);
    saveFold();
  });
  foldAll.addEventListener("click", () => {
    const open = allFolded();
    S.games.forEach((g) => { if (open) folded.delete(g.slug); else folded.add(g.slug); });
    saveFold();
  });
  syncFold();

  const boards = document.getElementById("hall-boards");
  function load(days) {
    if (!ST.enabled) {
      boards.innerHTML = `<p class="empty">글 저장소가 연결되면 순위가 보입니다.</p>`;
      return;
    }
    boards.innerHTML = S.games.map((g) => `
      <div class="hall-board"><h3>${esc(g.name)}</h3><ol class="hall-list" id="hall-${g.slug}"><li class="empty">불러오는 중…</li></ol></div>`).join("");
    S.games.forEach((g) => {
      const box = document.getElementById("hall-" + g.slug);
      ST.topScores(g.slug, days || null, 10).then((rows) => {
        box.innerHTML = rows.length ? rows.map((r, i) => `
          <li><b>${i + 1}</b><span>${esc(r.nickname)}</span><em>${Number(r.score).toLocaleString()}</em><time>${fmtDate(r.created_at)}</time></li>`).join("")
          : `<li class="empty">아직 기록이 없습니다.</li>`;
      }).catch((e) => { box.innerHTML = `<li class="error">불러오지 못했습니다. (${esc(e.message)})</li>`; });
    });
  }

  document.querySelectorAll(".hall-tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".hall-tabs button").forEach((x) => {
      x.classList.toggle("is-active", x === b);
      x.setAttribute("aria-selected", String(x === b));
    });
    load(Number(b.dataset.days) || null);
  }));
  load(7);
})();
