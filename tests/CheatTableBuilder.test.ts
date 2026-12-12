import { expect, test } from "vitest";
import { CheatTableBuilder } from "../src/lib/CheatTableBuilder.js";
import { CheatTable } from "../src/models/GameTable.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { AllTableTiles, tableTileOf } from "../src/models/TableTile.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";

const playerDrawTilesList: FourMembers<PlayerDrawTiles> = [
  new PlayerDrawTiles(new PlayerHand("1m1m1m1m9m2m3m1p3m4m4m2s3s")),
  new PlayerDrawTiles(new PlayerHand("1s1s1s2s9s2s3s1p3p4p4p1p2p"), ["3m"]),
  new PlayerDrawTiles(new PlayerHand(), ["4m"]),
  new PlayerDrawTiles(new PlayerHand(), ["5m"]),
];

test("CheatTableBuilder constructor", () => {
  const builder = new CheatTableBuilder(Math.random);
  expect(builder._baseCheatTable.washedTiles.length).toBe(136);
  expect(builder._playerDrawTilesList.length).toBe(4);
});

test("CheatTableBuilder fillPlayerDrawTilesHand", () => {
  const builder = new CheatTableBuilder(Math.random);
  expect(builder._baseCheatTable.washedTiles.length).toBe(136);

  const originalIds = builder._baseCheatTable.washedTiles.map((tile) => tile.id).toSorted((a, b) => a - b);

  playerDrawTilesList.forEach((playerDealedTiles, index) => {
    builder.setPlayerDrawTiles(playerDealedTiles, index);
  });

  expect(builder._playerDrawTilesList[0].hand.tiles.length).toBe(13);
  expect(builder._playerDrawTilesList[0].drawTiles.length).toBe(0);
  expect(builder._playerDrawTilesList[1].hand.tiles.length).toBe(13);
  expect(builder._playerDrawTilesList[1].drawTiles.length).toBe(1);
  expect(builder._playerDrawTilesList[2].hand.tiles.length).toBe(0);
  expect(builder._playerDrawTilesList[2].drawTiles.length).toBe(1);
  expect(builder._playerDrawTilesList[3].hand.tiles.length).toBe(0);
  expect(builder._playerDrawTilesList[3].drawTiles.length).toBe(1);

  const restTiles = [...builder._baseCheatTable.washedTiles];

  // map は値を返すためのもの。牌を集めるだけなら flatMap で1つの配列にする
  const dealtTiles = builder._playerDrawTilesList.flatMap((playerDrawTiles) => playerDrawTiles.toTiles());

  // 配った牌と残りの牌を合わせると、もとの136枚がちょうど1枚ずつある
  const ids = dealtTiles
    .concat(restTiles)
    .map((tile) => tile.id)
    .toSorted((a, b) => a - b);

  expect(ids).toEqual(originalIds);
});

test("チートの山からは、同じ面（種類と赤）の牌をとる", () => {
  // 並べ替えていない山では、5m の中で赤（16番）が先にある
  const table = new CheatTable([...AllTableTiles]);

  expect(table.takeTile(tableTileOf("5m")).red).toBe(false);
  expect(table.takeTile(tableTileOf("0m")).red).toBe(true);
});
