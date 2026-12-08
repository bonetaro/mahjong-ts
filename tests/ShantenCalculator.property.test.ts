import { describe, expect, test } from "vitest";
import fc from "fast-check";
import { AddShantenCalculator, SubShantenCalculator } from "../src/lib/calculator/ShantenCalculator.js";
import { SevenPairsCalculator } from "../src/lib/calculator/SevenPairsCalculator.js";
import { TerminalsAndHonorsCalculator } from "../src/lib/calculator/TerminalsAndHonorsCalculator.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { tableTilesFromKinds } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import type { 牌 } from "../src/types/MahjongTypes.js";

// プロパティベーステスト：「どんな手牌でも成り立つ性質」を書き、fast-check がランダムな手牌を作って確かめる
// 反例が見つかると、fast-check はそれを小さく単純な手に縮めて（shrinking）、seed と一緒に報告する

const suitChars = ["m", "p", "s"] as const;
const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

// 34種の牌
const suitKinds: 牌[] = suitChars.flatMap((color) => numbers.map((num) => Tile.toTile(`${num}${color}`)));
const honorKinds: 牌[] = ["ew", "sw", "ww", "nw", "wd", "gd", "rd"].map((tile) => Tile.toTile(tile));
const kinds: 牌[] = [...suitKinds, ...honorKinds];

// 136枚（各4枚）
const allTiles: 牌[] = kinds.flatMap((kind) => [kind, kind, kind, kind]);

// 同じ牌が4枚を超えていないか
const isValidTiles = (tiles: 牌[]): boolean => {
  const counts = new Map<牌, number>();
  tiles.forEach((tile) => {
    counts.set(tile, (counts.get(tile) ?? 0) + 1);
  });
  return Array.from(counts.values()).every((count) => count <= 4);
};

// 手牌の枚数は13枚とは限らない（打牌前の14枚も数える）。コンストラクタは13枚しか受け取らないので、tiles に入れる
const shanten = (tiles: 牌[]): number => {
  const hand = new PlayerHand();
  hand.setTableTiles(tableTilesFromKinds(tiles));
  return new SubShantenCalculator(hand).calculateShanten();
};

// ---- 生成器（arbitrary）----

// 136枚から13枚を選んだ手牌（同じ牌は4枚まで）
const handArb = fc.shuffledSubarray(allTiles, { minLength: 13, maxLength: 13 });

// 打牌前の14枚
const hand14Arb = fc.shuffledSubarray(allTiles, { minLength: 14, maxLength: 14 });

// 面子（刻子か順子）
const koutsuArb = fc.constantFrom(...kinds).map((kind) => [kind, kind, kind]);
const shuntsuArb = fc
  .constantFrom(...suitChars)
  .chain((color) => fc.integer({ min: 1, max: 7 }).map((num) => [num, num + 1, num + 2].map((n) => Tile.toTile(`${n}${color}`))));
const mentsuArb = fc.oneof(koutsuArb, shuntsuArb);

// 和了形（4面子1雀頭の14枚）
const agariArb = fc
  .tuple(mentsuArb, mentsuArb, mentsuArb, mentsuArb, fc.constantFrom(...kinds))
  .map(([a, b, c, d, head]) => [...a, ...b, ...c, ...d, head, head])
  .filter(isValidTiles);

// ---- 変換 ----

// 萬子→筒子→索子→萬子 と色を入れ替える（字牌はそのまま）
const rotateSuit = (tile: 牌): 牌 => {
  // suitChars は "m" | "p" | "s" の配列なので、そのままでは任意の文字を indexOf で探せない。string の配列として受け直す（広げる方向は安全）
  const colors: readonly string[] = suitChars;
  const index = colors.indexOf(tile[1]);
  return index < 0 ? tile : Tile.toTile(`${tile[0]}${suitChars[(index + 1) % 3]}`);
};

// 数字を裏返す（1↔9、2↔8 …。字牌はそのまま）
const reflectNumber = (tile: 牌): 牌 => (suitKinds.includes(tile) ? Tile.toTile(`${10 - Number(tile[0])}${tile[1]}`) : tile);

describe("シャンテン数の性質", () => {
  test("和了形から1枚抜くと、必ずテンパイ（0）になる", () => {
    fc.assert(
      fc.property(agariArb, fc.nat({ max: 13 }), (agari, index) => {
        const hand = agari.filter((_, i) => i !== index);
        expect(shanten(hand)).toBe(0);
      }),
      { numRuns: 500 }
    );
  });

  test("和了形（14枚）は、-1（和了）になる", () => {
    fc.assert(
      fc.property(agariArb, (agari) => {
        expect(shanten(agari)).toBe(-1);
      })
    );
  });

  test("14枚の値は、1枚捨てた13枚の最小値と同じ（和了形だけは -1。捨てた13枚はテンパイの 0）", () => {
    fc.assert(
      fc.property(hand14Arb, (hand) => {
        const whole = shanten(hand);
        const best = Math.min(...hand.map((_, i) => shanten(hand.filter((_, j) => j !== i))));

        if (whole === -1) {
          expect(best).toBe(0); // 和了形から1枚捨てると、必ずテンパイ
        } else {
          expect(whole).toBe(best);
        }
      })
    );
  });

  test("1枚入れ替えても、シャンテン数の変化は1以内", () => {
    fc.assert(
      fc.property(handArb, fc.nat({ max: 12 }), fc.constantFrom(...kinds), (hand, index, addTile) => {
        const exchanged = [...hand.filter((_, i) => i !== index), addTile];
        fc.pre(isValidTiles(exchanged)); // 5枚目になる入れ替えは除く

        expect(Math.abs(shanten(hand) - shanten(exchanged))).toBeLessThanOrEqual(1);
      }),
      { numRuns: 500 }
    );
  });

  test("牌の順番を変えても、同じ値になる", () => {
    fc.assert(
      fc.property(handArb, (hand) => {
        expect(shanten(Tile.sortTiles([...hand]))).toBe(shanten(hand));
        expect(shanten([...hand].reverse())).toBe(shanten(hand));
      })
    );
  });

  test("萬子・筒子・索子を入れ替えても、同じ値になる", () => {
    fc.assert(
      fc.property(handArb, (hand) => {
        expect(shanten(hand.map(rotateSuit))).toBe(shanten(hand));
      })
    );
  });

  test("数字を裏返しても（1↔9、2↔8 …）、同じ値になる", () => {
    fc.assert(
      fc.property(handArb, (hand) => {
        expect(shanten(hand.map(reflectNumber))).toBe(shanten(hand));
      })
    );
  });

  test("13枚の手のシャンテン数は 0〜6、七対子は 0〜6、国士無双は 0〜13 に収まる", () => {
    fc.assert(
      fc.property(handArb, (hand) => {
        const result = shanten(hand);
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(6);

        const sevenPairs = new SevenPairsCalculator(new PlayerHand(tableTilesFromKinds(hand))).calculateShanten();
        expect(sevenPairs).toBeGreaterThanOrEqual(0);
        expect(sevenPairs).toBeLessThanOrEqual(6);

        const kokushi = new TerminalsAndHonorsCalculator(new PlayerHand(tableTilesFromKinds(hand))).calculateShanten();
        expect(kokushi).toBeGreaterThanOrEqual(0);
        expect(kokushi).toBeLessThanOrEqual(13);
      })
    );
  });

  // 引き算方式と足し算方式は、手牌の分け方を試す部分が共通で、最後の式も展開すると同じになる
  // そのため一致するのはほぼ当然で、確かめる力は弱い。安く確かめられるので残しておく
  test("引き算方式と足し算方式は、同じ値になる", () => {
    fc.assert(
      fc.property(handArb, (hand) => {
        const sub = new SubShantenCalculator(new PlayerHand(tableTilesFromKinds(hand))).calculateShanten();
        const add = new AddShantenCalculator(new PlayerHand(tableTilesFromKinds(hand))).calculateShanten();
        expect(add).toBe(sub);
      })
    );
  });
});
