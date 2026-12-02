import { BaseShantenCalculator } from "./IShantenCalculator.js";
import { HandTilesParser } from "./HandTilesParser.js";

// 七対子のシャンテン数計算
export class SevenPairsCalculator extends BaseShantenCalculator {
  calculateShanten(parser?: HandTilesParser): number {
    parser ??= new HandTilesParser(this.hand);

    // 面子を1つでも出していたら（暗槓を含む）七対子は作れない。門前かどうか（isMenzen）ではない
    if (this.hand.openMentsuList.length > 0) {
      return Infinity;
    }

    // 七対子は「違う種類の対子7つ」。同じ牌4枚は対子1つとしか数えない（pairsList も種類ごとに1つ）
    // 牌の種類が7種未満なら、足りない種類を持ってくる必要があるので、その分を足す
    const kindsCount = new Set(this.hand.rawTiles).size;
    return 6 - parser.pairsList.length + Math.max(0, 7 - kindsCount);
  }
}
