import type { PlayerDrawTiles } from "../models/PlayerDrawTiles.js";
import type { 卓牌 } from "../types/MahjongTypes.js";
import { logger } from "./logging.js";
import { CustomError } from "./CustomError.js";

const AllTilesCount = 136;

export class Validator {
  // 山の牌として正しいか：136枚で、番号が重ならない（136枚が1枚ずつある）
  // 番号は 0〜135 しか作れないので、136枚で重ならなければ、34種4枚ずつ・赤3枚もそろっている
  static isValidAllTiles(tiles: readonly 卓牌[]): boolean {
    if (tiles.length !== AllTilesCount) {
      logger.error("tiles count is NOT 136");
      return false;
    }

    const duplicated = Validator.duplicatedIds(tiles);
    if (duplicated.length > 0) {
      logger.error("same tile appears twice", duplicated);
      return false;
    }

    return true;
  }

  // 2回以上出てくる番号
  static duplicatedIds(tiles: readonly 卓牌[]): number[] {
    const seen = new Set<number>();
    const duplicated = new Set<number>();
    for (const tile of tiles) {
      if (seen.has(tile.id)) {
        duplicated.add(tile.id);
      }
      seen.add(tile.id);
    }
    return [...duplicated];
  }

  // チートモードで、配牌・ツモ牌・王牌を合わせたものに、同じ牌が2回出てこないか
  static isValidPlayerDrawTilesList(playerDrawTilesList: PlayerDrawTiles[], kingsTiles: readonly 卓牌[]): boolean {
    const tiles = playerDrawTilesList.flatMap((playerDrawTiles) => playerDrawTiles.toTiles()).concat(kingsTiles);

    const duplicated = Validator.duplicatedIds(tiles);
    if (duplicated.length > 0) {
      throw new CustomError({ message: "同じ牌が2回出てくる", duplicated });
    }

    return true;
  }

  static isValidPlayerDrawTiles(playerDrawTiles: PlayerDrawTiles, less: boolean): boolean {
    if (playerDrawTiles.hand.tiles.length !== 13) {
      throw new CustomError(playerDrawTiles.hand);
    }

    const drawTilesCount = less ? 17 : 18;
    if (playerDrawTiles.drawTiles.length !== drawTilesCount) {
      throw new CustomError(playerDrawTiles.drawTiles);
    }

    return true;
  }
}
