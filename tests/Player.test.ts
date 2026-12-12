import { expect, test } from "vitest";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { Person } from "../src/models/Person.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { GameRoundHand } from "../src/models/GameRoundHand.js";
import { GameTable } from "../src/models/GameTable.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";

const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

const roundHandPlayers = players.map((player, index) => new GameRoundHandPlayer(player, index)) as FourMembers<GameRoundHandPlayer>;
const roundHand = new GameRoundHand(roundHandPlayers, new ScriptedInput(), GameTable.shuffled(Math.random));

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

test("局のプレイヤーは元の人（Person）を指し、局が変わっても同じ人は同じ ID になる", () => {
  const originalPlayers: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const originalIds = originalPlayers.map((player) => player.id).sort();

  const game = new Game(new GameOption(originalPlayers), { input: new ScriptedInput() });
  game.init();
  const firstHandIds = game.currentRoundHand.players.map((player) => player.id);
  expect([...firstHandIds].sort()).toEqual(originalIds);

  // 2局目（nextRoundHand はキー入力を待つので、局を直接作る）
  game.createRoundHand();
  const secondHandPlayers = game.currentRoundHand.players;
  expect(secondHandPlayers.map((player) => player.id).sort()).toEqual(originalIds);

  // 同じ名前の人は、1局目と2局目で同じ ID で、元の Person そのもの（同じオブジェクト）を指す
  originalPlayers.forEach((player) => {
    const roundHandPlayer = secondHandPlayers.find((p) => p.name === player.name);
    expect(roundHandPlayer?.id).toBe(player.id);
    expect(roundHandPlayer?.person).toBe(player);
  });
});

test("人（Person）の ID は UUID（v4）の形で、人ごとに違う", () => {
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const playerA = new Person("Aさん");
  const playerB = new Person("Bさん");

  expect(playerA.id).toMatch(uuidV4);
  expect(playerB.id).toMatch(uuidV4);
  expect(playerA.id).not.toBe(playerB.id);
});
