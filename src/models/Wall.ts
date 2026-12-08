import type { 卓牌 } from "../types/MahjongTypes.js";
import { CustomError } from "../lib/CustomError.js";

export class Wall {
  private _tiles: 卓牌[];

  constructor(tiles: Array<卓牌>) {
    this._tiles = tiles;
  }

  get tiles(): 卓牌[] {
    return this._tiles;
  }

  get tilesCount(): number {
    return this._tiles.length;
  }

  splitHalf(tiles: 卓牌[]): [卓牌[], 卓牌[]] {
    const half = Math.floor(tiles.length / 2);

    return [tiles.slice(0, half), tiles.slice(half)];
  }

  // 山の中のとあるポジションの牌
  tile(num: number): 卓牌 {
    return this._tiles[num];
  }

  pickTiles(num: number): Array<卓牌> {
    // 長さ num の配列を作り、要素ごとに1枚ずつ取る
    return Array.from({ length: num }, () => this.pickTile());
  }

  // shift・pop は配列が空なら undefined を返す。山が空なのに取ることは起きないはずなので、例外にする
  pickTile(): 卓牌 {
    const tile = this._tiles.shift();
    if (tile === undefined) {
      throw new CustomError("山に牌が残っていない");
    }

    return tile;
  }

  popTile(): 卓牌 {
    const tile = this._tiles.pop();
    if (tile === undefined) {
      throw new CustomError("山に牌が残っていない");
    }

    return tile;
  }

  pushTile(tile: 卓牌): void {
    this._tiles.push(tile);
  }
}
