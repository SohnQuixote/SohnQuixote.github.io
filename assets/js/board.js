/*
 * 게시판 목록: board.html?cat=분류&q=검색어&field=title|all|author&page=N
 * 상태를 전부 URL에 두는 이유: 새로고침, 뒤로 가기, 링크 공유가 그대로 동작하게 하려고.
 */
(function () {
  const S = window.SITE;
  const { esc, fmtDate, isNew, boardName, qs, loadPosts, newPostUrl, renderSubFrame } = window.UI;

  const cat = qs("cat") || "";
  const q = (qs("q") || "").trim();
  const field = qs("field") || "title";
  const page = Math.max(1, parseInt(qs("page"), 10) || 1);
  const board = S.boards.find((b) => b.slug === cat);

  const title = board ? board.name : (q ? "검색 결과" : "전체글");
  renderSubFrame(1, title, board ? "board.html?cat=" + cat : "board.html");
  document.getElementById("board-title").textContent = title;
  document.getElementById("board-desc").textContent = board ? board.desc
    : (q ? `"${q}" 검색 결과입니다.` : "모든 게시판의 글을 최신순으로 모아 봅니다.");
  document.getElementById("write-btn").href = newPostUrl(cat || "general");

  // 검색 폼: 현재 분류는 유지하고 페이지는 1로 돌린다.
  const form = document.getElementById("board-search");
  form.q.value = q;
  form.field.value = field;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    location.search = link({ q: form.q.value.trim(), field: form.field.value, page: 1 });
  });

  function link(over) {
    const p = new URLSearchParams();
    const v = Object.assign({ cat, q, field, page }, over);
    if (v.cat) p.set("cat", v.cat);
    if (v.q) { p.set("q", v.q); p.set("field", v.field); }
    if (v.page > 1) p.set("page", v.page);
    const s = p.toString();
    return s ? "?" + s : "";
  }

  function match(p) {
    if (!q) return true;
    const k = q.toLowerCase();
    const has = (s) => String(s || "").toLowerCase().includes(k);
    if (field === "author") return has(p.author);
    if (field === "all") return has(p.title) || has(p.text);
    return has(p.title);
  }

  function row(p, isNotice) {
    const cls = isNotice ? ' class="notice"' : "";
    const num = isNotice ? "공지" : p.no;
    return `<tr${cls}>
      <td class="num">${num}</td>
      <td class="cat"><span class="badge cat">${esc(boardName(p.category))}</span></td>
      <td class="subject"><a href="view.html?no=${p.no}">${esc(p.title)}</a>${p.comments ? `<span class="cmt">[${p.comments}]</span>` : ""}${isNew(p.createdAt) ? '<span class="badge new">N</span>' : ""}</td>
      <td class="author"><span class="who">${p.avatar ? `<img src="${esc(p.avatar)}" alt="" loading="lazy">` : ""}${esc(p.author)}</span></td>
      <td class="date">${fmtDate(p.createdAt)}</td>
      <td class="up">${p.upvotes}</td>
    </tr>`;
  }

  // 페이지 번호는 10개씩 묶어서 보여 준다 (‹ 1 2 … 10 ›).
  function pager(total) {
    const last = Math.max(1, Math.ceil(total / S.pageSize));
    const start = Math.floor((page - 1) / 10) * 10 + 1;
    const end = Math.min(last, start + 9);
    const a = (n, label, extra) => `<a href="${link({ page: n })}"${extra || ""}>${label}</a>`;
    const off = (label) => `<span class="is-disabled">${label}</span>`;
    let h = page > 1 ? a(1, "«", ' aria-label="첫 페이지"') : off("«");
    h += start > 1 ? a(start - 1, "‹", ' aria-label="이전 묶음"') : off("‹");
    for (let n = start; n <= end; n++) {
      h += n === page ? `<span class="is-current" aria-current="page">${n}</span>` : a(n, n);
    }
    h += end < last ? a(end + 1, "›", ' aria-label="다음 묶음"') : off("›");
    h += page < last ? a(last, "»", ' aria-label="마지막 페이지"') : off("»");
    return h;
  }

  loadPosts().then(({ posts }) => {
    let list = posts.filter((p) => (!cat || p.category === cat) && match(p));

    // 공지는 다른 게시판 목록 위에 최대 3개 고정한다. 공지게시판 자체와 검색 결과에는 고정하지 않는다.
    let pinned = [];
    if (cat !== "announcements" && !q) {
      pinned = posts.filter((p) => p.category === "announcements").slice(0, 3);
      // 전체글 목록에서는 고정된 공지가 아래에 한 번 더 나오지 않게 뺀다.
      list = list.filter((p) => !pinned.includes(p));
    }

    const total = list.length;
    const rows = list.slice((page - 1) * S.pageSize, page * S.pageSize);
    document.getElementById("board-count").innerHTML = `총 <b>${total}</b>건 · ${page}/${Math.max(1, Math.ceil(total / S.pageSize))} 페이지`;

    const body = document.getElementById("board-body");
    if (!rows.length) {
      body.innerHTML = pinned.map((p) => row(p, true)).join("") +
        `<tr><td colspan="6" class="empty">${q ? "검색 결과가 없습니다." : "아직 글이 없습니다."}</td></tr>`;
    } else {
      body.innerHTML = pinned.map((p) => row(p, true)).join("") + rows.map((p) => row(p, false)).join("");
    }
    document.getElementById("pagination").innerHTML = pager(total);
  }).catch((e) => {
    document.getElementById("board-body").innerHTML = `<tr><td colspan="6" class="error">목록을 불러오지 못했습니다. (${esc(e.message)})</td></tr>`;
  });
})();
