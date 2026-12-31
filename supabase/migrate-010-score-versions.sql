-- 명예의 전당을 게임 버전별로 나눈다. 점수 데이터는 바꾸지 않는다.
-- 기준 시각은 assets/js/config.js games의 since이고, store.js가 함수에 넘긴다.
-- 새 인자는 모두 기본값이 있어 예전 화면(인자 3개로 부르는 쪽)도 그대로 동작한다.
-- 주의: 이 파일을 실행한 뒤에는 003~009를 다시 실행하지 않는다 (인자 3개짜리 옛 함수가 또 생겨 호출이 모호해진다).

begin;

drop function if exists public.top_scores(text, int, int);
drop function if exists public.submit_score(text, text, int);

-- 순위: 닉네임마다 가장 높은 점수 하나만, 높은 순. p_days가 있으면 최근 며칠 안의 점수만.
-- p_since 이후(지금 버전), p_until 이전(예전 버전)의 점수만 고를 수 있다.
create function public.top_scores(p_game text, p_days int default null, p_limit int default 10,
  p_since timestamptz default null, p_until timestamptz default null)
returns table (id bigint, nickname text, score int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.nickname, t.score, t.created_at from (
    select distinct on (lower(s.nickname)) s.id, s.nickname, s.score, s.created_at
    from scores s
    where s.game = p_game
      and (p_days is null or s.created_at >= now() - make_interval(days => p_days))
      and (p_since is null or s.created_at >= p_since)
      and (p_until is null or s.created_at < p_until)
    order by lower(s.nickname), s.score desc, s.created_at asc
  ) t
  order by t.score desc, t.created_at asc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

-- 점수 등록. 돌려주는 값은 최근 7일 순위(닉네임별 최고 점수 기준). p_since가 있으면 그 뒤의 점수하고만 겨룬다.
create function public.submit_score(p_game text, p_nickname text, p_score int, p_since timestamptz default null)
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
      and (p_since is null or created_at >= p_since)
    group by lower(nickname)
  ) b where b.best > p_score and b.n <> lower(nick);
  return better + 1;
end $$;

grant execute on function public.top_scores(text, int, int, timestamptz, timestamptz),
  public.submit_score(text, text, int, timestamptz) to anon, authenticated;

commit;
