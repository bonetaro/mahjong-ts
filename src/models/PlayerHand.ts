import { AnKanMentsu, type IMentsu } from "./Mentsu.js";
import { Tile, TileKinds } from "./Tile.js";
import { chooseOfKind, type DrawTile, kindsOf, parseTableTiles, someTileOf, sortTableTiles } from "./TableTile.js";
import { CustomError } from "../lib/CustomError.js";
import { SubShantenCalculator } from "../lib/calculator/ShantenCalculator.js";
import type { 卓牌, 牌 } from "../types/MahjongTypes.js";

// 手牌。中身は卓の牌（1枚ずつ区別する）で持ち、ルールの判定には種類の並び（tiles）を渡す
export class PlayerHand {
  private _tiles: 卓牌[];
  private _openMentsuList: IMentsu[] = [];
  private _drawingTile: DrawTile | null = null;

  constructor(hand: PlayerHand);
  constructor(tile?: string);
  constructor(tiles?: readonly 卓牌[]);
  constructor(something?: string | readonly 卓牌[] | PlayerHand) {
    this._tiles = [];

    if (typeof something === "string") {
      this._tiles = PlayerHand.parse(something);
    } else if (something instanceof PlayerHand) {
      this._tiles = [...something.tableTiles];
      this.openMentsuList = [...something.openMentsuList];
      // drawTile は手牌に牌を足すので使わない。ツモ牌は上で写した手牌にすでに入っている
      this._drawingTile = something.drawingTile;
    } else if (something !== undefined) {
      if (something.length > 0 && something.length !== 13) {
        throw new CustomError("hand tiles count must be 13", something);
      }

      this._tiles = [...something];
    }
  }

  // 種類の並び（ルールの判定に使う）。呼ぶたびに作る写しなので、書き換えても手牌は変わらない
  // 書き換えようとしたら型の誤りになるように、readonly にする。手牌を変えるのは、このクラスのメソッドだけ
  get tiles(): readonly 牌[] {
    return kindsOf(this._tiles);
  }

  // 卓の牌の並び（実物の1枚ずつ）
  get tableTiles(): readonly 卓牌[] {
    return this._tiles;
  }

  // 卓の牌を入れ替える（判定のための手牌を作るときなど。枚数は確かめない）
  setTableTiles(tiles: readonly 卓牌[]): void {
    this._tiles = [...tiles];
  }

  get drawingTile(): DrawTile | null {
    return this._drawingTile;
  }

  // 牌をツモる。手牌に足し、ツモ牌として覚える
  // 代入（setter）の形だと、手牌が増えることが読み取れないので、何をするかわかる名前のメソッドにする
  // 書き方（"1m"）から作ったツモ牌（テスト用）は、手牌と重ならない番号に振り直す
  // 山から配る通常の流れでは番号は重ならない。テストで手牌を文字列から作ると、山の牌と番号が重なることがある（それは許す）
  drawTile(tile: DrawTile): void {
    const drawn = tile.withNumberAvoiding(this._tiles);
    this._drawingTile = drawn;
    this._tiles.push(drawn.tableTile);
  }

  // 牌を手牌に足す（配牌のとき）
  addTiles(tiles: readonly 卓牌[]): void {
    this._tiles.push(...tiles);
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

  // 手牌の文字列（"1m2m0m…"。赤い5は 0）を卓の牌にする。13枚か、空でなければ例外
  static parse(tilesString: string): 卓牌[] {
    const tiles = parseTableTiles(tilesString);

    if (tiles.length > 0 && tiles.length !== 13) {
      throw new CustomError("hand tiles count must be 13", tilesString);
    }

    return tiles;
  }

  // 牌を捨てる（どの1枚かは、まだ種類で選ぶ）。捨てた卓の牌を返す
  // ツモった牌と同じ種類ならツモった牌を（ツモ切り）、そうでなければ赤でない牌を先に捨てる
  discardTile(tile: 牌): 卓牌 {
    const drawn = this._drawingTile?.tableTile;
    const isDrawnInHand = drawn !== undefined && this._tiles.some((inHand) => inHand.id === drawn.id);
    const discarded = drawn !== undefined && isDrawnInHand && drawn.kind === tile ? drawn : this.chooseTile(tile);

    this.removeTableTile(discarded);
    this._drawingTile = null;
    return discarded;
  }

  // 種類ごとに1枚ずつ選んで取り除き、取り除いた卓の牌を返す（鳴き・カンのとき）。赤でない牌を先に使う
  // 先に全部あるか確かめてから取り除く。1枚でも足りなければ例外にし、手牌は変えない
  removeTiles(tiles: readonly 牌[]): 卓牌[] {
    const restTiles = [...this._tiles];

    const removed = tiles.map((tile) => {
      const chosen = chooseOfKind(restTiles, tile);
      if (chosen === undefined) {
        throw new CustomError({ tile, removeTiles: tiles, handTiles: this.tiles });
      }

      restTiles.splice(restTiles.indexOf(chosen), 1);
      return chosen;
    });

    this._tiles = restTiles;
    return removed;
  }

  removeTile(tile: 牌): 卓牌 {
    const chosen = this.chooseTile(tile);
    this.removeTableTile(chosen);
    return chosen;
  }

  // この種類の牌を1枚選ぶ。なければ例外
  private chooseTile(tile: 牌): 卓牌 {
    const chosen = chooseOfKind(this._tiles, tile);
    if (chosen === undefined) {
      throw new CustomError(tile);
    }
    return chosen;
  }

  // この1枚（番号で探す）を取り除く
  private removeTableTile(tile: 卓牌): void {
    const index = this._tiles.findIndex((inHand) => inHand.id === tile.id);
    if (index < 0) {
      throw new CustomError({ message: "手牌にない牌", tile });
    }

    this._tiles.splice(index, 1);
  }

  debugStatus() {
    return {
      tiles: this.tiles.join(""),
      length: this._tiles.length,
      emoji: Tile.toEmojiArray(this.tiles),
      moji2: Tile.toMojiArray(this.tiles),
      furo: this._openMentsuList.map((m) => m.status()).join("|"),
    };
  }

  // 手牌を並べる（種類の順、同じ種類なら赤を先）
  sortTiles(): void {
    this._tiles = sortTableTiles(this._tiles);
  }

  //シャンテン数（向聴数）を計算する
  calculateShanten(): number {
    const shanten = new SubShantenCalculator(this).calculateShanten();
    return shanten;
  }

  // この牌を足した手牌を、新しく作って返す（この手牌は変わらない）。ロンの判定に使う
  // 判定のための手牌なので、足すのは仮の1枚（someTileOf）でよい
  withTile(tile: 牌): PlayerHand {
    const copy = new PlayerHand(this);
    copy.setTableTiles([...copy.tableTiles, someTileOf(tile)]);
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
    if (this._tiles.length % 3 !== 1) {
      return false;
    }

    return this.withTile(tile).calculateShanten() === -1;
  }

  // 待ち牌（足すと和了形になる牌）。34種を1つずつ足して確かめる
  // 待ち牌を考えるのは、牌を捨てたあと（3n+1枚）の手だけ。打牌前（3n+2枚）は空を返す（canWinWith と同じ）
  // テンパイでなければ待ち牌はないので、34回の計算をせずに空を返す（他家が牌を捨てるたびに3人分を調べるため）
  waitingTiles(): 牌[] {
    if (this._tiles.length % 3 !== 1 || this.calculateShanten() !== 0) {
      return [];
    }

    return TileKinds.filter((tile) => this.canWinWith(tile));
  }
}
