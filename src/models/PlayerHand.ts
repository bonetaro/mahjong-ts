import { AnKanMentsu, type IMentsu } from "./Mentsu.js";
import { type DrawTile, Tile, TileKinds } from "./Tile.js";
import { CustomError } from "../lib/CustomError.js";
import { SubShantenCalculator } from "../lib/calculator/ShantenCalculator.js";
import type { 牌 } from "../types/MahjongTypes.js";

export class PlayerHand {
  private _tiles: 牌[];
  private _openMentsuList: IMentsu[] = [];
  private _drawingTile: DrawTile | null = null;

  constructor(hand: PlayerHand);
  constructor(tile?: string);
  constructor(tiles?: 牌[]);
  constructor(something?: string | 牌[] | PlayerHand) {
    this._tiles = [];

    if (Array.isArray(something)) {
      const tiles: 牌[] = something;

      if (tiles.length > 0 && tiles.length !== 13) {
        throw new CustomError("hand tiles count must be 13", tiles);
      }

      this._tiles = tiles;
    } else if (typeof something === "string") {
      this._tiles = PlayerHand.parse(something);
    } else if (something instanceof PlayerHand) {
      this._tiles = [...something.tiles];
      this.openMentsuList = [...something.openMentsuList];
      // drawTile は手牌に牌を足すので使わない。ツモ牌は上で写した手牌にすでに入っている
      this._drawingTile = something.drawingTile;
    }
  }

  get tiles(): Array<牌> {
    return this._tiles;
  }

  set tiles(tiles: Array<牌>) {
    this._tiles = tiles;
  }

  get drawingTile(): DrawTile | null {
    return this._drawingTile;
  }

  // 牌をツモる。手牌に足し、ツモ牌として覚える
  // 代入（setter）の形だと、手牌が増えることが読み取れないので、何をするかわかる名前のメソッドにする
  drawTile(tile: DrawTile): void {
    this._drawingTile = tile;
    this.tiles.push(tile.tile);
  }

  // 門前（鳴いていない）か。暗槓は鳴きではないので、暗槓だけなら門前のまま
  // 「面子を1つも出していないか」とは違う（それが必要なら openMentsuList.length == 0 を使う）
  get isMenzen(): boolean {
    return this.openMentsuList.every((mentsu) => mentsu instanceof AnKanMentsu);
  }

  get openMentsuList(): IMentsu[] {
    return this._openMentsuList;
  }

  set openMentsuList(mentsuList: IMentsu[]) {
    this._openMentsuList = mentsuList;
  }

  get status(): string {
    const testList: string[] = [];
    const emojis = Tile.toEmojiArray(this.tiles);
    testList.push(`[${emojis}${Tile.paddingAfter(emojis)}(${this.mojiStatus})]`);

    if (this.openMentsuList.length > 0) {
      testList.push(`副露 [${this.meldStatus}]`);
    }

    testList.push(PlayerHand.toShantenText(this.calculateShanten()));

    return testList.join(" ");
  }

  // 副露（鳴いた面子と暗槓）を並べる。手牌の表示と局の状況（河）の両方で使う
  // 例: "ポン 🀄(🀄)🀄 rd（対面から）  暗槓 🀫🀃 🀃 🀫 nw"。面子の間は、1つの面子の中より広く空ける
  get meldStatus(): string {
    return this.openMentsuList.map((mentsu) => mentsu.status()).join("  ");
  }

  // シャンテン数を表示用の文字にする。計算（calculateShanten）は数のまま返し、言葉にするのは表示の側で行う
  static toShantenText(shanten: number): string {
    if (shanten < 0) return "和了";
    if (shanten === 0) return "テンパイ";
    return `${shanten}シャンテン`;
  }

  // 手牌の文字表記。ツモ牌があれば " | " で区切る（例: "48m 599p 14566s ww nw nw | 9m"）
  // ツモ牌は手牌の最後にある。ポンのあとはツモ牌がない（drawingTile が null）ので区切らない
  get mojiStatus(): string {
    if (this.drawingTile === null) {
      return Tile.toMojiArray(this.tiles);
    }

    return `${Tile.toMojiArray(this.tiles.slice(0, -1))} | ${Tile.toMoji(this.drawingTile.tile)}`;
  }

  static parse(tilesString: string): 牌[] {
    // match は一致しないと（空文字など）null を返すので、空の配列にする
    const strArray = tilesString.match(/.{2}/g) ?? [];

    if (!strArray.every((x) => Tile.isTile(x))) {
      throw new CustomError({ tilesString, strArray });
    }

    if (strArray.length > 0 && strArray.length !== 13) {
      throw new CustomError("hand tiles count must be 13", strArray);
    }

    return strArray.map((x) => Tile.toTile(x));
  }

  discardTile(tile: 牌): void {
    this.removeTile(tile);
    this._drawingTile = null;
  }

  // 先に全部あるか確かめてから取り除く。1枚でも足りなければ例外にし、手牌は変えない
  removeTiles(tiles: 牌[]): void {
    const restTiles = [...this.tiles];

    tiles.forEach((tile) => {
      const index = restTiles.indexOf(tile);
      if (index < 0) {
        throw new CustomError({ tile, removeTiles: tiles, handTiles: this.tiles });
      }

      restTiles.splice(index, 1);
    });

    this.tiles = restTiles;
  }

  removeTile(tile: 牌): void {
    const index = this.tiles.indexOf(tile);
    if (index < 0) {
      throw new CustomError(tile);
    }

    this.tiles.splice(index, 1);
  }

  debugStatus() {
    return {
      tiles: this.tiles.join(""),
      length: this.tiles.length,
      emoji: Tile.toEmojiArray(this.tiles),
      moji2: Tile.toMojiArray(this.tiles),
      furo: this._openMentsuList.map((m) => m.status()).join("|"),
    };
  }

  sortTiles(): Array<牌> {
    return Tile.sortTiles(this.tiles);
  }

  //シャンテン数（向聴数）を計算する
  calculateShanten(): number {
    const shanten = new SubShantenCalculator(this).calculateShanten();
    return shanten;
  }

  // この牌を足した手牌を、新しく作って返す（この手牌は変わらない）。ロンの判定と、ロンしたときの表示に使う
  withTile(tile: 牌): PlayerHand {
    const copy = new PlayerHand(this);
    copy.tiles = [...copy.tiles, tile];
    return copy;
  }

  // 牌を1枚除いた手牌の写し（もとの手牌は変えない）。「この牌を捨てたらテンパイか」を確かめるのに使う
  withoutTile(tile: 牌): PlayerHand {
    const copy = new PlayerHand(this);
    copy.removeTile(tile);
    return copy;
  }

  // 暗槓したあとの手牌の写し（もとの手牌は変えない）。「カンしても待ちが変わらないか」を確かめるのに使う
  withAnkan(tile: 牌): PlayerHand {
    const copy = new PlayerHand(this);
    copy.removeTiles([tile, tile, tile, tile]);
    copy.openMentsuList = [...copy.openMentsuList, new AnKanMentsu(tile)];
    return copy;
  }

  // この牌を足すと和了形になるか
  // 牌を足して和了を考えるのは、牌を捨てたあと（3n+1枚）の手だけ。打牌前（3n+2枚）の手に足すと、余分な1枚があっても和了形に見えてしまう
  canWinWith(tile: 牌): boolean {
    if (this.tiles.length % 3 !== 1) {
      return false;
    }

    return this.withTile(tile).calculateShanten() === -1;
  }

  // 待ち牌（足すと和了形になる牌）。34種を1つずつ足して確かめる
  // 待ち牌を考えるのは、牌を捨てたあと（3n+1枚）の手だけ。打牌前（3n+2枚）は空を返す（canWinWith と同じ）
  // テンパイでなければ待ち牌はないので、34回の計算をせずに空を返す（他家が牌を捨てるたびに3人分を調べるため）
  waitingTiles(): 牌[] {
    if (this.tiles.length % 3 !== 1 || this.calculateShanten() !== 0) {
      return [];
    }

    return TileKinds.filter((tile) => this.canWinWith(tile));
  }
}
