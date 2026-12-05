import { describe, expect, test } from "vitest";
import { judgeYaku, type WinInput } from "../src/lib/yaku/Yaku.js";
import { Tile } from "../src/models/Tile.js";
import type { 牌 } from "../src/types/MahjongTypes.js";

// 和了の状況を作る。指定しなければ、南家・東場・ロン・リーチなし・ドラなし。和了牌は手牌の最後の牌
const win = (tiles: string, overrides: Partial<WinInput> = {}): WinInput => {
  const parsed = Tile.parse(tiles);
  return {
    tiles: parsed,
    melds: [],
    winningTile: parsed.at(-1) as 牌,
    method: "ron",
    seatWind: "sw",
    roundWind: "ew",
    riichi: false,
    doras: [],
    ...overrides,
  };
};

const yakuNames = (input: WinInput) => judgeYaku(input)?.yaku.map((yaku) => yaku.name) ?? null;

// 役のない形（東の単騎待ち。南家・東場なので東の対子は役牌の雀頭だが、雀頭だけでは役にならない）
const noYakuHand = "1m2m3m4m5m6m7m8m9m1p2p3pewew";

describe("役がないとき", () => {
  test("役がなければ null（和了できない）", () => {
    expect(judgeYaku(win(noYakuHand))).toBeNull();
  });

  test("ドラだけでは和了できない", () => {
    expect(judgeYaku(win(noYakuHand, { doras: ["1m"] }))).toBeNull();
  });

  test("和了形でなければ null", () => {
    expect(judgeYaku(win("1m2m3m4m5m6m7m8m9m1p2p3pewsw", { riichi: true }))).toBeNull();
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
    expect(yakuNames(win("1m2m3m4m5m6m7m8m9mewew", { method: "tsumo", melds: [{ kind: "chi", tile: "1p", tatsu: ["2p", "3p"] }] }))).toBeNull();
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
    expect(yakuNames(win("1m2m3m4m5m6m7m8m9mewew", { melds: [{ kind: "pon", tile: "rd", from: "opposite" }] }))).toEqual(["役牌 中"]);
  });

  test("自風と場風が同じ（東家の東場の東）なら、両方付いて2翻", () => {
    const result = judgeYaku(win("ewewew1m2m3m4m5m6m7m8m9m9p9p", { seatWind: "ew" }));
    expect(result).toMatchObject({ yaku: [{ name: "自風牌" }, { name: "場風牌" }], han: 2 });
  });

  test("自風でも場風でもない風牌の刻子は役にならない", () => {
    expect(judgeYaku(win("wwwwww1m2m3m4m5m6m7m8m9m9p9p"))).toBeNull();
  });
});

describe("七対子・国士無双", () => {
  test("七対子は2翻", () => {
    expect(judgeYaku(win("1m1m3m3m5m5m7m7m9m9m1p1p2p2p"))).toMatchObject({ yaku: [{ name: "七対子", han: 2 }], han: 2 });
  });

  test("国士無双は役満で、ほかの役とドラは数えない", () => {
    const result = judgeYaku(win("1m9m1p9p1s9sewswwwnwwdgdrdrd", { riichi: true, method: "tsumo", doras: ["1m"] }));
    expect(result).toMatchObject({ yaku: [{ name: "国士無双", han: 13 }], yakuman: true, dora: 0, han: 13 });
  });
});

describe("分け方が複数あるとき・ドラ", () => {
  test("翻がいちばん多い分け方を採る（111222333m は、刻子3つなら立直だけ、順子3つなら立直と一盃口）", () => {
    const result = judgeYaku(win("1m1m1m2m2m2m3m5p6p7p8p8p3m3m", { riichi: true }));
    expect(result?.yaku.map((yaku) => yaku.name)).toEqual(["立直", "一盃口"]);
    expect(result?.decomposition).toMatchObject({ kind: "standard", wait: "penchan" });
  });

  test("二盃口の形は、一盃口（1翻）より七対子（2翻）を採る（二盃口はまだない）", () => {
    expect(yakuNames(win("1m1m2m2m3m3m4p4p5p5p6p6pewew"))).toEqual(["七対子"]);
  });

  test("ドラは役があれば翻に足す。副露の牌も数える", () => {
    expect(judgeYaku(win(noYakuHand, { riichi: true, doras: ["1m", "ew"] }))).toMatchObject({ dora: 3, han: 4 });
    expect(judgeYaku(win("1m2m3m4m5m6m7m8m9mewew", { melds: [{ kind: "pon", tile: "rd", from: "opposite" }], doras: ["rd"] }))).toMatchObject({
      dora: 3,
      han: 4,
    });
  });
});
