import { KingsWall } from "./KingsWall.js";
import { AllTableTiles, notationOf, sortTableTiles } from "./TableTile.js";
import { Wall } from "./Wall.js";
import { CustomError } from "../lib/CustomError.js";
import { Validator } from "../lib/Validator.js";
import { logger } from "../lib/logging.js";
import type { Random } from "../lib/Random.js";
import type { 卓牌 } from "../types/MahjongTypes.js";

export class GameTable {
  private _walls: Wall[] = []; //牌の山
  private _kingsWall: KingsWall | undefined; // 王牌。山を分けるときに作るので、それまでは undefined
  protected _washedTiles: 卓牌[] = [];

  // 洗牌した136枚を受け取る（洗牌するなら shuffled。乱数をここで作らない）
  constructor(washedTiles: 卓牌[]) {
    this._washedTiles = washedTiles;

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

  get washedTiles(): 卓牌[] {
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

  drawTiles(num: number): 卓牌[] {
    return [...Array(num)].map(() => this.pickTile());
  }

  pickTile(): 卓牌 {
    return this.findWallWithTiles(this._walls.find((wall) => wall.tilesCount > 0)).pickTile();
  }

  // 山の最後の牌を取り出す。カンのときに利用する
  popTile(): 卓牌 {
    return this.findWallWithTiles(this._walls.findLast((wall) => wall.tilesCount > 0)).popTile();
  }

  // find・findLast は見つからないと undefined を返す。山が尽きたときは、linqts の First・Last と同じく例外にする
  private findWallWithTiles(wall: Wall | undefined): Wall {
    if (!wall) {
      throw new CustomError("牌の残っている山がない");
    }

    return wall;
  }

  // 136枚を洗牌した卓。乱数は外から受け取る（種から作った乱数なら、同じ山になる）
  static shuffled(random: Random): GameTable {
    logger.debug("洗牌");
    return new GameTable(GameTable.shuffleTiles(GameTable.initializeTiles(), random));
  }

  // Fisher–Yates 法で洗牌する。元の配列は書き換えず、新しい配列を返す
  // random は 0 以上 1 未満を返す関数。既定値は持たない（隠れた Math.random を使わない）
  static shuffleTiles<T>(tiles: readonly T[], random: Random): T[] {
    const shuffled = [...tiles];

    // 後ろから順に、まだ決まっていない範囲（0〜i）から1枚選んで、i 番目と入れ替える
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled;
  }

  // 136枚（卓の牌）を並べる。洗牌する前の並び
  static initializeTiles(): 卓牌[] {
    return [...AllTableTiles];
  }
}

// チートモードの山。洗牌した牌から、指定した牌を抜き出して積み直すのに使う
export class CheatTable {
  constructor(public washedTiles: 卓牌[]) {}

  drawTiles(num: number): 卓牌[] {
    return [...Array(num)].map(() => this.drawTile());
  }

  drawTile(): 卓牌 {
    const tile = this.washedTiles.shift();
    if (!tile) {
      throw new CustomError({ washedTiles: this.washedTiles });
    }

    return tile;
  }

  // 同じ面（種類と赤）の牌を1枚抜き出して返す。指定された牌は別の手牌から作った牌なので、番号ではなく面で探す
  takeTile(tile: 卓牌): 卓牌 {
    const notation = notationOf(tile);
    const taken = this.washedTiles.find((candidate) => notationOf(candidate) === notation);
    if (taken === undefined) {
      throw new CustomError({ tile: notation, washedTiles: sortTableTiles(this.washedTiles).map(notationOf) });
    }

    this.washedTiles.splice(this.washedTiles.indexOf(taken), 1);
    return taken;
  }
}
