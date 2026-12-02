import { expect, test } from "vitest";
import { ChiCommand, DaiMinKanCommand, Game, GameOption, MinKanMentsu, Player, PlayerHand } from "../src/models/index.js";
import type { FourMembers } from "../src/types/index.js";

const createRoundHand = () => {
  const players: FourMembers<Player> = [new Player("Aさん"), new Player("Bさん"), new Player("Cさん"), new Player("Dさん")];
  const game = new Game(new GameOption(players));
  game.init();
  game.startRoundHand();

  return game.currentRoundHand;
};

test("大明槓すると、嶺上牌をツモる", () => {
  const roundHand = createRoundHand();
  const [playerA, playerB] = roundHand.players;

  // Aさん（Bさんの上家）が 1m を捨て、1m を3枚持つBさんが大明槓する
  playerA.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  playerA.discardTile("1m");
  playerB.hand = new PlayerHand("1m1m1m2p3p4p5p6p7p8p9p1s2s");

  const restTilesCount = roundHand.table.restTilesCount;

  new DaiMinKanCommand(playerB, "toTheLeft", "1m").execute(roundHand);

  expect(playerB.hand.openMentsuList).toHaveLength(1);
  expect(playerB.hand.openMentsuList[0]).toBeInstanceOf(MinKanMentsu);

  // 13枚 - 3枚（さらした牌）+ 1枚（嶺上牌）
  expect(playerB.hand.tiles).toHaveLength(11);
  expect(playerB.hand.drawingTile?.kingsTile).toBe(true);

  // 山の最後の牌が王牌に移るので、ツモれる山が1枚減る
  expect(roundHand.table.restTilesCount).toBe(restTilesCount - 1);
});

test("チーに使う牌が手牌になければ例外になり、手牌は変わらない", () => {
  const roundHand = createRoundHand();
  const [playerA, playerB] = roundHand.players;

  // Aさん（Bさんの上家）が 1m を捨てる。Bさんは 2m・3m を持っていない
  playerA.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  playerA.discardTile("1m");
  playerB.hand = new PlayerHand("4m5m6m7m8m9m1p2p3p4p5p6p7p");

  expect(() => new ChiCommand(playerB, "toTheLeft", "1m", ["2m", "3m"]).execute(roundHand)).toThrow();
  expect(playerB.hand.tiles).toHaveLength(13);
  expect(playerB.hand.openMentsuList).toHaveLength(0);
});
