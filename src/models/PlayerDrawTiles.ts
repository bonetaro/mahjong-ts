import { PlayerHand } from "./PlayerHand.js";
import { CustomError } from "../lib/CustomError.js";
import type { 牌 } from "../types/MahjongTypes.js";

export class PlayerDrawTiles {
  constructor(
    public hand = new PlayerHand(),
    public drawTiles: 牌[] = []
  ) {
    const group = Object.groupBy(this.hand.tiles, (t) => t);

    const overTiles = Object.values(group)
      .filter((sameTiles) => sameTiles.length > 4)
      .map((sameTiles) => sameTiles[0]);

    if (overTiles.length > 0) {
      throw new CustomError({
        message: "over 4 tiles",
        obj: overTiles,
      });
    }
  }

  toTiles(): 牌[] {
    return this.hand.tiles.concat(this.drawTiles);
  }
}
