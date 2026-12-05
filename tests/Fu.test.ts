import { describe, expect, test } from "vitest";
import { calculateFu, type FuResult } from "../src/lib/yaku/Fu.js";
import { createYakuContexts, type WinInput } from "../src/lib/yaku/Yaku.js";
import type { 牌 } from "../src/types/MahjongTypes.js";
import { win } from "./helpers/WinBuilder.js";

// 分け方が1つの手の符。pinfu は平和が付いているか（平和のツモは、ツモの2符を付けない）
const fuOf = (input: WinInput, pinfu = false): FuResult => {
  const contexts = createYakuContexts(input);
  expect(contexts).toHaveLength(1);
  return calculateFu(contexts[0], pinfu);
};

// 内訳を [種類, 符] の並びにする（比べやすくするため）
const items = (result: FuResult) => result.items.map((item) => [item.kind, item.fu]);

// 234m 56m 345p 678s と 9p の雀頭。7m で両面
const pinfuHand = "2m3m4m5m6m3p4p5p6s7s8s9p9p7m";

describe("門前", () => {
  test("平和のロンは、副底20と門前加符10で30符", () => {
    const result = fuOf(win(pinfuHand), true);
    expect(items(result)).toEqual([
      ["base", 20],
      ["menzen-ron", 10],
    ]);
    expect(result).toMatchObject({ raw: 30, total: 30 });
  });

  test("平和のツモは、ツモの2符を付けないので20符", () => {
    const result = fuOf(win(pinfuHand, { method: "tsumo" }), true);
    expect(items(result)).toEqual([["base", 20]]);
    expect(result.total).toBe(20);
  });

  test("嵌張のツモは、副底20・ツモ2・嵌張2の24符を切り上げて30符", () => {
    const result = fuOf(win("2m4m5m6m7m3p4p5p6s7s8s9p9p3m", { method: "tsumo" }));
    expect(items(result)).toEqual([
      ["base", 20],
      ["tsumo", 2],
      ["wait", 2],
    ]);
    expect(result).toMatchObject({ raw: 24, total: 30 });
  });

  test("辺張（12m で 3m 待ち）のロンは、副底20・門前加符10・辺張2の32符を切り上げて40符", () => {
    const result = fuOf(win("1m2m4m5m6m3p4p5p6s7s8s9p9p3m"));
    expect(result.items).toContainEqual({ kind: "wait", wait: "penchan", fu: 2 });
    expect(result).toMatchObject({ raw: 32, total: 40 });
  });

  test("么九牌の暗刻は8符。単騎待ちは2符", () => {
    const result = fuOf(win("1m1m1m4m5m6m3p4p5p6s7s8s9p9p"));
    expect(items(result)).toEqual([
      ["base", 20],
      ["menzen-ron", 10],
      ["wait", 2],
      ["meld", 8],
    ]);
    expect(result).toMatchObject({ raw: 40, total: 40 });
  });
});

describe("双碰待ちの刻子", () => {
  // 1m と 5p の双碰待ち。5p で和了する
  const shanponHand = "1m1m5p5p2s3s4s5s6s7s6m7m8m5p";

  test("ロンで完成した刻子は、明刻として数える（中張牌の明刻は2符）。32符を切り上げて40符", () => {
    const result = fuOf(win(shanponHand));
    expect(result.items.at(-1)).toMatchObject({ kind: "meld", concealed: false, fu: 2 });
    expect(result).toMatchObject({ raw: 32, total: 40 });
  });

  test("ツモで完成した刻子は、暗刻として数える（中張牌の暗刻は4符）", () => {
    const result = fuOf(win(shanponHand, { method: "tsumo" }));
    expect(result.items.at(-1)).toMatchObject({ kind: "meld", concealed: true, fu: 4 });
    expect(result).toMatchObject({ raw: 26, total: 30 });
  });
});

describe("雀頭", () => {
  test.each<[string, 牌, Partial<WinInput>, number]>([
    ["連風牌（東場の東家の東）は4符", "ew", { seatWind: "ew" }, 4],
    ["三元牌は2符", "wd", {}, 2],
    ["自風（南家の南）は2符", "sw", {}, 2],
    ["場風（東場の東）は2符", "ew", {}, 2],
    ["自風でも場風でもない風牌は0符", "ww", {}, 0],
  ])("%s", (_, pair, overrides, fu) => {
    const result = fuOf(win(`2m3m4m5m6m3p4p5p6s7s8s${pair}${pair}7m`, overrides));
    expect(result.items.find((item) => item.kind === "pair")?.fu ?? 0).toBe(fu);
  });
});

describe("鳴いた手", () => {
  // 234m 56m 345p 9p9p。7m で両面
  const closed = "2m3m4m5m6m3p4p5p9p9p7m";

  test("么九牌の明刻は4符。鳴いているので門前加符はない", () => {
    const result = fuOf(win(closed, { melds: [{ kind: "pon", tile: "rd", from: "opposite" }] }));
    expect(items(result)).toEqual([
      ["base", 20],
      ["meld", 4],
    ]);
    expect(result.total).toBe(30);
  });

  test("鳴いた平和の形のロン（副底だけ）は、30符にする", () => {
    const result = fuOf(win(closed, { melds: [{ kind: "chi", tile: "6s", tatsu: ["7s", "8s"] }] }));
    expect(items(result)).toEqual([
      ["base", 20],
      ["open-pinfu", 10],
    ]);
    expect(result).toMatchObject({ raw: 20, total: 30 });
  });

  test("鳴いた平和の形のツモは、ツモの2符で22符を切り上げて30符", () => {
    const result = fuOf(win(closed, { method: "tsumo", melds: [{ kind: "chi", tile: "6s", tatsu: ["7s", "8s"] }] }));
    expect(items(result)).toEqual([
      ["base", 20],
      ["tsumo", 2],
    ]);
    expect(result.total).toBe(30);
  });

  test("么九牌の暗槓は32符（暗槓だけなら門前のまま）。中張牌の明槓は8符", () => {
    const ankan = fuOf(win(closed, { melds: [{ kind: "ankan", tile: "nw" }] }));
    expect(items(ankan)).toEqual([
      ["base", 20],
      ["menzen-ron", 10],
      ["meld", 32],
    ]);
    expect(ankan.total).toBe(70);

    const minkan = fuOf(win(closed, { melds: [{ kind: "daiminkan", tile: "5s", from: "opposite" }] }));
    expect(minkan.items.at(-1)).toMatchObject({ kind: "meld", concealed: false, fu: 8 });
    expect(minkan.total).toBe(30);
  });
});

test("七対子は25符（切り上げない）", () => {
  const result = fuOf(win("1m1m3m3m5m5m7m7m9m9m1p1p2p2p"));
  expect(items(result)).toEqual([["seven-pairs", 25]]);
  expect(result.total).toBe(25);
});
