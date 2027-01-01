#!/bin/bash
# 덕돌해전 대전 시험용 Postgres를 /tmp/hjpg에 새로 띄우고(포트 5499) 규칙 대조와 방 시험을 돌린다. 운영 DB에는 닿지 않는다.
#   bash tools/haejeon_db_test.sh        (root, Postgres 16이 깔린 Linux)
set -e
R=$(cd "$(dirname "$0")/.." && pwd); D=/tmp/hjpg; B=/usr/lib/postgresql/16/bin
[ -d $D/d ] && su postgres -c "$B/pg_ctl -D $D/d stop -m immediate" >/dev/null 2>&1 || true
rm -rf $D; install -d -o postgres $D
su postgres -c "$B/initdb -D $D/d -A trust >/dev/null && $B/pg_ctl -D $D/d -o '-p 5499 -k $D -c listen_addresses=' -l $D/l -w start >/dev/null"
Q="psql -q -h $D -p 5499 -U postgres -v ON_ERROR_STOP=1"; export PGOPTIONS='-c client_min_messages=warning'
# Supabase처럼 꾸민다: 역할, extensions 스키마, 새 함수·테이블이 anon에게 열리는 기본값
$Q -c "create role anon; create role authenticated; create schema extensions; grant usage on schema extensions to anon; alter default privileges in schema public grant execute on functions to anon; alter default privileges in schema public grant all on tables to anon"
sed '/이미지 업로드 (Storage)/,$d' $R/supabase/schema.sql > $D/s.sql; $Q -f $D/s.sql          # 저장소(Storage)는 Supabase에만 있어 뺀다
for i in 1 2; do $Q -f $R/supabase/migrate-012-haejeon-match.sql; done                         # 두 번 실행해도 되는지까지 본다
node $R/tools/haejeon_db_test.js 60 | $Q
node $R/tools/haejeon_rooms_test.js
su postgres -c "$B/pg_ctl -D $D/d stop -m fast >/dev/null"; rm -rf $D
