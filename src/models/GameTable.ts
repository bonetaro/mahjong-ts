import { KingsWall } from "./KingsWall.js";
import { Tile } from "./Tile.js";
import { Wall } from "./Wall.js";
import { DragonChars, WindChar, ManduChar, PinduChar, DragonChar, SouduChar, WindChars } from "../constants.js";
import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { Validator } from "../lib/Validator.js";
import { logger } from "../lib/logging.js";
import type { 数牌の色, 牌 } from "../types/MahjongTypes.js";

export class GameTable {
  private _walls: Wall[] = []; //牌の山
  private _kingsWall: KingsWall | undefined; // 王牌。山を分けるときに作るので、それまでは undefined
  protected _washedTiles: 牌[] = [];

  constructor(washedTiles?: 牌[]) {
    if (washedTiles != null) {
      this._washedTiles = washedTiles;
    } else {
      this.washInitializeTiles(GameTable.initializeTiles());
    }

    if (!Validator.isValidAllTiles(this._washedTiles)) {
      throw new CustomError(
        JSON.stringify({
          tiles: this._washedTiles,
          length: this.washedTiles?.length,
        })
      );
    }
  }

  get walls(): Wall[] {
    return this._walls;
  }

  get washedTiles(): Array<牌> {
    return this._washedTiles;
  }

  get restTilesCount(): number {
    return this._walls.reduce((sum, wall) => sum + (wall ? wall.tilesCount : 0), 0);
  }

  get kingsWall(): KingsWall {
    if (this._kingsWall === undefined) {
      throw new CustomError("王牌がまだない");
    }

    return this._kingsWall;
  }

  set kingsWall(kingsWall: KingsWall) {
    this._kingsWall = kingsWall;

    logger.debug("王牌を作成しました");
  }

  makeKingsWall(): void {
    // todo 常に先頭の山(this._walls[0])から14枚を王牌としている
    this.kingsWall = new KingsWall(new Wall(this._walls[0].pickTiles(14)));
  }

  buildWalls(): void {
    // 山を4つにわける
    this._walls = [...Array(4)].map(() => this.buildWall());

    logger.debug("山を積みました");
  }

  buildWall(): Wall {
    // 17 x 2の山(wall)をつくる
    return new Wall(
      [...Array(17 * 2)].map(() => {
        const tile = this._washedTiles.shift();
        if (!tile) {
          throw new Error();
        }

        return tile;
      })
    );
  }

  drawTiles(num: number): Array<牌> {
    return [...Array(num)].map(() => this.pickTile());
  }

  pickTile(): 牌 {
    return this.findWallWithTiles(this._walls.find((wall) => wall.tilesCount > 0)).pickTile();
  }

  // 山の最後の牌を取り出す。カンのときに利用する
  popTile(): 牌 {
    return this.findWallWithTiles(this._walls.findLast((wall) => wall.tilesCount > 0)).popTile();
  }

  // find・findLast は見つからないと undefined を返す。山が尽きたときは、linqts の First・Last と同じく例外にする
  private findWallWithTiles(wall: Wall | undefined): Wall {
    if (!wall) {
      throw new CustomError("牌の残っている山がない");
    }

    return wall;
  }

  washInitializeTiles(tiles: 牌[]): void {
    this._washedTiles = GameTable.shuffleTiles(tiles);

    logger.debug("洗牌");
  }

  // Fisher–Yates 法で洗牌する。元の配列は書き換えず、新しい配列を返す
  // random はテストで結果を固定するために差し替えられる（0 以上 1 未満を返す関数）
  static shuffleTiles(tiles: 牌[], random: () => number = Math.random): 牌[] {
    const shuffled = [...tiles];

    // 後ろから順に、まだ決まっていない範囲（0〜i）から1枚選んで、i 番目と入れ替える
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled;
  }

  static initializeTiles(): Array<牌> {
    // 34種を1枚ずつ並べる
    const tiles = [
      ...GameTable.initializeSuits(ManduChar),
      ...GameTable.initializeSuits(PinduChar),
      ...GameTable.initializeSuits(SouduChar),
      ...GameTable.initializeHonors(),
    ];

    // 4枚ずつにする
    return [...tiles, ...tiles, ...tiles, ...tiles];
  }

  // 数牌を初期化
  static initializeSuits(color: 数牌の色): Array<牌> {
    // 長さ 9 の配列を作り、添字 i（0〜8）から数（1〜9）の牌を作る
    return Array.from({ length: 9 }, (_, i) => {
      const n = i + 1;

      switch (color) {
        case ManduChar:
          return Tile.toManzu(n + color);
        case PinduChar:
          return Tile.toPinzu(n + color);
        case SouduChar:
          return Tile.toSouzu(n + color);
        default:
          return Helper.assertNever(color);
      }
    });
  }

  // 字牌を初期化
  static initializeHonors(): Array<牌> {
    const tiles: Array<牌> = [];
    tiles.push(...GameTable.initializeKazehai());
    tiles.push(...GameTable.initializeSangenpai());

    return tiles;
  }

  static initializeKazehai(): Array<牌> {
    return WindChars.map((c) => Tile.toKazehai(`${c}${WindChar}`));
  }

  static initializeSangenpai(): Array<牌> {
    return DragonChars.map((c) => Tile.toSangenpai(`${c}${DragonChar}`));
  }
}

export class CheatTable {
  constructor(public washedTiles: 牌[]) {}

  drawTiles(num: number): Array<牌> {
    return [...Array(num)].map(() => this.drawTile());
  }

  drawTile(): 牌 {
    const tile = this.washedTiles.shift();
    if (!tile) {
      throw new CustomError({ washedTiles: this.washedTiles });
    }

    return tile;
  }

  removeTile(tile: 牌): void {
    const index = this.washedTiles.indexOf(tile);
    if (index < 0) {
      throw new CustomError({ tile, washedTiles: Tile.sortTiles(this.washedTiles) });
    }

    this.washedTiles.splice(index, 1);
  }
}
