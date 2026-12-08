import { expect, test } from "vitest";
import { AddShantenCalculator, type CalculatorType, ReadyCalculatorFactory, SubShantenCalculator } from "../src/lib/calculator/ShantenCalculator.js";
import type { IShantenCalculator } from "../src/lib/calculator/IShantenCalculator.js";
import { SevenPairsCalculator } from "../src/lib/calculator/SevenPairsCalculator.js";
import { TerminalsAndHonorsCalculator } from "../src/lib/calculator/TerminalsAndHonorsCalculator.js";
import { AnKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { DrawTile, kindsOf, tableTilesFromKinds } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import { GameTable } from "../src/models/GameTable.js";
import { PlayerHand } from "../src/models/PlayerHand.js";

const calculator = (key: CalculatorType, tiles: string): IShantenCalculator => {
  return ReadyCalculatorFactory.factory(key, new PlayerHand(tiles));
};

const calcTest = (tiles: string, num: number) => {
  expect(calculator("sub", tiles).calculateShanten()).toBe(num);
  expect(calculator("add", tiles).calculateShanten()).toBe(num);
};

const sevenPairsCalculator = (tiles: string): SevenPairsCalculator => {
  return new SevenPairsCalculator(new PlayerHand(tiles));
};

const terminalsAndHonorsCalculator = (tiles: string): SevenPairsCalculator => {
  return new TerminalsAndHonorsCalculator(new PlayerHand(tiles));
};

test(`七対子`, () => {
  expect(sevenPairsCalculator("3m4m5m2p4p7p1s1s1s7s8s9snw").calculateShanten()).toBe(5);
  expect(sevenPairsCalculator("3m3m5m2p2p7p1s1s7s7s7s7snw").calculateShanten()).toBe(2);
  expect(sevenPairsCalculator("3m3m2p2p4p4p1s1s7s7s9sewnw").calculateShanten()).toBe(1);
  expect(sevenPairsCalculator("3m3m2p2p4p4p1s1s7s7s9s9snw").calculateShanten()).toBe(0);
});

test(`国士無双`, () => {
  expect(terminalsAndHonorsCalculator("1m9m1p9p1s9sewswwwnwwdgdrd").calculateShanten()).toBe(0); // 13面待ち
  expect(terminalsAndHonorsCalculator("1m2m1p9p1s9sewswwwnwwdgdrd").calculateShanten()).toBe(1);
  expect(terminalsAndHonorsCalculator("1m1m1p9p1s9sewswwwnwwdgdrd").calculateShanten()).toBe(0); // 雀頭あり
  expect(terminalsAndHonorsCalculator("1m1m1p1p1s9sewswwwnwwdgdrd").calculateShanten()).toBe(1); // 重複複数あり
});

test(`シャンテン`, () => {
  // 面子としては8シャンテン(面子、ターツ何もなし)だが、国士として6シャンテン
  calcTest("1m4m7m1p4p7p1s4s7snwswwdrd", 6);
});

test(`シャンテン2`, () => {
  calcTest("1m2m3m1p3p4s4s4snwnwswwdrd", 2);
});

test(`シャンテン3`, () => {
  calcTest("3m4m5m2p4p7p1s1s1s7s8s9snw", 1);
});

test(`シャンテン4`, () => {
  calcTest("2m2m4m6m8m1p1p3p6s7srdrdrd", 2);
});

test(`シャンテン5`, () => {
  calcTest("2m5m6m8m8m1p3p5p6p7p1s5s6s", 2);
});

test(`シャンテン6`, () => {
  calcTest("1m2m2m3m8m8m5p6p7p9p7s8sew", 2);
});

test(`シャンテン7`, () => {
  calcTest("1m1m1m4m5m6m7m8m2p3p4p5p9p", 1);
});

test(`シャンテン8`, () => {
  calcTest("1m1m1m2m3m4m4m4m5m6m6m7m9m", 1);
});

test(`シャンテン9`, () => {
  calcTest("4m5m6m9m9m1p6p6p7p9p2s6s9s", 3);
});

test(`シャンテン10`, () => {
  calcTest("1m1m1m2m3m4m5m6m7m8m9m9m9m", 0);
});

test(`シャンテン11`, () => {
  calcTest("3m4m8m8m2p4p7p8p9p1s2s6s7s", 2);
});

test(`シャンテン12`, () => {
  calcTest("3m4m7m8m2p4p7p8p9p1s2s6s7s", 3);
});

test(`シャンテン13`, () => {
  calcTest("3m4m7m8m2p4p7p8p9p1s4s9sew", 3);
});

test(`シャンテン14`, () => {
  calcTest("1m1m1m1m2m3m3m4m4m9m1p2s4s", 2);
});

test(`シャンテン15`, () => {
  calcTest("2m3m3m2p3p1s2s3snwnwwdwdwd", 1);
});

test(`シャンテン16`, () => {
  calcTest("2m3m4m4m4m5m6m1s2s3snwnwnw", 0);
});

test(`シャンテン17`, () => {
  calcTest("1m1m1m2m3m4m1s2s3sewnwnwnw", 0);
});

test(`シャンテン18`, () => {
  calcTest("1m3m4m5m1s2s3s1p2p3pnwnwnw", 0);
});

test(`シャンテン19`, () => {
  const hand = new PlayerHand("1m1m1m1m2m3m3m4m4m9m1p2s4s");
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(2);

  hand.removeTiles(["1m", "1m", "1m", "1m"]);
  hand.openMentsuList.push(new AnKanMentsu("1m"));
  hand.drawTile(new DrawTile("2m"));
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(1);
});

test(`シャンテン20`, () => {
  const hand = new PlayerHand("1m1m1m1m2m2m3m3m4m4m2s4s6s");
  hand.removeTiles(["1m", "1m", "1m", "1m"]);
  hand.openMentsuList.push(new AnKanMentsu("1m"));
  hand.drawTile(new DrawTile("2s"));
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(0);
});

// 以下は、総当たりで求めた正しい値と、以前の実装（貪欲法）の値がずれていた手（親リポジトリの scripts/shanten-check.ts で検出）

test(`シャンテン21：対子を先に取ると、塔子2つにする分け方を見逃す`, () => {
  // 正しい分け方：678s（面子）、68p・89p（塔子）→ 4シャンテン。8p8p を対子にすると 6p・9p が浮いて5シャンテンになる
  calcTest("6m9m3p6p8p8p9p6s7s8swwgdrd", 4);
});

test(`シャンテン22：雀頭がないときは、面子と塔子を合わせて4つまでしか数えない`, () => {
  // 123m（面子）、45p・78p・45s・78s（塔子4つ）。雀頭がないので数えられる塔子は3つまで → 3シャンテン
  calcTest("1m2m3m4p5p7p8p4s5s7s8sewrd", 3);
});

test(`シャンテン23`, () => {
  calcTest("1m2m4m5m5p6p7p1s4s5s7s8sgd", 3);
});

test(`シャンテン24`, () => {
  calcTest("5m5m9m2p3p3p5p2s2s2s5s6s7s", 1);
});

test(`シャンテン25`, () => {
  calcTest("4m5m6m8m2p4p6p8p2s3s4s5s6s", 2);
});

// 種（seed）から決まった乱数列を返す関数（線形合同法）。テストで結果を固定するために使う
const seededRandom = (seed: number) => {
  let state = seed;
  return (): number => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
};

test(`ランダムな1000手で、引き算方式と足し算方式が同じ値になる`, () => {
  const random = seededRandom(1);
  const allTiles = GameTable.initializeTiles();

  for (let i = 0; i < 1000; i++) {
    const tiles = GameTable.shuffleTiles(allTiles, random).slice(0, 13);
    const sub = new SubShantenCalculator(new PlayerHand(tiles)).calculateShanten();
    const add = new AddShantenCalculator(new PlayerHand(tiles)).calculateShanten();

    expect(add, Tile.sortTiles(kindsOf(tiles)).join("")).toBe(sub);
  }
});

test(`国士無双も、ツモ牌を含めた手牌全体で数える`, () => {
  // 么九牌12種と 2m（1シャンテン）。13種目の 中 をツモると、2m を捨てればテンパイなので 0 になる
  const hand = new PlayerHand("1m9m1p9p1s9sewswwwnwwdgd2m");
  hand.drawTile(new DrawTile("rd"));

  expect(new TerminalsAndHonorsCalculator(hand).calculateShanten()).toBe(0);
});

// 打牌前（ツモのあと、ポン・チーのあと）の手牌は、手牌全体で数える
// その値は「最善の打牌をしたあとのシャンテン数」で、和了していれば -1 になる

test(`和了牌をツモると、-1（和了）になる`, () => {
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew");
  hand.drawTile(new DrawTile("ew"));

  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(-1);
  expect(new AddShantenCalculator(hand).calculateShanten()).toBe(-1);
});

test(`有効牌をツモると、打牌後の値（1つ少ない値）になる`, () => {
  // 123m 456m 789m 12p ew（1シャンテン）に 3p をツモると、ew を捨ててテンパイ
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2pewsw");
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(1);

  hand.drawTile(new DrawTile("3p"));
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(0);
  expect(new AddShantenCalculator(hand).calculateShanten()).toBe(0);
});

test(`ポンの直後（ツモ牌のない11枚）は、牌の並び順に左右されない`, () => {
  // 1m をポンしたあとの手：234m 567m 123p 9s ew。9s か ew を捨てれば単騎待ちのテンパイ（0）
  const hand = new PlayerHand("1m1m2m3m4m5m6m7m1p2p3p9sew");
  hand.removeTiles(["1m", "1m"]);
  hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));

  // 以前は「末尾の1枚をツモ牌とみなして外す」ので、末尾が 3p だと 123p が崩れて 1 になっていた
  const lastIs3p = ["9s", "ew", "2m", "3m", "4m", "5m", "6m", "7m", "1p", "2p", "3p"] as const;
  hand.setTableTiles(tableTilesFromKinds(lastIs3p));
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(0);

  hand.setTableTiles(tableTilesFromKinds([...lastIs3p].reverse()));
  expect(new SubShantenCalculator(hand).calculateShanten()).toBe(0);
});

test(`七対子は、同じ牌4枚を対子2つと数えない（牌の種類が7種未満なら、その分を足す）`, () => {
  // 対子3つ（1m・2m・3m）、種類4つ → 6 - 3 + (7 - 4) = 6
  expect(sevenPairsCalculator("1m1m1m1m2m2m2m2m3m3m3m3m4m").calculateShanten()).toBe(6);
});
