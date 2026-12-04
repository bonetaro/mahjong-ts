import type { PlayerDrawTiles } from "../models/PlayerDrawTiles.js";
import type { 牌 } from "../types/MahjongTypes.js";
import { logger } from "./logging.js";
import { CustomError } from "./CustomError.js";

export class Validator {
  static isValidAllTiles(tiles: 牌[]): boolean {
    if (tiles.length !== 136) {
      logger.error("tiles count is NOT 136");
      return false;
    }

    const group = Object.groupBy(tiles, (t) => t);
    if (!Validator.isValidFourByTileType(group)) {
      const wrongs = Object.entries(group)
        .filter(([, sameTiles]) => sameTiles.length !== 4)
        .map(([tile]) => tile);
      logger.error("count per tile type is NOT 4", wrongs);
      return false;
    }

    if (Object.keys(group).length !== 34) {
      logger.error("tile type count is NOT 34", group);
      return false;
    }

    return true;
  }

  static isValidFourByTileType(group: { [key: string]: 牌[] }) {
    return Object.keys(group).every((key) => group[key].length === 4);
  }

  static isValidPlayerDrawTilesList(playerDrawTilesList: PlayerDrawTiles[], kingsTiles: 牌[]): boolean {
    const tiles = playerDrawTilesList
      .map((playerDrawTiles) => playerDrawTiles.hand.tiles.concat(playerDrawTiles.drawTiles))
      .flatMap((x) => x)
      .concat(kingsTiles);

    const group = Object.groupBy(tiles, (t) => t);
    const wrong = Object.entries(group)
      .filter(([, sameTiles]) => sameTiles.length !== 4)
      .map(([tile]) => tile);
    if (wrong.length > 0) {
      throw new CustomError({
        wrong: wrong.sort(),
        group: group,
      });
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
