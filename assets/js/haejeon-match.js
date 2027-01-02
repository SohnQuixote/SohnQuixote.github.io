/*
 * 놀이마당 「덕돌해전」 비실시간 2인 대전: 방 목록, 참가·재접속, 관전, 새 소식 확인. 판을 그리는 일은 game-haejeon.js가 한다.
 * 서버는 supabase/migrate-012-haejeon-match.sql, 규칙은 docs/GAME-HAEJEON.md 6장과 12장.
 *
 * 흐름: lobby(목록) → 만들기·참가 → enter(방에 들어감) → poll이 새 모습(view)을 받으면 apply가 화면을 고른다
 *   배치 전 = 배치 화면, 배치 후 상대를 기다림 = 기다림 창, 교전 = UI.load(판), 끝 = 결과 창
 * 이 브라우저가 참가한 방은 localStorage "haejeon-rooms"에 [{ code, token, name, seen }]로 둔다.
 *   token = 비밀번호 대신 쓰는 열쇠, seen = 포격 장면을 이미 본 라운드 (안 본 라운드는 들어올 때 보여 준다)
 */
(function () {
  const UI = window.HAEJEON_UI, ST = window.STORE, C = window.GAME_CORE, { esc } = window.UI;
  const KEY = "haejeon-rooms", FAST = 5000, SLOW = 20000, CALM = 120000;        // 2분 동안 조용하면 뜸하게 확인한다
  const TITLE = document.title;
  let cur = null, timer = 0, busy = false, where = "";                          // cur = 들어가 있는 방, where = 지금 창 (lobby·form·wait·"")

  /* ---------- 저장 ---------- */

  const rooms = () => { try { return JSON.parse(C.recall(KEY)) || []; } catch (e) { return []; } };
  const keep = (list) => C.remember(KEY, JSON.stringify(list.slice(0, 10)));
  const mine = (code) => rooms().find((r) => r.code === code);
  const addRoom = (r) => keep([{ seen: 0, ...mine(r.code), ...r }, ...rooms().filter((x) => x.code !== r.code)]);
  const dropRoom = (code) => keep(rooms().filter((r) => r.code !== code));

  async function call(name, args) {
    const d = await ST.haejeon(name, args);
    if (d && d.error) throw Object.assign(new Error(d.error), d);
    return d;
  }

  /* ---------- 글 ---------- */

  const spell = (s) => (s >= 3600 ? `${Math.round(s / 3600)}시간` : `${Math.max(1, Math.ceil(s / 60))}분`);
  const linkOf = (code) => `${location.origin}${location.pathname}?s=${code}`;
  const nameOf = (v, i) => v.names[i] || "빈자리";
  // 끝난 까닭. 이긴 쪽·진 쪽 이름을 넣어 누가 보아도 같은 글이 되게 한다
  function endText(v) {
    if (v.over === "draw") return "두 함대가 같은 라운드에 함께 가라앉았다";
    if (v.over === "void") return { timeout: "24시간 동안 아무도 움직이지 않아 닫힌 방", left: "시작하기 전에 닫힌 방", full: "방이 모두 차서 닫힌 빈방" }[v.reason] || "없던 일이 된 방";
    const win = nameOf(v, v.over), lose = nameOf(v, 1 - v.over);
    return { sunk: `${win}의 함대가 이겼다`, resign: `${lose}의 함대가 백기를 올렸다`, timeout: `${lose}의 함대가 24시간 동안 명령하지 않았다` }[v.reason];
  }

  /* ---------- 방 목록 ---------- */

  const row = (r, act, label, text, hot) => `<li><span><b>${r.names.map(esc).join(" 대 ")}</b><small>${text}</small></span><button type="button" class="hj-go${hot ? " is-hot" : ""}" data-m="${act}" data-code="${esc(r.code)}">${label}</button></li>`;
  async function lobby() {
    leave(); where = "lobby";
    UI.show(`<h4 class="hj-h">함대 대 함대</h4><p class="game-stats">친구와 번갈아 들어와 명령하면 됩니다.<br>24시간 동안 명령이 없으면 기권패입니다.</p>
      <div class="hj-rooms" id="hj-rooms"><p class="game-stats">방을 불러오는 중…</p></div>
      <div class="hj-pair"><button type="button" class="btn primary" data-m="new">방 만들기</button><button type="button" class="btn" data-m="lobby">새로 고침</button><button type="button" class="btn" data-m="title">처음으로</button></div>`);
    try {
      const have = rooms(), [list, all] = await Promise.all([call("list"), have.length ? call("mine", { p_keys: have.map((r) => ({ code: r.code, token: r.token })) }) : []]);
      if (where !== "lobby") return;
      const my = all.filter((m) => m.over !== "void");                                   // 승패 없이 닫힌 방은 보여 주지 않는다 (남의 방은 서버가 뺀다)
      keep(have.filter((r) => my.some((m) => m.code === r.code)));                       // 지워지거나 닫힌 방은 잊는다
      const isMine = (r) => my.some((m) => m.code === r.code), others = list.filter((r) => !isMine(r));
      const state = (m) => (m.state === "over" ? (m.over === "draw" ? "공멸" : m.over === 0 ? "승리" : "패배") : m.turn ? (m.state === "play" ? `내 차례 · ${m.round}라운드 · ${spell(m.left)} 남음` : "함대를 배치할 차례") : m.state === "open" ? "상대를 기다리는 중" : `상대 차례 · ${m.round ? m.round + "라운드 · " : ""}${spell(m.left)} 남음`);
      const part = (t, a) => (a.length ? `<h5>${t}</h5><ul>${a.join("")}</ul>` : "");
      document.getElementById("hj-rooms").innerHTML =
        part("내 방", my.map((m) => row({ ...m, names: [m.names[0], m.names[1] || "빈자리"] }, "enter", m.state === "over" ? "보기" : "들어가기", state(m), m.turn)))
        + part("상대를 찾는 방", others.filter((r) => r.state === "open").map((r) => row(r, "door", "참가", `${spell(r.ago)} 전에 열림${r.watch ? "" : " · 관전 안 받음"}`)))
        + part("교전 중", others.filter((r) => r.state === "play" || r.state === "place").map((r) => row(r, "door", "보기", (r.round ? `${r.round}라운드` : "배치 중") + (r.watch ? "" : " · 관전 안 받음"))))
        + part("끝난 판", others.filter((r) => r.state === "over" && r.watch).slice(0, 8).map((r) => row(r, "watch", "관전", `${r.over === "draw" ? "공멸" : esc(r.names[r.over]) + " 승리"} · ${r.round}라운드`)))
        || `<p class="game-stats">아직 열린 방이 없습니다.<br>방을 만들고 주소를 친구에게 보내 보세요.</p>`;
    } catch (e) { const box = document.getElementById("hj-rooms"); if (where === "lobby" && box) box.innerHTML = `<p class="game-submit-msg">방을 불러오지 못했습니다. (${esc(e.message)})</p>`; }
  }

  // 이름·비밀번호 창. kind: new(만들기) / join(참가) / back(다시 들어오기)
  function form(kind, code, v) {
    where = "form";
    const head = { new: "방 만들기", join: `${v ? esc(nameOf(v, 0)) : ""}에게 도전`, back: "내 자리로 돌아가기" }[kind];
    UI.show(`<h4 class="hj-h">${head}</h4>
      <form class="hj-form" data-kind="${kind}" data-code="${esc(code || "")}">
        <label>플레이어명 <input name="nick" maxlength="12" required autocomplete="off" value="${esc((C.recall("nick") || "").slice(0, 12))}"></label>
        <label>비밀번호 <input name="pw" type="password" minlength="4" maxlength="50" required autocomplete="off"></label>
        ${kind === "new" ? `<label class="is-check"><input name="watch" type="checkbox" checked> <span>관전 받기<small>관전자는 두 함대의 자리를 모두 봅니다. 상대가 관전으로 훔쳐볼 수 있으니, 진지한 승부라면 끄세요.</small></span></label>` : ""}
        <button class="btn primary" type="submit">${{ new: "만들기", join: "참가", back: "들어가기" }[kind]}</button>
      </form>
      <p class="game-submit-msg" id="hj-msg">${kind === "back" ? "방에 처음 들어올 때 적은 이름과 비밀번호입니다." : "비밀번호는 다른 기기에서 이 방에 다시 들어올 때 씁니다. 이 방에서만 쓰입니다."}</p>
      <button type="button" class="btn" data-m="lobby">방 목록</button>`);
  }
  async function submit(f) {
    if (busy) return;
    const kind = f.dataset.kind, name = f.nick.value.trim(), msg = document.getElementById("hj-msg");
    busy = true;
    try {
      const d = kind === "new" ? await call("create", { p_name: name, p_password: f.pw.value, p_watch: f.watch.checked })
        : await call("join", { p_code: f.dataset.code, p_name: name, p_password: f.pw.value, p_back: kind === "back" });
      C.remember("nick", name); addRoom(d); enter(d.code);
    } catch (e) { msg.textContent = e.message; } finally { busy = false; }
  }

  // 남의 방 앞. 참가·관전·다시 들어오기를 고른다
  async function door(code) {
    if (mine(code)) { enter(code); return; }
    leave(); where = "door";
    try {
      const v = await call("state", { p_code: code });
      if (where !== "door") return;
      const text = { open: "상대를 기다리고 있습니다.", place: "두 함대가 배치 중입니다.", play: "교전 중입니다.", over: endText(v) }[v.state];
      UI.show(`<h4 class="hj-h">${esc(nameOf(v, 0))}<br>대 ${esc(nameOf(v, 1))}</h4><p class="game-stats">${esc(text)}</p>
        <div class="hj-levels">
          ${v.state === "open" ? `<button type="button" class="is-main" data-m="join" data-code="${v.code}"><b>참가하기</b></button>` : ""}
          ${v.watch && (v.state === "play" || (v.state === "over" && v.game)) ? `<button type="button" class="${v.state === "open" ? "" : "is-main"}" data-m="watch" data-code="${v.code}"><span><b>관전하기</b>두 바다를 모두 본다</span></button>` : ""}
          ${v.state !== "over" ? `<button type="button" data-m="back" data-code="${v.code}"><span><b>내 자리로 돌아가기</b>이미 참가한 사람이 다른 기기로 들어올 때</span></button>` : ""}
          <button type="button" data-m="lobby"><b>방 목록</b></button>
        </div>${v.watch || v.state === "open" ? "" : `<p class="game-submit-msg">관전을 받지 않는 방입니다.</p>`}`);
      door.view = v;
    } catch (e) { lost(e); }
  }
  function lost(e) { leave(); where = "lost"; UI.show(`<h4 class="hj-h">들어갈 수 없음</h4><p class="game-stats">${esc(e.message)}</p><button type="button" class="btn primary" data-m="lobby">방 목록</button>`); }

  /* ---------- 방 안 ---------- */

  function enter(code, watch) {
    leave(); where = "";
    const r = watch ? null : mine(code);
    cur = { code, token: r ? r.token : null, seen: r ? r.seen : null, view: null, quiet: Date.now() };
    history.replaceState(null, "", "?s=" + code);
    UI.show(`<p class="game-stats">방에 들어가는 중…</p>`);
    poll();
  }
  function leave() {
    clearTimeout(timer); cur = null; where = ""; document.title = TITLE; UI.close();
    if (/[?&]s=/.test(location.search)) history.replaceState(null, "", location.pathname);
  }
  async function poll() {
    clearTimeout(timer);
    const me = cur; if (!me || document.hidden) return;
    try {
      const v = await call("state", { p_code: me.code, p_token: me.token, p_version: me.view ? me.view.version : 0 });
      if (cur !== me) return;
      me.fail = 0;
      if (!v.same) apply(v);
    } catch (e) {
      if (cur !== me) return;
      if (e.gone || e.key) { dropRoom(me.code); lost(e); return; }
      if (!me.view && ++me.fail > 2) { lost(e); return; }
      me.fail = (me.fail || 0) + 1;                                                      // 잠깐 끊긴 것이면 다음에 다시 물어본다
      if (me.view) UI.say("서버와 연결이 끊겼습니다. 다시 잇는 중…");
    }
    if (cur === me && !(me.view && me.view.state === "over")) { clearTimeout(timer); timer = setTimeout(poll, Date.now() - me.quiet > CALM ? SLOW : FAST); }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && cur && !(cur.view && cur.view.state === "over")) { cur.quiet = Date.now(); poll(); } });

  const myTurn = (v) => !v.watching && ((v.state === "play" && !v.ordered[0]) || ((v.state === "open" || v.state === "place") && !v.placed[0]));
  function apply(v) {
    if (!cur || (cur.view && v.version <= cur.view.version)) return;                     // 늦게 온 옛 답은 버린다
    cur.view = v; cur.quiet = Date.now(); cur.at = Date.now();
    document.title = (myTurn(v) ? "● 내 차례 · " : "") + TITLE;
    if (v.state === "open" || v.state === "place") {
      if (v.watching) wait(v); else if (!v.placed[0]) { where = ""; UI.deploy(net); } else wait(v);
      return;
    }
    where = "";
    if (!v.game) { UI.closeBoard(); end(v); return; }
    const last = v.last ? v.last.round : 0, fresh = cur.seen != null && last > cur.seen;
    cur.seen = last;
    if (!v.watching) addRoom({ code: v.code, seen: last });
    UI.load(net, v, fresh);
  }
  function wait(v) {
    where = "wait";
    const who = v.watching ? "두 함대가 배치를 마치면 시작합니다." : v.state === "open" ? "아직 상대가 없습니다. 아래 주소를 친구에게 보내세요." : `${esc(nameOf(v, 1))}의 함대가 배치하고 있습니다.`;
    UI.show(`<h4 class="hj-h">${v.watching ? "배치 중" : "배치 완료"}</h4><p class="game-stats">${who}<br>창을 닫아도 방은 남아 있습니다.</p>
      <div class="hj-levels"><button type="button" class="is-main" data-m="share"><span><b>초대 주소 보내기</b>${esc(linkOf(v.code))}</span></button>
      <button type="button" data-m="lobby"><b>방 목록</b></button>
      ${v.watching ? "" : `<button type="button" data-m="resign"><span><b>방 닫기</b>없던 일로 한다</span></button>`}</div><p class="game-submit-msg" id="hj-msg"></p>`);
  }
  function end(v) {
    const win = v.over === 0, head = v.over === "draw" ? "공멸!" : v.over === "void" ? "무효" : v.watching ? `${esc(nameOf(v, v.over))} 승리` : win ? (v.reason === "sunk" ? "수장 완료!" : "승리!") : "패배";
    const left = v.game ? v.game.sides.map((s) => window.HAEJEON.alive(s)) : null;
    UI.show(`<p class="game-reason"${win || v.watching ? ' style="color:#ffe08a"' : ""}>${esc(endText(v))}</p><h3 class="${head.length > 6 ? "is-long" : ""}">${head}</h3>
      ${left ? `<p class="game-stats"><b>${v.game.round}라운드</b><br>남은 배 ${esc(nameOf(v, 0))} ${left[0]}척 · ${esc(nameOf(v, 1))} ${left[1]}척</p>` : ""}
      <div class="hj-levels">
        ${v.game ? `<button type="button" class="is-main" data-act="look"><b>바다 보기</b></button>` : ""}
        ${v.last ? `<button type="button" data-m="replay"><b>마지막 포격 다시 보기</b></button>` : ""}
        <button type="button" data-m="lobby"><b>방 목록</b></button>
      </div>
      ${win && !v.watching ? `<a class="btn" href="${C.bragUrl(`[놀이마당] 덕돌해전에서 ${nameOf(v, 1)}의 함대를 꺾음${v.game ? ` (${v.game.round}라운드)` : ""}`)}">자유게시판에 자랑하기</a>` : ""}`);
  }

  async function share() {
    const url = linkOf(cur ? cur.code : ""), msg = document.getElementById("hj-msg"), note = (t) => { if (msg && msg.isConnected) msg.textContent = t; else UI.say(t); };
    try {
      if (C.isTouch && navigator.share) { await navigator.share({ title: "덕돌해전", text: "덕돌해전 한 판 붙자!", url }); return; }
      await navigator.clipboard.writeText(url); note("주소를 복사했습니다. 메신저에 붙여 넣으세요.");
    } catch (e) { if (e.name !== "AbortError") prompt("이 주소를 복사해 보내세요.", url); }
  }

  // game-haejeon.js가 판 안에서 부르는 것들
  const net = {
    get view() { return cur && cur.view; },
    name: (i) => (cur && cur.view ? nameOf(cur.view, i) : ""),
    async place(ships) { const me = cur, v = await call("place", { p_code: me.code, p_token: me.token, p_ships: ships }); if (cur === me) { apply(v); poll(); } },
    async order(round, order) {
      const me = cur;
      try { const v = await call("order", { p_code: me.code, p_token: me.token, p_round: round, p_order: order }); if (cur === me) { apply(v); if (v.state !== "over") poll(); } }
      catch (e) { if (e.stale) poll(); throw e; }
    },
    status() {
      const v = cur && cur.view; if (!v || v.state !== "play") return "";
      const left = spell(Math.max(0, v.left - (Date.now() - cur.at) / 1000));
      if (v.watching) return [0, 1].map((i) => `${nameOf(v, i)}: ${v.ordered[i] ? "명령함" : "고민 중"}`).join("\n") + `\n남은 시간 ${left}`;
      if (v.ordered[0]) return `명령을 보냈습니다. ${nameOf(v, 1)}의 명령이 오면 함께 발사합니다. 창을 닫아도 됩니다. (${left} 남음)`;
      return (v.ordered[1] ? "상대는 명령을 마쳤습니다. " : "") + `${left} 안에 명령하세요.`;
    },
    end: () => { if (cur) end(cur.view); },
    menu: (fighting) => `<button type="button" data-m="share"><b>방 주소 보내기</b></button><button type="button" data-m="lobby"><span><b>방 목록으로</b>판은 그대로 남는다</span></button>${fighting && !cur.view.watching ? `<button type="button" data-m="resign"><span><b>항복하기</b>상대의 승리로 끝난다</span></button>` : ""}`
  };
  async function resign() {
    const me = cur; if (!me) return;
    if (!confirm(me.view.state === "play" ? "백기를 올릴까요? 상대의 승리로 끝납니다." : "이 방을 닫을까요?")) return;
    try { const v = await call("resign", { p_code: me.code, p_token: me.token }); if (cur === me) { if (!v.game) dropRoom(me.code); apply(v); } } catch (e) { UI.say(e.message); }
  }

  const ACT = { lobby, title: () => { leave(); UI.title(); }, new: () => form("new"), share, resign, replay: () => UI.replay(),
    enter: (c) => enter(c), watch: (c) => enter(c, true), door, join: (c) => form("join", c, door.view), back: (c) => form("back", c) };
  UI.overlay.addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) { C.sound.unlock(); ACT[b.dataset.m](b.dataset.code); } });
  UI.overlay.addEventListener("submit", (e) => { const f = e.target.closest(".hj-form"); if (f) { e.preventDefault(); submit(f); } });

  UI.lobby = lobby;
  const code = (new URLSearchParams(location.search).get("s") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (ST && ST.enabled && code) door(code);
  window.__haejeonMatch = { get cur() { return cur; }, poll };                          // 테스트·디버그용
})();
