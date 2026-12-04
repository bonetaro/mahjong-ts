import { expect, test } from "vitest";
import { AnKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { DrawTile } from "../src/models/Tile.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { CommandParser } from "../src/lib/CommandParser.js";
import { SevenPairsCalculator } from "../src/lib/calculator/SevenPairsCalculator.js";
import { TerminalsAndHonorsCalculator } from "../src/lib/calculator/TerminalsAndHonorsCalculator.js";

test("手牌をコピーしても、ツモ牌は二重に入らない", () => {
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  hand.drawTile(new DrawTile("5p"));

  const copy = new PlayerHand(hand);

  expect(copy.tiles).toHaveLength(14);
  expect(copy.drawingTile?.tile).toBe("5p");
});

// 1m を暗槓した手（手牌9枚 + ツモ牌）
const createAnKanHand = () => {
  const hand = new PlayerHand("1m1m1m1m2m3m3m4m4m9m1p2s4s");
  hand.removeTiles(["1m", "1m", "1m", "1m"]);
  hand.openMentsuList.push(new AnKanMentsu("1m"));
  hand.drawTile(new DrawTile("2m"));
  return hand;
};

test("暗槓しても門前のまま、ポンすると門前でなくなる", () => {
  expect(createAnKanHand().isMenzen).toBe(true);

  const hand = new PlayerHand("1m1m2m3m4m5m6m7m8m9m1p2p3p");
  hand.removeTiles(["1m", "1m"]);
  hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
  expect(hand.isMenzen).toBe(false);
});

test("暗槓した手では、七対子・国士無双は作れない（Infinity）", () => {
  const hand = createAnKanHand();

  expect(new SevenPairsCalculator(hand).calculateShanten()).toBe(Infinity);
  expect(new TerminalsAndHonorsCalculator(hand).calculateShanten()).toBe(Infinity);
});

test("取り除く牌が1枚でも足りなければ例外になり、手牌は変わらない", () => {
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");

  expect(() => hand.removeTiles(["1m", "9s"])).toThrow();
  expect(hand.tiles).toHaveLength(13);
  expect(hand.tiles).toContain("1m");
});

test("前から手牌にある牌でも、加槓の候補になる", () => {
  // 1m をポンしたあと、手牌に残していた 1m で加槓する（ツモ牌は 9p）
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  hand.removeTiles(["2m", "3m", "4m"]);
  hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
  hand.drawTile(new DrawTile("9p"));

  expect(new CommandParser(hand).parseAsPlayerCommand().get("kan")).toEqual(["1m"]);
});

test("手牌の文字表記で、ツモ牌は | で区切る", () => {
  const hand = new PlayerHand("4m8m5p9p9p1s4s5s6s6swwnwnw");
  hand.drawTile(new DrawTile("9m"));

  expect(hand.mojiStatus).toBe("48m 599p 14566s ww nw nw | 9m");
});

test("手牌の文字表記で、ツモ牌がなければ区切らない", () => {
  const hand = new PlayerHand("4m8m5p9p9p1s4s5s6s6swwnwnw");
  hand.drawTile(new DrawTile("9m"));
  hand.discardTile("9m");

  expect(hand.mojiStatus).toBe("48m 599p 14566s ww nw nw");
});

test("シャンテン数の表示", () => {
  expect(PlayerHand.toShantenText(-1)).toBe("和了");
  expect(PlayerHand.toShantenText(0)).toBe("テンパイ");
  expect(PlayerHand.toShantenText(1)).toBe("1シャンテン");
});

test("待ち牌：単騎・両面", () => {
  expect(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew").waitingTiles()).toEqual(["ew"]);
  expect(new PlayerHand("1m2m3m4m5m6m7m8m9m2p3pewew").waitingTiles()).toEqual(["1p", "4p"]);
});

test("待ち牌：七対子・国士無双（13面）", () => {
  expect(new PlayerHand("1m1m3m3m5m5m7m7m9m9m1p1pew").waitingTiles()).toEqual(["ew"]);
  expect(new PlayerHand("1m9m1p9p1s9sewswwwnwwdgdrd").waitingTiles()).toHaveLength(13);
});

test("待ち牌：テンパイでない手と、打牌前（14枚）の手は、空になる", () => {
  expect(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2pewsw").waitingTiles()).toEqual([]);

  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew");
  hand.drawTile(new DrawTile("sw"));
  expect(hand.waitingTiles()).toEqual([]);
});

test("打牌前（14枚）の手には、牌を足しても和了と判定しない（余分な1枚があっても和了形に見えるため）", () => {
  // 123456789m 123p 4p4p に東が余分にある14枚。4p を足すと、数え方の上では和了形になってしまう
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  hand.drawTile(new DrawTile("ew"));

  expect(hand.canWinWith("4p")).toBe(false);
});
