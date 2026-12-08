import { expect, test } from "vitest";
import { AnKouMentsu, ChiMentsu, Mentsu } from "../src/models/Mentsu.js";
import { PlayerHand } from "../src/models/PlayerHand.js";

test("チー面子は、シャンテン数を計算しても牌の順番（鳴いた牌が左端）が変わらない", () => {
  // 3m を 1m2m でチーした手
  const hand = new PlayerHand("1m2m4m5m6m7m8m9m1p2p3p4p5p");
  hand.removeTiles(["1m", "2m"]);
  hand.openMentsuList.push(new ChiMentsu("3m", ["1m", "2m"]));

  hand.calculateShanten();

  expect(hand.openMentsuList[0].tiles).toEqual(["3m", "1m", "2m"]);
});

test("暗刻は副露にならないので、データに写せない", () => {
  expect(() => new AnKouMentsu("1m").toSnapshot()).toThrow("暗刻は副露にならない");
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
