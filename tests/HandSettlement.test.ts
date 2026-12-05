import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { type HandResult, settleHand } from "../src/models/HandSettlement.js";
import { Person } from "../src/models/Person.js";
import { ScoreBoard } from "../src/models/ScoreBoard.js";
import type { PlayerIndex } from "../src/types/MahjongTypes.js";

// 局の精算。ルールの表の行ごとに確かめる（親は席 0）

describe("和了", () => {
  test("親がツモ和了すると連荘し、本場を積む", () => {
    const settlement = settleHand({ kind: "tsumo", winner: 0 }, { honba: 0, kyotaku: 0, riichi: [] });

    expect(settlement).toEqual({ deltas: [0, 0, 0, 0], renchan: true, honba: 1, kyotaku: 0 });
  });

  test("子がロン和了すると親が移り、本場は0に戻る", () => {
    const settlement = settleHand({ kind: "ron", winner: 2, from: 1 }, { honba: 0, kyotaku: 0, riichi: [] });

    expect(settlement).toEqual({ deltas: [0, 0, 0, 0], renchan: false, honba: 0, kyotaku: 0 });
  });

  test("ロンの本場は、振り込んだ人が300点×本場を払う。供託は和了した人がもらう", () => {
    const settlement = settleHand({ kind: "ron", winner: 2, from: 1 }, { honba: 2, kyotaku: 1, riichi: [] });

    expect(settlement.deltas).toEqual([0, -600, 600 + 1000, 0]);
    expect(settlement.kyotaku).toBe(0);
  });

  test("ツモの本場は、ほかの3人が100点×本場ずつ払う", () => {
    const settlement = settleHand({ kind: "tsumo", winner: 3 }, { honba: 2, kyotaku: 0, riichi: [] });

    expect(settlement.deltas).toEqual([-200, -200, -200, 600]);
    expect(settlement).toMatchObject({ renchan: false, honba: 0 });
  });
});

describe("流局", () => {
  test.each<[string, PlayerIndex[], number[]]>([
    ["1人テンパイ", [0], [3000, -1000, -1000, -1000]],
    ["2人テンパイ", [1, 3], [-1500, 1500, -1500, 1500]],
    ["3人テンパイ", [0, 1, 2], [1000, 1000, 1000, -3000]],
    ["全員テンパイ", [0, 1, 2, 3], [0, 0, 0, 0]],
    ["全員ノーテン", [], [0, 0, 0, 0]],
  ])("%s のノーテン罰符", (_, tenpai, deltas) => {
    expect(settleHand({ kind: "exhaustive-draw", tenpai }, { honba: 0, kyotaku: 0, riichi: [] }).deltas).toEqual(deltas);
  });

  test("親がテンパイなら連荘、ノーテンなら親が移る。本場はどちらも積み、供託は持ち越す", () => {
    expect(settleHand({ kind: "exhaustive-draw", tenpai: [0] }, { honba: 1, kyotaku: 2, riichi: [] })).toMatchObject({
      renchan: true,
      honba: 2,
      kyotaku: 2,
    });
    expect(settleHand({ kind: "exhaustive-draw", tenpai: [1] }, { honba: 1, kyotaku: 2, riichi: [] })).toMatchObject({
      renchan: false,
      honba: 2,
      kyotaku: 2,
    });
  });
});

// どんな結果でも、点は増えも減りもしない（4人の増減の合計と、場に出ている供託の増減を合わせると0）
test("性質：点の合計は変わらない", () => {
  const seat = fc.constantFrom<PlayerIndex>(0, 1, 2, 3);
  const result: fc.Arbitrary<HandResult> = fc.oneof(
    seat.map((winner) => ({ kind: "tsumo" as const, winner })),
    fc
      .tuple(seat, seat)
      .filter(([winner, from]) => winner !== from)
      .map(([winner, from]) => ({ kind: "ron" as const, winner, from })),
    fc.subarray<PlayerIndex>([0, 1, 2, 3]).map((tenpai) => ({ kind: "exhaustive-draw" as const, tenpai }))
  );

  // リーチした人は、どの席の組み合わせでもよい
  const riichi = fc.subarray<PlayerIndex>([0, 1, 2, 3]);

  fc.assert(
    fc.property(result, fc.nat(10), fc.nat(10), riichi, (result, honba, kyotaku, riichi) => {
      const settlement = settleHand(result, { honba, kyotaku, riichi });
      const sum = settlement.deltas.reduce((a, b) => a + b, 0);

      expect(sum + (settlement.kyotaku - kyotaku) * 1000).toBe(0);
    })
  );
});

test("持ち点は25000点で始まり、順位は点の高い順。同じ点なら、渡した並び（起家から）で前の人が上", () => {
  const [a, b, c, d] = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const scoreBoard = new ScoreBoard([a, b, c, d]);
  expect(scoreBoard.scoreOf(a)).toBe(25000);

  scoreBoard.add(c, 3000);
  scoreBoard.add(a, -3000);

  expect(scoreBoard.ranking([a, b, c, d]).map(({ person, score }) => [person.name, score])).toEqual([
    ["Cさん", 28000],
    ["Bさん", 25000],
    ["Dさん", 25000],
    ["Aさん", 22000],
  ]);
});
