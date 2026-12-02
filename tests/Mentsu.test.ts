import { expect, test } from "vitest";
import { ChiMentsu, MinKouMentsu, PlayerHand, Tile } from "../src/models/index.js";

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
