import { expect, test } from "vitest";
import { Wall } from "../src/models/Wall.js";
import { kindsOf, parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import { KingsWall } from "../src/models/KingsWall.js";

const tile = "1m2m3m4m";
const tile2 = "1m2m3m4m5m";

test(`${tile} is 4 tiles`, () => {
  const wall = new Wall(parseTableTiles(tile));
  expect(wall.tilesCount).toBe(4);
});

test(`${tile2} is 5 tiles`, () => {
  const wall = new Wall(parseTableTiles(tile2));
  expect(wall.tilesCount).toBe(5);
});

test(`${tile} half first element is 1m2m`, () => {
  const tiles = parseTableTiles(tile);
  const wall = new Wall(tiles);
  const result = wall.splitHalf(tiles);
  expect(kindsOf(result[0]).join("")).toBe("1m2m");
});

test(`${tile} half second element is 3m4m`, () => {
  const tiles = parseTableTiles(tile);
  const wall = new Wall(tiles);
  const result = wall.splitHalf(tiles);
  expect(kindsOf(result[1]).join("")).toBe("3m4m");
});

test(`${tile2} half first element is 1m2m`, () => {
  const tiles = parseTableTiles(tile2);
  const wall = new Wall(tiles);
  const result = wall.splitHalf(tiles);
  expect(kindsOf(result[0]).join("")).toBe("1m2m");
});

test(`${tile2} half second element is 3m4m5m`, () => {
  const tiles = parseTableTiles(tile2);
  const wall = new Wall(tiles);
  const result = wall.splitHalf(tiles);
  expect(kindsOf(result[1]).join("")).toBe("3m4m5m");
});

test(`${tile} pickup is 1m`, () => {
  const tiles = parseTableTiles(tile);
  const wall = new Wall(tiles);
  expect(wall.pickTile().kind).toBe("1m");
});

test(`rest is 2m3m4m after ${tile} pickup`, () => {
  const tiles = parseTableTiles(tile);
  const wall = new Wall(tiles);
  wall.pickTile();
  expect(kindsOf(wall.tiles).join("")).toBe("2m3m4m");
});

test(`${tile} push 5m`, () => {
  const tiles = parseTableTiles(tile);
  const wall = new Wall(tiles);
  wall.pushTile(tableTileOf("5m"));
  expect(kindsOf(wall.tiles).join("")).toBe("1m2m3m4m5m");
});

const deadWallTile = "1m2m3m4m5m6m7m1p2p3p4p5p6p7p";

test(`${deadWallTile} dora is 6m`, () => {
  const tiles = parseTableTiles(deadWallTile);
  const deadWall = new KingsWall(new Wall(tiles));
  expect(deadWall.doras[0]).toBe("6m"); // 5mが表示牌
});

test("表示牌が赤い5でも、ドラは種類の次の牌（6）", () => {
  const deadWall = new KingsWall(new Wall(parseTableTiles("1m2m3m4m0m6m7m1p2p3p4p5p6p7p")));
  expect(deadWall.doras).toEqual(["6m"]);
});

test(`kan tile from ${deadWallTile} deadWall is 1m`, () => {
  const tiles = parseTableTiles(deadWallTile);
  const deadWall = new KingsWall(new Wall(tiles));
  expect(deadWall.pickTile(tableTileOf("1s")).kind).toBe("1m");
});

test(`dora tiles after do kan from ${deadWallTile} deadWall is 6m8m`, () => {
  const tiles = parseTableTiles(deadWallTile);
  const deadWall = new KingsWall(new Wall(tiles));
  deadWall.pickTile(tableTileOf("1s"));
  deadWall.revealDora();
  expect(deadWall.doras.join("")).toBe("6m8m");
});

test("嶺上牌をとっても、カンドラをめくるまではドラは増えない（表示牌の位置はずれるが、同じ牌を指す）", () => {
  const deadWall = new KingsWall(new Wall(parseTableTiles(deadWallTile)));
  deadWall.pickTile(tableTileOf("1s"));
  expect(deadWall.doras.join("")).toBe("6m");

  // 2回とってから2枚めくっても、同じ表示牌を指す
  deadWall.pickTile(tableTileOf("2s"));
  deadWall.revealDora();
  deadWall.revealDora();
  // 表示牌は 5m・7m・2p
  expect(deadWall.doras.join("")).toBe("6m8m3p");
});

test("山が空なのに牌を取ると、undefined ではなく例外になる", () => {
  const wall = new Wall([]);

  expect(() => wall.pickTile()).toThrow("山に牌が残っていない");
  expect(() => wall.popTile()).toThrow("山に牌が残っていない");
});

test("裏ドラは、表示牌のすぐ後ろ（下の段）の牌が指す牌。カンドラをめくると、その下の牌も裏ドラになる", () => {
  const deadWall = new KingsWall(new Wall(parseTableTiles(deadWallTile)));
  // 表示牌 5m の下は 6m
  expect(deadWall.uraDoras.join("")).toBe("7m");

  // 嶺上牌を2回とってから2枚めくる。表示牌は 5m・7m・2p で、その下は 6m・1p・3p
  deadWall.pickTile(tableTileOf("1s"));
  deadWall.pickTile(tableTileOf("2s"));
  expect(deadWall.uraDoras.join("")).toBe("7m");
  deadWall.revealDora();
  deadWall.revealDora();
  expect(deadWall.uraDoras.join("")).toBe("7m2p4p");
});
