/*
 * 글쓰기·수정: write.html?cat=분류  /  write.html?edit=글번호
 * 수정은 view.js가 비밀번호를 확인한 뒤 sessionStorage("pw:번호")에 넘겨준 값을 쓴다.
 * 없으면(주소로 바로 들어온 경우) 비밀번호 칸에 직접 넣게 하고, 서버가 저장할 때 다시 확인한다.
 */
(function () {
  const S = window.SITE;
  const { esc, qs, loadPosts, renderSubFrame } = window.UI;
  const ST = window.STORE;
  const editNo = parseInt(qs("edit"), 10) || 0;

  function recall(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
  function remember(store, key, v) { try { store.setItem(key, v); } catch (e) { /* 무시 */ } }
  function forget(store, key) { try { store.removeItem(key); } catch (e) { /* 무시 */ } }

  const form = document.getElementById("write-form");
  const body = document.getElementById("body");
  const preview = document.getElementById("preview");
  const submitBtn = document.getElementById("submit-btn");

  const title = editNo ? "글 수정" : "글쓰기";
  renderSubFrame(1, title, "board.html");
  document.getElementById("write-title").textContent = title;

  document.getElementById("category").innerHTML = S.boards.map((b) =>
    `<option value="${b.slug}">${esc(b.name)}${b.adminOnly ? " (관리자)" : ""}</option>`).join("");
  const cat = qs("cat");
  form.category.value = S.boards.some((b) => b.slug === cat) ? cat : "free";
  form.author.value = recall(localStorage, "nick") || "";

  // 공지·이벤트를 고르면 관리자 비밀번호가 필요하다는 것을 바로 알려 준다.
  const hint = document.getElementById("pw-hint");
  const hintDefault = hint.textContent;
  function syncHint() {
    const b = S.boards.find((x) => x.slug === form.category.value);
    hint.textContent = b && b.adminOnly ? "이 분류는 관리자 비밀번호로만 등록됩니다." : hintDefault;
    hint.classList.toggle("is-warn", !!(b && b.adminOnly));
  }
  form.category.addEventListener("change", syncHint);
  syncHint();

  if (!ST.enabled) {
    document.getElementById("readonly-note").hidden = false;
    submitBtn.disabled = true;
  }

  /* ---------- 수정 모드: 기존 글 채우기 ---------- */

  if (editNo) {
    document.getElementById("pw-label").textContent = "글 비밀번호";
    hint.textContent = hintDefault.replace("수정·삭제할 때 이 비밀번호가 필요합니다.", "글을 쓸 때 정한 비밀번호(또는 관리자 비밀번호)입니다.");
    document.getElementById("cancel-btn").href = "view.html?no=" + editNo;
    submitBtn.lastChild.textContent = " 수정 완료";
    form.password.value = recall(sessionStorage, "pw:" + editNo) || "";
    loadPosts().then(({ posts }) => {
      const p = posts.find((x) => x.no === editNo);
      if (!p) { alert("글을 찾을 수 없습니다."); location.href = "board.html"; return; }
      form.category.value = p.category;
      form.title.value = p.title;
      form.author.value = p.author;
      body.value = p.body;
      syncHint();
    }).catch((e) => alert("글을 불러오지 못했습니다. (" + e.message + ")"));
  }

  /* ---------- 편집 도구 ---------- */

  // 선택한 글자를 앞뒤로 감싸거나, 줄 앞에 기호를 붙인다.
  function wrap(before, after, placeholder) {
    const s = body.selectionStart, e = body.selectionEnd;
    const sel = body.value.slice(s, e) || placeholder;
    body.setRangeText(before + sel + after, s, e, "end");
    body.focus();
  }
  function prefixLines(mark) {
    const s = body.value.lastIndexOf("\n", body.selectionStart - 1) + 1;
    const e = body.selectionEnd;
    const lines = body.value.slice(s, e).split("\n").map((l) => mark + l).join("\n");
    body.setRangeText(lines, s, e, "end");
    body.focus();
  }
  const TOOLS = {
    bold: () => wrap("**", "**", "굵은 글씨"),
    h2: () => prefixLines("## "),
    quote: () => prefixLines("> "),
    list: () => prefixLines("- ")
  };
  document.querySelectorAll("[data-md]").forEach((b) => b.addEventListener("click", () => TOOLS[b.dataset.md]()));

  // 이미지는 올린 뒤 커서 위치에 마크다운으로 넣는다. 본문의 첫 이미지가 목록 썸네일이 된다.
  const file = document.getElementById("img-file");
  document.getElementById("img-btn").addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    const mark = `![업로드 중: ${f.name}]()`;
    body.setRangeText("\n" + mark + "\n", body.selectionStart, body.selectionEnd, "end");
    ST.uploadImage(f).then((url) => {
      body.value = body.value.replace(mark, `![${f.name.replace(/[\[\]]/g, "")}](${url})`);
    }).catch((e) => {
      body.value = body.value.replace(mark, "");
      alert(e.message);
    });
  });

  // 작성/미리보기 탭.
  document.querySelectorAll(".editor-tabs button").forEach((t) => t.addEventListener("click", () => {
    const isPreview = t.dataset.tab === "preview";
    document.querySelectorAll(".editor-tabs button").forEach((x) => {
      x.classList.toggle("is-active", x === t);
      x.setAttribute("aria-selected", String(x === t));
    });
    if (isPreview) preview.innerHTML = body.value.trim() ? ST.render(body.value) : '<p class="empty">미리 볼 내용이 없습니다.</p>';
    preview.hidden = !isPreview;
    body.hidden = isPreview;
  }));

  /* ---------- 저장 ---------- */

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = {
      category: form.category.value,
      title: form.title.value.trim(),
      author: form.author.value.trim(),
      password: form.password.value,
      body: body.value
    };
    if (!f.title || !f.author) return;
    if (/!\[업로드 중:/.test(f.body)) { alert("이미지를 올리는 중입니다. 잠시 후 다시 눌러 주세요."); return; }

    submitBtn.disabled = true;
    const job = editNo ? ST.updatePost(editNo, f).then(() => editNo) : ST.createPost(f);
    job.then((no) => {
      remember(localStorage, "nick", f.author);
      forget(sessionStorage, "pw:" + editNo);
      location.href = "view.html?no=" + no;
    }).catch((err) => {
      alert(err.message);
      submitBtn.disabled = false;
    });
  });

  // 쓰던 글이 있으면 실수로 떠나지 않게 한 번 묻는다.
  let saving = false;
  form.addEventListener("submit", () => { saving = true; });
  addEventListener("beforeunload", (e) => {
    if (!saving && body.value.trim() && !editNo) { e.preventDefault(); e.returnValue = ""; }
  });
})();
