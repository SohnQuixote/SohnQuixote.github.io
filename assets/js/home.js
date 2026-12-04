/*
 * 메인 페이지: 헤드라인(최신 공지 또는 최신 글) + 최신글 목록 + 게시판별 섹션 + 인기글.
 */
(function () {
  const S = window.SITE;
  const { esc, fmtDate, isNew, boardName, loadPosts, newPostUrl } = window.UI;

  document.getElementById("write-btn").href = newPostUrl();

  function line(p) {
    return `<li><a href="view.html?no=${p.no}">${esc(p.title)}${p.comments ? `<span class="cmt">[${p.comments}]</span>` : ""}${isNew(p.createdAt) ? '<span class="badge new">N</span>' : ""}</a><time>${fmtDate(p.createdAt)}</time></li>`;
  }

  loadPosts().then(({ posts }) => {
    const headline = document.getElementById("headline");
    if (!posts.length) {
      headline.innerHTML = `<p class="empty">아직 글이 없습니다. 첫 글을 남겨 주세요!</p>`;
      document.getElementById("ticker").textContent = "등록된 공지가 없습니다.";
      return;
    }

    // 공지가 있으면 가장 최근 공지를, 없으면 가장 최근 글을 헤드라인으로 올린다.
    const notices = posts.filter((p) => p.category === "announcements");
    const top = notices[0] || posts[0];
    const others = posts.filter((p) => p !== top).slice(0, 6);

    const ticker = document.getElementById("ticker");
    if (notices[0]) {
      ticker.textContent = notices[0].title;
      ticker.href = "view.html?no=" + notices[0].no;
    } else {
      ticker.textContent = "등록된 공지가 없습니다.";
    }

    headline.innerHTML = `
      <article class="headline-main">
        <a href="view.html?no=${top.no}">
          <div class="thumb">${top.thumbnail ? `<img src="${esc(top.thumbnail)}" alt="">` : esc(boardName(top.category))}</div>
          <h2>${esc(top.title)}</h2>
        </a>
        <p>${esc(top.excerpt)}</p>
      </article>
      <ul class="headline-list">
        ${others.map((p) => `
          <li>
            <a href="view.html?no=${p.no}">${esc(p.title)}${p.comments ? `<span class="cmt">[${p.comments}]</span>` : ""}</a>
            <span class="meta"><span class="badge cat">${esc(boardName(p.category))}</span> ${esc(p.author)} · ${fmtDate(p.createdAt)}</span>
          </li>`).join("")}
      </ul>`;

    // 게시판별 최신 5개. 글이 없는 게시판도 칸은 남겨서 레이아웃이 흔들리지 않게 한다.
    document.getElementById("sections").innerHTML = S.boards.map((b) => {
      const list = posts.filter((p) => p.category === b.slug).slice(0, 5);
      return `
        <section>
          <div class="section-title"><h2>${esc(b.name)}</h2><a class="more" href="board.html?cat=${b.slug}">더보기 +</a></div>
          <ul class="post-lines">${list.length ? list.map(line).join("") : '<li class="empty" style="padding:16px 0">아직 글이 없습니다.</li>'}</ul>
        </section>`;
    }).join("");

    // 조회수는 정적 사이트에서 셀 수 없으므로, 추천+댓글 수로 인기를 대신한다.
    const rank = posts.slice().sort((a, b) => (b.upvotes + b.comments) - (a.upvotes + a.comments)).slice(0, 7);
    document.getElementById("rank").innerHTML = rank.map((p, i) =>
      `<li><b>${i + 1}</b><a href="view.html?no=${p.no}">${esc(p.title)}</a></li>`).join("");
  }).catch((e) => {
    document.getElementById("headline").innerHTML = `<p class="error">게시글을 불러오지 못했습니다. (${esc(e.message)})</p>`;
  });
})();
