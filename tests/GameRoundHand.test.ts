import { expect, test } from "vitest";
import { DiscardCommand, RonCommand, TsumoCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { OtherPlayersTurnResult, PlayerTurnResult } from "../src/models/TurnResult.js";
import { Player } from "../src/models/GameRoundHandPlayer.js";
import { Tile } from "../src/models/Tile.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { TsumogiriInput } from "./helpers/TsumogiriInput.js";

const createRoundHand = () => {
  const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  const game = new Game(new GameOption(players), new ScriptedInput());
  game.init();
  game.startRoundHand();

  return game.currentRoundHand;
};

test("ツモ和了の結果なら、局を終えられる（例外が出ない）", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;

  expect(() => roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(playerA)))).not.toThrow();
});

test("ロン和了の結果なら、局を終えられる（例外が出ない）", () => {
  const roundHand = createRoundHand();
  const [, playerB] = roundHand.players;

  // Bさんが、上家のAさんが捨てた 1m でロンする
  expect(() => roundHand.playerWinEnd(new OtherPlayersTurnResult(new RonCommand(playerB, "toTheLeft", "1m")))).not.toThrow();
});

test("和了ではない結果なら、例外が出る", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;

  expect(() => roundHand.playerWinEnd(new PlayerTurnResult(new DiscardCommand(playerA, "1m")))).toThrow();
});

test("河は東家から順に4人分を並べ、手番のプレイヤーの行に > を付ける", () => {
  const roundHand = createRoundHand();
  // 誰が東家になるかは対局を始めるたびに変わるので、名前は決め打ちしない
  const [east, south, west, north] = roundHand.players;
  const tile = east.hand.tiles[0];
  east.discardTile(tile);

  const lines = roundHand.riverStatus.split("\n");

  expect(lines).toHaveLength(5);
  expect(lines[0]).toBe("河");
  expect(lines[1]).toBe(`> 東家 ${east.name}: [${Tile.toEmoji(tile)} ${Tile.toMoji(tile)}]`);
  expect(lines[2]).toBe(`  南家 ${south.name}: []`);
  expect(lines[3]).toBe(`  西家 ${west.name}: []`);
  expect(lines[4]).toBe(`  北家 ${north.name}: []`);
});

test("局の進み具合に、残りの山の枚数とドラを出す", () => {
  const roundHand = createRoundHand();
  const doras = roundHand.table.kingsWall.doras.map((dora) => Tile.toEmojiMoji(dora)).join(" ");

  expect(roundHand.progressStatus).toBe(`残り：${roundHand.table.restTilesCount}牌 ドラ: ${doras}`);
});

test("全員がツモ切りすると、山が尽きて流局する", async () => {
  const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  const game = new Game(new GameOption(players), new TsumogiriInput());
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const restTilesCount = roundHand.table.restTilesCount;

  await game.roundHandLoop();

  expect(roundHand.isDraw).toBe(true);
  expect(roundHand.table.restTilesCount).toBe(0);
  // 山の牌を1枚ずつツモって捨てたので、河の牌の合計は最初の山の枚数と同じ
  const discardCount = roundHand.players.reduce((sum, player) => sum + player.discardTiles.length, 0);
  expect(discardCount).toBe(restTilesCount);
  // 手牌は13枚に戻っている
  roundHand.players.forEach((player) => expect(player.hand.tiles).toHaveLength(13));
});
