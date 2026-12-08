import { Tile } from "./Tile.js";
import type { Wall } from "./Wall.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import type { 卓牌, 牌 } from "../types/MahjongTypes.js";

// 最初のドラ表示牌の位置（王牌の先頭からの index）。カンドラの表示牌は、その2つ後ろずつ
// 王牌は2段に積んだ牌を1列に並べたもので、表示牌のすぐ後ろ（index + 1）が、その下の段の牌（裏ドラ表示牌）
const FirstIndicatorIndex = 4;

export class KingsWall {
  private _wall: Wall;
  // めくったドラ表示牌の数（最初の1枚と、カンドラ）
  private _revealedCount = 1;
  // 嶺上牌をとった数。とるたびに王牌の先頭が1枚減る（山の最後の牌を後ろに足す）ので、表示牌の位置が1つ前にずれる
  private _pickedCount = 0;

  constructor(wall: Wall) {
    if (wall.tilesCount !== 14) {
      throw new CustomError(`Tiles count is ${wall.tilesCount}. 王牌 is 14 tiles.`);
    }

    this._wall = wall;

    logger.debug(`ドラ: ${this.doras.map((x) => Tile.toEmojiMoji(x)).join(" ")}`);
  }

  // ドラ表示牌の位置は、配列で持たずに、めくった数ととった数から計算する（持つ状態を減らすと、食い違いが起きにくい）
  private get indicatorIndexes(): number[] {
    return Array.from({ length: this._revealedCount }, (_, index) => FirstIndicatorIndex + index * 2 - this._pickedCount);
  }

  // 王牌の牌（14枚）
  get tiles(): readonly 卓牌[] {
    return this._wall.tiles;
  }

  // ドラは、表示牌の種類の次の牌（表示牌が赤い5でも、ドラは6）
  get doras(): 牌[] {
    return this.indicatorIndexes.map((index) => Tile.nextTile(this._wall.tile(index).kind));
  }

  // 裏ドラ（めくった表示牌の下の牌が指す牌。カンドラの下も含む）。和了するまでは誰にも見えない
  get uraDoras(): 牌[] {
    return this.indicatorIndexes.map((index) => Tile.nextTile(this._wall.tile(index + 1).kind));
  }

  // 嶺上牌をとる。引数の tile は、王牌を14枚に保つために足す牌（山の最後の牌）
  // カンドラはめくらない（めくる時期はカンの種類で違うので、局が revealDora を呼ぶ）
  pickTile(tile: 卓牌): 卓牌 {
    this._wall.pushTile(tile);
    this._pickedCount++;
    return this._wall.pickTile();
  }

  // カンドラを1枚めくる
  revealDora(): void {
    this._revealedCount++;
  }
}
