// A transparent native form keeps mobile keyboards, IME and accessible controls.
// Unity's BoardPixels renders the same bitmap UI as Play Mode.
(function () {
  "use strict";
  const game = "deokdol-run", clear = 100000, nicknameLimit = 20;
  function validNick(value) {
    const name = String(value ?? "").trim();
    if (!name.length || name.length > nicknameLimit) return false;
    for (let i = 0; i < name.length; i++) {
      const u = name.charCodeAt(i);
      if (u >= 0xd800 && u <= 0xdbff) {
        if (++i >= name.length || name.charCodeAt(i) < 0xdc00 || name.charCodeAt(i) > 0xdfff) return false;
      } else if (u >= 0xdc00 && u <= 0xdfff) return false;
    }
    return true;
  }
  let host, core, store, config;
  try {
    host = window.parent;
    config = host.SITE?.games?.find(g => g.slug === game);
    core = host.GAME_CORE;
    store = host.STORE;
  } catch (_) { /* No same-origin wiki session: no server records can be read or registered. */ }
  const hostLinked = !!(config && store?.enabled && core);
  let rememberedNick = "";
  try {
    const saved = String(core?.recall?.("nick") ?? "").trim();
    if (validNick(saved)) rememberedNick = saved;
  } catch (_) {}
  function rememberNick(value) {
    rememberedNick = String(value).trim();
    try { core?.remember?.("nick", rememberedNick); } catch (_) {}
  }
  const layer = document.createElement("section");
  layer.id = "game-overlay";
  layer.hidden = true;
  layer.setAttribute("aria-label", "덕돌아 RUN 랭킹");
  document.querySelector("main").appendChild(layer);
  const find = q => layer.querySelector(q);
  const format = value => config?.scoreText ? config.scoreText(value) :
    (value >= clear ? "탈출 · " : "게임 오버 · ") + (value % clear).toLocaleString("ko-KR") + "점";
  let pending = false, submitted = false, rank = 0, request = 0, personalRequest = 0, state, queued = false;
  let lastRun = null;
  let composing = false, imeEnter = false, filterActive = false;
  const originalPair = "deokdola/deokdola-palace";
  function routeFor(pair) {
    if (pair === originalPair) return {slug:game, since:config?.since ?? null, registered:!!config};
    // An unambiguous, deterministic database identifier, not a file or URL path.
    // Only routes explicitly advertised by the host may make server requests.
    const slug = game + ":" + pair;
    const routes = config?.recordRoutes;
    const advertised = routes && Object.prototype.hasOwnProperty.call(routes,pair) ? routes[pair] : null;
    return {slug, since:advertised?.since ?? null, registered:advertised?.slug===slug};
  }
  function record(value,pair=originalPair) {
    // A new completed run is in-memory only until the player submits its nickname.
    lastRun = {pair,value,submitted:false,rank:0,nick:""};
  }
  function send(method, data) {
    window.deokdolUnity.SendMessage("Viewport 480x270", method, data);
  }
  // A UI sound must not interrupt successful ranking operations.
  function confirmSound() {
    try { send("BoardSound", "confirm"); } catch (_) {}
  }
  function target(el, x, y, w, h) {
    Object.assign(el.style, {left:x/480*100+"%",top:y/270*100+"%",width:w/480*100+"%",height:h/270*100+"%"});
  }
  function paint() {
    if (queued || layer.hidden) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (layer.hidden) return;
      const input = find("input"), active = document.activeElement;
      state.focused = !!input && active === input;
      state.focus = active?.dataset?.go || active?.dataset?.period || (active?.type === "submit" ? (state.lookup?"lookup":"submit") : "");
      state.nick = input?.value || "";
      state.caret = state.focused ? input.selectionStart : -1;
      state.sending = pending;
      state.submitted = submitted;
      state.rank = rank;
      send("BoardState", JSON.stringify(state));
    });
  }
  function close(action) {
    if (pending || layer.hidden) return;
    request++; personalRequest++;
    layer.hidden = true;
    composing = imeEnter = false;
    layer.replaceChildren();
    document.getElementById("game").focus({preventScroll:true});
    send("BoardAction", action);
  }
  function filterPopup(show) {
    if (show) {
      if (filterActive || layer.hidden || !state || state.current >= 0) return;
      filterActive = true; layer.hidden = true;
      document.getElementById("game").focus({preventScroll:true});
    } else if (filterActive) {
      filterActive = false; layer.hidden = false; paint();
      find("[data-filter]")?.focus({preventScroll:true});
    }
  }
  function applyFilter(pair,title,header,playable) {
    if (!filterActive) return;
    filterActive = false; ++request; ++personalRequest;
    open(-1,pair,title,header,playable);
  }
  function open(score,pair=originalPair,title = "덕돌아\nSTAGE 01",header="[20,18,164,57]",playable=true) {
    if (!layer.hidden || filterActive) return;
    layer.setAttribute("aria-label",title + " 랭킹");
    composing = imeEnter = false;
    const result = score >= 0, route=routeFor(pair);
    const linked = hostLinked && route.registered;
    if (result && (!lastRun || lastRun.pair!==pair || lastRun.value!==score)) record(score,pair);
    const run = result ? lastRun : null;
    pending=false;submitted=!!run?.submitted;rank=run?.rank||0;
    ++request; ++personalRequest;
    const view = state = {best:-1,current:score,linked,local:false,remote:true,lookup:!result&&linked,
      unavailable:!playable,previous:linked&&!!route.since,notice:"",rows:[],personalStatus:linked?"idle":"unavailable",personalNick:""};
    layer.innerHTML = `
      <h2 id="record-heading"></h2>
      ${result ? "" : '<button data-filter="1">캐릭터 및 스테이지 선택</button>'}
      <strong id="best"></strong><div id="entry"></div>
      <button data-go="back">돌아가기</button>
      ${result ? '<button data-go="retry">재도전</button>' : ''}
      <h2>랭킹</h2><button data-period="7">최근 7일</button>
      <button data-period="all">역대</button>
      ${state.previous ? '<button data-period="old">이전</button>' : ''}
      <ol aria-live="polite"></ol>`;
    const heading=find("#record-heading"); if(heading)heading.textContent=title;
    layer.hidden = false;
    if (!result) {
      const btn=find("[data-filter]");
      if (btn) {
        const bounds=JSON.parse(header || "[20,18,164,57]");
        target(btn,...bounds);btn.onclick=()=>send("BoardFilter","open");
      }
    }
    const bestLabel=find("#best");
    function showBest(status,value=-1,name="") {
      if(view!==state)return;
      state.best=value;state.personalStatus=status;state.personalNick=name;
      bestLabel.textContent=value>=0?format(value):({loading:"조회 중…",empty:"등록 기록 없음",failed:"조회 실패",unsupported:"조회 기능 대기",unavailable:"서버 미연동",idle:"닉네임 입력"})[status]||"조회 실패";
      paint();
    }
    async function lookupBest(value) {
      const id=++personalRequest, name=String(value??"").trim();
      if(!linked){showBest("unavailable");return;}
      if(!validNick(name)){showBest("idle");return;}
      if(typeof store.nicknameBest!=="function"){showBest("unsupported",-1,name);return;}
      showBest("loading",-1,name);
      try {
        // Server implements MAX for this route and case-insensitive nickname,
        // with the current route's since bound. Never derive a best from top-N.
        const best=await store.nicknameBest(route.slug,name);
        if(id!==personalRequest||view!==state)return;
        if(best===null){showBest("empty",-1,name);return;}
        if(!Number.isSafeInteger(best)||best<0||best>=2*clear)throw Error("Invalid server best");
        showBest("ready",best,name);
      } catch (_) {if(id===personalRequest&&view===state)showBest("failed",-1,name);}
    }
    function invalidatePersonal(value){
      const name=String(value??"").trim();
      if(name!==view.personalNick){
        ++personalRequest;showBest(linked?"idle":"unavailable");
      }
    }
    function configureInput(input,button,submit){
      input.required=false;input.maxLength=nicknameLimit;
      input.value=validNick(rememberedNick)?rememberedNick:"";
      input.addEventListener("compositionstart",()=>{composing=true;paint();});
      input.addEventListener("compositionend",()=>{composing=false;invalidatePersonal(input.value);paint();});
      input.addEventListener("keydown",e=>{
        if((e.key==="Enter"||e.keyCode===229)&&(composing||e.isComposing||e.keyCode===229)){
          imeEnter=true;setTimeout(()=>{imeEnter=false;},0);e.stopPropagation();
        }
      });
      target(input,20,172,108,30);target(button,134,172,50,30);
      input.oninput=()=>{state.notice="";invalidatePersonal(input.value);paint();};
      button.textContent=submit?"등록":"조회";
    }
    const entry = find("#entry"), list = find("ol");
    const tabs = layer.querySelectorAll("[data-period]");
    const first = state.previous ? 271 : 319;
    target(tabs[0],first,20,76,25);
    target(tabs[1],first+81,20,59,25);
    if (tabs[2]) target(tabs[2],416,20,43,25);
    target(find('[data-go="back"]'),20,219,result?80:164,28);
    if (result) target(find('[data-go="retry"]'),106,219,78,28);
    async function load(period) {
      const id = ++request;
      state.period = ["7","all","old"].indexOf(period);
      state.failed = false;
      state.loading = linked;
      state.rows = [];
      tabs.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.period === period)));
      paint();
      if (!linked) {
        list.textContent = playable ? "서버 미연동" : "준비 중";
        return;
      }
      list.textContent = "불러오는 중…";
      try {
        const rows = await store.topScores(route.slug, period === "7" ? 7 : null, 10, period === "old");
        if (id !== request) return;
        state.rows = rows.slice(0,10).map(r=>({nickname:String(r.nickname),score:Number(r.score)}));
        list.replaceChildren();
        if (!rows.length) list.textContent = "기록 없음";
        state.rows.forEach(row => {
          const li = document.createElement("li");
          li.textContent = row.nickname + " " + format(row.score);
          list.appendChild(li);
        });
      } catch (_) {
        if (id !== request) return;
        state.failed = true;
        list.textContent = "랭킹을 불러오지 못했어.";
        const again = document.createElement("button");
        again.textContent = "다시 시도";
        again.dataset.again = "1";
        again.onclick = () => { confirmSound();again.remove();load(period); };
        layer.appendChild(again);
        target(again,303,148,84,25);
      } finally {
        if (id === request) { state.loading = false; paint(); }
      }
    }
    tabs.forEach(b => b.onclick = () => {
      if (state.period !== ["7","all","old"].indexOf(b.dataset.period)) confirmSound();
      find("[data-again]")?.remove();load(b.dataset.period);
    });
    layer.querySelectorAll("[data-go]").forEach(b => b.onclick = () => close(b.dataset.go));
    if (!result && linked) {
      // Same native input and layout as the result form, but this only reads.
      entry.innerHTML='<div id="send"><form data-score-form><input name="nick" aria-label="닉네임" autocomplete="nickname"><button type="submit">조회</button></form><p data-score-msg role="status"></p></div>';
      const box=find("#send"), form=box.querySelector("form"), input=form.elements.nick, button=form.querySelector("button");
      configureInput(input,button,false);
      form.addEventListener("submit",e=>{
        e.preventDefault();
        if(composing||imeEnter||e.isComposing||e.keyCode===229)return;
        if(!validNick(input.value)){state.notice="닉네임 1~20자";paint();return;}
        state.notice="";rememberNick(input.value);confirmSound();lookupBest(rememberedNick);
      });
      lookupBest(input.value);
    }
    if (result) {
      entry.innerHTML = '<strong></strong><div id="send"></div>';
      entry.querySelector("strong").textContent = format(score);
      const box = find("#send");
      if (submitted){box.textContent = "최근 7일 " + rank + "위";lookupBest(run.nick);}
      else if (linked&&playable) {
        box.innerHTML = core.submitHtml();
        const form = box.querySelector("form");
        const msg = box.querySelector("[data-score-msg]");
        msg.setAttribute("role", "status");
        const button = form.querySelector("button");
        const input = form.elements.nick;
        configureInput(input,button,true);
        lookupBest(input.value);
        let sendingNick="";
        function lock(v) {
          pending = v;
          layer.querySelectorAll("[data-go]").forEach(b => b.disabled = v);
          input.readOnly = v;
          paint();
        }
        form.addEventListener("submit", e => {
          if (pending || composing || imeEnter || !validNick(input.value)) {
            e.preventDefault(); e.stopImmediatePropagation();
            if (!pending && !composing && !imeEnter) {
              state.notice = "닉네임 1~20자";msg.textContent=state.notice;paint();
            }
            return;
          }
          state.notice = "";
          sendingNick=String(input.value).trim();
          confirmSound();
          lock(true);
          msg.textContent = "등록 중…";
        }, true);
        const observer = new MutationObserver(() => {
          if (!button.disabled) {
            state.notice = msg.textContent.includes("다시 등록") ? "10초 후 재시도" : "등록 실패";
            lock(false);
          }
        });
        observer.observe(button, {attributes:true, attributeFilter:["disabled"]});
        core.bindSubmit(layer, route.slug, score, () => {
          observer.disconnect();
          if(view!==state)return;
          submitted=run.submitted=true;
          rank=run.rank=Number(msg.querySelector("b")?.textContent.match(/\d+/)?.[0] || 0);
          run.nick=sendingNick;rememberNick(sendingNick);
          lock(false);
          find("[data-again]")?.remove();
          lookupBest(sendingNick);
          load("7");
          host.refreshDeokdolHall?.(route.slug);
        });
      }
    }
    if(!linked)showBest("unavailable");
    else if(result&&!submitted&&!playable)showBest("unavailable");
    load("7");
    find("input, [data-go]").focus({preventScroll:true});
  }
  for (const event of ["focusin","focusout","keyup","click","select","compositionupdate","compositionend"]) layer.addEventListener(event,paint);
  document.addEventListener("keydown", e => {
    if (!layer.hidden && !composing && !imeEnter && !e.isComposing && e.keyCode !== 229 && e.key === "Escape") {
      e.preventDefault();e.stopImmediatePropagation();close("back");
    }
  },true);
  window.DeokdolBoard = {open,record,filterPopup,applyFilter};
})();
