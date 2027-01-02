/*
 * 사이트 전체 설정.
 * 메뉴, 게시판 분류, Supabase 값을 한곳에 모아 두면 페이지를 늘릴 때 HTML을 고칠 필요가 없다.
 * (헤더/푸터/LNB는 layout.js가 이 값을 읽어서 그린다)
 */
window.SITE = {
  name: "DuckDol.Wiki",
  tagline: "덕돌아가 다스리는 기록의 궁궐",
  owner: "SohnQuixote",
  repo: "SohnQuixote.github.io",

  // 게시판 분류. slug는 supabase/schema.sql의 posts.category 제약과 같아야 한다.
  // adminOnly: 관리자 비밀번호로만 글을 쓸 수 있는 분류 (서버의 _check_category와 맞춘다).
  boards: [
    { slug: "notice", name: "공지사항", desc: "어명과 운영 소식을 전합니다.", adminOnly: true },
    { slug: "event", name: "이벤트", desc: "궁궐에서 벌어지는 사건과 행사입니다.", adminOnly: true },
    { slug: "free", name: "자유게시판", desc: "자유롭게 이야기를 나눕니다." },
    { slug: "qna", name: "질문답변", desc: "궁금한 점을 묻고 답합니다." },
    { slug: "pds", name: "자료실", desc: "만든 것, 찾은 것을 공유합니다." }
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
        { label: "공지사항", href: "board.html?cat=notice" },
        { label: "이벤트", href: "board.html?cat=event" },
        { label: "자유게시판", href: "board.html?cat=free" },
        { label: "질문답변", href: "board.html?cat=qna" },
        { label: "자료실", href: "board.html?cat=pds" }
      ]
    },
    {
      label: "놀이마당", href: "games.html",
      children: [
        { label: "게임 목록", href: "games.html" },
        { label: "상소문 받기", href: "game-sangso.html" },
        { label: "덕돌아 서바이버", href: "game-survivor.html" },
        { label: "덕맨", href: "game-duckman.html" },
        { label: "승호인 잡기", href: "game-whack.html" },
        { label: "뚝벤스보른", href: "game-line.html" },
        { label: "덕돌해전", href: "game-haejeon.html" },
        { label: "덕돌질주", href: "game-deokdol-run.html" },
        { label: "명예의 전당", href: "games.html#hall" }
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

  // Supabase 프로젝트 값 (대시보드 → Project Settings → API).
  // anon key는 공개용 키라 여기 적어도 된다. 쓰기 권한은 schema.sql의 함수가 비밀번호로 막는다.
  // 비워 두면 data/posts.json을 읽는 읽기 전용 모드로 동작한다.
  supabase: {
    url: "https://lspgvedrtmvirlogyszw.supabase.co",
    anonKey: "sb_publishable_26XHWtNY3pyC4Vl-bg1FfQ_W2yfYOY_"
  },

  // since: 지금 버전이 시작된 시각 (첫 공개 또는 마지막 새 버전의 배포 시각). 모든 게임에 적는다. 순위는 이 뒤의 점수로만 겨루고, 먼저 등록된 점수는 명예의 전당 "예전 버전" 탭에 딱지와 함께 남는다.
  //   게임 로직이 바뀌었고 손키호테가 새 버전이라고 명시했을 때만 배포(main 병합) 시각으로 고친다. 소리·화면만 바뀌면 그대로 둔다. 점수는 지우지 않는다.
  // hall: false(선택)는 명예의 전당에 올리지 않는 게임 (지금은 없다).
  // 놀이마당 게임. scoreText(선택)는 순위표에 점수 대신 보여 줄 글. slug는 supabase/schema.sql의 scores.game 제약, submit_score의 최대 점수와 맞춘다.
  games: [
    {
      slug: "sangso", name: "상소문 받기", href: "game-sangso.html",
      desc: "하늘에서 쏟아지는 상소문과 조개를 받아라. 돌멩이는 피하고, 60초 안에 최고 점수!",
      thumb: "assets/img/pixel/duckdol-portrait.png",
      since: "2026-12-31T10:18:52Z"                      // 운 요소 줄이기 (이동 속도, 떨어지는 자리, 황금 조개)
    },
    {
      slug: "survivor", name: "덕돌아 서바이버", href: "game-survivor.html",
      desc: "몰려오는 승호인 병사를 5분 동안 버텨라. 2분에 조종사, 4분에 토후가 나타난다. (데모 · 1스테이지)",
      thumb: "assets/img/pixel/survivor-thumb.png",
      since: "2026-12-21T13:36:15Z"                      // 첫 공개. 그 뒤로는 소리·화면만 바뀜
    },
    {
      slug: "duckman", name: "덕맨", href: "game-duckman.html",
      desc: "눈 내린 궁궐 미로에서 방울이 넷을 피해 엽전을 모두 모아라. 황금 방울을 울리면 처지가 뒤집힌다! (데모)",
      thumb: "assets/img/pixel/duckman-thumb.png",
      since: "2026-12-31T08:25:54Z"                      // 조작감 개선 (모퉁이 꺾기)
    },
    {
      slug: "whack", name: "승호인 잡기", href: "game-whack.html",
      desc: "장독대에 숨어든 승호인을 40초 동안 뿅망치로 잡아라. 덕돌아는 때리면 안 된다! 마지막 5초에는 토후가 땅을 뚫고 나온다. (데모)",
      thumb: "assets/img/pixel/whack-thumb.png",
      since: "2026-12-30T10:09:24Z"                      // 첫 공개. 아직 업데이트 없음
    },
    {
      slug: "line", name: "뚝벤스보른", href: "game-line.html",
      desc: "궁궐 앞에 늘어선 40명을 가장 빨리 들여보내라. 고양이는 같은 버튼, 덕돌아는 어명대로 엇박에, 새치기하는 승호인은 직접 눌러 무찌른다! 노래에 맞춰 눌러야만 통과한다. (데모)",
      thumb: "assets/img/pixel/line-thumb.png",
      since: "2026-12-31T09:09:17Z",                     // 장구 장단 → 노래, 박자 판정 완화
      // 점수판에는 점수(높을수록 위)로 저장하고, 보여 줄 때 시간으로 되돌린다. 식은 game-line.js의 toScore와 짝이다.
      scoreText: (n) => (n >= 1000 ? ((10000 - n) / 100).toFixed(2) + "초" : Math.floor(n / 10) + "명")
    },
    {
      slug: "haejeon", name: "덕돌해전", href: "game-haejeon.html",
      desc: "서로의 바다를 보지 못한 채 함께 포를 쏘는 해전 추리 게임. 배마다 하나씩 있는 어명을 아껴 쓰고, 승호인 함대 다섯 척을 모두 수장하라! 혼자 하기, 친구와 비실시간 대전, 관전.",
      thumb: "assets/img/pixel/haejeon-thumb.png",
      since: "2027-01-01T01:47:36Z",                     // 첫 공개 직전. 그 전 점수는 없다
      // 난이도·승패·라운드를 점수 하나에 담고, 보여 줄 때 되돌린다. 식은 haejeon-rules.js의 toScore와 짝이다.
      scoreText: (n) => {
        const won = n >= 1000, k = won ? 1000 : 100, foe = ["수병", "함장", "토후"][Math.floor(n / k) - 1], x = (n % k) / 10;
        return foe + (won ? ` ${60 - x}라운드` : x === 9 ? " 공멸" : ` 패배(${x}척 격침)`);
      }
    },
    {
      // MALMIZAL45가 만든 Unity 게임. slug는 게임 안(board.js)에 박혀 있어 바꾸면 순위 연결이 끊긴다. docs/GAME-DEOKDOL-RUN.md
      slug: "deokdol-run", name: "덕돌질주", href: "game-deokdol-run.html",
      desc: "궁궐에 숨어든 승호인을 밟고 넘으며 달리는 횡스크롤 질주. 세 구간의 목표 점수를 채워 탈출하라! 제작 MALMIZAL45. (베타 · 1스테이지)",
      thumb: "assets/img/pixel/deokdol-run-thumb.png",
      since: "2027-01-02T08:00:00Z",                     // 첫 공개 직전. 그 전 점수는 없다
      // 탈출하면 100000점을 더해 저장한다 (탈출이 언제나 실패보다 위). 보여 줄 때 되돌린다
      scoreText: (n) => (n >= 100000 ? "탈출 " : "") + (n % 100000).toLocaleString() + "점"
    }
  ],

  pageSize: 15,

  // 본문 최대 글자 수 (서식 HTML 포함). supabase/schema.sql의 posts.body 제약과 같아야 한다.
  bodyMax: 200000
};
