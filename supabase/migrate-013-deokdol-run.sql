-- 013: 덕돌질주 점수를 명예의 전당에 받고, 닉네임 최고 점수를 찾는 함수를 더한다.
-- 012를 먼저 실행해야 한다. 여러 번 실행해도 괜찮다. 저장된 점수는 바꾸지 않는다.

begin;

alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('sangso', 'survivor', 'duckman', 'whack', 'line', 'haejeon', 'deokdol-run'));

-- 덕돌질주 최대 199999 = 탈출 100000 + 점수 99999. 나머지 게임의 최대 점수는 그대로다
create or replace function public.submit_score(p_game text, p_nickname text, p_score int, p_since timestamptz default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  nick text := trim(coalesce(p_nickname, ''));
  max_score int := case p_game when 'sangso' then 20000 when 'survivor' then 30000 when 'duckman' then 35000 when 'whack' then 250 when 'line' then 9000 when 'haejeon' then 3590 when 'deokdol-run' then 199999 else null end;
  better int;
begin
  if max_score is null then raise exception '없는 게임입니다.'; end if;
  if char_length(nick) not between 1 and 20 then raise exception '닉네임은 1~20자로 적어 주세요.'; end if;
  if p_score is null or p_score < 0 or p_score > max_score then raise exception '점수를 확인할 수 없습니다.'; end if;
  if exists (select 1 from scores where game = p_game and lower(nickname) = lower(nick)
             and created_at > now() - interval '10 seconds') then
    raise exception '조금 뒤에 다시 등록해 주세요.';
  end if;

  insert into scores (game, nickname, score) values (p_game, nick, p_score);

  select count(*) into better from (
    select lower(nickname) n, max(score) best from scores
    where game = p_game and created_at >= now() - interval '7 days'
      and (p_since is null or created_at >= p_since)
    group by lower(nickname)
  ) b where b.best > p_score and b.n <> lower(nick);
  return better + 1;
end $$;

-- 닉네임 하나의 최고 점수. 기록이 없으면 null (0점도 기록이다). 순위 10위 밖의 기록을 찾을 때 쓴다.
create or replace function public.nickname_best(p_game text, p_nickname text, p_since timestamptz default null)
returns int language sql stable security definer set search_path = public as $$
  select max(s.score) from scores s
  where s.game = p_game and lower(s.nickname) = lower(trim(p_nickname))
    and (p_since is null or s.created_at >= p_since);
$$;
grant execute on function public.nickname_best(text, text, timestamptz) to anon, authenticated;

commit;
