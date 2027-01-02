# DuckDol.Wiki (SohnQuixote.github.io)

GitHub Pages로 운영하는 포털형 사이트. 덕돌아가 다스리는 궁궐 테마(네이비 · 홍색 · 금색, 명조체).
게시판은 **Supabase**를 저장소로 쓰고, **가입·로그인 없이 닉네임 + 비밀번호**로 글과 댓글을 쓰고 고치고 지운다.

## 구조

```
index.html            메인 (어진 히어로, 공지 티커, 이벤트 배너, 헤드라인, 게시판별 최신글, 인기글)
board.html            게시판 목록  ?cat=분류&q=검색어&field=title|all|author&page=N
view.html             글 보기      ?no=글번호  (본문, 추천, 수정·삭제, 이전/다음글, 댓글)
write.html            글쓰기·수정  ?cat=분류  /  ?edit=글번호
about.html, guide.html  일반 서브 페이지 (서브비주얼 + LNB + 경로)
games.html            놀이마당: 게임 목록(접기·펼치기) + 명예의 전당(최근 7일/역대)
game-sangso.html      미니게임 「상소문 받기」 (assets/js/game-sangso.js, 캔버스 240×320)
game-survivor.html    미니게임 「덕돌아 서바이버」 데모 (서바이버류 5분, 가로 384×216)
                      game-survivor.js 규칙 · survivor-data.js 숫자 표 · survivor-art.js 도트 · game-core.js 게임 공통 도구(도트·효과음·등록 폼·휴대폰 조작·전체 화면, 두 게임 공용)
game-duckman.html     미니게임 「덕맨」 데모 (팩맨 오마주, 세로 304×352)
                      game-duckman.js 규칙·숫자 표 · duckman-map.js 길 정보(자동 생성)
game-whack.html       미니게임 「승호인 잡기」 데모 (두더지 잡기 40초, 마지막 5초 토후 연타, 세로 240×320) · game-whack.js 규칙·숫자 표
game-line.html        미니게임 「뚝벤스보른」 데모 (줄 선 40명 빨리 들여보내기, 박자에 맞춰야 통과, 완주 시간 경쟁, 세로 360×480) · game-line.js 규칙·숫자 표
game-haejeon.html     미니게임 「덕돌해전」 데모 (배틀쉽 기반 해전, 봇전, 세로 9:16) · haejeon-rules.js 규칙·봇(화면과 무관) · game-haejeon.js 화면·효과음 · haejeon-music.js 노래 악보 · haejeon-match.js 비실시간 2인 대전
game-deokdol-run.html  미니게임 「덕돌질주」 (MALMIZAL45 제작 Unity 횡스크롤, 가로 16:9) · game-deokdol-run.js가 assets/games/의 빌드를 iframe으로 담는다
404.html
rules/                보드게임 룰 사이트 시범판 (idea-factory의 projects/boardgame-rules/scripts/build_preview.js가 만든 파일, 검색 제외. 여기서 직접 고치지 않는다)
assets/js/config.js   사이트 이름, 메뉴, 게시판 분류, Supabase 값  ← 대부분 여기만 고치면 된다
assets/js/store.js    데이터 계층 (Supabase 읽기/RPC 쓰기/이미지 업로드, 본문 렌더: 편집기 HTML·예전 마크다운)
assets/js/editor.js   글쓰기 편집기 (Quill 2 리치 텍스트 + 마크다운 입력 단축키·붙여넣기)
assets/js/wiki.js     글 보기를 위키 문서처럼: 목차, 문단 번호(1. 1.1.), 문단 접기, #s-1.2 바로가기
assets/js/layout.js   공통 헤더/GNB/전체메뉴/모바일 서랍(대메뉴 접기·펼치기)/푸터, 각진 SVG 아이콘, 비밀번호 창, 유틸
assets/js/home.js | board.js | view.js | write.js | games.js   페이지별 로직
assets/css/style.css  디자인 (색은 :root 변수)
assets/img/           덕돌아 초상(king.jpg, king-face.jpg), 이벤트 포스터
assets/img/pixel/     덕돌아 도트 (portrait 32×40, sprite 24×30×4프레임)
assets/games/         외부 제작 게임의 원본 빌드 (덕돌질주. 저작권은 제작자에게 있으니 고치지 않는다)
tools/pixel/duckdol.py  도트 원본(글자 지도) → PNG 생성 스크립트 (배포되지 않음)
tools/pixel/duckman.py  덕맨 도트 원본: 캐릭터·아이템·맵 → PNG, 길 정보 → duckman-map.js, 미로 검사 포함
tools/pixel/whack.py    승호인 잡기 도트 원본: 캐릭터·아이템·장독·배경 → PNG, 시안 GIF
tools/pixel/line.py     뚝벤스보른 도트 원본: 승호인 전신·고양이 셋·덕돌아 → PNG, 시안 GIF (linekit.py는 그리기 도구, src/는 첨부 일러. numpy 필요)
tools/whack_sim.py      승호인 잡기 난이도 모의실험 (숫자 표를 고친 뒤 실행해 점수 분포 확인)
tools/sangso_sim.js     상소문 받기 모의실험 (운의 크기: 받을 수 없는 물건 비율, 점수·연속·황금 조개 분포)
tools/line_sim.py       뚝벤스보른 난이도 모의실험 (완주 시간, 마구 누르기 확인)
tools/pixel/haejeon.py  덕돌해전 도트 원본: 두 진영의 배·표시·포스터 컷인 → PNG, 화면 시안 (src/haejeon-poster.jpg. numpy 필요)
tools/haejeon_test.js   덕돌해전 규칙 시험 + 봇 대전 (규칙을 고치면 node로 실행)
tools/haejeon_db_test.sh 덕돌해전 대전 시험 (시험용 DB를 띄워 규칙 대조 + 방 시험)
tools/haejeon_sim.py    덕돌해전 모의실험 (발사 규칙: 라운드 수·무승부·역전, orders: 어명 균형. numpy 필요)
data/posts.json       Supabase를 연결하기 전 읽기 전용 모드에서 보여 줄 글
supabase/schema.sql   테이블·뷰·RPC 함수·이미지 버킷·첫 글. Supabase SQL Editor에서 한 번 실행
supabase/migrate-002-rich-editor.sql  본문 길이 제한 50,000 → 200,000자 (이미 schema.sql을 돌린 DB에 한 번 실행)
supabase/migrate-003-scores.sql      놀이마당 점수판 (scores 테이블, top_scores·submit_score·delete_score 함수)
supabase/migrate-004-survivor.sql    점수판에 덕돌아 서바이버(survivor, 최대 30000점) 추가 (003 다음에 실행)
supabase/migrate-005-duckman.sql     점수판에 덕맨(duckman, 최대 20000점) 추가 (004 내용 포함)
supabase/migrate-006-duckman-max.sql 덕맨 최대 점수 35000점으로 (005 다음에 실행)
supabase/migrate-007-whack.sql       점수판에 승호인 잡기(whack, 최대 250점) 추가 (005·006 내용 포함)
supabase/migrate-008-line.sql        점수판에 뚝벤스보른(line, 최대 6000점 = 10초 완주) 추가 (005~007 내용 포함)
supabase/migrate-009-line-max.sql    뚝벤스보른 최대 점수 9000점으로 (005~008 내용 포함)
supabase/migrate-010-score-versions.sql  명예의 전당 버전별 순위 (009 다음에 실행. 실행한 뒤 003~009를 다시 돌리지 않는다)
supabase/migrate-011-haejeon.sql  덕돌해전 점수를 명예의 전당에 받기 (010 다음에 실행)
supabase/migrate-012-haejeon-match.sql  덕돌해전 비실시간 2인 대전 (011 다음에 실행)
supabase/migrate-013-deokdol-run.sql  덕돌질주 점수와 닉네임 최고 점수 조회 (012 다음에 실행)
docs/ROADMAP.md       위키 레퍼런스 개선 목록 (단계·난이도·결정할 것)
docs/DOMAIN.md        duckdol.wiki 커스텀 도메인 연결 절차 (이후 기획, 보류)
docs/MINIGAME.md      놀이마당: 게임 아이디어, 상소문 받기 규칙, 점수판 운영 방법
docs/GAME-TEMU-TANK.md  2번 게임 「테무산 탱크 격파」 기획 (개발 전)
docs/GAME-DUCKMAN.md    「덕맨」 기획·결정·숫자·난이도 기록 (데모 개발함)
docs/GAME-WHACK.md      「승호인 잡기」 기획·결정·숫자·모의실험 기록 (데모 개발함)
docs/GAME-LINE.md       「뚝벤스보른」 기획·결정·숫자·모의실험 기록 (데모 개발함)
docs/haejeon-plan.html  덕돌해전 기획 아티팩트 원본 (어명 시연판 포함, 배포되지 않음)
docs/GAME-HAEJEON.md    「덕돌해전」 기획·결정·숫자·모의실험 기록: 배틀쉽 기반 해전, 봇전 + 비실시간 2인 대전 (봇전, 대전, 관전)
docs/GAME-DEOKDOL-RUN.md 「덕돌질주」 이식 기록: 저작권, 점수 연결, 터치 오류 우회, 새 빌드로 바꾸는 방법
docs/GAME-SURVIVOR.md   「덕돌아 서바이버」 기획·결정·밸런스 기록 (데모 스테이지 1 개발함)
.github/workflows/pages.yml   push하면 정적 파일만 배포
```

## 게시판 동작 방식

- 읽기: 브라우저가 anon 키로 `posts_public`, `comments_public` 뷰를 읽는다 (비밀번호 해시는 뷰에 없다).
- 쓰기: `create_post`, `update_post`, `delete_post`, `create_comment`, `delete_comment` 등 RPC 함수만 부른다.
  테이블은 RLS로 직접 쓰기가 막혀 있고, 함수가 비밀번호(bcrypt)를 확인한다.
- 글 비밀번호 또는 **관리자 비밀번호**면 수정·삭제할 수 있다. 공지사항·이벤트는 관리자 비밀번호로만 쓴다.
- 본문은 편집기(Quill)가 만든 **HTML**로 저장한다. 예전 글은 마크다운이며, 첫 글자가 블록 태그(`<p>`, `<h2>` 등)인지로 둘을 가른다.
  어느 쪽이든 화면에 넣기 전에 DOMPurify로 정화한다. 예전 마크다운 글을 수정하면 HTML로 바뀌어 저장된다.
- 편집기: 문단 제목·글꼴(구글 웹폰트 8종, `ql-font-*` 클래스)·크기(px, style)·색·정렬·목록·인용·코드·링크·이미지·표·구분선.
  마크다운 단축키(`## `, `- `, `> `, `---`+Enter, `**굵게**`, `*기울임*`, `~~취소~~`, `` `코드` ``)와 마크다운 붙여넣기를 받는다.
- 글 보기는 위키처럼 문단 제목으로 목차·번호를 만들고 문단을 접을 수 있다 (`wiki.js`, 저장된 본문은 건드리지 않음).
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
