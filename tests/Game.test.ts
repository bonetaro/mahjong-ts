import { expect, test } from "vitest";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { Game } from "../src/models/Game.js";
import { Player } from "../src/models/GameRoundHandPlayer.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { Tile } from "../src/models/Tile.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";

const players = [new Player("player1"), new Player("player2"), new Player("player3"), new Player("player4")];
const option = new GameOption(players as FourMembers<Player>);

const game = new Game(option, new ScriptedInput());
game.init();
game.startRoundHand();

const allTilesCount = 136;
const dealedTiles = 13 * 4;
const deadWallTiles = 7 * 2;

test(`tiles is ${allTilesCount - dealedTiles - deadWallTiles} after game started.`, () => {
  expect(game.currentRoundHand.table.restTilesCount).toBe(allTilesCount - dealedTiles - deadWallTiles);
});

// チート（配牌固定）モード

const createCheatOption = () =>
  new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m1m1m1m9m2m3m1p3m4m4m2s4s"), ["2m"]),
    new PlayerDrawTiles(new PlayerHand(), ["1s"]),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
  ]);

const sorted = (tiles: 牌[]) => Tile.sortTiles([...tiles]);

test("チートの配牌になるのは最初の局だけで、2局目は通常の配牌になる", async () => {
  const cheatOption = createCheatOption();
  const cheatHand = sorted(cheatOption.playerDrawTilesList[0].hand.tiles);

  const cheatGame = new Game(new GameOption(players as FourMembers<Player>, cheatOption), new ScriptedInput());
  cheatGame.init();
  cheatGame.startRoundHand();
  expect(sorted(cheatGame.currentRoundHand.players[0].hand.tiles)).toEqual(cheatHand);

  // 2局目。ScriptedInput の confirmNextHand はすぐ返るので、キー入力を待たずに次の局に進める
  expect(await cheatGame.nextRoundHand()).toBe(true);
  cheatGame.startRoundHand();
  expect(sorted(cheatGame.currentRoundHand.players[0].hand.tiles)).not.toEqual(cheatHand);
});

test("チートの山を作っても、設定（PlayerDrawTiles）の中身は書き換わらない", () => {
  const cheatOption = createCheatOption();

  const cheatGame = new Game(new GameOption(players as FourMembers<Player>, cheatOption), new ScriptedInput());
  cheatGame.init();

  const [first, second, third] = cheatOption.playerDrawTilesList;
  expect(first.hand.tiles).toHaveLength(13);
  expect(first.drawTiles).toEqual(["2m"]);
  expect(second.drawTiles).toEqual(["1s"]);
  expect(third.hand.tiles).toHaveLength(0);
  expect(third.drawTiles).toHaveLength(0);
});
