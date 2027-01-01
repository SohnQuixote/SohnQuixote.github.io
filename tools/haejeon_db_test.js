/*
 * 덕돌해전: 브라우저 규칙(haejeon-rules.js)과 DB 규칙(migrate-012의 _hj_*)의 답이 같은지 대조하는 SQL을 만든다.
 * 무작위 판을 봇으로 끝까지 두며 라운드마다 문제와 정답을 적고, 일부러 틀린 명령도 섞는다. 데이터는 남기지 않는다.
 *   node tools/haejeon_db_test.js 40 | psql (시험용 DB, 012를 실행한 뒤)        → "틀림 0"이면 통과
 */
const H = require("../assets/js/haejeon-rules.js");
const N = Number(process.argv[2]) || 40;
let seed = Number(process.argv[3]) || 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const q = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`, int = (n) => Math.floor(rnd() * n), copy = (v) => JSON.parse(JSON.stringify(v));
const rows = [];
const add = (kind, a, b, want) => rows.push(`(${rows.length}, '${kind}', ${q(a)}, ${q(b)}, ${q(want)})`);
// 값을 비틀어 경계에 걸리는 명령을 만든다
function twist(o) {
  const x = copy(o);
  switch (int(7)) {
    case 0: x.cells = x.cells.slice(1); break;
    case 1: x.cells[0] = int(130) - 15; break;
    case 2: x.cells[1] = x.cells[0]; break;
    case 3: x.skill = { i: int(7) - 1, at: int(100) }; break;
    case 4: x.skill = { i: 4, at: [int(100), int(100)] }; break;
    case 5: x.skill = { i: 3, at: { axis: "rcx"[int(3)], line: int(12) - 1, back: rnd() < 0.5 } }; break;
    default: x.skill = null; x.cells = [0, 1, 2, 3].map(() => int(100));
  }
  return x;
}
for (let k = 0; k < N; k++) {
  const g = H.newGame(0, H.randomFleet(rnd), H.randomFleet(rnd));
  while (g.over == null) {
    const o = [0, 1].map((w) => { g.level = int(3); return H.botOrder(g, w, rnd); });
    delete g.level;
    for (const w of [0, 1]) { const x = twist(o[w]); add("check", { g, w }, x, H.check(g, w, x)); }
    add("seen", g.sides[0], null, H.seen(g.sides[0]));
    const before = copy(g), out = H.resolve(g, o);
    add("resolve", before, o, { game: g, out });
  }
}
for (let k = 0; k < 300; k++) {                                                          // 배치 검사
  const f = H.randomFleet(rnd); if (k % 3) f[int(5)] = { r: int(11), c: int(11), v: rnd() < 0.5 };
  add("fleet", f, null, H.validFleet(f));
}
console.log(`create temp table t(n int, kind text, a jsonb, b jsonb, want jsonb);
insert into t values ${rows.join(",\n")};
create temp table r as select *, case kind when 'seen' then _hj_seen(a) when 'resolve' then _hj_resolve(a, b) when 'fleet' then to_jsonb(_hj_fleet(a) is not null)
  else to_jsonb(coalesce(_hj_order(a->'g', (a->>'w')::int, b)->>'error', '')) end got from t;
select kind, count(*) as "문제", count(*) filter (where got is distinct from want) as "틀림" from r group by kind order by kind;
select n, kind, left(want::text, 300) want, left(got::text, 300) got from r where got is distinct from want limit 3;`);
