import { List } from "linqts";
import { Tile } from "../../models/index.js";
import { BaseShantenCalculator } from "./IShantenCalculator.js";

// 国士無双のシャンテン数計算
export class TerminalsAndHonorsCalculator extends BaseShantenCalculator {
  calculateShanten(): number {
    let count = 0;
    let hasHead = false;

    // 面子を1つでも出していたら（暗槓を含む）国士無双は作れない。門前かどうか（isMenzen）ではない
    if (this.hand.openMentsuList.length > 0) {
      return Infinity;
    }

    // 通常手・七対子と同じく、ツモ牌を除いた手牌で数える
    const groupingTiles = new List(this.hand.rawTiles).GroupBy((t) => t);
    for (const tile in groupingTiles) {
      if (Tile.isTerminalOrHonourTile(tile)) {
        count += 1;
        hasHead = hasHead || groupingTiles[tile].length > 1;
      }
    }

    return 13 - (count + (hasHead ? 1 : 0));
  }
}
