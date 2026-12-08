import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { type Block, type Decomposition, decompose } from "../src/lib/yaku/Decomposer.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { tableTilesFromKinds } from "../src/models/TableTile.js";
import { Tile, TileKinds } from "../src/models/Tile.js";
import type { 牌 } from "../src/types/MahjongTypes.js";

const closed = (kind: Block["kind"], tile: 牌): Block => ({ kind, tile, open: false });

describe("雀頭＋4面子", () => {
  test("分け方が1つの手。単騎待ち", () => {
    expect(decompose(Tile.parse("1m2m3m4m5m6m7m8m9m1p2p3pewew"), [], "ew")).toEqual([
      {
        kind: "standard",
        pair: "ew",
        blocks: [closed("shuntsu", "1m"), closed("shuntsu", "4m"), closed("shuntsu", "7m"), closed("shuntsu", "1p")],
        wait: "tanki",
      },
    ]);
  });

  test("111222333m は、刻子3つとも順子3つとも取れる（待ちも双碰と辺張で違う）", () => {
    const results = decompose(Tile.parse("1m1m1m2m2m2m3m3m3m5p6p7pewew"), [], "3m");

    expect(results).toEqual([
      {
        kind: "standard",
        pair: "ew",
        blocks: [closed("koutsu", "1m"), closed("koutsu", "2m"), closed("koutsu", "3m"), closed("shuntsu", "5p")],
        wait: "shanpon",
      },
      {
        kind: "standard",
        pair: "ew",
        blocks: [closed("shuntsu", "1m"), closed("shuntsu", "1m"), closed("shuntsu", "1m"), closed("shuntsu", "5p")],
        wait: "penchan",
      },
    ]);
  });

  test("同じ分け方でも、和了牌の入る面子によって待ちが変わる（34455m に 5m は両面とも嵌張とも取れる）", () => {
    const results = decompose(Tile.parse("3m4m4m5m5m6m1p2p3p7s8s9sewew"), [], "5m");

    expect(results.map((result) => result.kind === "standard" && result.wait)).toEqual(["ryanmen", "kanchan"]);
  });

  test.each<[string, 牌, string]>([
    ["1m2m3m で 3m は辺張", "3m", "penchan"],
    ["7m8m9m で 7m は辺張", "7m", "penchan"],
    ["1m2m3m で 1m は両面（23m の 1-4m 待ち）", "1m", "ryanmen"],
    ["7m8m9m で 9m は両面（78m の 6-9m 待ち）", "9m", "ryanmen"],
    ["1m2m3m で 2m は嵌張", "2m", "kanchan"],
  ])("%s", (_, winningTile, wait) => {
    const results = decompose(Tile.parse("1m2m3m7m8m9m1p2p3p5s6s7sewew"), [], winningTile);
    expect(results.map((result) => result.kind === "standard" && result.wait)).toEqual([wait]);
  });

  test("副露は、鳴いた面子（open）として4つの面子に入る。チーは小さい牌で表す", () => {
    const results = decompose(
      Tile.parse("1m2m3m9p9p"),
      [
        { kind: "pon", tile: "rd", from: "opposite" },
        { kind: "chi", tile: "5s", tatsu: ["3s", "4s"] },
        { kind: "ankan", tile: "nw" },
      ],
      "9p"
    );

    expect(results).toEqual([
      {
        kind: "standard",
        pair: "9p",
        blocks: [closed("shuntsu", "1m"), { kind: "koutsu", tile: "rd", open: true }, { kind: "shuntsu", tile: "3s", open: true }, closed("kantsu", "nw")],
        wait: "tanki",
      },
    ]);
  });
});

describe("七対子と国士無双", () => {
  test("七対子", () => {
    expect(decompose(Tile.parse("1m1m3m3m5m5m7m7m9m9m1p1p2p2p"), [], "2p")).toEqual([
      { kind: "seven-pairs", pairs: ["1m", "3m", "5m", "7m", "9m", "1p", "2p"] },
    ]);
  });

  test("二盃口の形は、雀頭＋4面子にも七対子にも取れる", () => {
    const kinds = decompose(Tile.parse("1m1m2m2m3m3m4p4p5p5p6p6pewew"), [], "ew").map((result) => result.kind);
    expect(kinds).toEqual(["standard", "seven-pairs"]);
  });

  test("同じ牌4枚は、2つの対子とは数えない", () => {
    expect(decompose(Tile.parse("1m1m1m1m3m3m5m5m7m7m9m9m1p1p"), [], "1p")).toEqual([]);
  });

  test("国士無双", () => {
    expect(decompose(Tile.parse("1m9m1p9p1s9sewswwwnwwdgdrdrd"), [], "rd")).toEqual([{ kind: "thirteen-orphans" }]);
  });
});

describe("和了形でないとき・枚数が合わないとき", () => {
  test("和了形でなければ空", () => {
    expect(decompose(Tile.parse("1m2m3m4m5m6m7m8m9m1p2p3pewsw"), [], "sw")).toEqual([]);
  });

  test("順子は色をまたがない（8m9m1p・9m1p2p は順子ではない）", () => {
    expect(decompose(Tile.parse("8m9m1p2p3p4p5p6p7p1s2s3sewew"), [], "8m")).toEqual([]);
    expect(decompose(Tile.parse("9m1p2p3p4p5p6p7p8p1s2s3sewew"), [], "9m")).toEqual([]);
  });

  test("枚数が合わないか、和了牌が手牌になければ例外", () => {
    expect(() => decompose(Tile.parse("1m2m3m4m5m6m7m8m9m1p2p3pew"), [], "ew")).toThrow();
    expect(() => decompose(Tile.parse("1m2m3m4m5m6m7m8m9m1p2p3pewew"), [], "sw")).toThrow();
  });
});

// ---- 性質 ----

const isValidTiles = (tiles: 牌[]): boolean => TileKinds.every((kind) => tiles.filter((tile) => tile === kind).length <= 4);

// 面子の牌を並べる（順子は3枚、刻子は3枚、槓子は4枚）
const blockTiles = (block: Block): 牌[] => {
  if (block.kind === "shuntsu") {
    const index = TileKinds.indexOf(block.tile);
    return [TileKinds[index], TileKinds[index + 1], TileKinds[index + 2]];
  }
  return Array(block.kind === "koutsu" ? 3 : 4).fill(block.tile);
};

const decompositionTiles = (result: Decomposition): 牌[] => {
  switch (result.kind) {
    case "standard":
      return [result.pair, result.pair, ...result.blocks.flatMap((block) => blockTiles(block))];
    case "seven-pairs":
      return result.pairs.flatMap((pair) => [pair, pair]);
    case "thirteen-orphans":
      return [];
  }
};

const suitStarts = TileKinds.filter((_, index) => index < 27 && index % 9 <= 6);
const mentsuArb = fc.oneof(
  fc.constantFrom(...TileKinds).map((tile) => [tile, tile, tile]),
  fc.constantFrom(...suitStarts).map((tile) => blockTiles({ kind: "shuntsu", tile, open: false }))
);

// 和了形（4面子1雀頭の14枚）と、和了牌（そのうちの1枚）
const agariArb = fc
  .tuple(mentsuArb, mentsuArb, mentsuArb, mentsuArb, fc.constantFrom(...TileKinds))
  .map(([a, b, c, d, head]) => [...a, ...b, ...c, ...d, head, head])
  .filter(isValidTiles)
  .chain((tiles) => fc.constantFrom(...tiles).map((winningTile) => ({ tiles, winningTile })));

const sorted = (tiles: 牌[]) => Tile.sortTiles([...tiles]);

describe("面子分解の性質", () => {
  test("和了形は必ず1つ以上に分けられ、どの分け方も、もとの牌をちょうど使い切る", () => {
    fc.assert(
      fc.property(agariArb, ({ tiles, winningTile }) => {
        const results = decompose(tiles, [], winningTile).filter((result) => result.kind !== "thirteen-orphans");

        expect(results.length).toBeGreaterThan(0);
        for (const result of results) {
          expect(sorted(decompositionTiles(result))).toEqual(sorted(tiles));
        }
      })
    );
  });

  test("分けられるかどうかは、シャンテン数が -1（和了形）かどうかと一致する", () => {
    const allTiles = TileKinds.flatMap((kind) => [kind, kind, kind, kind]);
    const hand14Arb = fc.oneof(
      agariArb.map(({ tiles }) => tiles),
      fc.shuffledSubarray(allTiles, { minLength: 14, maxLength: 14 })
    );

    fc.assert(
      fc.property(hand14Arb, (tiles) => {
        const hand = new PlayerHand();
        hand.setTableTiles(tableTilesFromKinds(tiles));

        expect(decompose(tiles, [], tiles[0]).length > 0).toBe(hand.calculateShanten() === -1);
      })
    );
  });
});
