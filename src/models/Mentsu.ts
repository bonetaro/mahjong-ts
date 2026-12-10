import type { 卓牌, 牌, 面子like, 槓子like, 刻子like, 順子like, PlayerDirection, 数牌, 塔子like } from "../types/MahjongTypes.js";
import { CustomError } from "../lib/CustomError.js";
import { Tile } from "./Tile.js";
import { kindsOf, tableTilesFromKinds } from "./TableTile.js";

// 副露（鳴いた面子と暗槓）を、変わらないデータに写したもの。出来事（GameEvent）に載せたり、保存したりするのに使う
// クラスのオブジェクトではなくデータなので、そのまま JSON にできる。表示は cli の meldText がこのデータから作る
export type MeldSnapshot =
  | { readonly kind: "ankan"; readonly tile: 牌 }
  | { readonly kind: "pon" | "daiminkan" | "kakan"; readonly tile: 牌; readonly from: PlayerDirection }
  | { readonly kind: "chi"; readonly tile: 数牌; readonly tatsu: 塔子like };

// 副露のデータに、面子をつくる卓の牌（鳴いた牌が先）を足したもの。出来事（和了）に載せ、赤い5を表示できるようにする
// 交差型なので、そのまま MeldSnapshot としても使える（役の判定などは種類だけを見る）
export type TableMeld = MeldSnapshot & { readonly tableTiles: readonly 卓牌[] };

export interface IMentsu {
  // 種類の並び（ルールの判定に使う）
  get tiles(): 牌[];

  // 面子をつくる卓の牌（実物の1枚ずつ）
  get tableTiles(): readonly 卓牌[];

  toSnapshot(): MeldSnapshot;
  toTableMeld(): TableMeld;
}

export abstract class Mentsu<T extends 面子like> implements IMentsu {
  protected _tiles: 牌[];
  private readonly _tableTiles: readonly 卓牌[];

  // tableTiles は、面子をつくる卓の牌。省略したら種類から仮の牌を作る（テストのとき）
  // 渡されたら、種類が面子と同じかを確かめる
  constructor(
    public mentsu: T,
    tableTiles?: readonly 卓牌[]
  ) {
    this._tiles = mentsu;
    this._tableTiles = tableTiles ?? tableTilesFromKinds(mentsu);

    if (Tile.sortTiles(kindsOf(this._tableTiles)).join() !== Tile.sortTiles(mentsu).join()) {
      throw new CustomError({ message: "面子と卓の牌の種類が合わない", mentsu, tableTiles: this._tableTiles });
    }
  }

  get tiles(): 牌[] {
    return this._tiles;
  }

  get tableTiles(): readonly 卓牌[] {
    return this._tableTiles;
  }

  abstract toSnapshot(): MeldSnapshot;

  // データに、卓の牌を足したもの
  toTableMeld(): TableMeld {
    return { ...this.toSnapshot(), tableTiles: this.tableTiles };
  }

  static isKanMentsu(values: unknown[]): values is 槓子like {
    return values.length === 4 && values.every((v) => Tile.isTile(v)) && values.every((v) => v === values[0]);
  }

  static isKoutsuMentsu(values: unknown[]): values is 刻子like {
    return values.length === 3 && values.every((v) => Tile.isTile(v)) && values.every((v) => v === values[0]);
  }

  // 同じ色の数牌がすべてか（配列の長さは見ない）
  private static isSameColorSuits(tiles: readonly 牌[]): tiles is readonly 数牌[] {
    const [first] = tiles;
    return Tile.isSuits(first) && tiles.every((tile) => Tile.isSuits(tile) && Tile.isSameColor(first, tile));
  }

  // 塔子（両面・辺張・嵌張）か。長さと中身を確かめてから、2枚のタプル型に絞る
  static isTatsu(tiles: readonly 牌[]): tiles is 塔子like {
    if (tiles.length !== 2 || !Mentsu.isSameColorSuits(tiles)) {
      return false;
    }

    const [first, second] = Tile.sortTiles([...tiles]).map((tile) => new Tile(tile).toSuitsTile().value);

    // todo 実装不十分
    return second === first + 1 || second === first + 2;
  }

  // 順子のメンツか。順子は英語でRun。長さと中身を確かめてから、3枚のタプル型に絞る
  static isRunMentsu(tiles: readonly 牌[]): tiles is 順子like {
    if (tiles.length !== 3 || !Mentsu.isSameColorSuits(tiles)) {
      return false;
    }

    const [first, second, third] = Tile.sortTiles([...tiles]).map((tile) => new Tile(tile).toSuitsTile().value);

    return second === first + 1 && third === first + 2;
  }
}

export interface OpenMentsu {
  get calledTile(): 牌;
  get fromPlayerDirection(): PlayerDirection;
}

// 明槓の種類。大明槓（捨て牌をカン）か、加槓（ポンした明刻に1枚足す）か
// 槓子になったあとでは見分けられないので、作るときに決める
export type MinKanKind = "daiminkan" | "kakan";

abstract class KanMentsu extends Mentsu<槓子like> {
  constructor(tile: 牌, tableTiles?: readonly 卓牌[]) {
    const tiles = [tile, tile, tile, tile];

    if (Mentsu.isKanMentsu(tiles)) {
      super(tiles, tableTiles);
    } else {
      throw new CustomError(tiles);
    }
  }
}

abstract class KoutsuMentsu extends Mentsu<刻子like> {
  constructor(tile: 牌, tableTiles?: readonly 卓牌[]) {
    const tiles = [tile, tile, tile];

    if (Mentsu.isKoutsuMentsu(tiles)) {
      super(tiles, tableTiles);
    } else {
      throw new CustomError(tiles);
    }
  }
}

// 暗槓
export class AnKanMentsu extends KanMentsu {
  constructor(tile: 牌, tableTiles?: readonly 卓牌[]) {
    super(tile, tableTiles);
  }

  toSnapshot(): MeldSnapshot {
    return { kind: "ankan", tile: this.tiles[0] };
  }
}

// 暗刻
export class AnKouMentsu extends KoutsuMentsu {
  constructor(tile: 牌) {
    super(tile);
  }

  // 暗刻は手牌の中の面子で、副露にはならない（さらさない）ので、データに写すことはない
  toSnapshot(): MeldSnapshot {
    throw new CustomError({ message: "暗刻は副露にならない", tile: this.tiles[0] });
  }
}

// 鳴き順子（チー面子）。上家からしか鳴けないので、fromDirectionは上家固定
export class ChiMentsu extends Mentsu<順子like> implements OpenMentsu {
  constructor(
    public readonly calledTile: 数牌,
    public readonly tatsu: 塔子like,
    tableTiles?: readonly 卓牌[]
  ) {
    // タプルを展開して配列リテラルを作ると、[数牌, 数牌, 数牌] のタプル型になる
    super([calledTile, ...tatsu], tableTiles);
  }

  toSnapshot(): MeldSnapshot {
    return { kind: "chi", tile: this.calledTile, tatsu: this.tatsu };
  }

  get fromPlayerDirection(): PlayerDirection {
    return "toTheLeft";
  }
}

// 明刻
export class MinKouMentsu extends KoutsuMentsu implements OpenMentsu {
  constructor(
    public readonly calledTile: 牌,
    public readonly fromPlayerDirection: PlayerDirection,
    tableTiles?: readonly 卓牌[]
  ) {
    super(calledTile, tableTiles);
  }

  toSnapshot(): MeldSnapshot {
    return { kind: "pon", tile: this.calledTile, from: this.fromPlayerDirection };
  }
}

// 明槓
export class MinKanMentsu extends KanMentsu implements OpenMentsu {
  private _calledTile: 牌;
  private _fromPlayerDirection: PlayerDirection;

  constructor(
    calledTile: 牌,
    fromPlayerDirection: PlayerDirection,
    public readonly kind: MinKanKind = "daiminkan",
    tableTiles?: readonly 卓牌[]
  ) {
    super(calledTile, tableTiles);

    this._calledTile = calledTile;
    this._fromPlayerDirection = fromPlayerDirection;
  }

  get calledTile(): 牌 {
    return this._calledTile;
  }

  get fromPlayerDirection(): PlayerDirection {
    return this._fromPlayerDirection;
  }

  toSnapshot(): MeldSnapshot {
    return { kind: this.kind, tile: this.calledTile, from: this.fromPlayerDirection };
  }
}
