-- 009: 뚝벤스보른의 최대 점수를 6000 → 9000으로. 제한 시간이 75초로 늘어 점수 식이 바뀌었다. (005~008의 내용을 포함하므로 건너뛰었어도 이것만 실행하면 된다)
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 한 번 실행한다. 여러 번 실행해도 괜찮다.

-- 1) 게임 이름 목록에 line 추가
alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('sangso', 'survivor', 'duckman', 'whack', 'line'));

-- 2) 게임별 최대 점수: 뚝벤스보른은 9000 (완주 = 10000 - 걸린 시간×100, 곧 10초 완주)
create or replace function public.submit_score(p_game text, p_nickname text, p_score int)
returns int language plpgsql security definer set search_path = public as $$
declare
  nick text := trim(coalesce(p_nickname, ''));
  max_score int := case p_game when 'sangso' then 20000 when 'survivor' then 30000 when 'duckman' then 35000 when 'whack' then 250 when 'line' then 9000 else null end;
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
    group by lower(nickname)
  ) b where b.best > p_score and b.n <> lower(nick);
  return better + 1;
end $$;

grant execute on function public.submit_score(text, text, int) to anon, authenticated;
