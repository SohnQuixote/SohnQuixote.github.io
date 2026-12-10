/*
 * 데이터 계층. 게시글·댓글을 Supabase에서 읽고 쓴다.
 * 쓰기는 전부 supabase/schema.sql의 RPC 함수로 하고, 비밀번호 검사도 거기서 한다.
 * config.js에 Supabase 값이 없으면 data/posts.json을 읽는 읽기 전용 모드가 된다.
 *
 * 화면 코드(home/board/view.js)가 쓰는 글 모양:
 *   { no, title, category, author, createdAt, updatedAt, upvotes, views, comments, body, text, excerpt, thumbnail }
 */
(function () {
  const S = window.SITE;
  const conf = S.supabase || {};
  const enabled = !!(conf.url && conf.anonKey && window.supabase);
  const db = enabled ? window.supabase.createClient(conf.url, conf.anonKey) : null;

  const IMG_RE = /!\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)/;

  // 목록 검색과 요약에 쓰는 평문. 마크다운 기호만 걷어 내는 정도면 충분하다.
  function plain(md) {
    return String(md || "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`~|]/g, "")
      .replace(/^\s*[-+]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalize(r) {
    const text = plain(r.body);
    const m = IMG_RE.exec(r.body || "");
    return {
      no: Number(r.id),
      title: r.title,
      category: r.category,
      author: r.author,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      upvotes: r.upvotes || 0,
      views: r.views || 0,
      comments: r.comments || 0,
      body: r.body || "",
      text,
      excerpt: text.length > 120 ? text.slice(0, 120) + "…" : text,
      thumbnail: r.thumbnail || (m ? m[1] : "")
    };
  }

  // Supabase 오류는 RPC에서 raise한 한국어 메시지를 그대로 보여 준다.
  function unwrap({ data, error }) {
    if (error) throw new Error(error.message || "요청을 처리하지 못했습니다.");
    return data;
  }

  function readonly() {
    return Promise.reject(new Error("아직 글 저장소(Supabase)가 연결되지 않아 읽기만 할 수 있습니다."));
  }

  // 목록은 페이지마다 한 번만 받는다.
  let postsPromise = null;
  function loadPosts() {
    if (!postsPromise) {
      const rows = enabled
        ? db.from("posts_public").select("*").order("id", { ascending: false }).limit(2000).then(unwrap)
        : fetch("data/posts.json", { cache: "no-cache" }).then((r) => {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.json();
          }).then((j) => j.posts);
      postsPromise = rows.then((list) => {
        const posts = list.map(normalize);
        posts.sort((a, b) => b.no - a.no);
        return { posts };
      });
    }
    return postsPromise;
  }

  function loadComments(no) {
    if (!enabled) return Promise.resolve([]);
    return db.from("comments_public").select("*").eq("post_id", no).order("id").then(unwrap);
  }

  // 본문 마크다운 → 정화된 HTML. 누구나 글을 쓰므로 DOMPurify를 반드시 거친다.
  function render(md) {
    if (!window.marked || !window.DOMPurify) return "<pre>" + window.UI.esc(md) + "</pre>";
    return window.DOMPurify.sanitize(window.marked.parse(String(md || ""), { breaks: true }));
  }

  function firstImage(md) {
    const m = IMG_RE.exec(md || "");
    return m ? m[1] : "";
  }

  const rpc = (name, args) => (enabled ? db.rpc(name, args).then(unwrap) : readonly());

  function createPost(f) {
    return rpc("create_post", {
      p_category: f.category, p_title: f.title, p_body: f.body,
      p_author: f.author, p_password: f.password, p_thumbnail: firstImage(f.body)
    });
  }

  function updatePost(no, f) {
    return rpc("update_post", {
      p_id: no, p_password: f.password, p_category: f.category, p_title: f.title,
      p_body: f.body, p_author: f.author, p_thumbnail: firstImage(f.body)
    });
  }

  const verifyPost = (no, password) => rpc("verify_post", { p_id: no, p_password: password });
  const deletePost = (no, password) => rpc("delete_post", { p_id: no, p_password: password });
  const upvote = (no) => rpc("upvote_post", { p_id: no });
  const view = (no) => (enabled ? rpc("view_post", { p_id: no }).catch(() => {}) : Promise.resolve());
  const addComment = (no, f) => rpc("create_comment", { p_post_id: no, p_author: f.author, p_password: f.password, p_body: f.body });
  const deleteComment = (id, password) => rpc("delete_comment", { p_id: id, p_password: password });

  // 이미지는 images 버킷에 날짜/임의이름으로 올리고 공개 URL을 돌려준다 (5MB, 이미지 형식은 버킷이 막는다).
  function uploadImage(file) {
    if (!enabled) return readonly();
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) return Promise.reject(new Error("PNG, JPG, GIF, WEBP 이미지만 올릴 수 있습니다."));
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error("이미지는 5MB까지 올릴 수 있습니다."));
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const d = new Date();
    const path = `${d.getFullYear()}/${d.getMonth() + 1}/${crypto.randomUUID()}.${ext}`;
    return db.storage.from("images").upload(path, file, { contentType: file.type }).then(unwrap)
      .then(() => db.storage.from("images").getPublicUrl(path).data.publicUrl);
  }

  window.STORE = {
    enabled, loadPosts, loadComments, render,
    createPost, updatePost, verifyPost, deletePost, upvote, view,
    addComment, deleteComment, uploadImage
  };
})();
