/*
 * 게시글 보기: view.html?no=글번호
 * 본문(편집기 HTML 또는 예전 마크다운)은 STORE.render로 정화해서 넣고 WIKI.enhance로 목차를 붙이며, 수정·삭제·댓글 삭제는 비밀번호 창을 거친다.
 */
(function () {
  const S = window.SITE;
  const { esc, fmtDate, boardName, qs, loadPosts, newPostUrl, renderSubFrame, icon, askPassword } = window.UI;
  const ST = window.STORE;
  const no = parseInt(qs("no"), 10);

  // 브라우저 저장소는 막혀 있을 수 있어서(사생활 보호 모드 등) 실패해도 그냥 넘어간다.
  function recall(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
  function remember(store, key, v) { try { store.setItem(key, v); } catch (e) { /* 무시 */ } }

  function fail(msg) {
    renderSubFrame(1, "게시글", "board.html");
    document.getElementById("post").innerHTML = `<p class="error">${esc(msg)}</p>`;
  }

  if (!no) { fail("잘못된 주소입니다."); return; }

  loadPosts().then(({ posts }) => {
    const i = posts.findIndex((p) => p.no === no);
    if (i < 0) { fail("글을 찾을 수 없습니다. 삭제되었을 수 있습니다."); return; }
    const p = posts[i];
    const bname = boardName(p.category);

    renderSubFrame(1, bname, "board.html?cat=" + p.category);
    document.getElementById("board-title").textContent = bname;
    document.title = p.title + " | " + S.name;

    // 조회수는 같은 탭 세션에서 한 번만 올린다.
    if (!recall(sessionStorage, "viewed:" + no)) {
      remember(sessionStorage, "viewed:" + no, "1");
      ST.view(no);
    }

    document.getElementById("post").innerHTML = `
      <header class="view-head">
        <span class="badge cat">${esc(bname)}</span>
        <h2>${esc(p.title)}</h2>
        <div class="view-meta">
          <span class="who">${esc(p.author)}</span>
          <span>작성 ${fmtDate(p.createdAt, true)}</span>
          ${p.updatedAt && p.updatedAt !== p.createdAt ? `<span>수정 ${fmtDate(p.updatedAt, true)}</span>` : ""}
          <span>${icon("eye")} ${p.views}</span>
          <span>${icon("comment")} ${p.comments}</span>
        </div>
      </header>
      <div class="view-body" id="view-body">${p.body ? ST.render(p.body) : "<p>(내용 없음)</p>"}</div>
      <div class="upvote-wrap">
        <button class="upvote" type="button" id="upvote">${icon("up")}<span>추천</span><b id="upvote-n">${p.upvotes}</b></button>
      </div>`;

    // 위키처럼 목차·문단 번호·접기를 붙인다.
    if (p.body && window.WIKI) window.WIKI.enhance(document.getElementById("view-body"));
    if (location.hash.startsWith("#s-")) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }

    document.getElementById("list-btn").href = "board.html?cat=" + p.category;
    document.getElementById("write-btn").href = newPostUrl(p.category);

    // 추천: 서버는 횟수만 올리므로, 같은 브라우저에서 두 번 누르지 못하게만 막는다.
    const up = document.getElementById("upvote");
    if (recall(localStorage, "up:" + no)) up.classList.add("is-done");
    up.addEventListener("click", () => {
      if (up.classList.contains("is-done")) { alert("이미 추천한 글입니다."); return; }
      ST.upvote(no).then((n) => {
        document.getElementById("upvote-n").textContent = n;
        up.classList.add("is-done");
        remember(localStorage, "up:" + no, "1");
      }).catch((e) => alert(e.message));
    });

    // 수정: 비밀번호를 먼저 확인하고, 글쓰기 화면이 다시 묻지 않도록 세션에 넘겨 둔다.
    const editBtn = document.getElementById("edit-btn");
    const delBtn = document.getElementById("delete-btn");
    editBtn.hidden = delBtn.hidden = false;
    editBtn.addEventListener("click", () => {
      askPassword("글 수정").then((pw) => {
        if (pw == null) return;
        return ST.verifyPost(no, pw).then((ok) => {
          if (!ok) { alert("비밀번호가 맞지 않습니다."); return; }
          remember(sessionStorage, "pw:" + no, pw);
          location.href = "write.html?edit=" + no;
        });
      }).catch((e) => alert(e.message));
    });
    delBtn.addEventListener("click", () => {
      askPassword("글 삭제", "삭제하면 되돌릴 수 없습니다. 글 비밀번호를 입력하세요.").then((pw) => {
        if (pw == null) return;
        return ST.deletePost(no, pw).then(() => {
          alert("삭제했습니다.");
          location.href = "board.html?cat=" + p.category;
        });
      }).catch((e) => alert(e.message));
    });

    // 이전/다음 글은 같은 게시판 안에서 찾는다 (posts는 번호 내림차순).
    const same = posts.filter((x) => x.category === p.category);
    const j = same.indexOf(p);
    const newer = same[j - 1];
    const older = same[j + 1];
    const navItem = (label, x) => `<li><b>${label}</b>${x ? `<a href="view.html?no=${x.no}">${esc(x.title)}</a>` : "<span>글이 없습니다.</span>"}</li>`;
    document.getElementById("view-nav").innerHTML = navItem("다음글", newer) + navItem("이전글", older);

    mountComments();
  }).catch((e) => fail("글을 불러오지 못했습니다. (" + e.message + ")"));

  function mountComments() {
    const box = document.getElementById("comments");
    const list = document.getElementById("comment-list");
    const form = document.getElementById("comment-form");
    box.hidden = false;

    if (!ST.enabled) {
      list.innerHTML = `<li class="comment-empty">글 저장소가 연결되면 댓글을 남길 수 있습니다.</li>`;
      form.hidden = true;
      return;
    }

    form.author.value = recall(localStorage, "nick") || "";

    function load() {
      ST.loadComments(no).then((rows) => {
        document.getElementById("comment-count").textContent = rows.length;
        list.innerHTML = rows.length ? rows.map((c) => `
          <li>
            <div class="comment-meta"><b>${esc(c.author)}</b><time>${fmtDate(c.created_at, true)}</time>
              <button type="button" class="comment-del" data-id="${c.id}" aria-label="댓글 삭제">${icon("close")}</button></div>
            <p>${esc(c.body).replace(/\n/g, "<br>")}</p>
          </li>`).join("") : `<li class="comment-empty">첫 댓글을 남겨 주세요.</li>`;
      }).catch((e) => { list.innerHTML = `<li class="error">댓글을 불러오지 못했습니다. (${esc(e.message)})</li>`; });
    }

    list.addEventListener("click", (e) => {
      const b = e.target.closest(".comment-del");
      if (!b) return;
      askPassword("댓글 삭제", "댓글을 쓸 때 정한 비밀번호를 입력하세요.").then((pw) => {
        if (pw == null) return;
        return ST.deleteComment(Number(b.dataset.id), pw).then(load);
      }).catch((err) => alert(err.message));
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = { author: form.author.value.trim(), password: form.password.value, body: form.body.value.trim() };
      if (!f.author || !f.body) return;
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      ST.addComment(no, f).then(() => {
        remember(localStorage, "nick", f.author);
        form.body.value = "";
        load();
      }).catch((err) => alert(err.message)).finally(() => { btn.disabled = false; });
    });

    load();
  }
})();
