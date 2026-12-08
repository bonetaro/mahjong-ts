import { expect, test } from "vitest";
import { AnKanCommand, ChiCommand, DaiMinKanCommand, KaKanCommand } from "../src/models/Command.js";
import { ChiMentsu, MinKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { DrawTile, parseTableTiles } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { handTile } from "./helpers/handTile.js";

const createRoundHand = () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const game = new Game(new GameOption(players), new ScriptedInput());
  game.init();
  game.startRoundHand();

  return game.currentRoundHand;
};

test("大明槓すると、嶺上牌をツモる", () => {
  const roundHand = createRoundHand();
  const [playerA, playerB] = roundHand.players;

  // Aさん（Bさんの上家）が 1m を捨て、1m を3枚持つBさんが大明槓する
  playerA.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  playerA.discardTile(handTile(playerA.hand, "1m"));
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
  playerA.discardTile(handTile(playerA.hand, "1m"));
  playerB.hand = new PlayerHand("4m5m6m7m8m9m1p2p3p4p5p6p7p");

  expect(() => new ChiCommand(playerB, "toTheLeft", "1m", ["2m", "3m"]).execute(roundHand)).toThrow();
  expect(playerB.hand.tiles).toHaveLength(13);
  expect(playerB.hand.openMentsuList).toHaveLength(0);
});

test("チーすると、鳴いた牌を左端にしたチー面子をさらす", () => {
  const roundHand = createRoundHand();
  const [playerA, playerB] = roundHand.players;

  // Aさん（Bさんの上家）が 1m を捨て、2m・3m を持つBさんがチーする
  playerA.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  playerA.discardTile(handTile(playerA.hand, "1m"));
  playerB.hand = new PlayerHand("2m3m6m7m8m9m1p2p3p4p5p6p7p");

  const command = new ChiCommand(playerB, "toTheLeft", "1m", ["2m", "3m"]);
  // declare で型だけ絞ったフィールドは、親のコンストラクタが入れた値のまま残る
  expect(command.tile).toBe("1m");

  command.execute(roundHand);

  expect(playerB.hand.tiles).toHaveLength(11);
  expect(playerB.hand.openMentsuList).toHaveLength(1);
  expect(playerB.hand.openMentsuList[0]).toBeInstanceOf(ChiMentsu);
  expect(playerB.hand.openMentsuList[0].tiles).toEqual(["1m", "2m", "3m"]);
});

// 末尾の嶺上牌（ツモ牌）を除いた手牌が並んでいて、末尾が嶺上牌であることを確かめる
const expectSortedWithKingsTileAtEnd = (hand: PlayerHand) => {
  const restTiles = hand.tiles.slice(0, -1);

  expect(restTiles).toEqual(Tile.sortTiles(restTiles));
  expect(hand.drawingTile?.kingsTile).toBe(true);
  expect(hand.tiles.at(-1)).toBe(hand.drawingTile?.tile);
};

test("暗槓すると、もとのツモ牌を手牌に並べてから嶺上牌をツモる", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;

  // 並んだ手牌に 2m をツモり、1m を暗槓する（2m はツモ牌なので末尾にある）
  playerA.hand = new PlayerHand("1m1m1m1m2m3m3m4m4m9m1p2s4s");
  playerA.drawTile(new DrawTile("2m"));

  new AnKanCommand(playerA, "1m").execute(roundHand);

  // 14枚 - 4枚（暗槓）+ 1枚（嶺上牌）
  expect(playerA.hand.tiles).toHaveLength(11);
  expectSortedWithKingsTileAtEnd(playerA.hand);
});

test("加槓すると、もとのツモ牌を手牌に並べてから嶺上牌をツモる", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;

  // 5p をポン済みで、手牌に残っていた 5p を加槓する。ツモ牌の 1m は末尾にある
  playerA.hand = new PlayerHand();
  playerA.hand.setTableTiles(parseTableTiles("2m3m4m6m7m8m5p9p9p1s"));
  playerA.hand.openMentsuList = [new MinKouMentsu("5p", "toTheLeft")];
  playerA.drawTile(new DrawTile("1m"));

  new KaKanCommand(playerA, "5p").execute(roundHand);

  // 11枚 - 1枚（加槓）+ 1枚（嶺上牌）
  expect(playerA.hand.tiles).toHaveLength(11);
  const mentsu = playerA.hand.openMentsuList[0];
  expect(mentsu).toBeInstanceOf(MinKanMentsu);
  // 加槓でできたことと、もとのポンの方向を引き継ぐ
  expect(mentsu).toMatchObject({ kind: "kakan", fromPlayerDirection: "toTheLeft" });
  expectSortedWithKingsTileAtEnd(playerA.hand);
});
