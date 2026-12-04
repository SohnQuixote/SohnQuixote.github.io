/*
 * 사이트 전체 설정.
 * 메뉴, 게시판 분류, giscus 값을 한곳에 모아 두면 페이지를 늘릴 때 HTML을 고칠 필요가 없다.
 * (헤더/푸터/LNB는 layout.js가 이 값을 읽어서 그린다)
 */
window.SITE = {
  name: "DuckDol.Wiki",
  tagline: "함께 쓰고 함께 키우는 위키",
  owner: "SohnQuixote",
  repo: "SohnQuixote.github.io",

  // 게시판 분류 = GitHub Discussions 카테고리.
  // slug는 Discussions 카테고리 slug와 같아야 한다 (scripts/fetch-discussions.mjs가 그대로 넣어 준다).
  boards: [
    { slug: "announcements", name: "공지사항", desc: "운영 소식과 안내를 전합니다." },
    { slug: "general", name: "자유게시판", desc: "자유롭게 이야기를 나눕니다." },
    { slug: "q-a", name: "질문답변", desc: "궁금한 점을 묻고 답합니다." },
    { slug: "show-and-tell", name: "자료실", desc: "만든 것, 찾은 것을 공유합니다." }
  ],

  // GNB 메뉴. children이 있으면 드롭다운과 LNB(서브 페이지 왼쪽 메뉴)에 쓰인다.
  menu: [
    {
      label: "소개", href: "about.html",
      children: [
        { label: "인사말", href: "about.html#greeting" },
        { label: "연혁", href: "about.html#history" },
        { label: "찾아오시는 길", href: "about.html#contact" }
      ]
    },
    {
      label: "커뮤니티", href: "board.html",
      children: [
        { label: "전체글", href: "board.html" },
        { label: "공지사항", href: "board.html?cat=announcements" },
        { label: "자유게시판", href: "board.html?cat=general" },
        { label: "질문답변", href: "board.html?cat=q-a" },
        { label: "자료실", href: "board.html?cat=show-and-tell" }
      ]
    },
    {
      label: "이용안내", href: "guide.html",
      children: [
        { label: "글쓰기 안내", href: "guide.html#write" },
        { label: "운영 원칙", href: "guide.html#rules" },
        { label: "자주 묻는 질문", href: "guide.html#faq" }
      ]
    }
  ],

  // giscus(https://giscus.app) 설정값. 레포에 giscus 앱을 설치한 뒤 giscus.app에서 확인할 수 있다.
  // 비워 두면 글 보기 화면에서 댓글 대신 "GitHub에서 댓글 달기" 링크를 보여 준다.
  giscus: {
    repoId: "R_kgDOWG3L0Q",
    category: "General",
    categoryId: "DIC_kwDOWG3L0c4DMqE8"
  },

  pageSize: 15
};
