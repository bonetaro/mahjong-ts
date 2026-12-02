import { expect, test } from "vitest";
import {
  DiscardCommand,
  Game,
  GameOption,
  OtherPlayersTurnResult,
  Player,
  PlayerTurnResult,
  RonCommand,
  TsumoCommand,
} from "../src/models/index.js";
import type { FourMembers } from "../src/types/index.js";

const createRoundHand = () => {
  const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  const game = new Game(new GameOption(players));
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
