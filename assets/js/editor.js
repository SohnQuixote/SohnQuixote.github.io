/*
 * 글쓰기 편집기. 직접 만들지 않고 Quill(오픈소스 리치 텍스트 편집기, BSD 라이선스)을 쓴다.
 * - 툴바(write.html의 #editor-toolbar)로 문단 제목, 글꼴, 글자 크기, 굵게/기울임/밑줄/취소선,
 *   글자색/배경색, 정렬, 목록, 들여쓰기, 인용, 코드, 링크, 이미지, 표, 구분선을 다룬다.
 * - 마크다운에 익숙한 사람을 위해 입력 단축키도 받는다:
 *   줄 맨 앞 "# " "## " "### " "> " "``` " "- " "1. ", 줄에 "---" 후 Enter,
 *   글자 사이 **굵게** *기울임* ~~취소선~~ `코드`.
 *   마크다운 원문을 붙여 넣으면 서식으로 바꿔서 넣는다.
 * - 저장은 HTML로 한다. 예전 마크다운 글은 STORE.render가 HTML로 바꿔 불러온다.
 *
 * window.EDITOR.create({ toolbar, container, onImage }) → { getHTML, setHTML, isEmpty, focus, quill }
 */
(function () {
  if (!window.Quill) return;
  const Quill = window.Quill;

  // 글꼴은 클래스(ql-font-xxx)로 저장하고, 실제 글꼴 지정은 style.css에 있다 (보기 화면도 같은 클래스를 쓴다).
  const FONTS = ["gothic", "sans", "myeongjo", "gowun", "dohyeon", "blackhan", "pen", "coding"];
  // 글자 크기는 style 속성(px)으로 저장해서 보기 화면에 따로 CSS가 없어도 그대로 보이게 한다.
  const SIZES = ["12px", "14px", "18px", "20px", "24px", "28px", "32px", "40px"];

  const Font = Quill.import("attributors/class/font");
  Font.whitelist = FONTS;
  Quill.register(Font, true);
  const Size = Quill.import("attributors/style/size");
  Size.whitelist = SIZES;
  Quill.register(Size, true);
  // 정렬도 style로 저장한다 (text-align: center).
  Quill.register(Quill.import("attributors/style/align"), true);

  // 구분선(<hr>). Quill 기본에는 없어서 한 줄짜리 블록으로 등록한다.
  const BlockEmbed = Quill.import("blots/block/embed");
  class Divider extends BlockEmbed {}
  Divider.blotName = "divider";
  Divider.tagName = "HR";
  Quill.register(Divider, true);

  function looksLikeMarkdown(t) {
    return /^\s{0,3}(#{1,6}\s|>\s|[-*+]\s|\d+\.\s|```|\|.*\|\s*$|-{3,}\s*$)/m.test(t) ||
      /\*\*[^*\n]+\*\*|~~[^~\n]+~~|\[[^\]\n]+\]\([^)\s]+\)|!\[[^\]\n]*\]\([^)\s]+\)/.test(t);
  }

  function create(opts) {
    let quill;

    // 줄 맨 앞 마크다운 기호 + 스페이스 → 문단 서식.
    const lineMarks = {
      key: " ",
      collapsed: true,
      prefix: /^(#{1,3}|>|```)$/,
      handler(range, ctx) {
        if (ctx.format["code-block"]) return true;
        const mark = ctx.prefix;
        const start = range.index - mark.length;
        quill.deleteText(start, mark.length, "user");
        if (mark === ">") quill.formatLine(start, 1, "blockquote", true, "user");
        else if (mark === "```") quill.formatLine(start, 1, "code-block", true, "user");
        else quill.formatLine(start, 1, "header", mark.length, "user");
        quill.setSelection(start, 0, "silent");
        return false;
      }
    };

    // "---" 다음 Enter → 구분선.
    const ruleMark = {
      key: "Enter",
      collapsed: true,
      prefix: /^-{3,}$/,
      suffix: /^$/,
      handler(range, ctx) {
        if (ctx.format["code-block"]) return true;
        const len = ctx.prefix.length;
        const start = range.index - len;
        quill.deleteText(start, len, "user");
        quill.insertEmbed(start, "divider", true, "user");
        quill.setSelection(start + 1, 0, "silent");
        return false;
      }
    };

    // 글자 사이 마크다운: 닫는 기호(* ~ `)를 치는 순간 서식으로 바꾼다.
    // 글자가 들어가기 전에 키보드 단계에서 처리해야 빠르게 쳐도 커서가 꼬이지 않는다.
    const INLINE = [
      [/\*\*([^*\n]+)\*\*$/, "bold", 2],
      [/~~([^~\n]+)~~$/, "strike", 2],
      [/`([^`\n]+)`$/, "code", 1],
      [/(?:^|[^*])\*([^*\s][^*\n]*)\*$/, "italic", 1]
    ];
    const inlineMark = (ch) => ({
      key: ch,
      shiftKey: null, // * 와 ~ 는 Shift를 누른 채 친다
      collapsed: true,
      handler(range, ctx) {
        if (ctx.format["code-block"] || ctx.format.code) return true;
        const text = ctx.prefix + ch;
        for (const [re, fmt, n] of INLINE) {
          const m = re.exec(text);
          if (!m) continue;
          const inner = m[1];
          const typed = inner.length + n * 2 - 1; // 이미 친 부분 (마지막 기호는 아직 안 들어감)
          const start = range.index - typed;
          const keep = Object.assign({}, ctx.format, { [fmt]: true });
          quill.deleteText(start, typed, "user");
          quill.insertText(start, inner, keep, "user");
          quill.setSelection(start + inner.length, 0, "user");
          quill.format(fmt, false, "user");
          return false;
        }
        return true;
      }
    });

    quill = new Quill(opts.container, {
      theme: "snow",
      placeholder: opts.placeholder || "",
      modules: {
        toolbar: {
          container: opts.toolbar,
          handlers: {
            image: () => opts.onImage && opts.onImage(),
            table: () => {
              const table = quill.getModule("table");
              if (!quill.getSelection()) quill.focus();
              table.insertTable(3, 3);
            },
            divider: () => {
              const r = quill.getSelection(true);
              quill.insertEmbed(r.index, "divider", true, "user");
              quill.setSelection(r.index + 1, 0, "silent");
            }
          }
        },
        table: true,
        // 붙여 넣거나 끌어다 놓은 이미지는 base64로 본문에 박지 않고 저장소에 올린다.
        uploader: {
          handler(range, files) {
            files.forEach((f) => opts.onImageFile && opts.onImageFile(f, range.index));
          }
        },
        keyboard: {
          bindings: {
            "md line": lineMarks, "md rule": ruleMark,
            "md star": inlineMark("*"), "md tilde": inlineMark("~"), "md tick": inlineMark("`")
          }
        },
        history: { delay: 800, maxStack: 200, userOnly: true }
      }
    });

    // 툴바 드롭다운에도 마우스를 올리면 이름이 보이게 한다 (Quill이 select를 바꿔 끼우며 title을 버린다).
    const pickerTitles = { "ql-header": "문단 제목", "ql-font": "글꼴", "ql-size": "글자 크기", "ql-color": "글자색", "ql-background": "배경색", "ql-align": "정렬" };
    const tb = quill.getModule("toolbar").container;
    Object.keys(pickerTitles).forEach((c) => tb.querySelectorAll(".ql-picker." + c).forEach((p) => p.setAttribute("title", pickerTitles[c])));

    // 마크다운 원문 붙여넣기 → 서식. 서식 있는 복사(HTML)나 이미지 붙여넣기는 Quill에 맡긴다.
    quill.root.addEventListener("paste", (e) => {
      const cd = e.clipboardData;
      if (!cd || cd.files.length || cd.types.includes("text/html")) return;
      const text = cd.getData("text/plain");
      if (!text || !looksLikeMarkdown(text) || !window.STORE) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const r = quill.getSelection(true);
      if (r.length) quill.deleteText(r.index, r.length, "user");
      quill.clipboard.dangerouslyPasteHTML(r.index, window.STORE.render(text, { markdown: true }), "user");
    }, true);

    // 표 안에 커서가 있으면 행·열 도구를 보여 준다.
    const tableBar = opts.tableBar;
    if (tableBar) {
      const table = quill.getModule("table");
      const ACT = {
        "row-below": () => table.insertRowBelow(),
        "col-right": () => table.insertColumnRight(),
        "row-del": () => table.deleteRow(),
        "col-del": () => table.deleteColumn(),
        "table-del": () => table.deleteTable()
      };
      tableBar.addEventListener("mousedown", (e) => e.preventDefault()); // 커서를 잃지 않게
      tableBar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-table]");
        if (b && ACT[b.dataset.table]) ACT[b.dataset.table]();
      });
      quill.on("editor-change", () => {
        const r = quill.getSelection();
        tableBar.hidden = !(r && table.getTable(r)[0]);
      });
    }

    function isEmpty() {
      return quill.getText().trim() === "" && !quill.root.querySelector("img, hr, table");
    }

    // Quill 2.0.3의 getSemanticHTML은 모든 공백을 &nbsp;로 바꿔서 줄바꿈이 깨진다. 보통 공백으로 되돌린다.
    function getHTML() {
      if (isEmpty()) return "";
      return quill.getSemanticHTML().replace(/&nbsp;/g, " ");
    }

    function setHTML(html) {
      quill.setContents(quill.clipboard.convert({ html: html || "" }), "silent");
      quill.history.clear();
    }

    return { quill, getHTML, setHTML, isEmpty, focus: () => quill.focus() };
  }

  window.EDITOR = { create, FONTS, SIZES };
})();
