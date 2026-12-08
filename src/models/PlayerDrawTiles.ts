import { PlayerHand } from "./PlayerHand.js";
import { parseTableTiles, type 牌表記 } from "./TableTile.js";
import { CustomError } from "../lib/CustomError.js";
import type { 卓牌 } from "../types/MahjongTypes.js";

const isNotations = (tiles: readonly 牌表記[] | readonly 卓牌[]): tiles is readonly 牌表記[] => tiles.every((tile) => typeof tile === "string");

// チートモードで、ある人の配牌とツモ牌を指定する
// ツモ牌は書き方（"1m"・"0m"）でも、卓の牌でも渡せる。書き方なら、配牌と番号が重ならないように卓の牌にする
export class PlayerDrawTiles {
  public drawTiles: 卓牌[];

  constructor(
    public hand = new PlayerHand(),
    drawTiles: readonly 牌表記[] | readonly 卓牌[] = []
  ) {
    this.drawTiles = isNotations(drawTiles) ? parseTableTiles(drawTiles.join(""), hand.tableTiles) : [...drawTiles];

    const group = Object.groupBy(this.hand.tiles, (t) => t);

    const overTiles = Object.values(group)
      .filter((sameTiles) => sameTiles !== undefined && sameTiles.length > 4)
      .map((sameTiles) => sameTiles?.[0]);

    if (overTiles.length > 0) {
      throw new CustomError({
        message: "over 4 tiles",
        obj: overTiles,
      });
    }
  }

  toTiles(): 卓牌[] {
    return [...this.hand.tableTiles, ...this.drawTiles];
  }
}
