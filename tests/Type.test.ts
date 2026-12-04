import { expect, expectTypeOf, test } from "vitest";
import * as Constants from "../src/constants.js";
import { Tile } from "../src/models/Tile.js";
import type { 対子like, 牌, 刻子like, 槓子like } from "../src/types/MahjongTypes.js";

test("1m is Suits", () => {
  expect(Tile.isSuits("1m")).toBe(true);
});

test("1p is Suits", () => {
  expect(Tile.isSuits("1p")).toBe(true);
});

test("1s is Suits", () => {
  expect(Tile.isSuits("1s")).toBe(true);
});

test("1n is NOT Suits", () => {
  expect(Tile.isSuits("1n")).toBe(false);
});

test("0m is NOT Suits", () => {
  expect(Tile.isSuits("0m")).toBe(false);
});

test("s is NOT Suits", () => {
  expect(Tile.isSuits("s")).toBe(false);
});

test("3m is Manzu", () => {
  expect(Tile.isManzu("3m")).toBe(true);
});

test("5p is Pinzu", () => {
  expect(Tile.isPinzu("5p")).toBe(true);
});

test("9s is Souzu", () => {
  expect(Tile.isSouzu("9s")).toBe(true);
});

test(`${Constants.WindChars.join(" ")} is 東南西北`, () => {
  const result = Constants.WindChars.every((c) => Tile.isKazehai(`${c}${Constants.WindChar}`));
  expect(result).toBe(true);
});

test(`${Constants.DragonChars.join(" ")} is 白發中`, () => {
  const result = Constants.DragonChars.every((c) => Tile.isSangenpai(`${c}${Constants.DragonChar}`));
  expect(result).toBe(true);
});

test("The next of 1p is 2p.", () => {
  expect(Tile.nextTile("1p")).toBe("2p");
});

test("The next of 7s is 8s.", () => {
  expect(Tile.nextTile("7s")).toBe("8s");
});

test("The next of 9m is 1m.", () => {
  expect(Tile.nextTile("9m")).toBe("1m");
});

test("The next of 9s is 1s.", () => {
  expect(Tile.nextTile("9s")).toBe("1s");
});

test("The next of ew is sw.", () => {
  expect(Tile.nextTile("ew")).toBe("sw");
});

test("The next of nw is ew.", () => {
  expect(Tile.nextTile("nw")).toBe("ew");
});

test("The next of gd is rd.", () => {
  expect(Tile.nextTile("gd")).toBe("rd");
});

test("The next of rd is wd.", () => {
  expect(Tile.nextTile("rd")).toBe("wd");
});

// ここから型の実験。expectTypeOf で「この型はこうなる」を確かめる
// expectTypeOf は実行時には何もしない。型チェック（npm run typecheck）で、型が違えばエラーになる

// テンプレートリテラル型と infer で、文字列の先頭の数字と残りを取り出す
type Digits = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Rest<T extends string> = T extends `${Digits}${infer U}` ? U : never;
type First<T extends string> = T extends `${infer U}${Rest<T>}` ? U : never;

test("先頭が数字の文字列は、先頭の数字と残りに分けられる", () => {
  expectTypeOf<Rest<"123">>().toEqualTypeOf<"23">();
  expectTypeOf<First<"123">>().toEqualTypeOf<"1">();
});

test("先頭が数字でない文字列は、never になる", () => {
  expectTypeOf<Rest<"abc">>().toBeNever();
  expectTypeOf<First<"abc">>().toBeNever();
});

// タプル型の n 番目の要素を infer で取り出し、同じ牌かどうかで関数の型を変える
type FirstElementInTwo<T extends 対子like> = T extends [infer U, 牌] ? U : unknown;
type SecondElementInTwo<T extends 対子like> = T extends [牌, infer U] ? U : unknown;

type is対子Func<T extends 対子like> =
  FirstElementInTwo<T> extends SecondElementInTwo<T>
    ? SecondElementInTwo<T> extends 牌
      ? (values: unknown[]) => boolean
      : (values: unknown[]) => false
    : (values: unknown[]) => false;

test("対子：2つの要素を取り出し、同じ牌なら boolean を返す関数の型になる", () => {
  expectTypeOf<FirstElementInTwo<["3m", "2m"]>>().toEqualTypeOf<"3m">();
  expectTypeOf<SecondElementInTwo<["1m", "3m"]>>().toEqualTypeOf<"3m">();

  expectTypeOf<is対子Func<["2m", "2m"]>>().toEqualTypeOf<(values: unknown[]) => boolean>();
  expectTypeOf<is対子Func<["2m", "1m"]>>().toEqualTypeOf<(values: unknown[]) => false>();
});

type FirstElementInThree<T extends 刻子like> = T extends [infer U, 牌, 牌] ? U : unknown;
type SecondElementInThree<T extends 刻子like> = T extends [牌, infer U, 牌] ? U : unknown;
type ThirdElementInThree<T extends 刻子like> = T extends [牌, 牌, infer U] ? U : unknown;

type is刻子Func<T extends 刻子like> =
  FirstElementInThree<T> extends SecondElementInThree<T>
    ? SecondElementInThree<T> extends ThirdElementInThree<T>
      ? ThirdElementInThree<T> extends 牌
        ? (values: unknown[]) => boolean
        : (values: unknown[]) => false
      : (values: unknown[]) => false
    : (values: unknown[]) => false;

test("刻子：3つの要素を取り出し、全部同じ牌なら boolean を返す関数の型になる", () => {
  expectTypeOf<FirstElementInThree<["3m", "2m", "1m"]>>().toEqualTypeOf<"3m">();
  expectTypeOf<FirstElementInThree<["2m", "1m", "3m"]>>().toEqualTypeOf<"2m">();
  expectTypeOf<SecondElementInThree<["1m", "3m", "2m"]>>().toEqualTypeOf<"3m">();
  expectTypeOf<ThirdElementInThree<["3m", "2m", "1m"]>>().toEqualTypeOf<"1m">();

  expectTypeOf<is刻子Func<["1m", "1m", "1m"]>>().toEqualTypeOf<(values: unknown[]) => boolean>();
  expectTypeOf<is刻子Func<["1m", "1m", "2m"]>>().toEqualTypeOf<(values: unknown[]) => false>();
});

type FirstElementInFour<T extends 槓子like> = T extends [infer U, 牌, 牌, 牌] ? U : unknown;
type SecondElementInFour<T extends 槓子like> = T extends [牌, infer U, 牌, 牌] ? U : unknown;
type ThirdElementInFour<T extends 槓子like> = T extends [牌, 牌, infer U, 牌] ? U : unknown;
type FourthElementInFour<T extends 槓子like> = T extends [牌, 牌, 牌, infer U] ? U : unknown;

type is槓子Func<T extends 槓子like> =
  FirstElementInFour<T> extends SecondElementInFour<T>
    ? SecondElementInFour<T> extends ThirdElementInFour<T>
      ? ThirdElementInFour<T> extends FourthElementInFour<T>
        ? FourthElementInFour<T> extends 牌
          ? (values: unknown[]) => boolean
          : (values: unknown[]) => false
        : (values: unknown[]) => false
      : (values: unknown[]) => false
    : (values: unknown[]) => false;

test("槓子：4つの要素を取り出し、全部同じ牌なら boolean を返す関数の型になる", () => {
  expectTypeOf<FirstElementInFour<["4m", "3m", "2m", "1m"]>>().toEqualTypeOf<"4m">();
  expectTypeOf<FirstElementInFour<["2m", "4m", "1m", "3m"]>>().toEqualTypeOf<"2m">();
  expectTypeOf<SecondElementInFour<["1m", "3m", "4m", "2m"]>>().toEqualTypeOf<"3m">();
  expectTypeOf<SecondElementInFour<["3m", "4m", "2m", "1m"]>>().toEqualTypeOf<"4m">();

  expectTypeOf<is槓子Func<["1m", "1m", "1m", "1m"]>>().toEqualTypeOf<(values: unknown[]) => boolean>();
  expectTypeOf<is槓子Func<["1m", "1m", "1m", "2m"]>>().toEqualTypeOf<(values: unknown[]) => false>();
});

// 型ガード：true を返したら、引数の型が 対子like に絞られる
const isToitsuTiles = (tiles: string[]): tiles is 対子like => Tile.isSuits(tiles[0]) && tiles[0] === tiles[1];

test("型ガードが true なら、string[] が 対子like に絞られる", () => {
  const twoStrings = ["3m", "3m"];
  expectTypeOf(twoStrings).toEqualTypeOf<string[]>();

  expect(isToitsuTiles(twoStrings)).toBe(true);
  if (isToitsuTiles(twoStrings)) {
    expectTypeOf(twoStrings).toEqualTypeOf<対子like>();
  }

  expect(isToitsuTiles(["3m", "sz"])).toBe(false);
});

test("南（sw）の判定", () => {
  expect(Tile.isSouth("sw")).toBe(true);
  expect(Tile.isKazehai("sw")).toBe(true);
  expect(Tile.isSouth("ew")).toBe(false);
  expect(Tile.isSouth("1s")).toBe(false);
});

test("sortTiles は、渡された配列を書き換えない", () => {
  const tiles = Tile.parse("3m1m2m");

  expect(Tile.sortTiles(tiles)).toEqual(["1m", "2m", "3m"]);
  expect(tiles).toEqual(["3m", "1m", "2m"]);
});
