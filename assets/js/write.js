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
  // 다른 화면에서 제목을 채워 보낼 수 있다 (예: 놀이마당 "자유게시판에 자랑하기").
  if (!editNo && qs("title")) form.title.value = qs("title").slice(0, 100);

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

  /* ---------- 편집기 ---------- */

  const file = document.getElementById("img-file");
  let uploading = 0;

  // 이미지는 저장소에 올린 뒤 그 주소로 넣는다. 본문의 첫 이미지가 목록 썸네일이 된다.
  function insertImage(f, index) {
    uploading++;
    ST.uploadImage(f).then((url) => {
      const q = editor.quill;
      const at = Math.min(index, q.getLength() - 1);
      q.insertEmbed(at, "image", url, "user");
      q.setSelection(at + 1, 0, "silent");
    }).catch((e) => alert(e.message)).finally(() => { uploading--; });
  }

  const editor = window.EDITOR && window.EDITOR.create({
    container: document.getElementById("editor"),
    toolbar: document.getElementById("editor-toolbar"),
    tableBar: document.getElementById("editor-tablebar"),
    placeholder: "내용을 입력하세요. 위 도구로 글꼴·크기·굵게를 바꾸거나, ## 소제목, **굵게**, - 목록 같은 마크다운을 그대로 쳐도 됩니다.",
    onImage: () => file.click(),
    onImageFile: insertImage
  });
  if (!editor) {
    document.getElementById("editor").innerHTML = '<p class="error">편집기를 불러오지 못했습니다. 새로고침해 주세요.</p>';
    submitBtn.disabled = true;
    return;
  }

  file.addEventListener("change", () => {
    const f = file.files[0];
    file.value = "";
    if (f) insertImage(f, editor.quill.getSelection(true).index);
  });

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
      // 예전 마크다운 글은 HTML로 바꿔서 편집기에 넣는다 (저장하면 HTML 글이 된다).
      editor.setHTML(ST.render(p.body));
      syncHint();
    }).catch((e) => alert("글을 불러오지 못했습니다. (" + e.message + ")"));
  }

  // 편집/미리보기 탭. 미리보기는 글 보기 화면과 똑같이 위키 목차·문단 번호까지 붙여 보여 준다.
  const main = document.getElementById("editor-main");
  document.querySelectorAll(".editor-tabs button").forEach((t) => t.addEventListener("click", () => {
    const isPreview = t.dataset.tab === "preview";
    document.querySelectorAll(".editor-tabs button").forEach((x) => {
      x.classList.toggle("is-active", x === t);
      x.setAttribute("aria-selected", String(x === t));
    });
    if (isPreview) {
      const html = editor.getHTML();
      preview.innerHTML = html ? ST.render(html) : '<p class="empty">미리 볼 내용이 없습니다.</p>';
      if (html && window.WIKI) window.WIKI.enhance(preview);
    }
    preview.hidden = !isPreview;
    main.hidden = isPreview;
  }));

  /* ---------- 저장 ---------- */

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = {
      category: form.category.value,
      title: form.title.value.trim(),
      author: form.author.value.trim(),
      password: form.password.value,
      body: editor.getHTML()
    };
    if (!f.title || !f.author) return;
    if (uploading) { alert("이미지를 올리는 중입니다. 잠시 후 다시 눌러 주세요."); return; }
    if (/<img[^>]+src=["']data:/i.test(f.body)) { alert("본문에 붙여 넣은 이미지 중 저장소에 올라가지 않은 것이 있습니다. 이미지 버튼으로 다시 올려 주세요."); return; }
    const max = S.bodyMax || 50000;
    if (f.body.length > max) {
      alert(`본문이 너무 깁니다. 서식을 포함해 ${f.body.length.toLocaleString()}자 / 최대 ${max.toLocaleString()}자입니다.`);
      return;
    }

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
    if (!saving && !editor.isEmpty() && !editNo) { e.preventDefault(); e.returnValue = ""; }
  });
})();
