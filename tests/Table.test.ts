import { expect, test } from "vitest";
import { GameTable } from "../src/models/GameTable.js";
import { Tile } from "../src/models/Tile.js";

test("table initialize tiles is 136", () => {
  expect(GameTable.initializeTiles().length).toBe(136);
});

test("table initialize tiles is 34 types ", () => {
  const tiles = GameTable.initializeTiles();
  const group = Object.groupBy(tiles, (t) => t.kind);

  expect(Object.keys(group).length).toBe(34);
});

test("table initialize tiles is 4 tiles each type ", () => {
  const tiles = GameTable.initializeTiles();
  const group = Object.groupBy(tiles, (t) => t.kind);

  expect(Object.values(group).every((sameTiles) => sameTiles?.length === 4)).toBe(true);
});

// 洗牌（GameTable.shuffleTiles）

// 種（seed）から決まった乱数列を返す関数（線形合同法）。テストで結果を固定するために使う
const seededRandom = (seed: number) => {
  let state = seed;
  return (): number => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
};

test("洗牌しても、牌の種類と枚数は変わらず、元の配列も書き換わらない", () => {
  const tiles = GameTable.initializeTiles();
  const original = [...tiles];

  const shuffled = GameTable.shuffleTiles(tiles);

  const byId = (tiles: readonly { id: number }[]) => tiles.toSorted((a, b) => a.id - b.id);
  expect(byId(shuffled)).toEqual(byId(original));
  expect(tiles).toEqual(original);
});

test("洗牌に偏りがない（先頭の牌が、どの位置にもほぼ同じ回数ずつ来る）", () => {
  const tiles = Tile.parse("1m2m3m4m5m6m7m8m9m1p");
  const trials = 20000;
  const counts = new Array(tiles.length).fill(0);

  for (let i = 0; i < trials; i++) {
    // 毎回まっさらな並びから洗牌する（元の配列の書き換えの有無に左右されないように）
    counts[GameTable.shuffleTiles([...tiles]).indexOf("1m")]++;
  }

  // 期待値は 2000 回、標準偏差は約 42 回。±15%（300 回）は標準偏差の約7倍なので、
  // 正しい実装がたまたま失敗することはまずない
  const expected = trials / tiles.length;
  counts.forEach((count) => {
    expect(count).toBeGreaterThan(expected * 0.85);
    expect(count).toBeLessThan(expected * 1.15);
  });
});

test("同じ乱数列を渡せば、同じ結果になる", () => {
  const tiles = GameTable.initializeTiles();

  // 別々のコピーを渡す（同じ配列が返ってきて、比べるまでもなく等しくなるのを避ける）
  expect(GameTable.shuffleTiles([...tiles], seededRandom(42))).toEqual(GameTable.shuffleTiles([...tiles], seededRandom(42)));
});
