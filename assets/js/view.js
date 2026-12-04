/*
 * 게시글 보기: view.html?no=Discussion번호
 * 본문은 posts.json의 bodyHTML(GitHub가 이미 정화한 HTML)을 그대로 쓰고,
 * 댓글/반응은 giscus가 같은 Discussion에 붙어서 보여 준다.
 */
(function () {
  const S = window.SITE;
  const { esc, fmtDate, boardName, qs, loadPosts, newPostUrl, renderSubFrame } = window.UI;
  const no = parseInt(qs("no"), 10);

  function fail(msg) {
    renderSubFrame(1, "게시글", "board.html");
    document.getElementById("post").innerHTML = `<p class="error">${esc(msg)}</p>`;
  }

  if (!no) { fail("잘못된 주소입니다."); return; }

  loadPosts().then(({ posts }) => {
    const i = posts.findIndex((p) => p.no === no);
    if (i < 0) { fail("글을 찾을 수 없습니다. 삭제되었거나 아직 사이트에 반영되지 않았을 수 있습니다 (반영까지 1~2분)."); return; }
    const p = posts[i];
    const bname = boardName(p.category);

    renderSubFrame(1, bname, "board.html?cat=" + p.category);
    document.getElementById("board-title").textContent = bname;
    document.title = p.title + " | " + S.name;

    document.getElementById("post").innerHTML = `
      <header class="view-head">
        <span class="badge cat">${esc(bname)}</span>
        <h2>${esc(p.title)}</h2>
        <div class="view-meta">
          <span class="who">${p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : ""}${esc(p.author)}</span>
          <span>작성 ${fmtDate(p.createdAt, true)}</span>
          ${p.updatedAt && p.updatedAt !== p.createdAt ? `<span>수정 ${fmtDate(p.updatedAt, true)}</span>` : ""}
          <span>추천 ${p.upvotes}</span>
          <span>댓글 ${p.comments}</span>
        </div>
      </header>
      <div class="view-body">${p.bodyHTML || "<p>(내용 없음)</p>"}</div>`;

    document.getElementById("list-btn").href = "board.html?cat=" + p.category;
    document.getElementById("write-btn").href = newPostUrl(p.category);
    const origin = document.getElementById("origin-btn");
    origin.href = p.url;
    origin.hidden = false;

    // 이전/다음 글은 같은 게시판 안에서 찾는다 (posts는 번호 내림차순).
    const same = posts.filter((x) => x.category === p.category);
    const j = same.indexOf(p);
    const newer = same[j - 1];
    const older = same[j + 1];
    const navItem = (label, x) => `<li><b>${label}</b>${x ? `<a href="view.html?no=${x.no}">${esc(x.title)}</a>` : "<span>글이 없습니다.</span>"}</li>`;
    document.getElementById("view-nav").innerHTML = navItem("▲ 다음글", newer) + navItem("▼ 이전글", older);

    mountComments(p);
  }).catch((e) => fail("글을 불러오지 못했습니다. (" + e.message + ")"));

  function mountComments(p) {
    const box = document.getElementById("comments");
    box.hidden = false;
    const g = S.giscus;
    if (!g.repoId || !g.categoryId) {
      // giscus를 아직 설정하지 않았으면 원본 Discussion으로 보낸다.
      document.getElementById("giscus").innerHTML = `
        <div class="comments-fallback">
          <p>댓글은 GitHub Discussions에서 달 수 있습니다.</p>
          <a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">GitHub에서 댓글 달기</a>
        </div>`;
      return;
    }
    // mapping=number: 이 글(= Discussion #no)에 정확히 연결한다. 제목/경로 매칭은 글 제목이 바뀌면 끊긴다.
    const s = document.createElement("script");
    s.src = "https://giscus.app/client.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    const attrs = {
      "data-repo": S.owner + "/" + S.repo,
      "data-repo-id": g.repoId,
      "data-category": g.category,
      "data-category-id": g.categoryId,
      "data-mapping": "number",
      "data-term": String(p.no),
      "data-reactions-enabled": "1",
      "data-emit-metadata": "0",
      "data-input-position": "top",
      "data-theme": "light",
      "data-lang": "ko",
      "data-loading": "lazy"
    };
    Object.keys(attrs).forEach((k) => s.setAttribute(k, attrs[k]));
    document.getElementById("giscus").appendChild(s);
  }
})();
