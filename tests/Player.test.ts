import { expect, test } from "vitest";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { GameRoundHandPlayer, Player } from "../src/models/GameRoundHandPlayer.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { GameRoundHand } from "../src/models/GameRoundHand.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";

const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];

const roundHandPlayers = players.map((player, index) => new GameRoundHandPlayer(player, index)) as FourMembers<GameRoundHandPlayer>;
const roundHand = new GameRoundHand(roundHandPlayers, new ScriptedInput());

test("Aさんの上家はDさん", () => {
  const result = roundHandPlayers[3].isLeftPlayerOf(roundHandPlayers[0]);
  expect(result).toBe(true);

  const leftPlayer = roundHand.getPlayerByDirection(roundHand.players[0], "toTheLeft");
  expect(leftPlayer.id).toEqual(roundHand.players[3].id);
});

test("Aさんの下家はBさん", () => {
  const result = roundHandPlayers[1].isRightPlayerOf(roundHandPlayers[0]);
  expect(result).toBe(true);

  const rightPlayer = roundHand.getPlayerByDirection(roundHand.players[0], "toTheRight");
  expect(rightPlayer.id).toEqual(roundHand.players[1].id);
});

test("Aさんの対面はCさん", () => {
  const result = roundHandPlayers[2].isOppositePlayerOf(roundHandPlayers[0]);
  expect(result).toBe(true);

  const oppositePlayer = roundHand.getPlayerByDirection(roundHand.players[0], "opposite");
  expect(oppositePlayer.id).toEqual(roundHand.players[2].id);
});

test("Bさんの対面はDさん", () => {
  const result = roundHandPlayers[3].isOppositePlayerOf(roundHandPlayers[1]);
  expect(result).toBe(true);

  const oppositePlayer = roundHand.getPlayerByDirection(roundHand.players[1], "opposite");
  expect(oppositePlayer.id).toEqual(roundHand.players[3].id);
});

test("局のプレイヤーは元のプレイヤーの ID を引き継ぎ、局が変わっても同じ人は同じ ID になる", () => {
  const originalPlayers: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  const originalIds = originalPlayers.map((player) => player.id).sort();

  const game = new Game(new GameOption(originalPlayers), new ScriptedInput());
  game.init();
  const firstHandIds = game.currentRoundHand.players.map((player) => player.id);
  expect([...firstHandIds].sort()).toEqual(originalIds);

  // 2局目（nextRoundHand はキー入力を待つので、局を直接作る）
  game.createRoundHand();
  const secondHandPlayers = game.currentRoundHand.players;
  expect(secondHandPlayers.map((player) => player.id).sort()).toEqual(originalIds);

  // 同じ名前の人は、1局目と2局目で同じ ID
  originalPlayers.forEach((player) => {
    expect(secondHandPlayers.find((p) => p.name == player.name)?.id).toBe(player.id);
  });
});

test("プレイヤーの ID は UUID（v4）の形で、プレイヤーごとに違う", () => {
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const playerA = new Player("Aさん");
  const playerB = new Player("Bさん");

  expect(playerA.id).toMatch(uuidV4);
  expect(playerB.id).toMatch(uuidV4);
  expect(playerA.id).not.toBe(playerB.id);
});
