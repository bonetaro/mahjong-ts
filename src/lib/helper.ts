import { CustomError } from "./CustomError.js";

export class Helper {
  // switch の default に置く。すべての case を書けば、ここに来る値の型は never になる
  // case を書き忘れると、残った型を never に渡すことになり、コンパイルエラーになる（網羅性チェック）
  static assertNever(value: never): never {
    throw new CustomError({ message: "想定していない値", value });
  }

  static isRangeNumber = (input: string | number, max: number, min = 0) => min <= Number(input) && Number(input) <= max;

  static isInt = (x: unknown): boolean => !isNaN(Number(x)) && Number(x) % 1 === 0;

  static includes<T extends U, U>(arr: ReadonlyArray<T>, el: U): el is T {
    return arr.includes(el as T);
  }

  // 組み合わせ。要素の型 T がそのまま戻り値に流れるので、呼び出し側でキャストしなくてよい
  static combination = <T>(arr: readonly T[], k: number): T[][] => {
    if (arr.length < k) {
      return [];
    }

    arr = [...new Set(arr)]; // 重複を除く（Set は最初に出てきた順を保つ）

    const returnArray: T[][] = [];

    if (k === 1) {
      for (let i = 0; i < arr.length; i++) {
        returnArray[i] = [arr[i]];
      }
    } else {
      for (let i = 0; i < arr.length - k + 1; i++) {
        const row = Helper.combination(arr.slice(i + 1), k - 1);

        for (let j = 0; j < row.length; j++) {
          returnArray.push([arr[i]].concat(row[j]));
        }
      }
    }

    return returnArray;
  };
}
