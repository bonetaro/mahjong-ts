import { describe, expect, test } from "vitest";
import { judgeYaku, type WinInput } from "../src/lib/yaku/Yaku.js";
import type { MeldSnapshot } from "../src/models/Mentsu.js";
import type { 牌 } from "../src/types/MahjongTypes.js";
import { win } from "./helpers/WinBuilder.js";

const yakuNames = (input: WinInput) => judgeYaku(input)?.yaku.map((yaku) => yaku.name) ?? null;

// 役満の名前と、役満の数（0なら役満でない）と基本点
const yakumanOf = (input: WinInput) => {
  const result = judgeYaku(input);
  return { names: result?.yaku.map((yaku) => yaku.name), yakuman: result?.yakuman, basic: result?.basicPoints.points };
};

// 役のない形（東の単騎待ち。南家・東場なので東の対子は役牌の雀頭だが、雀頭だけでは役にならない）
const noYakuHand = "1m2m3m4m5m6m1p2p3p7s8s9sewew";

describe("役がないとき", () => {
  test("役がなければ null（和了できない）", () => {
    expect(judgeYaku(win(noYakuHand))).toBeNull();
  });

  test("ドラだけでは和了できない", () => {
    expect(judgeYaku(win(noYakuHand, { doras: ["1m"] }))).toBeNull();
  });

  test("和了形でなければ null", () => {
    expect(judgeYaku(win("1m2m3m4m5m6m1p2p3p7s8s9sewsw", { riichi: true }))).toBeNull();
  });
});

describe("立直・門前清自摸和", () => {
  test("立直", () => {
    expect(judgeYaku(win(noYakuHand, { riichi: true }))).toMatchObject({ yaku: [{ name: "立直", han: 1 }], han: 1 });
  });

  test("門前でツモ和了すると門前清自摸和", () => {
    expect(yakuNames(win(noYakuHand, { method: "tsumo" }))).toEqual(["門前清自摸和"]);
  });

  test("鳴いていると門前清自摸和は付かない", () => {
    expect(yakuNames(win("1m2m3m4m5m6m7s8s9sewew", { method: "tsumo", melds: [{ kind: "chi", tile: "1p", tatsu: ["2p", "3p"] }] }))).toBeNull();
  });
});

describe("平和", () => {
  // 234m 567m 345p 678s と 9p の雀頭。7m で両面（56m の 4-7m 待ち）
  const pinfuHand = "2m3m4m5m6m3p4p5p6s7s8s9p9p7m";

  test("4つとも順子・役牌でない雀頭・両面待ちなら平和", () => {
    expect(yakuNames(win(pinfuHand))).toEqual(["平和"]);
  });

  test("ツモなら門前清自摸和と両方付く", () => {
    expect(yakuNames(win(pinfuHand, { method: "tsumo" }))).toEqual(["門前清自摸和", "平和"]);
  });

  test.each<[string, 牌]>([
    ["場風", "ew"],
    ["自風", "sw"],
    ["三元牌", "wd"],
  ])("雀頭が%sなら付かない", (_, pair) => {
    expect(judgeYaku(win(`2m3m4m5m6m3p4p5p6s7s8s${pair}${pair}7m`))).toBeNull();
  });

  test("雀頭が自風でも場風でもない風牌なら付く", () => {
    expect(yakuNames(win("2m3m4m5m6m3p4p5p6s7s8swwww7m"))).toEqual(["平和"]);
  });

  test("嵌張待ちなら付かない", () => {
    expect(judgeYaku(win("2m4m5m6m7m3p4p5p6s7s8s9p9p3m"))).toBeNull();
  });

  test("鳴いていたら付かない", () => {
    expect(
      judgeYaku(
        win("2m3m4m5m6m9p9p7m", {
          melds: [
            { kind: "chi", tile: "3p", tatsu: ["4p", "5p"] },
            { kind: "chi", tile: "6s", tatsu: ["7s", "8s"] },
          ],
        })
      )
    ).toBeNull();
  });
});

describe("断么九", () => {
  test("么九牌がなければ断么九", () => {
    expect(yakuNames(win("2m3m4m5m6m7m3p4p5p6s7s8s8p8p"))).toEqual(["断么九"]);
  });

  test("鳴いていても付く（喰いタン）。副露の牌も么九牌でないこと", () => {
    expect(judgeYaku(win("2m3m4m5m6m7m3p4p5p8p8p", { melds: [{ kind: "chi", tile: "4s", tatsu: ["5s", "6s"] }] }))).toMatchObject({
      yaku: [{ name: "断么九", han: 1 }],
    });
    expect(judgeYaku(win("2m3m4m5m6m7m3p4p5p8p8p", { melds: [{ kind: "chi", tile: "7s", tatsu: ["8s", "9s"] }] }))).toBeNull();
  });
});

describe("一盃口", () => {
  test("同じ順子が2つなら一盃口", () => {
    expect(yakuNames(win("1m1m2m2m3m3m4p5p6p7s8s9sewew"))).toEqual(["一盃口"]);
  });

  test("鳴いていたら付かない", () => {
    expect(judgeYaku(win("1m2m3m4p5p6p7s8s9sewew", { melds: [{ kind: "chi", tile: "1m", tatsu: ["2m", "3m"] }] }))).toBeNull();
  });
});

describe("役牌", () => {
  test("三元牌の刻子（鳴いていても付く）", () => {
    expect(yakuNames(win("1m2m3m4m5m6m7s8s9sewew", { melds: [{ kind: "pon", tile: "rd", from: "opposite" }] }))).toEqual(["役牌 中"]);
  });

  test("自風と場風が同じ（東家の東場の東）なら、両方付いて2翻", () => {
    const result = judgeYaku(win("ewewew1m2m3m4m5m6m7s8s9s9p9p", { seatWind: "ew" }));
    expect(result).toMatchObject({ yaku: [{ name: "自風牌" }, { name: "場風牌" }], han: 2 });
  });

  test("自風でも場風でもない風牌の刻子は役にならない", () => {
    expect(judgeYaku(win("wwwwww1m2m3m4m5m6m7s8s9s9p9p"))).toBeNull();
  });
});

describe("七対子・国士無双", () => {
  test("七対子は2翻", () => {
    expect(judgeYaku(win("1m1m3m3m5m5m7m7m9m9m1p1p2p2p"))).toMatchObject({ yaku: [{ name: "七対子", han: 2 }], han: 2 });
  });

  test("国士無双は役満で、ほかの役とドラは数えない", () => {
    const result = judgeYaku(win("1m9m1p9p1s9sewswwwnwwdgdrdrd", { riichi: true, method: "tsumo", doras: ["1m"] }));
    expect(result).toMatchObject({ yaku: [{ name: "国士無双", han: 13 }], yakuman: 1, dora: 0, han: 13 });
  });
});

describe("分け方が複数あるとき・ドラ", () => {
  test("翻がいちばん多い分け方を採る（111222333m は、刻子3つなら立直だけ、順子3つなら立直と一盃口）", () => {
    const result = judgeYaku(win("1m1m1m2m2m2m3m5p6p7p8p8p3m3m", { riichi: true }));
    expect(result?.yaku.map((yaku) => yaku.name)).toEqual(["立直", "一盃口"]);
    expect(result?.decomposition).toMatchObject({ kind: "standard", wait: "penchan" });
  });

  test("二盃口の形は、七対子（2翻）より二盃口（3翻）を採る", () => {
    expect(judgeYaku(win("1m1m2m2m3m3m4p4p5p5p6p6pewew"))).toMatchObject({ yaku: [{ name: "二盃口" }], decomposition: { kind: "standard" } });
  });

  test("ドラは役があれば翻に足す。副露の牌も数える", () => {
    expect(judgeYaku(win(noYakuHand, { riichi: true, doras: ["1m", "ew"] }))).toMatchObject({ dora: 3, han: 4 });
    expect(judgeYaku(win("1m2m3m4m5m6m7s8s9sewew", { melds: [{ kind: "pon", tile: "rd", from: "opposite" }], doras: ["rd"] }))).toMatchObject({
      dora: 3,
      han: 4,
    });
  });
});

describe("面子の形の役", () => {
  test("三色同順は2翻、鳴いたら1翻", () => {
    expect(judgeYaku(win("1m2m3m1p2p3p1s2s3s4m5m6mwwww"))).toMatchObject({ yaku: [{ name: "三色同順", han: 2 }], han: 2 });
    expect(judgeYaku(win("1m2m3m1p2p3p4m5m6mwwww", { melds: [{ kind: "chi", tile: "1s", tatsu: ["2s", "3s"] }] }))).toMatchObject({
      yaku: [{ name: "三色同順", han: 1 }],
    });
  });

  test("三色同順は、数が1つでも違えば付かない", () => {
    expect(judgeYaku(win("1m2m3m1p2p3p2s3s4s7m8m9mwwww"))).toBeNull();
  });

  test("一気通貫は2翻、鳴いたら1翻", () => {
    expect(judgeYaku(win("1p2p3p4p5p6p7p8p9p2m3m4mwwww"))).toMatchObject({ yaku: [{ name: "一気通貫", han: 2 }], han: 2 });
    expect(judgeYaku(win("1p2p3p4p5p6p2m3m4mwwww", { melds: [{ kind: "chi", tile: "7p", tatsu: ["8p", "9p"] }] }))).toMatchObject({
      yaku: [{ name: "一気通貫", han: 1 }],
    });
  });

  test("一気通貫は、同じ種類でなければ付かない", () => {
    expect(judgeYaku(win("1p2p3p4p5p6p7s8s9s2m3m4mwwww"))).toBeNull();
  });

  test("対々和は、4面子とも刻子か槓子なら2翻（鳴いていても）", () => {
    const melds = [
      { kind: "pon", tile: "nw", from: "opposite" },
      { kind: "pon", tile: "5s", from: "toTheLeft" },
    ] as const;
    expect(judgeYaku(win("1m1m1m9p9p9pwwww", { melds: [...melds] }))).toMatchObject({ yaku: [{ name: "対々和", han: 2 }] });
  });

  test("三暗刻は、暗刻が3つなら2翻（鳴いていても）。単騎待ちのロンなら刻子は暗刻のまま", () => {
    expect(yakuNames(win("1m1m1m9p9p9p5s5s5s2m3m4mwwww"))).toEqual(["三暗刻"]);
    expect(judgeYaku(win("1m1m1m9p9p9p5s5s5swwww", { melds: [{ kind: "chi", tile: "2m", tatsu: ["3m", "4m"] }] }))).toMatchObject({
      yaku: [{ name: "三暗刻", han: 2 }],
    });
  });

  test("三暗刻：双碰待ちをロンで完成させた刻子は暗刻に数えない（ツモなら数える）", () => {
    const shanpon = "1m1m1m9p9p9p5s5s2m3m4mwwww5s";
    expect(judgeYaku(win(shanpon))).toBeNull();
    expect(yakuNames(win(shanpon, { method: "tsumo" }))).toEqual(["門前清自摸和", "三暗刻"]);
  });

  test("三色同刻は、萬子・筒子・索子で同じ数の刻子なら2翻", () => {
    expect(judgeYaku(win("5m5m5m5p5p5p2s3s4swwww", { melds: [{ kind: "pon", tile: "5s", from: "opposite" }] }))).toMatchObject({
      yaku: [{ name: "三色同刻", han: 2 }],
    });
  });

  test("三槓子は、槓子が3つなら2翻。暗槓も大明槓も加槓も数える", () => {
    const melds = [
      { kind: "ankan", tile: "1m" },
      { kind: "daiminkan", tile: "9p", from: "opposite" },
      { kind: "kakan", tile: "1s", from: "toTheLeft" },
    ] as const;
    expect(judgeYaku(win("2m3m4mwwww", { melds: [...melds] }))).toMatchObject({ yaku: [{ name: "三槓子", han: 2 }] });
    expect(judgeYaku(win("1s1s1s2m3m4mwwww", { melds: [...melds.slice(0, 2)] }))).toBeNull();
  });

  test("小三元は、三元牌の刻子2つと三元牌の雀頭。役牌2つと合わせて4翻", () => {
    expect(judgeYaku(win("wdwdwdgdgdgdrdrd2m3m4m6p7p8p"))).toMatchObject({
      yaku: [{ name: "役牌 白" }, { name: "役牌 發" }, { name: "小三元", han: 2 }],
      han: 4,
    });
  });

  test("小三元は、雀頭が三元牌でなければ付かない", () => {
    expect(yakuNames(win("wdwdwdgdgdgd2m3m4m6p7p8pwwww"))).toEqual(["役牌 白", "役牌 發"]);
  });

  test("二盃口は3翻で、一盃口は付かない（打ち消される）", () => {
    expect(judgeYaku(win("1m1m2m2m3m3m4p4p5p5p6p6pwwww"))).toMatchObject({ yaku: [{ name: "二盃口", han: 3 }], han: 3 });
  });

  test("二盃口：同じ順子が4つでも二盃口", () => {
    expect(yakuNames(win("2m2m2m2m3m3m3m3m4m4m4m4m6p6p"))).toEqual(["断么九", "二盃口"]);
  });

  test("二盃口は門前だけ", () => {
    expect(judgeYaku(win("1m2m3m4p4p5p5p6p6pwwww", { melds: [{ kind: "chi", tile: "1m", tatsu: ["2m", "3m"] }] }))).toBeNull();
  });
});

describe("牌の種類の役", () => {
  test("混全帯么九は、4面子と雀頭のすべてに么九牌を含めば2翻、鳴いたら1翻", () => {
    expect(judgeYaku(win("1m2m3m7p8p9p1s2s3swwwwww9m9m"))).toMatchObject({ yaku: [{ name: "混全帯么九", han: 2 }], han: 2 });
    expect(judgeYaku(win("1m2m3m7p8p9pwwwwww9m9m", { melds: [{ kind: "chi", tile: "1s", tatsu: ["2s", "3s"] }] }))).toMatchObject({
      yaku: [{ name: "混全帯么九", han: 1 }],
    });
  });

  test("混全帯么九は、么九牌を含まない面子が1つでもあれば付かない", () => {
    expect(judgeYaku(win("1m2m3m4p5p6p1s2s3swwwwww9m9m"))).toBeNull();
  });

  test("純全帯么九は、字牌がなければ3翻、鳴いたら2翻。混全帯么九は付かない", () => {
    expect(judgeYaku(win("1m2m3m7p8p9p1s2s3s9s9s9s9m9m"))).toMatchObject({ yaku: [{ name: "純全帯么九", han: 3 }], han: 3 });
    expect(judgeYaku(win("7p8p9p1s2s3s9s9s9s9m9m", { melds: [{ kind: "chi", tile: "1m", tatsu: ["2m", "3m"] }] }))).toMatchObject({
      yaku: [{ name: "純全帯么九", han: 2 }],
    });
  });

  test("混老頭は、么九牌だけなら2翻（鳴いても）。混全帯么九は付かない", () => {
    const melds = [
      { kind: "pon", tile: "ww", from: "opposite" },
      { kind: "pon", tile: "nw", from: "toTheLeft" },
    ] as const;
    expect(judgeYaku(win("1m1m1m9p9p9p9m9m", { melds: [...melds] }))).toMatchObject({
      yaku: [
        { name: "対々和", han: 2 },
        { name: "混老頭", han: 2 },
      ],
    });
  });

  test("混老頭は、七対子の形でも付く", () => {
    expect(judgeYaku(win("1m1m9m9m1p1p9p9pewewwwwwrdrd"))).toMatchObject({ yaku: [{ name: "七対子" }, { name: "混老頭" }], han: 4 });
  });

  test("混一色は、数牌が1種類と字牌なら3翻、鳴いたら2翻", () => {
    expect(judgeYaku(win("1m2m3m4m5m6m8m8m8mwwwwww9m9m"))).toMatchObject({ yaku: [{ name: "混一色", han: 3 }], han: 3 });
    expect(judgeYaku(win("4m5m6m8m8m8mwwwwww9m9m", { melds: [{ kind: "chi", tile: "1m", tatsu: ["2m", "3m"] }] }))).toMatchObject({
      yaku: [{ name: "混一色", han: 2 }],
    });
  });

  test("混一色は、数牌が2種類なら付かない", () => {
    expect(judgeYaku(win("1m2m3m4m5m6m8p8p8pwwwwww9m9m"))).toBeNull();
  });

  test("清一色は、数牌が1種類だけなら6翻、鳴いたら5翻。混一色は付かない", () => {
    expect(judgeYaku(win("1m2m3m4m5m6m2m3m4m8m8m8m9m9m"))).toMatchObject({ yaku: [{ name: "清一色", han: 6 }], han: 6 });
    expect(judgeYaku(win("4m5m6m2m3m4m8m8m8m9m9m", { melds: [{ kind: "chi", tile: "1m", tatsu: ["2m", "3m"] }] }))).toMatchObject({
      yaku: [{ name: "清一色", han: 5 }],
    });
  });

  test("清一色は、七対子の形でも付く", () => {
    expect(yakuNames(win("1m1m2m2m4m4m5m5m6m6m8m8m9m9m"))).toEqual(["七対子", "清一色"]);
  });
});

describe("役満", () => {
  test("四暗刻は、暗刻が4つ（単騎待ちならロンでもよい）", () => {
    expect(yakumanOf(win("1m1m1m9p9p9p5s5s5s2s2s2swwww"))).toEqual({ names: ["四暗刻"], yakuman: 1, basic: 8000 });
  });

  test("四暗刻：双碰待ちをロンで完成させたら、三暗刻と対々和。ツモなら四暗刻", () => {
    const shanpon = "1m1m1m9p9p9p5s5s5s2s2swwww2s";
    expect(yakumanOf(win(shanpon))).toMatchObject({ names: ["対々和", "三暗刻"], yakuman: 0 });
    expect(yakumanOf(win(shanpon, { method: "tsumo" }))).toMatchObject({ names: ["四暗刻"], yakuman: 1 });
  });

  test("大三元は、三元牌の刻子が3つ（鳴いていてもよい）", () => {
    expect(yakumanOf(win("wdwdwdgdgdgd1m2m3m9p9p", { melds: [{ kind: "pon", tile: "rd", from: "opposite" }] }))).toEqual({
      names: ["大三元"],
      yakuman: 1,
      basic: 8000,
    });
  });

  test("小四喜は風牌の刻子3つと風牌の雀頭、大四喜は風牌の刻子4つ", () => {
    const pon = [{ kind: "pon", tile: "ww", from: "opposite" }] as const;
    expect(yakumanOf(win("ewewewswswswnwnw1m2m3m", { melds: [...pon] }))).toMatchObject({ names: ["小四喜"], yakuman: 1 });
    expect(yakumanOf(win("ewewewswswswnwnwnw1m1m", { melds: [...pon] }))).toMatchObject({ names: ["大四喜"], yakuman: 1 });
  });

  test("字一色は字牌だけ。七対子の形でも付く", () => {
    expect(yakumanOf(win("ewewswswwwwwnwnwwdwdgdgdrdrd"))).toMatchObject({ names: ["字一色"], yakuman: 1 });
  });

  test("緑一色は、索子の 2・3・4・6・8 と發だけ。發がなくてもよい", () => {
    expect(yakumanOf(win("2s3s4s2s3s4s6s6s6sgdgdgd8s8s"))).toMatchObject({ names: ["緑一色"], yakuman: 1 });
    expect(yakumanOf(win("2s2s3s3s4s4s6s6s6s8s8s8s4s4s"))).toMatchObject({ names: ["緑一色"], yakuman: 1 });
  });

  test("緑一色は、緑でない牌（5s など）があれば付かない", () => {
    expect(yakumanOf(win("2s3s4s3s4s5s6s6s6sgdgdgd8s8s"))).toMatchObject({ yakuman: 0 });
  });

  test("清老頭は、一と九だけ", () => {
    expect(yakumanOf(win("1m1m1m9m9m9m1p1p1p1s1s", { melds: [{ kind: "pon", tile: "9p", from: "opposite" }] }))).toMatchObject({
      names: ["清老頭"],
      yakuman: 1,
    });
  });

  test("四槓子は、槓子が4つ（暗槓・大明槓・加槓のどれでもよい）", () => {
    const melds = [
      { kind: "ankan", tile: "1m" },
      { kind: "daiminkan", tile: "9p", from: "opposite" },
      { kind: "kakan", tile: "5s", from: "toTheLeft" },
      { kind: "daiminkan", tile: "2s", from: "toTheRight" },
    ] as const;
    expect(yakumanOf(win("wwww", { melds: [...melds] }))).toMatchObject({ names: ["四槓子"], yakuman: 1 });
  });

  test("九蓮宝燈は、1種類の数牌で 1112345678999 ともう1枚", () => {
    expect(yakumanOf(win("1m1m1m2m3m4m5m6m7m8m9m9m9m5m"))).toMatchObject({ names: ["九蓮宝燈"], yakuman: 1 });
  });

  test("九蓮宝燈は、数が1つでも欠けているか、一・九が3枚未満なら付かない（清一色になる）", () => {
    expect(yakumanOf(win("1m1m1m2m3m4m6m6m7m8m9m9m9m6m"))).toMatchObject({ yakuman: 0 });
    // 一が2枚しかない（九は4枚）
    expect(yakumanOf(win("1m1m2m3m4m5m6m7m7m8m9m9m9m9m"))).toMatchObject({ yakuman: 0 });
  });

  test("九蓮宝燈は門前だけ（鳴いたら清一色）", () => {
    expect(yakumanOf(win("1m1m1m4m5m6m7m8m9m9m9m", { melds: [{ kind: "chi", tile: "2m", tatsu: ["3m", "4m"] }] }))).toMatchObject({
      yakuman: 0,
    });
  });

  test("九蓮宝燈は、暗槓があれば付かない（一〜九の枚数がそろっていても）", () => {
    expect(yakumanOf(win("1m1m1m2m3m4m5m6m7m8m8m", { melds: [{ kind: "ankan", tile: "9m" }] }))).toMatchObject({ yakuman: 0 });
  });

  test("違う役満が2つならダブル役満（字一色・大四喜）", () => {
    expect(yakumanOf(win("ewewewswswswnwnwnwwdwd", { melds: [{ kind: "pon", tile: "ww", from: "opposite" }] }))).toEqual({
      names: ["大四喜", "字一色"],
      yakuman: 2,
      basic: 16000,
    });
  });

  test("違う役満が3つならトリプル役満（四暗刻・大三元・字一色）", () => {
    expect(yakumanOf(win("wdwdwdgdgdgdrdrdrdewewewnwnw"))).toEqual({ names: ["四暗刻", "大三元", "字一色"], yakuman: 3, basic: 24000 });
  });
});

describe("状況役（海底摸月・河底撈魚・嶺上開花・槍槓）", () => {
  // 鳴いていて、手には役がない形（東の単騎待ち。南家・東場）
  const melds: MeldSnapshot[] = [{ kind: "chi", tile: "1p", tatsu: ["2p", "3p"] }];
  const openHand = "1m2m3m4m5m6m7s8s9sewew";

  test("山の最後の牌でツモ和了すると海底摸月（鳴いていても1翻）", () => {
    expect(judgeYaku(win(openHand, { melds, method: "tsumo", lastTile: true }))).toMatchObject({ yaku: [{ name: "海底摸月", han: 1 }] });
  });

  test("最後の捨て牌でロン和了すると河底撈魚（鳴いていても1翻）", () => {
    expect(judgeYaku(win(openHand, { melds, lastTile: true }))).toMatchObject({ yaku: [{ name: "河底撈魚", han: 1 }] });
  });

  test("山の最後でなければ、海底摸月・河底撈魚は付かない", () => {
    expect(judgeYaku(win(openHand, { melds, method: "tsumo" }))).toBeNull();
    expect(judgeYaku(win(openHand, { melds }))).toBeNull();
  });

  test("嶺上牌でツモ和了すると嶺上開花（鳴いていても1翻）。山が残っていなくても海底摸月にはならない", () => {
    expect(judgeYaku(win(openHand, { melds, method: "tsumo", rinshan: true }))).toMatchObject({ yaku: [{ name: "嶺上開花", han: 1 }] });
    expect(judgeYaku(win(openHand, { melds, method: "tsumo", rinshan: true, lastTile: true }))).toMatchObject({ yaku: [{ name: "嶺上開花" }] });
  });

  test("加槓・暗槓した牌でロン和了すると槍槓（鳴いていても1翻）", () => {
    expect(judgeYaku(win(openHand, { melds, chankan: true }))).toMatchObject({ yaku: [{ name: "槍槓", han: 1 }] });
  });

  test("門前で山の最後の牌をツモ和了すると、門前清自摸和と海底摸月の両方", () => {
    expect(yakuNames(win(noYakuHand, { method: "tsumo", lastTile: true }))).toEqual(["門前清自摸和", "海底摸月"]);
  });
});

describe("状況役（ダブル立直・一発・天和・地和）", () => {
  test("ダブル立直は2翻で、立直は付かない", () => {
    expect(judgeYaku(win(noYakuHand, { riichi: true, doubleRiichi: true }))).toMatchObject({ yaku: [{ name: "ダブル立直", han: 2 }], han: 2 });
  });

  test("一発は1翻。リーチしていなければ付かない", () => {
    expect(yakuNames(win(noYakuHand, { riichi: true, ippatsu: true }))).toEqual(["立直", "一発"]);
    expect(yakuNames(win(noYakuHand, { riichi: true, doubleRiichi: true, ippatsu: true }))).toEqual(["ダブル立直", "一発"]);
    expect(judgeYaku(win(noYakuHand, { ippatsu: true }))).toBeNull();
    expect(judgeYaku(win(noYakuHand, { doubleRiichi: true }))).toBeNull();
  });

  test("第一巡のツモ和了は、親なら天和、子なら地和（役満なので、ほかの役は数えない）", () => {
    expect(yakuNames(win(noYakuHand, { method: "tsumo", firstTurn: true, seatWind: "ew" }))).toEqual(["天和"]);
    expect(yakuNames(win(noYakuHand, { method: "tsumo", firstTurn: true, seatWind: "sw" }))).toEqual(["地和"]);
  });

  test("第一巡でも、ロン和了なら天和・地和は付かない（人和はない）", () => {
    expect(judgeYaku(win(noYakuHand, { firstTurn: true, seatWind: "sw" }))).toBeNull();
  });

  test("天和は、ほかの役満と複合する（天和と四暗刻でダブル役満）", () => {
    expect(yakumanOf(win("1m1m1m5p5p5p9s9s9snwnwnwewew", { method: "tsumo", firstTurn: true, seatWind: "ew" }))).toEqual({
      names: ["四暗刻", "天和"],
      yakuman: 2,
      basic: 16000,
    });
  });
});

describe("ドラ・裏ドラ", () => {
  test("裏ドラは、リーチしているときだけ数える", () => {
    expect(judgeYaku(win(noYakuHand, { riichi: true, uraDoras: ["ew"] }))).toMatchObject({ dora: 0, uraDora: 2, han: 3 });
    expect(judgeYaku(win(noYakuHand, { method: "tsumo", uraDoras: ["ew"] }))).toMatchObject({ uraDora: 0, han: 1 });
  });

  test("同じ牌が2回ドラになっていれば（表示牌が同じ牌のとき）、1枚で2つ数える", () => {
    expect(judgeYaku(win(noYakuHand, { riichi: true, doras: ["1m", "1m"], uraDoras: ["ew", "1m"] }))).toMatchObject({ dora: 2, uraDora: 3, han: 6 });
  });

  test("役満なら、ドラも裏ドラも数えない", () => {
    const kokushi = win("1m9m1p9p1s9sewswwwnwwdgdrdrd", { riichi: true, doras: ["1m"], uraDoras: ["9m"] });
    expect(judgeYaku(kokushi)).toMatchObject({ dora: 0, uraDora: 0, yakuman: 1 });
  });
});
