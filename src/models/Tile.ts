import * as Constants from "../constants.js";
import type { 牌種, 牌, 四風牌, 白, 發, 中, 三元牌, 字牌, 数牌の数, 東, 南, 西, 北, 萬子牌, 筒子牌, 索子牌, 数牌, 数牌の色 } from "../types/MahjongTypes.js";
import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { TileType } from "./TileType.js";

// 34種の牌の並び（萬子1〜9、筒子1〜9、索子1〜9、風牌4種、三元牌3種）。シャンテン数計算で手牌を「種類ごとの枚数」の配列にするときの添字や、待ち牌を探すときに使う
// テンプレートリテラルに as const を付けると、string ではなく "1m" などのリテラル型として推論される
export const TileKinds: readonly 牌[] = [
  ...([Constants.ManduChar, Constants.PinduChar, Constants.SouduChar] as const).flatMap((color) =>
    ([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((num) => `${num}${color}` as const)
  ),
  ...Constants.WindChars.map((char) => `${char}${Constants.WindChar}` as const),
  ...Constants.DragonChars.map((char) => `${char}${Constants.DragonChar}` as const),
];

export class Tile {
  type: 牌種;

  constructor(public readonly tile: 牌) {
    // 2文字目が牌種の文字か、型ガードで確かめてから入れる
    const type = tile[1];
    if (!Helper.includes(Constants.TileTypeSort, type)) {
      throw new CustomError({ message: "牌種の文字ではない", tile });
    }

    this.type = type;
  }

  static parse(tilesString: string): 牌[] {
    // match は一致しないと（空文字など）null を返すので、空の配列にする
    const strArray = tilesString.match(/.{2}/g) ?? [];

    if (!strArray.every((x) => Tile.isTile(x))) {
      throw new CustomError({ tilesString, strArray });
    }

    return strArray.map((x) => Tile.toTile(x));
  }

  static toTile(value: unknown): 牌 {
    if (Tile.isTile(value)) return value;
    throw new Error(`${value} NOT 牌`);
  }

  static toKazehai(value: unknown): 四風牌 {
    if (Tile.isKazehai(value)) return value;
    throw new Error(`${value} NOT 風牌`);
  }

  // 席や場の番号（0 が東）を風牌にする。自風（東家なら東）と場風（東場なら東）に使う
  static windOf(index: number): 四風牌 {
    return Tile.toKazehai(`${Constants.WindChars[index]}${Constants.WindChar}`);
  }

  static toSangenpai(value: unknown): 三元牌 {
    if (Tile.isSangenpai(value)) return value;
    throw new Error(`${value} NOT 三元牌`);
  }

  // 1文字目を、型ガードで確かめてから取り出す（as unknown as で型をごまかさない）
  // 数牌の数は "1"〜"9" の文字なので、数に直してから確かめる
  toSuitsTile(): SuitsTile {
    const value = Number(this.tile[0]);
    if (Tile.isSuits(this.tile) && Helper.includes(Constants.Digits, value)) {
      return new SuitsTile(this, value);
    }

    throw new CustomError({ message: "数牌ではない", tile: this.tile });
  }

  toDragonTile(): DragonTile {
    const value = this.tile[0];
    if (Tile.isSangenpai(this.tile) && Helper.includes(Constants.DragonChars, value)) {
      return new DragonTile(this, value);
    }

    throw new CustomError({ message: "三元牌ではない", tile: this.tile });
  }

  toWindTile(): WindTile {
    const value = this.tile[0];
    if (Tile.isKazehai(this.tile) && Helper.includes(Constants.WindChars, value)) {
      return new WindTile(this, value);
    }

    throw new CustomError({ message: "風牌ではない", tile: this.tile });
  }

  static toManzu(value: unknown): 萬子牌 {
    if (Tile.isManzu(value)) return value;
    throw new Error(`${value} NOT 萬子牌`);
  }

  static toPinzu(value: unknown): 筒子牌 {
    if (Tile.isPinzu(value)) return value;
    throw new Error(`${value} NOT 筒子牌`);
  }

  static toSouzu(value: unknown): 索子牌 {
    if (Tile.isSouzu(value)) return value;
    throw new Error(`${value} NOT 索子牌`);
  }

  static toSuits(value: unknown): 数牌 {
    if (Tile.isSuits(value)) return value;
    throw new Error(`${value} NOT 数牌`);
  }

  static isTile(value: unknown): value is 牌 {
    return Tile.isSuits(value) || Tile.isHonours(value);
  }

  static isManzu(value: unknown): value is 萬子牌 {
    return typeof value === "string" && new RegExp(`^[1-9]${Constants.ManduChar}$`, "g").test(value);
  }

  static isPinzu(value: unknown): value is 筒子牌 {
    return typeof value === "string" && new RegExp(`^[1-9]${Constants.PinduChar}$`, "g").test(value);
  }

  static isSouzu(value: unknown): value is 索子牌 {
    return typeof value === "string" && new RegExp(`^[1-9]${Constants.SouduChar}$`, "g").test(value);
  }

  /**
   * 数牌か
   * @param value
   * @returns
   */
  static isSuits(value: unknown): value is 数牌 {
    return Tile.isManzu(value) || Tile.isPinzu(value) || Tile.isSouzu(value);
  }

  static isEast(value: unknown): value is 東 {
    return value === `${Constants.EastWindChar}${Constants.WindChar}`;
  }

  static isSouth(value: unknown): value is 南 {
    return value === `${Constants.SouthWindChar}${Constants.WindChar}`;
  }

  static isWest(value: unknown): value is 西 {
    return value === `${Constants.WestWindChar}${Constants.WindChar}`;
  }

  static isNorth(value: unknown): value is 北 {
    return value === `${Constants.NorthWindChar}${Constants.WindChar}`;
  }

  static isKazehai(value: unknown): value is 四風牌 {
    return Tile.isEast(value) || Tile.isSouth(value) || Tile.isWest(value) || Tile.isNorth(value);
  }

  static isHaku(value: unknown): value is 白 {
    return value === `${Constants.WhiteDragonChar}${Constants.DragonChar}`;
  }

  static isHatsu(value: unknown): value is 發 {
    return value === `${Constants.GreenDragonChar}${Constants.DragonChar}`;
  }

  static isChun(value: unknown): value is 中 {
    return value === `${Constants.RedDragonChar}${Constants.DragonChar}`;
  }

  static isSangenpai(value: unknown): value is 三元牌 {
    return Tile.isHaku(value) || Tile.isHatsu(value) || Tile.isChun(value);
  }

  static isHonours(value: unknown): value is 字牌 {
    return Tile.isKazehai(value) || Tile.isSangenpai(value);
  }

  static isTerminalOrHonourTile(value: unknown): boolean {
    if (Tile.isTile(value)) {
      if (Tile.isSuits(value)) {
        const suits = new Tile(value).toSuitsTile();
        return suits.value === 1 || suits.value === 9;
      } else {
        return Tile.isHonours(value);
      }
    }

    throw new CustomError({ message: "牌ではない", value });
  }

  static isSameColor(tile: 数牌, tile2: 数牌): boolean {
    const color = tile[1];
    const color2 = tile2[1];

    return color === color2;
  }

  static nextTile(pai: 牌): 牌 {
    if (Tile.isSuits(pai)) {
      const tile = new Tile(pai).toSuitsTile();
      const nextNumber = tile.value + 1;
      return Tile.toSuits(`${nextNumber === 10 ? 1 : nextNumber}${tile.color}`);
    } else if (Tile.isKazehai(pai)) {
      const value = new Tile(pai).toWindTile().value;
      const nextIndex = (Constants.WindChars.indexOf(value) + 1) % Constants.WindChars.length;
      return `${Constants.WindChars[nextIndex]}${Constants.WindChar}`;
    } else if (Tile.isSangenpai(pai)) {
      const value = new Tile(pai).toDragonTile().value;
      const nextIndex = (Constants.DragonChars.indexOf(value) + 1) % Constants.DragonChars.length;
      return `${Constants.DragonChars[nextIndex]}${Constants.DragonChar}`;
    } else {
      throw new Error(pai);
    }
  }

  // 並べ替えた新しい配列を返す。toSorted は元の配列を書き換えない（sort は書き換える）
  static sortTiles = (tiles: 牌[]): 牌[] => {
    // 1つ目のキー：牌種（2文字目）の順
    const typeOrder = (x: 牌): number => Constants.TileTypeSort.indexOf(new Tile(x).type);

    // 2つ目のキー：牌種の中の順（数牌は数字、風牌は東南西北、三元牌は白發中）
    const valueOrder = (x: 牌): number => {
      const tile = new Tile(x);

      if (Tile.isSuits(x)) return tile.toSuitsTile().value;
      if (Tile.isKazehai(x)) return Constants.WindChars.indexOf(tile.toWindTile().value);
      if (Tile.isSangenpai(x)) return Constants.DragonChars.indexOf(tile.toDragonTile().value);
      throw new Error(x);
    };

    // 牌種で比べ、同じ牌種（差が 0）なら牌種の中の順で比べる
    return tiles.toSorted((a, b) => typeOrder(a) - typeOrder(b) || valueOrder(a) - valueOrder(b));
  };

  // 牌の絵文字は1マス幅として扱われるのに、絵は1マスからはみ出して描かれる。そのため後ろに半角スペースを置いて、はみ出す分の場所にする
  // 🀄 だけは標準で絵文字として2マス幅で表示されるので、スペースは要らない
  static paddingAfter(text: string): string {
    return text.endsWith("🀄") ? "" : " ";
  }

  // 表示用の文字列を並べてつなぐ。間には、直前の文字列に応じたスペース（paddingAfter）を挟む
  static joinEmojis(parts: string[]): string {
    return parts.map((part, index) => (index === 0 ? part : `${Tile.paddingAfter(parts[index - 1])}${part}`)).join("");
  }

  // 絵文字のあとに、はみ出し用のスペース（paddingAfter）を付ける。例: "🀇 " "🀄"
  static toPaddedEmoji(tile: 牌): string {
    const emoji = Tile.toEmoji(tile);
    return `${emoji}${Tile.paddingAfter(emoji)}`;
  }

  // 鳴いた牌は横向きにする代わりに「( )」で囲む。例: "(🀇 )" "(🀄)"
  static toCalledEmoji(tile: 牌): string {
    return `(${Tile.toPaddedEmoji(tile)})`;
  }

  static toEmojiArray(values: Array<牌>): string {
    return Tile.joinEmojis(values.map((v) => Tile.toEmoji(v)));
  }

  static toEmoji(value: 牌, hide = false): string {
    const manzuList = ["🀇", "🀈", "🀉", "🀊", "🀋", "🀌", "🀍", "🀎", "🀏"];
    const pinzuList = ["🀙", "🀚", "🀛", "🀜", "🀝", "🀞", "🀟", "🀠", "🀡"];
    const souzuList = ["🀐", "🀑", "🀒", "🀓", "🀔", "🀕", "🀖", "🀗", "🀘"];
    // satisfies は値の型を変えずに「この形を満たしているか」だけを確かめる。文字が1つ欠けていればコンパイルエラーになる
    const kazehaiList = { e: "🀀", s: "🀁", w: "🀂", n: "🀃" } satisfies Record<(typeof Constants.WindChars)[number], string>;
    const sangenpaiList = { w: "🀆", g: "🀅", r: "🀄" } satisfies Record<(typeof Constants.DragonChars)[number], string>;
    const hideTile = "🀫";

    if (hide) {
      return hideTile;
    }

    if (Tile.isManzu(value)) {
      return manzuList[Number(value[0]) - 1];
    } else if (Tile.isPinzu(value)) {
      return pinzuList[Number(value[0]) - 1];
    } else if (Tile.isSouzu(value)) {
      return souzuList[Number(value[0]) - 1];
    } else if (Tile.isKazehai(value)) {
      return kazehaiList[new Tile(value).toWindTile().value];
    } else if (Tile.isSangenpai(value)) {
      return sangenpaiList[new Tile(value).toDragonTile().value];
    } else {
      return "?";
    }
  }

  // 並びを保ったまま、続いている同じ種類の数牌をまとめて書く（例: "11112233449m 24s 7p"）。字牌は1枚ずつ書く
  static toMojiArray(values: Array<牌>): string {
    const groups: string[] = [];
    let previous: 牌 | null = null;

    for (const value of values) {
      const continues = previous !== null && Tile.isSuits(previous) && Tile.isSuits(value) && Tile.isSameColor(previous, value);
      const last = groups.at(-1);

      if (continues && last !== undefined) {
        // 直前のまとまりの種類の文字（末尾）の前に数字を差し込む
        groups[groups.length - 1] = `${last.slice(0, -1)}${value[0]}${value[1]}`;
      } else {
        groups.push(Tile.toMoji(value));
      }

      previous = value;
    }

    return groups.join(" ");
  }

  static toMoji(value: 牌): string {
    const tile = new Tile(value);
    if (Tile.isSuits(value)) {
      return value;
    } else if (Tile.isKazehai(value)) {
      const index = Constants.WindChars.indexOf(tile.toWindTile().value);
      return `${Constants.WindChars[index]}${Constants.WindChar}`;
    } else if (Tile.isSangenpai(value)) {
      const index = Constants.DragonChars.indexOf(tile.toDragonTile().value);
      return `${Constants.DragonChars[index]}${Constants.DragonChar}`;
    } else {
      return "?";
    }
  }

  static toEmojiMoji(tile: 牌): string {
    return `${Tile.toPaddedEmoji(tile)}(${Tile.toMoji(tile)})`;
  }
}

export class SuitsTile extends Tile {
  constructor(
    tile: Tile,
    public readonly value: 数牌の数
  ) {
    super(tile.tile);
  }

  get color(): 数牌の色 {
    if (TileType.isSuitsType(this.type)) {
      return this.type;
    }

    throw new CustomError({ message: "数牌ではない", tile: this.tile });
  }
}

export class WindTile extends Tile {
  constructor(
    tile: Tile,
    public readonly value: (typeof Constants.WindChars)[number]
  ) {
    super(tile.tile);
  }
}

export class DragonTile extends Tile {
  constructor(
    tile: Tile,
    public readonly value: (typeof Constants.DragonChars)[number]
  ) {
    super(tile.tile);
  }
}

export class DrawTile extends Tile {
  constructor(
    tile: 牌,
    public readonly kingsTile = false
  ) {
    super(tile);
  }
}

export class DiscardTile extends Tile {
  constructor(
    tile: 牌,
    public reach = false,
    public meld = false
  ) {
    super(tile);
  }
}
