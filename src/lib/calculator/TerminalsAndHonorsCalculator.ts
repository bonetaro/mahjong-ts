import { Tile } from "../../models/Tile.js";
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

    // 通常手・七対子と同じく、手牌全体で数える（打牌前の14枚なら、和了で -1 になる）
    const groupingTiles = Object.groupBy(this.hand.tiles, (t) => t);
    for (const sameTiles of Object.values(groupingTiles)) {
      if (Tile.isTerminalOrHonourTile(sameTiles[0])) {
        count += 1;
        hasHead = hasHead || sameTiles.length > 1;
      }
    }

    return 13 - (count + (hasHead ? 1 : 0));
  }
}
