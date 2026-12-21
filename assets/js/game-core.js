/*
 * 놀이마당 게임 공통 도구. 게임마다 똑같이 필요한 것들을 모아 둔다.
 *   - 글자 지도 → 작은 캔버스(도트 그림), 좌우 뒤집기, 맞았을 때 하얗게 번쩍이는 그림
 *   - 브라우저 저장(최고 기록, 닉네임)
 *   - 결과 창의 "명예의 전당 등록" 폼과 "자유게시판에 자랑하기" 링크
 *   - 명예의 전당 목록 그리기
 * 지금은 덕돌아 서바이버가 쓰고, 상소문 받기는 예전 방식 그대로 둔다 (다음에 옮길 예정).
 *
 * window.GAME_CORE
 */
(function () {
  const esc = (s) => window.UI.esc(s);

  // 글자 지도 한 글자 = 한 픽셀. colors[글자] = 색, "."은 투명. swap으로 일부 색만 바꿔 다른 몹을 만든다.
  function sprite(map, colors, swap) {
    const rows = map.trim().split("\n").map((r) => r.trim());
    const c = document.createElement("canvas");
    c.width = Math.max(...rows.map((r) => r.length));
    c.height = rows.length;
    const g = c.getContext("2d");
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === "." || ch === " ") return;
      const col = (swap && swap[ch]) || colors[ch];
      if (!col) return;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }));
    return c;
  }

  // 빈 캔버스에 그리기 함수로 그림을 만든다 (보스처럼 큰 그림).
  function canvas(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    draw(g, px(g));
    return c;
  }

  // 픽셀 붓: 안티에일리어싱 없이 사각형·원·선을 칠한다.
  function px(g) {
    return {
      rect(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); },
      disc(cx, cy, rx, ry, col) {
        g.fillStyle = col;
        ry = ry == null ? rx : ry;
        for (let y = -ry; y <= ry; y++) {
          const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))));
          g.fillRect(cx - half, cy + y, half * 2 + 1, 1);
        }
      },
      line(x0, y0, x1, y1, col) {
        g.fillStyle = col;
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
        for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
      }
    };
  }

  function flip(src) {
    return canvas(src.width, src.height, (g) => { g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); });
  }

  // 맞았을 때 잠깐 보여 줄 단색 실루엣
  function silhouette(src, color) {
    return canvas(src.width, src.height, (g) => {
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = color || "#ffffff";
      g.fillRect(0, 0, src.width, src.height);
    });
  }

  function recall(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function remember(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* 무시 */ } }

  function bragUrl(title) { return "write.html?cat=free&title=" + encodeURIComponent(title); }

  // 결과 창에 넣을 등록 폼 HTML. 넣은 뒤 bindSubmit을 부른다.
  function submitHtml() {
    const ST = window.STORE;
    if (!ST || !ST.enabled) return `<p class="game-submit-msg">글 저장소가 연결되면 명예의 전당에 올릴 수 있습니다.</p>`;
    return `
      <form class="game-submit" data-score-form>
        <input name="nick" maxlength="20" required placeholder="닉네임" aria-label="닉네임" value="${esc(recall("nick") || "")}">
        <button class="btn primary" type="submit">명예의 전당 등록</button>
      </form>
      <p class="game-submit-msg" data-score-msg></p>`;
  }

  function bindSubmit(root, game, score, onDone) {
    const form = root.querySelector("[data-score-form]");
    if (!form) return;
    const msg = root.querySelector("[data-score-msg]");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const nick = form.nick.value.trim();
      if (!nick) return;
      const btn = form.querySelector("button");
      btn.disabled = true;
      window.STORE.submitScore(game, nick, score).then((rank) => {
        remember("nick", nick);
        form.remove();
        msg.innerHTML = `등록했습니다. 이번 점수는 최근 7일 <b>${rank}위</b>!`;
        if (onDone) onDone();
      }).catch((err) => {
        msg.textContent = err.message;
        btn.disabled = false;
      });
    });
  }

  function loadHall(listEl, game, days, limit) {
    const ST = window.STORE;
    if (!ST || !ST.enabled) { listEl.innerHTML = `<li class="empty">글 저장소가 연결되면 순위가 보입니다.</li>`; return; }
    ST.topScores(game, days, limit || 10).then((rows) => {
      listEl.innerHTML = rows.length
        ? rows.map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.nickname)}</span><em>${Number(r.score).toLocaleString()}</em></li>`).join("")
        : `<li class="empty">아직 기록이 없습니다. 첫 1등이 되어 보세요!</li>`;
    }).catch((e) => { listEl.innerHTML = `<li class="error">순위를 불러오지 못했습니다. (${esc(e.message)})</li>`; });
  }

  window.GAME_CORE = { sprite, canvas, px, flip, silhouette, recall, remember, bragUrl, submitHtml, bindSubmit, loadHall };
})();
