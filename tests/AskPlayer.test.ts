import { expect, test } from "vitest";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { NothingCommand } from "../src/models/Command.js";
import { Player } from "../src/models/GameRoundHandPlayer.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { askOtherPlayersWhatCommand } from "../src/lib/AskPlayer.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";

test("他家が誰もアクションできないときは、聞かずに「何もしない」を返す", async () => {
  const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  const game = new Game(new GameOption(players));
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;

  // 他家3人とも東を持っていないので、東家が捨てた東にポン・チー・カンできない
  const [, south, west, north] = roundHand.players;
  [south, west, north].forEach((player) => (player.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p")));

  // 聞いてしまうと入力待ちで止まり、テストがタイムアウトで失敗する
  const command = await askOtherPlayersWhatCommand(roundHand, "ew");

  expect(command).toBeInstanceOf(NothingCommand);
});
