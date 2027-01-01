/*
 * 놀이마당 「덕돌해전」 노래. 소리 파일 없이 악보(아래 글자)를 브라우저가 연주한다. 다른 곡을 따오지 않고 새로 지었다.
 *
 *   sail   「출항가」  처음 화면과 함대 배치. 느긋한 다섯 음 가락
 *   battle 「견적필살가」  교전. 행진 북에 단조 가락. 한쪽 함대가 두 척 이하가 되면(danger) 빨라지고 악기가 는다
 *
 * 악보: "음이름 길이"를 띄어 적는다. 길이 1 = 8분음표, 한 마디 = 8, r = 쉼. 마디는 | 로 나눈다 (길이가 맞는지 시험에서 센다).
 * 명령을 오래 고민하는 게임이라 같은 가락이 귀에 물리지 않게, 한 바퀴마다 가락 → 낮은 가락 → 북과 베이스만 차례로 바꾼다.
 * 곡을 바꾸거나 끌 때 바로 멈추도록 0.25초 앞까지만 예약한다.
 */
(function (root) {
  const SONG = {
    sail: {
      bpm: 92,
      lead: `G4 3 A4 1 C5 4 | D5 2 E5 2 D5 4 | E5 3 G5 1 E5 2 D5 2 | C5 6 r 2
           | A4 3 C5 1 D5 4 | E5 2 D5 2 C5 2 A4 2 | G4 2 A4 2 C5 2 D5 2 | C5 6 r 2`,
      bass: ["C", "G", "C", "A", "D", "A", "G", "C"]
    },
    battle: {
      bpm: 126, fast: 142,
      lead: `A4 3 A4 1 C5 2 D5 2 | E5 4 D5 2 C5 2 | D5 3 C5 1 A4 2 C5 2 | G4 6 r 2
           | A4 3 A4 1 C5 2 D5 2 | E5 3 G5 1 E5 4 | D5 2 E5 1 D5 1 C5 2 G4 2 | A4 6 r 2
           | A5 4 G5 2 E5 2 | G5 3 E5 1 D5 4 | E5 3 D5 1 C5 2 A4 2 | C5 2 D5 2 E5 4
           | A5 4 G5 2 E5 2 | G5 2 A5 2 G5 2 E5 2 | D5 2 C5 1 D5 1 E5 2 G4 2 | A4 6 r 2`,
      bass: ["A", "A", "D", "G", "A", "C", "G", "A", "A", "G", "A", "C", "A", "C", "G", "A"]
    }
  };
  const STEP = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  const hz = (n) => 440 * Math.pow(2, (STEP[n[0]] + (Number(n[1]) - 4) * 12) / 12);

  // 악보 → 8분음표 자리마다 [높이, 길이] 또는 비움
  function parse(text) {
    const out = [];
    for (const bar of text.split("|")) {
      const w = bar.trim().split(/\s+/); let sum = 0;
      for (let i = 0; i < w.length; i += 2) { const n = Number(w[i + 1]); out.push(w[i] === "r" ? null : [hz(w[i]), n]); for (let k = 1; k < n; k++) out.push(null); sum += n; }
      if (sum !== 8) throw new Error("마디 길이가 8이 아니다: " + bar);
    }
    return out;
  }
  for (const s of Object.values(SONG)) { s.notes = parse(s.lead); if (s.notes.length !== s.bass.length * 8) throw new Error("베이스와 가락의 길이가 다르다"); }

  const kick = (v) => ({ f: 120, to: 42, d: 0.16, w: "sine", v });
  const snare = (v, at) => ({ f: 3200, to: 1400, d: 0.07, w: "noise", v, at: at || 0 });

  // n번째 8분음표에서 낼 음들. len = 8분음표 길이(초), danger = 위급
  function notesAt(name, n, len, danger) {
    const S = SONG[name], i = n % S.notes.length, at = i % 8, root = hz(S.bass[Math.floor(i / 8)] + "2"), out = [];
    const turn = danger ? 0 : Math.floor(n / S.notes.length) % 3, note = S.notes[i];
    if (note && turn < 2) {
      const f = turn ? note[0] / 2 : note[0], d = Math.min(note[1], 5) * len * 0.92;
      out.push({ f, d, w: turn ? "triangle" : name === "sail" ? "triangle" : "square", v: turn ? 0.09 : name === "sail" ? 0.1 : 0.032 });
      if (name === "battle" && !turn) out.push({ f: f / 2, d, w: "triangle", v: 0.06 });
      if (danger) out.push({ f: f * 1.5, d: d * 0.6, w: "triangle", v: 0.025 });
    }
    if (name === "sail") {
      if (at === 0 || at === 4) out.push({ f: at ? root * 1.5 : root, d: len * 3, w: "triangle", v: 0.11 });
      if (at === 0) out.push(kick(0.13));
      if (at === 4 || at === 7) out.push(snare(0.018));
      return out;
    }
    if (at % 2 === 0 || danger) out.push({ f: at === 4 || at === 6 ? root * 1.5 : root, d: len * 0.8, w: "triangle", v: 0.13 });
    if (at === 0 || at === 4) out.push(kick(0.2));
    if (at === 3 && danger) out.push(kick(0.13));
    if (at === 2 || at === 6) out.push(snare(0.045));
    if (at === 7) out.push(snare(0.025), snare(0.03, len / 2));                            // 행진 북의 잔가락
    return out;
  }

  /* ---------- 연주 ---------- */

  function player(sound) {
    let song = null, danger = false, n = 0, next = 0, on = true, soft = 1;
    function tick() {
      if (!song || !on || document.hidden || !sound.on) { next = 0; return; }
      const now = sound.now;
      if (next < now) next = now + 0.06;                                                 // 처음이거나 오래 끊겼으면 지금부터 잇는다
      while (next < now + 0.25) {
        const S = SONG[song], len = 30 / (danger && S.fast ? S.fast : S.bpm);
        sound.play(notesAt(song, n, len, danger).map((v) => ({ ...v, v: v.v * soft })), next);
        next += len; n++;
      }
    }
    setInterval(tick, 60);
    return {
      // name이 null이면 멈춘다. 같은 곡이면 이어서 연주하고 위급만 바꾼다
      play(name, isDanger) { if (name !== song) { song = name; n = 0; next = 0; } danger = !!isDanger; },
      soften(v) { soft = v; },                                                             // 포격 장면에서는 효과음이 들리게 줄인다
      get on() { return on; }, set on(v) { on = v; },
      get s() { return { song, danger, n, soft, on }; }
    };
  }

  const api = { SONG, notesAt, player };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HAEJEON_MUSIC = api;
})(typeof window !== "undefined" ? window : globalThis);
