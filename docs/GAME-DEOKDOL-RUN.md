# 덕돌질주 (이식한 게임)

MALMIZAL45가 만든 Unity 게임을 놀이마당에 실었다. 원본은 https://github.com/jyeons210/Deokdol-Run (2027-01-02, 0.1a 빌드, 커밋 `edab6f6`).

- **저작권은 제작자에게 있다.** 고치거나 다시 배포하려면 사전 서면 허락이 필요하다 (`assets/games/deokdolrun_0.1a/LICENSE.md`).
  사이트에 싣는 허락은 손키호테가 담당자에게 받았다 (2027-01-02). 그래서 `assets/games/` 안의 파일은 받은 그대로 두고 고치지 않는다.
- 우리가 만든 것은 게임을 담는 페이지와 점수판 연결뿐이다.

## 구조

| 파일 | 하는 일 |
|------|---------|
| `assets/games/deokdolrun_0.1a/` | 원본 빌드 (약 32MB). `LICENSE.md`만 원본 저장소 위 폴더에서 옮겨 왔다 |
| `game-deokdol-run.html`, `assets/js/game-deokdol-run.js` | 게임을 iframe으로 담는 페이지. 단추를 눌러야 내려받기 시작한다 |
| `assets/js/store.js` `nicknameBest` | 게임 안 "조회" 단추가 부르는 함수 |
| `supabase/migrate-013-deokdol-run.sql` | 점수판에 `deokdol-run` 추가(최대 199999점), `nickname_best` 함수 |

게임 안의 `board.js`가 부모 창의 `SITE`·`GAME_CORE`·`STORE`를 읽어 순위를 보여 주고 등록한다.
같은 주소에 있어야 하므로 게임 파일을 다른 서버(CDN 등)로 옮기면 순위가 끊긴다.

## 조작 (0.1a를 직접 돌려 확인)

| | 점프 | 슬라이드 |
|---|---|---|
| 키보드 | Space, ↑ | ↓ |
| 터치 | 화면 왼쪽 절반 | 화면 오른쪽 절반 |

승호인은 위에서 밟으면 토벌. 60초짜리 구간 셋이고 구간마다 목표 점수가 있다 (1구간 3500점). 체력은 3.

## 점수

- 실패: 점수 그대로. 탈출: 점수 + 100000. 보여 줄 때 `config.js`의 `scoreText`가 되돌린다.
- slug `deokdol-run`은 게임 안에 박혀 있어 바꾸면 안 된다.
- 새 스테이지가 열리면 (1) `config.js`의 이 게임에 `recordRoutes`를 적고 (2) `store.js`의 `sinceOf`가 그 slug도 찾게 하고
  (3) 새 마이그레이션으로 slug와 최대 점수를 더한다. 자세한 약속은 원본 저장소의 `HANDOFF.md`.

## 0.1a의 터치 오류와 우리 쪽 우회

JSPI가 있는 브라우저(최신 크롬 등)에서 화면을 터치하면 Unity가 `SuspendError: trying to suspend without WebAssembly.promising`을 내고
알림창을 띄운다. 원본 빌드만 열어도 같다. 키보드·마우스는 괜찮고, JSPI가 없는 브라우저도 괜찮다.
`game-deokdol-run.js`의 `avoidTouchError`가 터치 기기의 iframe 안에서만 JSPI를 없는 것으로 만들어, Unity가 준비해 둔 다른 길로 가게 한다.
제작자가 고친 빌드를 주면 이 함수를 지운다.

운영 DB에는 `migrate-013-deokdol-run.sql`을 2027-01-02에 적용했다.

## 새 빌드를 받으면

- [ ] 새 폴더를 `assets/games/`에 통째로 넣고(`LICENSE.md` 포함) `game-deokdol-run.js`의 `BUILD`를 고친 뒤 옛 폴더를 지운다
- [ ] 터치 오류가 남았는지 본다. 없으면 `avoidTouchError`를 지운다
- [ ] 최대 점수(199999)와 조작 안내가 그대로 맞는지 본다
- [ ] 새 버전으로 칠지(`since`)는 손키호테가 정한다 (`docs/MINIGAME.md`)

저장소에는 옛 빌드가 기록으로 계속 남아 빌드마다 약 32MB씩 커진다.

## 확인한 것 (2027-01-02, 시험용 DB)

목록 → 시작 → 플레이 → 결과 → 닉네임 등록 → 순위·최고 기록 갱신, 0점·최대 점수·초과·10초 재등록·대소문자 조회,
휴대폰 크기 세로·가로 전체 화면과 터치. 크롬에서만 봤고 실제 아이폰·안드로이드 기기에서는 아직 해 보지 않았다. 탈출(완주)은 직접 깨지 않고 점수를 넣어 표시만 확인했다.
