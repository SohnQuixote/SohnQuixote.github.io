/*
 * 덕돌아 서바이버 밸런스 표. 숫자를 고칠 때는 이 파일만 보면 된다.
 * 시간 단위는 초, 거리 단위는 게임 픽셀(화면 가로 384).
 *
 * window.SURVIVOR_DATA
 */
(function () {
  const STAGE = {
    name: "1스테이지 · 승호인 토후국 국경",
    length: 300,       // 한 판 목표 5분
    midBossAt: 120,    // 중간 보스(승호인 조종사)
    bossAt: 240,       // 최종 보스(승호인 토후)
    enrageAt: 300,     // 5분이 지나도 토후가 살아 있으면 광폭화
    maxEnemies: 350,     // 화면에 동시에 있을 수 있는 적 수 (처음엔 적고 시간이 갈수록 늘어난다)
    enemyCap: (t) => Math.min(350, 60 + Math.floor(t * 1.2))
  };

  const PLAYER = { hp: 100, speed: 62, pickup: 36, iframe: 0.5 };

  // 적: hp 체력, speed 속도, dmg 닿았을 때 피해, xp 떨어뜨리는 엽전 값, r 충돌 반지름
  const ENEMIES = {
    soldier: { name: "승호인 보병", hp: 9, speed: 24, dmg: 6, xp: 1, r: 6 },
    scout: { name: "승호인 척후병", hp: 6, speed: 42, dmg: 5, xp: 1, r: 6 },
    porter: { name: "승호인 보급병", hp: 40, speed: 17, dmg: 9, xp: 5, r: 8, drop: true },
    sniper: { name: "승호인 저격병", hp: 16, speed: 20, dmg: 5, xp: 2, r: 6, ranged: { keep: 95, every: 2.8, dmg: 7, speed: 80 } },
    pilot: { name: "승호인 조종사", hp: 600, speed: 34, dmg: 10, xp: 25, r: 16, boss: true },
    emir: { name: "승호인 토후", hp: 3200, speed: 19, dmg: 18, xp: 25, r: 18, boss: true }
  };

  // 등장 표: [시작, 끝, 종류, 몇 초마다, 한 번에 몇 마리]. 시간이 흐를수록 체력은 조금씩 오른다(hpGrow).
  const WAVES = [
    [0, 30, "soldier", 1.2, 1],
    [30, 60, "soldier", 1.0, 2],
    [20, 60, "soldier", 8.0, 5],            // 가끔 작은 무리
    [60, 120, "soldier", 1.0, 2],
    [60, 120, "scout", 2.0, 2],
    [90, 120, "porter", 9.0, 1],
    [120, 150, "soldier", 1.6, 2],          // 중간 보스와 싸우는 동안은 조금 느슨하게
    [150, 240, "soldier", 1.0, 3],
    [150, 240, "scout", 1.6, 2],
    [150, 240, "porter", 7.0, 1],
    [180, 240, "sniper", 3.0, 2],
    [210, 240, "scout", 8.0, 10],           // 척후병 무리 돌격
    [240, 9999, "soldier", 1.8, 2],
    [240, 9999, "sniper", 5.0, 1]
  ];
  const HP_GROW = 0.006; // 1초에 0.6%씩 체력 증가 (4분이면 약 2.4배)

  // 무기: lv[i]는 레벨 i+1의 수치. evo는 진화 조건(무기 5레벨 + 해당 패시브)과 진화 후 이름.
  const WEAPONS = {
    club: {
      name: "편백 몽둥이", icon: "i_club", desc: "가까운 적 쪽으로 크게 휘두른다.",
      lv: [
        { dmg: 12, cd: 1.0, range: 34 }, { dmg: 14, cd: 0.95, range: 36 }, { dmg: 17, cd: 0.9, range: 38 },
        { dmg: 21, cd: 0.8, range: 41 }, { dmg: 26, cd: 0.7, range: 45 }
      ],
      evo: { need: "robe", name: "천년 편백", desc: "온 사방을 한 번에 휩쓴다.", stat: { dmg: 34, cd: 0.6, range: 50, full: true } }
    },
    scroll: {
      name: "상소문 투척", icon: "scroll", desc: "가장 가까운 적에게 상소문을 던진다.",
      lv: [
        { dmg: 8, cd: 1.2, count: 1, pierce: 1 }, { dmg: 9, cd: 1.1, count: 2, pierce: 1 }, { dmg: 11, cd: 1.0, count: 2, pierce: 2 },
        { dmg: 12, cd: 0.9, count: 3, pierce: 2 }, { dmg: 14, cd: 0.8, count: 4, pierce: 3 }
      ],
      evo: { need: "hat", name: "어명 두루마리", desc: "꿰뚫는 어명이 쉬지 않고 날아간다.", stat: { dmg: 18, cd: 0.45, count: 5, pierce: 99 } }
    },
    shell: {
      name: "조개 부메랑", icon: "shell", desc: "앞으로 날아갔다가 되돌아온다. 오갈 때 모두 맞힌다.",
      lv: [
        { dmg: 12, cd: 2.0, count: 1 }, { dmg: 14, cd: 1.9, count: 1 }, { dmg: 16, cd: 1.8, count: 2 },
        { dmg: 19, cd: 1.6, count: 2 }, { dmg: 22, cd: 1.4, count: 3 }
      ]
    },
    seal: {
      name: "옥새 낙인", icon: "seal", desc: "적이 많은 곳에 옥새를 쾅 찍는다.",
      lv: [
        { dmg: 22, cd: 3.0, radius: 22, count: 1 }, { dmg: 26, cd: 2.8, radius: 24, count: 1 }, { dmg: 30, cd: 2.6, radius: 26, count: 2 },
        { dmg: 36, cd: 2.4, radius: 28, count: 2 }, { dmg: 44, cd: 2.0, radius: 32, count: 3 }
      ]
    },
    orb: {
      name: "용보 수호", icon: "orb", desc: "용보 구슬이 덕돌아 둘레를 돈다.",
      lv: [
        { dmg: 6, count: 1, radius: 30, spin: 3.0 }, { dmg: 7, count: 2, radius: 32, spin: 3.2 }, { dmg: 8, count: 3, radius: 34, spin: 3.4 },
        { dmg: 10, count: 3, radius: 38, spin: 3.6 }, { dmg: 12, count: 4, radius: 42, spin: 4.0 }
      ]
    }
  };

  // 패시브: 레벨마다 per만큼 더한다.
  const PASSIVES = {
    robe: { name: "곤룡포", icon: "i_robe", desc: "최대 체력 +20, 받는 피해 -1", per: { hp: 20, armor: 1 } },
    hat: { name: "익선관", icon: "i_hat", desc: "무기 재사용 시간 -8%", per: { cd: 0.08 } },
    glasses: { name: "금테 안경", icon: "i_glasses", desc: "무기 범위 +10%", per: { area: 0.1 } },
    shoes: { name: "비단 신", icon: "i_shoes", desc: "이동 속도 +10%", per: { speed: 0.1 } },
    pouch: { name: "엽전 주머니", icon: "i_pouch", desc: "엽전 줍는 거리 +30%", per: { pickup: 0.3 } }
  };

  const LIMITS = { weapons: 4, passives: 4, maxLevel: 5 };

  // 엽전(경험치) 값과 그림, 레벨업에 필요한 양
  const COINS = [{ v: 1, img: "coin1" }, { v: 5, img: "coin2" }, { v: 25, img: "coin3" }];
  const xpNeed = (level) => 4 + level * 3 + Math.floor(level * level * 0.2);

  // 줍는 물건이 나올 확률 (적 한 마리 쓰러뜨릴 때)
  const DROPS = { stamp: 0.006, yakgwa: 0.004, magnet: 0.002 };
  const HEAL = 30;

  // 점수 = 처치×2 + 버틴 초(최대 600)×5 + 클리어 보너스(3000 + 남은 시간×20) + 승호우표×100
  function score(r) {
    const clear = r.cleared ? 3000 + Math.max(0, STAGE.length - Math.floor(r.clearTime)) * 20 : 0;
    return r.kills * 2 + Math.min(600, Math.floor(r.time)) * 5 + clear + r.stamps * 100;
  }

  window.SURVIVOR_DATA = { STAGE, PLAYER, ENEMIES, WAVES, HP_GROW, WEAPONS, PASSIVES, LIMITS, COINS, xpNeed, DROPS, HEAL, score };
})();
