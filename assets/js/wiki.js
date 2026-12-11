/*
 * 위키 문서 꾸미기. 렌더된 본문(.view-body)에 위키 사이트처럼
 *   - 문단 번호(1. / 1.1. / 1.1.1.)와 목차 상자,
 *   - 문단 제목을 눌러 접고 펴기,
 *   - 문단마다 바로가기 주소(#s-1.2)
 * 를 붙인다. 본문 HTML 자체는 바꾸지 않고 화면에서만 덧붙이므로, 저장된 글에는 영향이 없다.
 *
 * window.WIKI.enhance(element)
 */
(function () {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function enhance(root) {
    // 본문 바로 아래의 문단 제목만 쓴다 (표나 인용 안의 제목은 문단으로 치지 않는다).
    const heads = Array.from(root.children).filter((el) => /^H[1-4]$/.test(el.tagName) && el.textContent.trim());
    if (!heads.length) return;

    // 가장 큰 제목을 1단계로 삼는다. 글마다 # 를 쓰기도 하고 ## 부터 쓰기도 해서다.
    const top = Math.min(...heads.map((h) => +h.tagName[1]));
    const counters = [];
    const items = heads.map((h) => {
      const depth = Math.min(+h.tagName[1] - top, 3);
      counters.length = depth + 1;
      for (let i = 0; i < depth; i++) counters[i] = counters[i] || 1; // 1단계를 건너뛴 2단계 제목도 번호가 서게
      counters[depth] = (counters[depth] || 0) + 1;
      const num = counters.join(".");
      return { h, depth, num, id: "s-" + num, text: h.textContent.trim() };
    });

    // 뒤에서부터 각 제목 아래 내용을 감싸야, 하위 문단이 먼저 묶인 채로 상위 문단에 들어간다.
    for (let i = items.length - 1; i >= 0; i--) {
      const { h, depth } = items[i];
      const box = document.createElement("div");
      box.className = "wiki-sec";
      let n = h.nextSibling;
      while (n) {
        const next = n.nextSibling;
        const it = n.nodeType === 1 && items.find((x) => x.h === n);
        if (it && it.depth <= depth) break;
        box.appendChild(n);
        n = next;
      }
      h.after(box);
    }

    items.forEach(({ h, num, id, text }) => {
      h.id = id;
      h.classList.add("wiki-head");
      h.innerHTML = `<a class="wiki-num" href="#toc" title="목차로">${num}.</a> <span class="wiki-head-text">${h.innerHTML}</span>` +
        `<button type="button" class="wiki-fold" aria-expanded="true" title="접기/펴기"><span class="skip">${esc(text)} 접기</span></button>`;
    });

    root.addEventListener("click", (e) => {
      const b = e.target.closest(".wiki-fold");
      if (!b || !root.contains(b)) return;
      const h = b.closest(".wiki-head");
      const folded = h.classList.toggle("is-folded");
      b.setAttribute("aria-expanded", String(!folded));
      h.nextElementSibling.hidden = folded;
    });

    // 목차는 제목이 둘 이상일 때만, 첫 문단 제목 바로 앞에 둔다.
    if (items.length >= 2) {
      const toc = document.createElement("nav");
      toc.className = "wiki-toc";
      toc.id = "toc";
      toc.setAttribute("aria-label", "목차");
      toc.innerHTML = `<div class="wiki-toc-head"><b>목차</b><button type="button" class="wiki-toc-toggle">[숨기기]</button></div>` +
        `<ol>${items.map((it) => `<li class="d${it.depth}"><a href="#${it.id}"><span>${it.num}.</span> ${esc(it.text)}</a></li>`).join("")}</ol>`;
      items[0].h.before(toc);
      toc.querySelector(".wiki-toc-toggle").addEventListener("click", (e) => {
        const ol = toc.querySelector("ol");
        ol.hidden = !ol.hidden;
        e.target.textContent = ol.hidden ? "[보이기]" : "[숨기기]";
      });
    }

    // 목차 링크로 접힌 문단에 들어가면 펼쳐 준다.
    root.addEventListener("click", (e) => {
      const a = e.target.closest('.wiki-toc a[href^="#s-"]');
      if (!a) return;
      let h = document.getElementById(a.getAttribute("href").slice(1));
      for (let el = h; el && el !== root; el = el.parentElement) {
        if (el.classList.contains("wiki-sec") && el.hidden) {
          el.hidden = false;
          const head = el.previousElementSibling;
          head.classList.remove("is-folded");
          head.querySelector(".wiki-fold").setAttribute("aria-expanded", "true");
        }
      }
    });
  }

  window.WIKI = { enhance };
})();
