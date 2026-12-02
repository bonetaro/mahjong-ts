import { expect, test } from "vitest";
import { MinKouMentsu, Tile } from "../src/models/index.js";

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
