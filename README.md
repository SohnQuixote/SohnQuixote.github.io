# DuckDol.Wiki (SohnQuixote.github.io)

GitHub Pages로 운영하는 포털형 사이트. 수달 임금이 다스리는 궁궐 테마(네이비 · 홍색 · 금색, 명조체).
게시판은 **Supabase**를 저장소로 쓰고, **가입·로그인 없이 닉네임 + 비밀번호**로 글과 댓글을 쓰고 고치고 지운다.

## 구조

```
index.html            메인 (어진 히어로, 공지 티커, 이벤트 배너, 헤드라인, 게시판별 최신글, 인기글)
board.html            게시판 목록  ?cat=분류&q=검색어&field=title|all|author&page=N
view.html             글 보기      ?no=글번호  (본문, 추천, 수정·삭제, 이전/다음글, 댓글)
write.html            글쓰기·수정  ?cat=분류  /  ?edit=글번호
about.html, guide.html  일반 서브 페이지 (서브비주얼 + LNB + 경로)
404.html
assets/js/config.js   사이트 이름, 메뉴, 게시판 분류, Supabase 값  ← 대부분 여기만 고치면 된다
assets/js/store.js    데이터 계층 (Supabase 읽기/RPC 쓰기/이미지 업로드, 마크다운 렌더)
assets/js/layout.js   공통 헤더/GNB/전체메뉴/모바일 서랍/푸터, 각진 SVG 아이콘, 비밀번호 창, 유틸
assets/js/home.js | board.js | view.js | write.js   페이지별 로직
assets/css/style.css  디자인 (색은 :root 변수)
assets/img/           수달 임금 초상(king.jpg, king-face.jpg), 이벤트 포스터
data/posts.json       Supabase를 연결하기 전 읽기 전용 모드에서 보여 줄 글
supabase/schema.sql   테이블·뷰·RPC 함수·이미지 버킷·첫 글. Supabase SQL Editor에서 한 번 실행
.github/workflows/pages.yml   push하면 정적 파일만 배포
```

## 게시판 동작 방식

- 읽기: 브라우저가 anon 키로 `posts_public`, `comments_public` 뷰를 읽는다 (비밀번호 해시는 뷰에 없다).
- 쓰기: `create_post`, `update_post`, `delete_post`, `create_comment`, `delete_comment` 등 RPC 함수만 부른다.
  테이블은 RLS로 직접 쓰기가 막혀 있고, 함수가 비밀번호(bcrypt)를 확인한다.
- 글 비밀번호 또는 **관리자 비밀번호**면 수정·삭제할 수 있다. 공지사항·이벤트는 관리자 비밀번호로만 쓴다.
- 본문은 마크다운이고, 화면에 넣기 전에 DOMPurify로 정화한다.
- 이미지는 Storage `images` 버킷(공개, 5MB, PNG/JPG/GIF/WEBP)에 올라간다.
- Supabase 값이 비어 있으면 `data/posts.json`을 읽는 읽기 전용 모드로 동작한다.

## 처음 한 번 설정

1. https://supabase.com 에서 새 프로젝트를 만든다 (무료 플랜).
2. 대시보드 → **SQL Editor** → `supabase/schema.sql` 전체를 붙여 넣고 Run.
3. 같은 곳에서 관리자 비밀번호를 정한다:
   ```sql
   select public.set_admin_password('여기에-관리자-비밀번호');
   ```
4. **Project Settings → API**의 `Project URL`과 `anon public` 키(새 대시보드에서는 `publishable` 키)를 `assets/js/config.js`의 `supabase.url`, `supabase.anonKey`에 넣고 push.
5. GitHub 레포 Settings → Pages → Source: **GitHub Actions** (이미 돼 있으면 생략).

참고: 무료 플랜 프로젝트는 일주일 동안 요청이 없으면 일시 정지된다. 대시보드에서 Restore를 누르면 돌아온다.

## 로컬 미리보기

```bash
python3 -m http.server 8000   # http://localhost:8000
```
`fetch`로 JSON을 읽기 때문에 파일을 더블클릭(file://)해서 열면 동작하지 않는다.
