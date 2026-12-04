import { expect, test } from "vitest";
import { CommandParser } from "../src/lib/CommandParser.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile } from "../src/models/Tile.js";
import type { 牌 } from "../src/types/MahjongTypes.js";

// 13枚の手牌に1枚ツモった手の、手番のプレイヤーが選べるコマンド
const playerCommands = (tiles: string, draw: 牌) => {
  const hand = new PlayerHand(tiles);
  hand.drawTile(new DrawTile(draw));
  return new CommandParser(hand).parseAsPlayerCommand();
};

test("和了牌をツモると、ツモが候補に入る。打牌も選べる（和了を見逃せる）", () => {
  const commands = playerCommands("1m2m3m4m5m6m7m8m9m1p2p3pew", "ew");

  expect(commands.has("tsumo")).toBe(true);
  expect(commands.get("discard")).toHaveLength(14);
});

test("七対子の和了牌をツモっても、ツモが候補に入る", () => {
  expect(playerCommands("1m1m2m2m3m3m4m4m5m5m6m6m7m", "7m").has("tsumo")).toBe(true);
});

test("国士無双の和了牌をツモっても、ツモが候補に入る", () => {
  expect(playerCommands("1m9m1p9p1s9sewswwwnwwdgdrd", "rd").has("tsumo")).toBe(true);
});

test("和了牌でなければ、ツモは候補に入らない", () => {
  expect(playerCommands("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw").has("tsumo")).toBe(false);
});

// 捨てられた牌に対して、他家が選べるコマンド（上家の捨て牌ではないとする）
const otherPlayersCommands = (tiles: string, discard: 牌) => new CommandParser(new PlayerHand(tiles)).parseAsOtherPlayersCommand(discard, false);

test("待ち牌が捨てられると、ロンが候補に入る。何もしないも選べる（見逃せる）", () => {
  const commands = otherPlayersCommands("1m2m3m4m5m6m7m8m9m1p2p3pew", "ew");

  expect(commands.get("ron")).toEqual([["ew"]]);
  expect(commands.has("nothing")).toBe(true);
});

test("七対子の待ち牌でも、ロンが候補に入る", () => {
  expect(otherPlayersCommands("1m1m2m2m3m3m4m4m5m5m6m6m7m", "7m").has("ron")).toBe(true);
});

test("待ち牌でなければ、ロンは候補に入らない。判定しても手牌は変わらない", () => {
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew");

  expect(new CommandParser(hand).parseAsOtherPlayersCommand("sw", false).has("ron")).toBe(false);
  expect(hand.tiles).toHaveLength(13);
});

test("フリテンなら、待ち牌が捨てられてもロンは候補に入らない", () => {
  const commands = new CommandParser(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew")).parseAsOtherPlayersCommand("ew", false, true);

  expect(commands.has("ron")).toBe(false);
});
