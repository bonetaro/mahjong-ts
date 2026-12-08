import { expect, test } from "vitest";
import { Validator } from "../src/lib/Validator.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { AllTableTiles, parseTableTiles } from "../src/models/TableTile.js";

test("山の牌は、136枚で番号が重ならなければ正しい", () => {
  expect(Validator.isValidAllTiles(AllTableTiles)).toBe(true);
});

test("136枚でも、同じ番号の牌があれば正しくない", () => {
  // 最後の1枚を、最初の牌（0番）に置き換える
  const tiles = [...AllTableTiles.slice(0, -1), AllTableTiles[0]];

  expect(Validator.isValidAllTiles(tiles)).toBe(false);
  expect(Validator.duplicatedIds(tiles)).toEqual([0]);
});

test("136枚でなければ正しくない", () => {
  expect(Validator.isValidAllTiles(AllTableTiles.slice(1))).toBe(false);
});

test("チートモードで、配牌・ツモ牌と王牌に同じ牌があれば例外になる", () => {
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  const list = [new PlayerDrawTiles(hand, ["ew"])];
  const [ew] = new PlayerDrawTiles(hand, ["ew"]).drawTiles;

  expect(Validator.isValidPlayerDrawTilesList(list, parseTableTiles("ww"))).toBe(true);
  expect(() => Validator.isValidPlayerDrawTilesList(list, [ew])).toThrow("同じ牌が2回出てくる");
});
