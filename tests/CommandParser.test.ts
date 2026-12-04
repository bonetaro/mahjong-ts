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
