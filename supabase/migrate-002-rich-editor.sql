-- 002: 리치 편집기(Quill) 도입. 본문을 HTML로 저장하면서 서식 태그만큼 글이 길어지므로
-- 본문 최대 길이를 50,000자 → 200,000자로 늘린다. (assets/js/config.js의 bodyMax와 같게)
-- 이미 schema.sql을 실행한 프로젝트에서 Supabase SQL Editor로 한 번만 실행하면 된다.
alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check check (char_length(body) <= 200000);
