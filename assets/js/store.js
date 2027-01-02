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
  const HTML_IMG_RE = /<img[^>]+src=["']([^"']+)["']/i;

  // 본문은 두 가지다: 편집기(Quill)로 쓴 HTML, 그리고 예전에 쓴 마크다운.
  // 편집기 HTML은 항상 블록 태그로 시작하므로 첫 글자로 가른다.
  const HTML_START = /^\s*<(p|h[1-6]|ul|ol|li|blockquote|pre|div|table|hr|img|br|figure)[\s>/]/i;
  const isHtml = (body) => HTML_START.test(body || "");

  // 목록 검색과 요약에 쓰는 평문. 마크다운 기호나 태그만 걷어 내는 정도면 충분하다.
  function plain(md) {
    if (isHtml(md)) {
      // DOMParser 문서는 스크립트를 돌리거나 이미지를 받지 않는다.
      const html = String(md).replace(/<\/(p|h[1-6]|li|blockquote|pre|tr|td|th|div)>|<br\s*\/?>/gi, " $&");
      const text = new DOMParser().parseFromString(html, "text/html").body.textContent || "";
      return text.replace(/\s+/g, " ").trim();
    }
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
    const m = IMG_RE.exec(r.body || "") || HTML_IMG_RE.exec(r.body || "");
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

  // 본문(HTML 또는 마크다운) → 정화된 HTML. 누구나 글을 쓰므로 DOMPurify를 반드시 거친다.
  // opts.markdown: 마크다운 붙여넣기처럼 무조건 마크다운으로 읽어야 할 때.
  let purifyReady = false;
  function render(body, opts) {
    const src = String(body || "");
    if (!window.DOMPurify || (!window.marked && !isHtml(src))) return "<pre>" + window.UI.esc(src) + "</pre>";
    if (!purifyReady) {
      purifyReady = true;
      // 바깥 링크는 새 탭으로, 그리고 열린 창이 이 페이지를 건드리지 못하게.
      window.DOMPurify.addHook("afterSanitizeAttributes", (node) => {
        if (node.tagName === "A" && /^https?:/i.test(node.getAttribute("href") || "")) {
          node.setAttribute("target", "_blank");
          node.setAttribute("rel", "noopener noreferrer");
        }
      });
    }
    const html = isHtml(src) && !(opts && opts.markdown) ? src : window.marked.parse(src, { breaks: true, gfm: true });
    return window.DOMPurify.sanitize(html, { ADD_ATTR: ["target"] });
  }

  function firstImage(body) {
    const m = IMG_RE.exec(body || "") || HTML_IMG_RE.exec(body || "");
    return m ? m[1].replace(/&amp;/g, "&") : "";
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

  // 놀이마당 점수 (닉네임별 최고 점수 순). 기본은 지금 버전 점수만: config.js games의 since 이후에 등록된 것.
  // days가 있으면 최근 며칠 안의 점수만, old가 true면 since 이전의 예전 버전 점수만.
  const sinceOf = (game) => ((S.games || []).find((g) => g.slug === game) || {}).since || null;
  function topScores(game, days, limit, old) {
    const since = sinceOf(game);
    if (!enabled || (old && !since)) return Promise.resolve([]);
    return rpc("top_scores", {
      p_game: game, p_days: days || null, p_limit: limit || 10,
      p_since: old ? null : since, p_until: old ? since : null
    });
  }
  // 돌려받는 순위도 지금 버전 점수끼리만 겨룬 것이다.
  const submitScore = (game, nickname, score) =>
    rpc("submit_score", { p_game: game, p_nickname: nickname, p_score: score, p_since: sinceOf(game) });

  // 닉네임 하나의 지금 버전 최고 점수. 기록이 없으면 null (덕돌질주의 "조회". supabase/migrate-013-deokdol-run.sql)
  const nicknameBest = (game, nickname) =>
    rpc("nickname_best", { p_game: game, p_nickname: nickname, p_since: sinceOf(game) });

  // 덕돌해전 대전: haejeon_ 로 시작하는 함수를 부른다 (haejeon-match.js, layout.js)
  const haejeon = (name, args) => rpc("haejeon_" + name, args || {});

  window.STORE = {
    enabled, loadPosts, loadComments, render, isHtml,
    createPost, updatePost, verifyPost, deletePost, upvote, view,
    addComment, deleteComment, uploadImage, topScores, submitScore, nicknameBest, haejeon
  };
})();
