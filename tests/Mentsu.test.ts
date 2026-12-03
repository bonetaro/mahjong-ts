import { expect, test } from "vitest";
import { ChiMentsu, Mentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { Tile } from "../src/models/Tile.js";

// 鳴いた牌は横向きにする代わりに「( )」で囲む。位置は、上家から → 左端、対面から → 真ん中、下家から → 右端
const e = Tile.toEmoji("1m");

test("上家からポンすると、左端の牌が横向きになる", () => {
  expect(new MinKouMentsu("1m", "toTheLeft").emojiStatus()).toBe(`(${e} ) ${e} ${e}`);
});

test("対面からポンすると、真ん中の牌が横向きになる", () => {
  expect(new MinKouMentsu("1m", "opposite").emojiStatus()).toBe(`${e} (${e} ) ${e}`);
});

test("下家からポンすると、右端の牌が横向きになる", () => {
  expect(new MinKouMentsu("1m", "toTheRight").emojiStatus()).toBe(`${e} ${e} (${e} )`);
});

test("チー面子は、シャンテン数を計算しても牌の順番（鳴いた牌が左端）が変わらない", () => {
  // 3m を 1m2m でチーした手
  const hand = new PlayerHand("1m2m4m5m6m7m8m9m1p2p3p4p5p");
  hand.removeTiles(["1m", "2m"]);
  hand.openMentsuList.push(new ChiMentsu("3m", ["1m", "2m"]));

  hand.calculateShanten();

  expect(hand.openMentsuList[0].tiles).toEqual(["3m", "1m", "2m"]);
});

test("🀄 をポンしたときは、🀄 の後ろにスペースを入れない", () => {
  expect(new MinKouMentsu("rd", "toTheLeft").emojiStatus()).toBe("(🀄) 🀄🀄");
});

test("isRunMentsu は、同じ色の連続した数牌3枚のときだけ true", () => {
  expect(Mentsu.isRunMentsu(["3m", "1m", "2m"])).toBe(true);
  expect(Mentsu.isRunMentsu(["1m", "2m", "3p"])).toBe(false); // 色が違う
  expect(Mentsu.isRunMentsu(["ew", "sw", "ww"])).toBe(false); // 字牌
  expect(Mentsu.isRunMentsu(["1m", "2m", "3m", "4m"])).toBe(false); // 4枚
  expect(Mentsu.isRunMentsu(["1m", "2m"])).toBe(false); // 2枚
});

test("isTatsu は、同じ色の数牌2枚で、両面・辺張・嵌張のときだけ true", () => {
  expect(Mentsu.isTatsu(["2m", "3m"])).toBe(true);
  expect(Mentsu.isTatsu(["3m", "1m"])).toBe(true);
  expect(Mentsu.isTatsu(["1m", "1m"])).toBe(false); // 対子
  expect(Mentsu.isTatsu(["1m", "4m"])).toBe(false); // 離れている
  expect(Mentsu.isTatsu(["1m", "2p"])).toBe(false); // 色が違う
  expect(Mentsu.isTatsu(["ew", "sw"])).toBe(false); // 字牌
  expect(Mentsu.isTatsu(["1m", "2m", "3m"])).toBe(false); // 3枚
});
