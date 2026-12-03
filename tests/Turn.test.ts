import { expect, test } from "vitest";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { Player } from "../src/models/GameRoundHandPlayer.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { Turn } from "../src/models/Turn.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";

test("他家が誰もアクションできないときは、聞かずに「何もしない」を返す", async () => {
  const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  // 答えを1つも用意しないので、聞かれたら例外になる
  const input = new ScriptedInput();
  const game = new Game(new GameOption(players), input);
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;

  // 他家3人とも東を持っていないので、東家が捨てた東にポン・チー・カンできない
  const [, south, west, north] = roundHand.players;
  [south, west, north].forEach((player) => (player.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p")));

  const result = await new Turn(roundHand, input).otherPlayersTurn("ew");

  expect(result.command.kind).toBe("nothing");
});
