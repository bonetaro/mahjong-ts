import type { 卓牌, 牌, 面子like, 槓子like, 刻子like, 順子like, PlayerDirection, 数牌, 塔子like } from "../types/MahjongTypes.js";
import { CustomError } from "../lib/CustomError.js";
import { Tile } from "./Tile.js";
import { kindsOf, tableTilesFromKinds } from "./TableTile.js";
import { PlayerDirectionNames } from "../constants.js";

// 副露（鳴いた面子と暗槓）を、変わらないデータに写したもの。出来事（GameEvent）に載せたり、保存したりするのに使う
// クラスのオブジェクトではなくデータなので、そのまま JSON にできる。表示するときは meldFromSnapshot で面子に戻す
export type MeldSnapshot =
  | { readonly kind: "ankan"; readonly tile: 牌 }
  | { readonly kind: "pon" | "daiminkan" | "kakan"; readonly tile: 牌; readonly from: PlayerDirection }
  | { readonly kind: "chi"; readonly tile: 数牌; readonly tatsu: 塔子like };

export interface IMentsu {
  // 種類の並び（ルールの判定に使う）
  get tiles(): 牌[];

  // 面子をつくる卓の牌（実物の1枚ずつ）
  get tableTiles(): readonly 卓牌[];

  status(): string;

  toSnapshot(): MeldSnapshot;

  emojiStatus(): string;

  mojiStatus(): string;
}

export abstract class Mentsu<T extends 面子like> implements IMentsu {
  protected _tiles: 牌[];
  private readonly _tableTiles: readonly 卓牌[];

  // tableTiles は、面子をつくる卓の牌。省略したら種類から仮の牌を作る（テストや、出来事から面子を作り直して表示するとき）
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

  // 面子の表示。例: "ポン 🀄(🀄) 🀄 rd（対面から）"、"暗槓 🀫 🀃 🀃 🀫 nw"
  // 手牌の表示と局の状況の両方がここを使うので、書き方を変えるときはここだけを直せばよい
  status(): string {
    return `${this.kindName} ${this.emojiStatus()} ${this.mojiStatus()}${this.fromText()}`;
  }

  // 面子の種類の名前（ポン・チー・大明槓・加槓・暗槓など）
  abstract get kindName(): string;

  abstract toSnapshot(): MeldSnapshot;

  // どこから鳴いたか。鳴いた面子だけが書く（暗槓・暗刻は鳴いていないので空）
  protected fromText(): string {
    return "";
  }

  abstract emojiStatus(): string;

  abstract mojiStatus(): string;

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

// 鳴いた方向の表示。方向は鳴いた人から見たもの（例: "（対面から）"）
const fromDirectionText = (direction: PlayerDirection): string => `（${PlayerDirectionNames[direction]}から）`;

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

  get kindName(): string {
    return "暗槓";
  }

  toSnapshot(): MeldSnapshot {
    return { kind: "ankan", tile: this.tiles[0] };
  }

  emojiStatus(): string {
    return Tile.joinEmojis(this.tiles.map((tile, index) => Tile.toEmoji(tile, index === 0 || index === 3)));
  }

  mojiStatus(): string {
    return Tile.toMoji(this.tiles[0]);
  }
}

// 暗刻
export class AnKouMentsu extends KoutsuMentsu {
  constructor(tile: 牌) {
    super(tile);
  }

  get kindName(): string {
    return "暗刻";
  }

  // 暗刻は手牌の中の面子で、副露にはならない（さらさない）ので、データに写すことはない
  toSnapshot(): MeldSnapshot {
    throw new CustomError({ message: "暗刻は副露にならない", tile: this.tiles[0] });
  }

  emojiStatus(): string {
    return Tile.toEmojiArray(this.tiles);
  }

  mojiStatus(): string {
    return Tile.toMoji(this.tiles[0]);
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

  get kindName(): string {
    return "チー";
  }

  protected override fromText(): string {
    return fromDirectionText(this.fromPlayerDirection);
  }

  emojiStatus(): string {
    return Tile.joinEmojis(this.tiles.map((tile) => (tile === this.calledTile ? Tile.toCalledEmoji(tile) : Tile.toEmoji(tile))));
  }

  mojiStatus(): string {
    return this.tiles.map((tile) => Tile.toMoji(tile)).join("");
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

  get kindName(): string {
    return "ポン";
  }

  toSnapshot(): MeldSnapshot {
    return { kind: "pon", tile: this.calledTile, from: this.fromPlayerDirection };
  }

  protected override fromText(): string {
    return fromDirectionText(this.fromPlayerDirection);
  }

  emojiStatus(): string {
    // 横向きにする（鳴いた）牌の位置：上家から → 左端、対面から → 真ん中、下家から → 右端
    // PlayerDirectionList の番号（席の向きの順番）とは意味が違うので、対応表で書く
    const calledTileIndex = { toTheLeft: 0, opposite: 1, toTheRight: 2, self: -1 }[this.fromPlayerDirection];

    return Tile.joinEmojis([...Array(3)].map((_, index) => (index === calledTileIndex ? Tile.toCalledEmoji(this.calledTile) : Tile.toEmoji(this.calledTile))));
  }

  mojiStatus(): string {
    return Tile.toMoji(this.calledTile);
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

  get kindName(): string {
    return this.kind === "kakan" ? "加槓" : "大明槓";
  }

  toSnapshot(): MeldSnapshot {
    return { kind: this.kind, tile: this.calledTile, from: this.fromPlayerDirection };
  }

  protected override fromText(): string {
    return fromDirectionText(this.fromPlayerDirection);
  }

  emojiStatus(): string {
    // todo 対面から明槓のときの横向きにする牌の位置を確認
    return Tile.joinEmojis(
      this.tiles.map((tile, index) => {
        return (index === 0 && this.fromPlayerDirection === "toTheLeft") ||
          (index === 1 && this.fromPlayerDirection === "opposite") ||
          (index === 3 && this.fromPlayerDirection === "toTheRight")
          ? Tile.toCalledEmoji(tile)
          : Tile.toEmoji(tile);
      })
    );
  }

  mojiStatus(): string {
    return Tile.toMoji(this.tiles[0]);
  }
}

// データ（MeldSnapshot）から面子を作り直す。出来事を受け取った表示の側が、面子の書き方（status）を使えるように
export const meldFromSnapshot = (snapshot: MeldSnapshot): IMentsu => {
  switch (snapshot.kind) {
    case "ankan":
      return new AnKanMentsu(snapshot.tile);
    case "pon":
      return new MinKouMentsu(snapshot.tile, snapshot.from);
    case "daiminkan":
    case "kakan":
      return new MinKanMentsu(snapshot.tile, snapshot.from, snapshot.kind);
    case "chi":
      return new ChiMentsu(snapshot.tile, snapshot.tatsu);
  }
};
