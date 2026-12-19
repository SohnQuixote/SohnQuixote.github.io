# duckdol.wiki 도메인 연결 계획 (이후 기획, 보류)

> 상태: 보류. 위키 개선(docs/ROADMAP.md)을 먼저 하고, 그 뒤에 이 절차대로 연결한다.

GitHub Pages는 커스텀 도메인을 공식 지원한다. 사이트 링크가 모두 상대 경로라서 코드 수정은 필요 없다.
기획안 문서: https://claude.ai/artifact/2uPYHenHvA68dP3987qszC

## 절차
1. 등록업체(Cloudflare Registrar, Porkbun, Namecheap, 가비아 등)에서 duckdol.wiki를 산다. 등록 가능한지 먼저 확인하고, 자동 갱신을 켠다.
2. GitHub 계정 Settings → Pages → Verified domains에 duckdol.wiki를 추가하고, 안내하는 TXT 레코드로 소유를 인증한다 (도메인 탈취 방지).
3. DNS 레코드를 넣는다.
   - duckdol.wiki A: 185.199.108.153 / 185.199.109.153 / 185.199.110.153 / 185.199.111.153
   - (선택) AAAA: 2606:50c0:8000::153 / 2606:50c0:8001::153 / 2606:50c0:8002::153 / 2606:50c0:8003::153
   - www.duckdol.wiki CNAME → sohnquixote.github.io
   - 위 IP는 기억으로 적었다. 설정 전에 GitHub 공식 문서에서 다시 확인한다.
4. 저장소 Settings → Pages → Custom domain에 duckdol.wiki를 넣는다. Actions 배포라서 CNAME 파일은 필요 없다.
5. 인증서가 발급되면 Enforce HTTPS를 켠다.
6. https://duckdol.wiki 접속과 옛 주소의 자동 이동을 확인한다.

## 주의
- 닉네임, 추천·조회 기록은 브라우저에 주소별로 저장되므로 새 주소에서는 초기화된다.
- 이 계정의 다른 저장소 Pages도 duckdol.wiki/저장소이름 아래로 옮겨진다.
- Supabase는 바꿀 것이 없다 (로그인 기능이 없음).
- 도메인이 만료되면 사이트가 끊긴다. 갱신일과 결제 수단을 관리한다.
