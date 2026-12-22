/*
 * 덕돌아 서바이버 그림. 작은 것은 글자 지도, 큰 보스는 픽셀 붓(GAME_CORE.px)으로 그린다.
 * 적은 첨부 일러 「승호인반덕돌 공동투쟁기간 기념우표」의 승호인(돌고래) 병사들을 도트로 옮긴 것이다.
 * 모든 그림은 오른쪽을 보는 방향으로 그리고, 왼쪽은 GAME_CORE.flip으로 만든다.
 *
 * window.SURVIVOR_ART
 */
(function () {
  const C = window.GAME_CORE;

  const COL = {
    K: "#1b1420",            // 외곽선
    O: "#7a6a3a", o: "#5a4e2a", c: "#f0e6b8",   // 철모(올리브), 초승달
    D: "#7f93b5", d: "#5a6b8c", w: "#c9d3e6",   // 돌고래 몸·배
    m: "#e07a88", M: "#8a2c3a",                 // 벌린 입
    R: "#b8282e", W: "#efe9dc",                 // 체크 두건(빨강·흰색)
    U: "#c9b48a", u: "#9a8662",                 // 군복(모래색)
    B: "#6b4a2a", G: "#8a5a2a", g: "#4a4a52",   // 가죽, 소총 나무·쇠
    Y: "#eab842", y: "#b07f22", P: "#f2a6a0", p: "#d97a78",
    C: "#f4efe2", r: "#c4262c", S: "#9aa0ab", s: "#6c7280", L: "#7ec850", l: "#3f8a2e",
    T: "#a8865a", t: "#7a5e3a", X: "#ffffff"
  };

  // 승호인 보병 (16×16): 철모에 초승달, 체크 두건, 모래색 군복, 소총. 두 프레임(걸음).
  const SOLDIER_TOP = `
    ....KKKKKK......
    ...KOOOOOOK.....
    ..KOOOcOOOOK....
    ..KoOOOOOOoK....
    .KKKKKKKKKKKK...
    ..KDDDDDDKDDK...
    ..KDDDDDDDDDDKK.
    ..KDDDDDDmmmmmmK
    ..KwwwwwMMMMMMK.
    ..KRWRWRWmmmmK..
    .KRWRWRWRKKKK...
    .KUUUUUUUGgK....
    .KUuUUUUGgK.....
    .KUUUUUGgUK.....`;
  const LEGS = [`
    ..KBK.KBK.......
    ..KKK.KKK.......`, `
    ...KBKKBK.......
    ...KKKKKK.......`];
  const soldierMap = (i) => SOLDIER_TOP + LEGS[i];

  // 돌격 척후병: 철모 대신 흰 두건(일러 가운데 인물). 저격병: 짙은 군복.
  const SWAP = {
    soldier: null,
    scout: { O: "#efe9dc", o: "#cfc6b4", c: "#efe9dc", R: "#3a3a3a", W: "#efe9dc" },
    sniper: { U: "#6f7a4a", u: "#4f5a34", O: "#4f5a34", o: "#3a4226" }
  };

  function soldierFrames(kind) {
    return [0, 1].map((i) => C.sprite(soldierMap(i), COL, SWAP[kind]));
  }

  // 보급병 (20×20): 보병 등에 담요 짐과 물통 (일러 왼쪽 아래 짐 꾸러미).
  function porterFrames() {
    return soldierFrames("soldier").map((s) => C.canvas(20, 20, (g, p) => {
      p.rect(0, 5, 9, 11, COL.K);
      p.rect(1, 6, 7, 9, COL.T);
      for (let y = 7; y < 15; y += 3) p.rect(1, y, 7, 1, COL.t);
      g.drawImage(s, 4, 4);
      p.disc(15, 15, 2, 2, COL.S);
      p.rect(15, 12, 1, 2, COL.s);
    }));
  }

  // 중간 보스: 승호인 조종사 (48×32). 은색 비행기 조종석에 고글 쓴 돌고래 (일러 왼쪽 위).
  function planeFrames() {
    return [0, 1].map((f) => C.canvas(48, 32, (g, p) => {
      p.disc(24, 20, 20, 6, COL.K);
      p.disc(24, 20, 19, 5, "#b9c3cf");
      p.rect(8, 19, 34, 2, "#8e99a8");
      for (let x = 10; x < 40; x += 4) p.rect(x, 17, 1, 1, "#6c7280"); // 리벳
      p.rect(14, 23, 22, 3, COL.K); p.rect(15, 23, 20, 2, "#8e99a8");  // 날개
      p.rect(2, 13, 4, 8, COL.K); p.rect(3, 14, 2, 6, "#b9c3cf");      // 꼬리
      p.disc(27, 12, 7, 5, COL.K);                                     // 조종석 유리
      p.disc(27, 12, 6, 4, "#7fb1d8");
      p.disc(28, 11, 4, 3, COL.D);                                     // 조종사 머리
      p.rect(30, 12, 5, 2, COL.D); p.rect(31, 13, 4, 1, COL.m);
      p.rect(25, 9, 6, 2, "#6b4a2a");                                  // 가죽 모자
      p.disc(29, 10, 1, 1, "#e0e0e0"); p.disc(26, 10, 1, 1, "#e0e0e0"); // 고글
      p.rect(24, 14, 6, 2, COL.W); p.rect(25, 14, 1, 1, COL.K); p.rect(27, 15, 1, 1, COL.K); // 두건
      p.rect(44, 17, 2, 6, COL.K);                                     // 프로펠러 축
      if (f === 0) p.rect(46, 11, 1, 18, "#d0d6de"); else p.rect(45, 19, 3, 2, "#d0d6de");
    }));
  }

  // 최종 보스: 승호인 토후 (48×48). 흰 두건에 검은 띠, 적갈색 긴 옷과 금색 띠, 치켜든 주먹 (일러 가운데).
  function emirFrames() {
    return [0, 1].map((f) => C.canvas(48, 48, (g, p) => {
      // 몸(긴 옷)
      p.rect(9, 24, 26, 22, COL.K);
      p.rect(10, 25, 24, 20, "#6e2a24");
      p.line(12, 26, 30, 44, COL.Y); p.line(13, 26, 31, 44, COL.y);   // 금색 띠
      p.rect(10, 44, 24, 2, "#4a1a16");
      // 치켜든 팔과 주먹 (f에 따라 높낮이)
      const up = f === 0 ? 0 : 3;
      p.rect(31, 6 + up, 6, 20 - up, COL.K); p.rect(32, 7 + up, 4, 18 - up, "#6e2a24");
      p.rect(32, 20, 4, 2, COL.Y);
      p.disc(34, 5 + up, 4, 4, COL.K); p.disc(34, 5 + up, 3, 3, COL.D);
      // 머리
      p.disc(18, 18, 9, 8, COL.K);
      p.disc(18, 18, 8, 7, COL.D);
      p.rect(22, 18, 12, 5, COL.K); p.rect(23, 19, 10, 3, COL.D);    // 주둥이
      p.rect(24, 21, 9, 3, COL.m); p.rect(25, 22, 7, 1, COL.M);       // 외치는 입
      p.rect(20, 15, 2, 2, COL.K);                                    // 눈
      p.disc(15, 11, 9, 4, COL.K); p.disc(15, 11, 8, 3, COL.W);       // 흰 두건
      p.rect(7, 12, 17, 2, "#2a2a2a");                                // 검은 띠
      p.rect(6, 14, 5, 10, COL.W); p.rect(6, 14, 1, 10, COL.K);       // 늘어진 두건 자락
      p.rect(8, 26, 6, 2, COL.W);
    }));
  }

  // 무기·물건 (작은 글자 지도)
  const MAPS = {
    scroll: `
      .KK......KK.
      KyyKKKKKKyyK
      KyyCCrrCCyyK
      KyyCCrrCCyyK
      KyyCCCCCCyyK
      KyyKKKKKKyyK
      .KK......KK.`,
    shell: `
      ...KKKK...
      ..KPPPPK..
      .KPpPPpPK.
      KPPpPPpPPK
      KPpPPPPpPK
      .KKPPPPKK.
      ..KKyyKK..`,
    seal: `
      ...KKKK...
      ..KYyyYK..
      ..KYYYYK..
      .KKKKKKKK.
      KrrrrrrrrK
      KrCrrrrCrK
      KrrrCCrrrK
      KrrrrrrrrK
      .KKKKKKKK.`,
    orb: `
      ..KKKK..
      .KYYYYK.
      KYyYYyYK
      KYYrrYYK
      KYYrrYYK
      KYyYYyYK
      .KYYYYK.
      ..KKKK..`,
    coin1: `
      .KK.
      KTTK
      KTTK
      .KK.`,
    coin2: `
      .KKK.
      KSSSK
      KSKSK
      KSSSK
      .KKK.`,
    coin3: `
      .KKKK.
      KYYYYK
      KYKKYK
      KYKKYK
      KYYYYK
      .KKKK.`,
    yakgwa: `
      .K.K.K.
      KtKtKtK
      KtTTTtK
      .KTtTK.
      KtTTTtK
      KtKtKtK
      .K.K.K.`,
    magnet: `
      KK...KK
      KrK.KrK
      KrK.KrK
      KrK.KrK
      KrKKKrK
      .KrrrK.
      ..KKK..`,
    chest: `
      .KKKKKKKKKK.
      KrrrrYYrrrrK
      KrrrrYYrrrrK
      KKKKKYYKKKKK
      KrrrKYYKrrrK
      KrrrrYYrrrrK
      KrrrrrrrrrrK
      .KKKKKKKKKK.`,
    stamp: `
      K.K.K.K
      .XXXXX.
      KXRRRXK
      .XRDRX.
      KXRRRXK
      .XXXXX.
      K.K.K.K`,
    // 저격병 총알: 금색 엽전과 헷갈리지 않게 빨간색 + 흰 심
    bullet: `
      .KKK.
      KrrrK
      KrXrK
      KrrrK
      .KKK.`,
    // 무기·아이템 아이콘 (10×10, HUD·레벨업 카드용)
    i_club: `
      ........KK
      .......KTK
      ......KTK.
      .....KTK..
      ....KTK...
      ...KTK....
      ..KTK.....
      .KtK......
      KtK.......
      KK........`,
    i_robe: `
      ..KKKKKK..
      .KrrKKrrK.
      KrrrYYrrrK
      KrrYyyYrrK
      .KrYyyYrK.
      .KrrYYrrK.
      .KrrrrrrK.
      .KrrrrrrK.
      .KrrrrrrK.
      .KKKKKKKK.`,
    i_hat: `
      .KK....KK.
      KOOK..KOOK
      KOOKKKKOOK
      .KOOOOOOK.
      .KOOYYOOK.
      KOOOOOOOOK
      KOOOOOOOOK
      KKKKKKKKKK
      ..........
      ..........`,
    i_glasses: `
      ..........
      ..........
      KKKKKKKKKK
      KYYYKKYYYK
      KYXXKKXXYK
      KYXXK.KXYK
      KYYYK.KYYK
      .KKK...KKK
      ..........
      ..........`,
    i_shoes: `
      ..........
      ..KKKK....
      ..KrrK....
      ..KrrK....
      ..KrrKKK..
      .KrrrrrrK.
      KrrrrrrrrK
      KYYYYYYYYK
      KKKKKKKKKK
      ..........`,
    i_pouch: `
      ...KKKK...
      ....KK....
      ..KKTTKK..
      .KTTTTTTK.
      KTTTYYTTTK
      KTTYKKYTTK
      KTTTYYTTTK
      KTTTTTTTTK
      .KTTTTTTK.
      ..KKKKKK..`
  };

  const img = {};
  Object.keys(MAPS).forEach((k) => { img[k] = C.sprite(MAPS[k], COL); });

  // 몹 그림: 오른쪽·왼쪽, 각 2프레임, 그리고 맞았을 때 번쩍이는 흰 그림
  function withVariants(frames) {
    const right = frames, left = frames.map(C.flip);
    return { right, left, flashR: right.map((f) => C.silhouette(f)), flashL: left.map((f) => C.silhouette(f)), w: frames[0].width, h: frames[0].height };
  }
  const mobs = {
    soldier: withVariants(soldierFrames("soldier")),
    scout: withVariants(soldierFrames("scout")),
    sniper: withVariants(soldierFrames("sniper")),
    porter: withVariants(porterFrames()),
    pilot: withVariants(planeFrames()),
    emir: withVariants(emirFrames())
  };

  // 바닥: 박석 마당 타일 (32×32), 패턴으로 깐다
  const floor = C.canvas(32, 32, (g, p) => {
    p.rect(0, 0, 32, 32, "#cdbf9f");
    for (let y = 0; y < 32; y += 8) p.rect(0, y, 32, 1, "#b5a684");
    for (let y = 0, r = 0; y < 32; y += 8, r++) for (let x = (r % 2) * 8; x < 32; x += 16) p.rect(x, y, 1, 8, "#b5a684");
    p.rect(5, 3, 1, 1, "#d9ccad"); p.rect(21, 19, 1, 1, "#d9ccad"); p.rect(12, 27, 1, 1, "#a99b7c");
  });

  window.SURVIVOR_ART = { COL, img, mobs, floor };
})();
