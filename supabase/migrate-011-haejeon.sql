-- 011: 덕돌해전(싱글플레이) 점수를 명예의 전당에 받는다. 010을 먼저 실행해야 한다. 여러 번 실행해도 괜찮다.
-- 테이블의 점수는 바꾸지 않고, 게임 이름 하나와 그 최대 점수만 더한다.

begin;

alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('sangso', 'survivor', 'duckman', 'whack', 'line', 'haejeon'));

-- 최대 3590 = 토후를 1라운드에 이긴 점수. 식은 assets/js/haejeon-rules.js의 toScore
create or replace function public.submit_score(p_game text, p_nickname text, p_score int, p_since timestamptz default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  nick text := trim(coalesce(p_nickname, ''));
  max_score int := case p_game when 'sangso' then 20000 when 'survivor' then 30000 when 'duckman' then 35000 when 'whack' then 250 when 'line' then 9000 when 'haejeon' then 3590 else null end;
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

commit;
