import type { PlayerHand } from "../../models/PlayerHand.js";
import type { IShantenCalculator } from "./IShantenCalculator.js";
import { BaseNormalShantenCalculator } from "./BaseNormalShantenCalculator.js";

// 引き算方式
export class SubShantenCalculator extends BaseNormalShantenCalculator {
  calculate(shuntsuCount: number, koutsuCount: number, pairCount: number, tatsuCount: number): number {
    const { mentsu, hasHead, usableTatsu } = this.countUsableBlocks(shuntsuCount, koutsuCount, pairCount, tatsuCount);

    // 8 - (面子数 × 2) - 塔子数 - 雀頭（あれば1）
    return 8 - mentsu * 2 - usableTatsu - (hasHead ? 1 : 0);
  }
}

// 足し算方式
export class AddShantenCalculator extends BaseNormalShantenCalculator {
  calculate(shuntsuCount: number, koutsuCount: number, pairCount: number, tatsuCount: number): number {
    const { mentsu, hasHead, usableTatsu } = this.countUsableBlocks(shuntsuCount, koutsuCount, pairCount, tatsuCount);

    // 4面子1雀頭の5つの枠それぞれが、あと何枚で埋まるかを足す
    // 面子の枠は 0、塔子の枠は 1、何もない枠は 2。雀頭の枠は、対子があれば 0、なければ 1（浮き牌に重ねる）
    const nums: number[] = [];

    for (let i = 0; i < mentsu; i++) {
      nums.push(0);
    }

    for (let i = 0; i < usableTatsu; i++) {
      nums.push(1);
    }

    for (let i = 0; i < 4 - mentsu - usableTatsu; i++) {
      nums.push(2);
    }

    nums.push(hasHead ? 0 : 1);

    // 全部埋まると和了（-1）なので、1 を引く
    return nums.reduce((sum, num) => sum + num, 0) - 1;
  }
}

const calculatorMap = {
  sub: SubShantenCalculator,
  add: AddShantenCalculator,
};

export type CalculatorType = keyof typeof calculatorMap;

export class ReadyCalculatorFactory {
  static factory(key: CalculatorType, hand: PlayerHand): IShantenCalculator {
    return new calculatorMap[key](hand);
  }
}
