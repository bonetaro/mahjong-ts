import { describe, expect, test } from "vitest";
import { basicPoints, totalWinPoints, winPoints } from "../src/lib/yaku/Score.js";
import { judgeYaku } from "../src/lib/yaku/Yaku.js";
import { win } from "./helpers/WinBuilder.js";

// 点数の早見表の代表的な値で確かめる
const ron = (han: number, fu: number, dealer = false) => winPoints(basicPoints(han, fu, 0).points, dealer, "ron");
const tsumo = (han: number, fu: number, dealer = false) => winPoints(basicPoints(han, fu, 0).points, dealer, "tsumo");

describe("基本点と上限", () => {
  test("基本点は 符 × 2^(翻+2)", () => {
    expect(basicPoints(1, 30, 0)).toEqual({ points: 240, limit: null });
    expect(basicPoints(3, 40, 0)).toEqual({ points: 1280, limit: null });
  });

  test("切り上げ満貫はしない（4翻30符・3翻60符は満貫にならない）", () => {
    expect(basicPoints(4, 30, 0)).toEqual({ points: 1920, limit: null });
    expect(basicPoints(3, 60, 0)).toEqual({ points: 1920, limit: null });
  });

  test("4翻以下でも、基本点が2000を超えたら満貫", () => {
    expect(basicPoints(4, 40, 0)).toEqual({ points: 2000, limit: "mangan" });
    expect(basicPoints(3, 70, 0)).toEqual({ points: 2000, limit: "mangan" });
  });

  test.each([
    [5, 2000, "mangan"],
    [6, 3000, "haneman"],
    [7, 3000, "haneman"],
    [8, 4000, "baiman"],
    [10, 4000, "baiman"],
    [11, 6000, "sanbaiman"],
    [12, 6000, "sanbaiman"],
    [13, 8000, "yakuman"],
  ])("%i翻は基本点 %i（%s）。13翻以上は数え役満", (han, points, limit) => {
    expect(basicPoints(han, 30, 0)).toEqual({ points, limit });
  });

  test("役満の役があれば、翻と符によらず役満。役満が2つならダブル役満（基本点は役満の数×8000）", () => {
    expect(basicPoints(1, 20, 1)).toEqual({ points: 8000, limit: "yakuman" });
    expect(basicPoints(1, 20, 2)).toEqual({ points: 16000, limit: "yakuman" });
    expect(winPoints(basicPoints(26, 0, 2).points, false, "ron")).toEqual({ kind: "ron", points: 64000 });
  });
});

describe("ロン", () => {
  test.each([
    [1, 30, 1000],
    [1, 40, 1300],
    [2, 25, 1600],
    [3, 30, 3900],
    [4, 30, 7700],
    [3, 60, 7700],
    [4, 40, 8000],
  ])("子の %i翻%i符は %i点", (han, fu, points) => {
    expect(ron(han, fu)).toEqual({ kind: "ron", points });
  });

  test.each([
    [1, 30, 1500],
    [3, 40, 7700],
    [5, 30, 12000],
  ])("親の %i翻%i符は %i点", (han, fu, points) => {
    expect(ron(han, fu, true)).toEqual({ kind: "ron", points });
  });
});

describe("ツモ", () => {
  test("子のツモは、子が基本点、親が基本点の2倍を、それぞれ100点単位に切り上げて払う", () => {
    expect(tsumo(1, 30)).toEqual({ kind: "non-dealer-tsumo", dealer: 500, nonDealer: 300 });
    expect(tsumo(2, 20)).toEqual({ kind: "non-dealer-tsumo", dealer: 700, nonDealer: 400 });
    expect(tsumo(5, 30)).toEqual({ kind: "non-dealer-tsumo", dealer: 4000, nonDealer: 2000 });
  });

  test("親のツモは、子の3人が基本点の2倍ずつ払う（オール）", () => {
    expect(tsumo(2, 30, true)).toEqual({ kind: "dealer-tsumo", each: 1000 });
    expect(tsumo(5, 30, true)).toEqual({ kind: "dealer-tsumo", each: 4000 });
  });

  test("受け取る点の合計", () => {
    expect(totalWinPoints({ kind: "ron", points: 3900 })).toBe(3900);
    expect(totalWinPoints({ kind: "dealer-tsumo", each: 1000 })).toBe(3000);
    expect(totalWinPoints({ kind: "non-dealer-tsumo", dealer: 700, nonDealer: 400 })).toBe(1500);
  });
});

describe("役の判定の結果に、符と基本点が入る", () => {
  test("平和のツモは20符、門前清自摸和と平和で2翻", () => {
    const result = judgeYaku(win("2m3m4m5m6m3p4p5p6s7s8s9p9p7m", { method: "tsumo" }));
    expect(result).toMatchObject({ han: 2, fu: { total: 20 }, basicPoints: { points: 320 } });
  });

  test("翻が同じなら、符が多い（点数が高い）分け方を採る（34455m に 5m は、両面なら30符、嵌張なら40符）", () => {
    // 立直・門前清自摸和の2翻。1p の暗刻があるので平和にはならない。両面は 20+2+8=30符、嵌張は 32符を切り上げて40符
    const result = judgeYaku(win("3m4m4m5m6m1p1p1p7s8s9s9p9p5m", { method: "tsumo", riichi: true }));
    expect(result).toMatchObject({ han: 2, fu: { total: 40 }, decomposition: { wait: "kanchan" } });
  });

  test("国士無双は役満", () => {
    const result = judgeYaku(win("1m9m1p9p1s9sewswwwnwwdgdrdrd"));
    expect(result).toMatchObject({ yakuman: 1, basicPoints: { points: 8000, limit: "yakuman" } });
  });
});
