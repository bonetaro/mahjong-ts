import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { type AbortiveDrawReason, type HandResult, settleHand } from "../src/models/HandSettlement.js";
import { Person } from "../src/models/Person.js";
import { ScoreBoard } from "../src/models/ScoreBoard.js";
import type { PlayerIndex } from "../src/types/MahjongTypes.js";

// 局の精算。ルールの表の行ごとに確かめる（親は席 0）

describe("和了", () => {
  test("親がツモ和了すると、子の3人が同じ点ずつ払う。連荘し、本場を積む", () => {
    const settlement = settleHand({ kind: "tsumo", winner: 0, points: { kind: "dealer-tsumo", each: 1000 }, pao: null }, { honba: 0, kyotaku: 0, riichi: [] });

    expect(settlement).toEqual({ deltas: [3000, -1000, -1000, -1000], renchan: true, honba: 1, kyotaku: 0 });
  });

  test("子がロン和了すると、振り込んだ人が払う。親が移り、本場は0に戻る", () => {
    const settlement = settleHand({ kind: "ron", winner: 2, from: 1, points: { kind: "ron", points: 3900 }, pao: null }, { honba: 0, kyotaku: 0, riichi: [] });

    expect(settlement).toEqual({ deltas: [0, -3900, 3900, 0], renchan: false, honba: 0, kyotaku: 0 });
  });

  test("ロンの本場は、振り込んだ人が和了の点に300点×本場を足して払う。供託は和了した人がもらう", () => {
    const settlement = settleHand({ kind: "ron", winner: 2, from: 1, points: { kind: "ron", points: 1000 }, pao: null }, { honba: 2, kyotaku: 1, riichi: [] });

    expect(settlement.deltas).toEqual([0, -1600, 1600 + 1000, 0]);
    expect(settlement.kyotaku).toBe(0);
  });

  test("子のツモは、親と子で払う点が違う。本場は、ほかの3人が100点×本場ずつ足して払う", () => {
    const settlement = settleHand(
      { kind: "tsumo", winner: 3, points: { kind: "non-dealer-tsumo", dealer: 1000, nonDealer: 500 }, pao: null },
      { honba: 2, kyotaku: 0, riichi: [] }
    );

    expect(settlement.deltas).toEqual([-1200, -700, -700, 2600]);
    expect(settlement).toMatchObject({ renchan: false, honba: 0 });
  });
});

describe("包", () => {
  // 子（南家）の役満。ツモなら親が16000点・子が8000点、ロンなら32000点
  const nonDealerTsumo = { kind: "non-dealer-tsumo", dealer: 16000, nonDealer: 8000 } as const;
  const nonDealerRon = { kind: "ron", points: 32000 } as const;

  test("ツモなら、包の人が全額と本場の点を払う。供託は和了した人がもらう", () => {
    const settlement = settleHand({ kind: "tsumo", winner: 1, points: nonDealerTsumo, pao: 2 }, { honba: 1, kyotaku: 1, riichi: [] });

    expect(settlement).toEqual({ deltas: [0, 32300 + 1000, -32300, 0], renchan: false, honba: 0, kyotaku: 0 });
  });

  test("親のダブル役満のツモでも、包の人が複合した役満を含めて全額を払う", () => {
    const settlement = settleHand({ kind: "tsumo", winner: 0, points: { kind: "dealer-tsumo", each: 32000 }, pao: 3 }, { honba: 0, kyotaku: 0, riichi: [] });

    expect(settlement.deltas).toEqual([96000, 0, 0, -96000]);
  });

  test("包の人以外からのロンなら、振り込んだ人と包の人が半分ずつ払い、本場の点は包の人が払う", () => {
    const settlement = settleHand({ kind: "ron", winner: 1, from: 3, points: nonDealerRon, pao: 0 }, { honba: 2, kyotaku: 1, riichi: [] });

    expect(settlement.deltas).toEqual([-16000 - 600, 32600 + 1000, 0, -16000]);
  });

  test("包の人からのロンなら、ふつうのロンと同じ", () => {
    const settlement = settleHand({ kind: "ron", winner: 1, from: 0, points: nonDealerRon, pao: 0 }, { honba: 1, kyotaku: 0, riichi: [] });

    expect(settlement.deltas).toEqual([-32300, 32300, 0, 0]);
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
    expect(settleHand({ kind: "exhaustive-draw", tenpai, nagashi: [] }, { honba: 0, kyotaku: 0, riichi: [] }).deltas).toEqual(deltas);
  });

  test("親がテンパイなら連荘、ノーテンなら親が移る。本場はどちらも積み、供託は持ち越す", () => {
    expect(settleHand({ kind: "exhaustive-draw", tenpai: [0], nagashi: [] }, { honba: 1, kyotaku: 2, riichi: [] })).toMatchObject({
      renchan: true,
      honba: 2,
      kyotaku: 2,
    });
    expect(settleHand({ kind: "exhaustive-draw", tenpai: [1], nagashi: [] }, { honba: 1, kyotaku: 2, riichi: [] })).toMatchObject({
      renchan: false,
      honba: 2,
      kyotaku: 2,
    });
  });
});

describe("流し満貫", () => {
  test.each<[string, PlayerIndex[], PlayerIndex[], number[]]>([
    ["親の流し満貫（4000点オール）", [0], [], [12000, -4000, -4000, -4000]],
    ["子の流し満貫（親が4000点、子が2000点）", [1], [], [-4000, 8000, -2000, -2000]],
    ["テンパイの人がいても、ノーテン罰符は払わない", [1], [0, 1], [-4000, 8000, -2000, -2000]],
    ["2人なら、それぞれが満貫ツモの点をもらう", [0, 2], [], [12000 - 4000, -4000 - 2000, -4000 + 8000, -4000 - 2000]],
  ])("%s", (_, nagashi, tenpai, deltas) => {
    expect(settleHand({ kind: "exhaustive-draw", tenpai, nagashi }, { honba: 0, kyotaku: 0, riichi: [] }).deltas).toEqual(deltas);
  });

  test("本場の点と供託はもらわない。本場は積み、供託は持ち越し、連荘は親がテンパイかで決まる", () => {
    expect(settleHand({ kind: "exhaustive-draw", tenpai: [], nagashi: [0] }, { honba: 2, kyotaku: 1, riichi: [] })).toEqual({
      deltas: [12000, -4000, -4000, -4000],
      renchan: false,
      honba: 3,
      kyotaku: 1,
    });
    expect(settleHand({ kind: "exhaustive-draw", tenpai: [0], nagashi: [1] }, { honba: 0, kyotaku: 0, riichi: [] })).toMatchObject({ renchan: true });
  });
});

describe("途中流局", () => {
  test.each<AbortiveDrawReason>(["nine-terminals", "four-winds", "four-riichi", "four-kans"])(
    "%s：ノーテン罰符はなく、親は連荘。本場を積み、供託は持ち越す",
    (reason) => {
      expect(settleHand({ kind: "abortive-draw", reason }, { honba: 1, kyotaku: 2, riichi: [] })).toEqual({
        deltas: [0, 0, 0, 0],
        renchan: true,
        honba: 2,
        kyotaku: 2,
      });
    }
  );

  test("四家立直なら、4人のリーチ棒は供託に入り、次の局に持ち越す", () => {
    expect(settleHand({ kind: "abortive-draw", reason: "four-riichi" }, { honba: 0, kyotaku: 1, riichi: [0, 1, 2, 3] })).toEqual({
      deltas: [-1000, -1000, -1000, -1000],
      renchan: true,
      honba: 1,
      kyotaku: 5,
    });
  });
});

// どんな結果でも、点は増えも減りもしない（4人の増減の合計と、場に出ている供託の増減を合わせると0）
test("性質：点の合計は変わらない", () => {
  const seat = fc.constantFrom<PlayerIndex>(0, 1, 2, 3);
  // 和了の点（100点単位）
  const points = fc.nat(480).map((n) => n * 100);
  // 包の人（いなければ null）。和了した人ではない
  const pao = fc.option(seat, { nil: null });
  const result: fc.Arbitrary<HandResult> = fc.oneof(
    fc
      .tuple(seat, points, points, pao)
      .filter(([winner, , , pao]) => winner !== pao)
      .map(([winner, dealer, nonDealer, pao]) => ({
        kind: "tsumo" as const,
        winner,
        points: winner === 0 ? { kind: "dealer-tsumo" as const, each: dealer } : { kind: "non-dealer-tsumo" as const, dealer, nonDealer },
        pao,
      })),
    fc
      .tuple(seat, seat, points, pao)
      .filter(([winner, from, , pao]) => winner !== from && winner !== pao)
      .map(([winner, from, points, pao]) => ({ kind: "ron" as const, winner, from, points: { kind: "ron" as const, points }, pao })),
    fc
      .tuple(fc.subarray<PlayerIndex>([0, 1, 2, 3]), fc.subarray<PlayerIndex>([0, 1, 2, 3]))
      .map(([tenpai, nagashi]) => ({ kind: "exhaustive-draw" as const, tenpai, nagashi })),
    fc
      .constantFrom<AbortiveDrawReason>("nine-terminals", "four-winds", "four-riichi", "four-kans")
      .map((reason) => ({ kind: "abortive-draw" as const, reason }))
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
