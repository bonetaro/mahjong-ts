import { describe, expect, test } from "vitest";
import { Tile } from "../src/models/index.js";

describe("Tile.toMojiArray", () => {
  test("続いている同じ種類の数牌をまとめる", () => {
    const tiles = Tile.parse("1m1m1m1m2m2m3m3m4m4m9m2s4s7p");
    expect(Tile.toMojiArray(tiles)).toBe("11112233449m 24s 7p");
  });

  test("並べ替えないので、離れた同じ種類は別のまとまりになる", () => {
    expect(Tile.toMojiArray(Tile.parse("1m2m3p5m"))).toBe("12m 3p 5m");
  });

  test("字牌は1枚ずつ書く", () => {
    expect(Tile.toMojiArray(Tile.parse("1m2m3mewewrd"))).toBe("123m ew ew rd");
  });

  test("字牌のあとの数牌は新しいまとまりになる", () => {
    expect(Tile.toMojiArray(Tile.parse("1sew2s3s"))).toBe("1s ew 23s");
  });

  test("1枚だけ", () => {
    expect(Tile.toMojiArray(["5p"])).toBe("5p");
  });

  test("空", () => {
    expect(Tile.toMojiArray([])).toBe("");
  });
});
