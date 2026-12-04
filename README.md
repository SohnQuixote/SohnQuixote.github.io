# DuckDol.Wiki (SohnQuixote.github.io)

GitHub Pages로 운영하는 포털형 사이트 뼈대. 게시판은 **GitHub Discussions**를 저장소로 쓴다.

## 구조

```
index.html            메인 (공지 티커, 헤드라인, 게시판별 최신글, 인기글)
board.html            게시판 목록  ?cat=분류&q=검색어&field=title|all|author&page=N
view.html             글 보기      ?no=Discussion번호  (본문 + 이전/다음글 + giscus 댓글)
about.html, guide.html  일반 서브 페이지 (서브비주얼 + LNB + 경로)
404.html
assets/js/config.js   사이트 이름, 메뉴, 게시판 분류, giscus 설정  ← 대부분 여기만 고치면 된다
assets/js/layout.js   공통 헤더/GNB/전체메뉴/모바일 서랍/푸터, 유틸
assets/js/home.js | board.js | view.js   페이지별 로직
assets/css/style.css  디자인 (색은 :root 변수)
data/posts.json       게시글 목록. 저장소에 있는 것은 로컬 미리보기용 샘플이고, 배포 때 실제 글로 덮어쓴다
scripts/fetch-discussions.mjs   Discussions → posts.json (GitHub Actions에서 실행)
.github/workflows/pages.yml     빌드·배포. push / 글·댓글 이벤트 / 6시간마다 실행
```

## 게시판 동작 방식

1. 글쓰기 버튼 → GitHub Discussions 새 글 화면 (GitHub 로그인)
2. 글이 올라오면 `discussion` 이벤트로 워크플로가 돌아 `posts.json`을 새로 만들고 배포 (1~2분)
3. 글 보기 화면의 댓글·반응은 giscus가 같은 Discussion에 붙는다

Discussions 카테고리 slug와 `config.js`의 `boards[].slug`가 같아야 목록에 분류가 맞게 나온다.
기본 카테고리: `announcements`(공지, 운영자만 작성), `general`, `q-a`, `show-and-tell`.

## 처음 한 번 설정

1. Settings → Pages → Source: **GitHub Actions**
2. Settings → General → Features → **Discussions** 켜기
3. https://github.com/apps/giscus 에서 이 레포에 앱 설치
4. https://giscus.app 에서 레포 입력 → 표시되는 `data-repo-id`, `data-category-id`를 `config.js`의 `giscus`에 넣기
   (안 넣어도 동작한다. 댓글 대신 "GitHub에서 댓글 달기" 버튼이 나온다)

## 로컬 미리보기

```bash
python -m http.server 8000   # http://localhost:8000
```
`fetch`로 JSON을 읽기 때문에 파일을 더블클릭(file://)해서 열면 동작하지 않는다.
