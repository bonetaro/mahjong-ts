import { describe, expect, test } from "vitest";
import { Tile } from "../src/models/Tile.js";

describe("Tile.toSuitsTile", () => {
  test("数牌の数は、文字ではなく数になる", () => {
    // toBe は === で比べるので、文字の "5" では通らない
    expect(new Tile("5m").toSuitsTile().value).toBe(5);
  });

  test("字牌で呼ぶと例外になる", () => {
    expect(() => new Tile("ew").toSuitsTile()).toThrow("数牌ではない");
  });
});

describe("strictNullChecks に合わせた空や null の扱い", () => {
  test("牌の判定は、文字列でなければ落ちずに false を返す", () => {
    expect(Tile.isTile(null)).toBe(false);
    expect(Tile.isTile(undefined)).toBe(false);
    expect(Tile.isTile(1)).toBe(false);
  });

  test("空文字を parse すると、空の配列になる", () => {
    expect(Tile.parse("")).toEqual([]);
  });
});
