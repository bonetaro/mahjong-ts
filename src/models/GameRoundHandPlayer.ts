import { Tile } from "./Tile.js";
import { DiscardTile, type DrawTile } from "./TableTile.js";
import { PlayerHand } from "./PlayerHand.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import type { PlayerDirection, PlayerIndex, 卓牌, 四風牌, 牌 } from "../types/MahjongTypes.js";
import { judgeYaku, type YakuResult } from "../lib/yaku/Yaku.js";
import { isPlayerIndex } from "../types/MahjongTypeGuards.js";
import { PlayerDirectionList, WindNameList } from "../constants.js";
import type { Person } from "./Person.js";
import { StartingScore } from "./HandSettlement.js";
import type { HandSituation } from "./HandSituation.js";
import type { PaoYaku } from "./GameEvent.js";

// 局の中のプレイヤー（ある人が、この局のこの席に座っている状態）
// 人（Person）を継承せずに持つ。局が変わっても同じ人は同じ Person を指すので、id を写す必要がない
export class GameRoundHandPlayer {
  private _discardTiles: DiscardTile[] = [];
  // 同巡内フリテン（ロンできたのに見逃した）。自分が次に牌を捨てるまで続く。リーチ中は局が終わるまで続く
  private _passedRon = false;
  // リーチしているか。宣言牌でロンされたら取り消す（リーチは成立しない）
  private _riichi = false;
  // ダブルリーチか（第一巡のリーチ）
  private _doubleRiichi = false;
  // 一発の権利。リーチを宣言したら立て、自分が次に牌を捨てたときと、誰かが鳴いたとき（暗槓も含む）に消える
  private _ippatsu = false;
  // 包の人の席。大三元・大四喜を確定させる牌を鳴かせた人（いなければ null）
  private _paoSeat: PlayerIndex | null = null;

  constructor(
    public readonly person: Person,
    public index: number,
    public hand = new PlayerHand(),
    // 局の始まりの持ち点（リーチできるか＝1000点以上あるかに使う）。Game が持ち点の表から渡す
    public readonly startScore = StartingScore
  ) {}

  // id と name は、持っている Person に任せる（委譲）。呼び出し側は player.id・player.name のまま使える
  get id(): string {
    return this.person.id;
  }

  get name(): string {
    return this.person.name;
  }

  // 局の中の席の番号（0 が東家）。出来事（GameEvent）では人をこれで表す
  get seat(): PlayerIndex {
    if (isPlayerIndex(this.index)) {
      return this.index;
    }

    throw new CustomError({ message: "席の番号が0〜3ではない", index: this.index });
  }

  get status(): string {
    return `${this.name}の手牌 ${this.hand.status}${this.isRiichi ? " リーチ" : ""}${this.isFuriten ? " フリテン" : ""}`;
  }

  get isRiichi(): boolean {
    return this._riichi;
  }

  // 宣言牌が河の最後にあるか（宣言牌でロンされたかを見分けるのに使う）
  get isLastDiscardRiichiTile(): boolean {
    return this._discardTiles.at(-1)?.reach === true;
  }

  // 捨て牌フリテン：待ち牌のどれかが自分の河にある（鳴かれて河から消えた牌も含む）
  get isDiscardFuriten(): boolean {
    const discards = this._discardTiles.map((discard) => discard.tile);
    return this.hand.waitingTiles().some((tile) => discards.includes(tile));
  }

  // 自風（東家なら東）
  get seatWind(): 四風牌 {
    return Tile.windOf(this.seat);
  }

  /**
   * この牌で和了したときの役。和了形でないか、役がなければ null（和了できない）
   * ツモなら和了牌は手牌に入っている（ツモ牌）。ロンなら手牌に足して考える
   * ドラは役の有無に関係しないので、和了できるかを確かめるだけなら省略してよい
   */
  judgeWin(winningTile: 牌, method: "tsumo" | "ron", situation: HandSituation): YakuResult | null {
    const tiles = method === "tsumo" ? this.hand.tiles : [...this.hand.tiles, winningTile];

    // 和了の枚数（3n+2枚）でなければ和了形ではない（打牌前の手に、捨て牌を足して考えたときなど）
    if (tiles.length % 3 !== 2) {
      return null;
    }

    return judgeYaku({
      tiles,
      melds: this.hand.openMentsuList.map((mentsu) => mentsu.toSnapshot()),
      winningTile,
      method,
      seatWind: this.seatWind,
      roundWind: situation.roundWind,
      riichi: this.isRiichi,
      doubleRiichi: this._doubleRiichi,
      ippatsu: this._ippatsu,
      firstTurn: this.isFirstTurn(situation),
      doras: situation.doras,
      uraDoras: situation.uraDoras,
      lastTile: situation.restTilesCount === 0,
      rinshan: method === "tsumo" && this.hand.drawingTile?.kingsTile === true,
      chankan: method === "ron" && situation.chankan,
    });
  }

  // フリテンならロンできない（ツモ和了はできる）
  get isFuriten(): boolean {
    return this._passedRon || this.isDiscardFuriten;
  }

  // ロンできたのに見逃した（同巡内フリテンになる。リーチ中なら局が終わるまで）
  passRon(): void {
    this._passedRon = true;
    logger.debug(`${this.name}はロンを見逃したので、${this.isRiichi ? "局が終わるまで" : "次に牌を捨てるまで"}フリテンです`);
  }

  // 河（1人分）。例: "東家 Aさん: [🀇 🀙 1m 1p]"、リーチしていれば "東家 Aさん: [🀇 [🀙 ] 1m [1p]] リーチ"
  get riverStatus(): string {
    return `${this.fullName}: ${this.discardStatus}${this.isRiichi ? " リーチ" : ""}`;
  }

  get discardTiles(): DiscardTile[] {
    return this._discardTiles;
  }

  // 流し満貫か（流局のときに見る）：河の牌がすべて么九牌で、どれも鳴かれていない。自分が鳴いていてもよい
  get isNagashiMangan(): boolean {
    return this._discardTiles.length > 0 && this._discardTiles.every((discard) => Tile.isTerminalOrHonourTile(discard.tile) && !discard.meld);
  }

  get discardStatus(): string {
    let status = "";

    // リーチの宣言牌は [ ]、鳴かれた牌は ( ) で囲む（両方なら ([ ])）
    const emoji = (t: DiscardTile) => {
      const inner = t.reach ? `[${Tile.toPaddedEmoji(t.tile)}]` : t.meld ? Tile.toPaddedEmoji(t.tile) : Tile.toEmoji(t.tile);
      return t.meld ? `(${inner})` : inner;
    };
    const moji = (t: DiscardTile) => {
      const inner = t.reach ? `[${Tile.toMoji(t.tile)}]` : Tile.toMoji(t.tile);
      return t.meld ? `(${inner})` : inner;
    };

    if (this.discardTiles.length > 0) {
      status = Tile.joinEmojis(this.discardTiles.map(emoji));
      status += Tile.paddingAfter(status) + this.discardTiles.map(moji).join(" ");
    }

    return `[${status}]`;
  }

  get windName(): string {
    return `${WindNameList[this.index]}家`;
  }

  get fullName(): string {
    return `${this.windName} ${this.name}`;
  }

  calculateIndex(direction: PlayerDirection): PlayerIndex {
    const index = (this.index + PlayerDirectionList.indexOf(direction)) % PlayerDirectionList.length;
    if (isPlayerIndex(index)) {
      return index;
    }

    throw new CustomError({ message: "席の番号が0〜3にならない", index: this.index, direction });
  }

  // (thisがwhomの)下家
  isRightPlayerOf(whom: GameRoundHandPlayer): boolean {
    return this.index === whom.calculateIndex("toTheRight");
  }

  // (thisがwhomの)対面
  isOppositePlayerOf(whom: GameRoundHandPlayer): boolean {
    return this.index === whom.calculateIndex("opposite");
  }

  // (thisがwhomの)上家
  isLeftPlayerOf(whom: GameRoundHandPlayer): boolean {
    return this.index === whom.calculateIndex("toTheLeft");
  }

  getDirectionOf(whom: GameRoundHandPlayer): PlayerDirection {
    if (this.isLeftPlayerOf(whom)) {
      return "toTheLeft";
    } else if (this.isRightPlayerOf(whom)) {
      return "toTheRight";
    } else if (this.isOppositePlayerOf(whom)) {
      return "opposite";
    } else {
      throw new CustomError(whom);
    }
  }

  init(): void {
    logger.debug(`${this.fullName} GameRoundHandPlayer init`);

    this.hand = new PlayerHand();
    this._discardTiles = [];
    this._passedRon = false;
    this._riichi = false;
    this._doubleRiichi = false;
    this._ippatsu = false;
    this._paoSeat = null;
  }

  debugDiscardStatus() {
    return {
      tiles: this.discardStatus,
      length: this._discardTiles.length,
    };
  }

  // 牌を捨てる。河に置いた牌（ツモ切りか、も持つ）を返す
  discardTile(tile: 卓牌): DiscardTile {
    return this.discard(tile, false);
  }

  // 牌を捨ててリーチする（宣言牌は河で [ ] で囲む）。第一巡ならダブルリーチ。一発の権利を立てる
  declareRiichi(tile: 卓牌, double: boolean): DiscardTile {
    const discard = this.discard(tile, true);
    this._riichi = true;
    this._doubleRiichi = double;
    this._ippatsu = true;
    return discard;
  }

  // 宣言牌でロンされたときに、リーチを取り消す（成立しないので、リーチ棒も出さない）
  cancelRiichi(): void {
    this._riichi = false;
    this._doubleRiichi = false;
    this._ippatsu = false;
  }

  get isDoubleRiichi(): boolean {
    return this._doubleRiichi;
  }

  get isIppatsu(): boolean {
    return this._ippatsu;
  }

  get paoSeat(): PlayerIndex | null {
    return this._paoSeat;
  }

  // ポン・大明槓をした後に呼ぶ。鳴いた牌で三元牌の刻子（槓子も含む）が3つ、または風牌の刻子が4つになったら、
  // その牌を捨てた人（from）を包にして、確定した役の名前を返す。ならなければ null
  recordPao(calledTile: 牌, from: PlayerIndex): PaoYaku | null {
    const setCount = (isKind: (tile: 牌) => boolean) => this.hand.openMentsuList.filter((mentsu) => isKind(mentsu.toSnapshot().tile)).length;

    const yaku: PaoYaku | null =
      Tile.isSangenpai(calledTile) && setCount(Tile.isSangenpai) === 3
        ? "大三元"
        : Tile.isKazehai(calledTile) && setCount(Tile.isKazehai) === 4
          ? "大四喜"
          : null;
    if (yaku !== null) {
      this._paoSeat = from;
    }
    return yaku;
  }

  // 誰かが鳴いた（暗槓も含む）ので、一発が消える
  loseIppatsu(): void {
    this._ippatsu = false;
  }

  // 第一巡か（自分がまだ牌を捨てておらず、まだ誰も鳴いていない）
  isFirstTurn(situation: HandSituation): boolean {
    return situation.noCallsYet && this._discardTiles.length === 0;
  }

  private discard(tile: 卓牌, riichi: boolean): DiscardTile {
    // ツモった牌そのもの（番号が同じ）を捨てたらツモ切り
    const tsumogiri = this.hand.drawingTile?.tableTile.id === tile.id;
    this.hand.discardTile(tile);

    const discard = new DiscardTile(tile, tsumogiri, riichi);
    this._discardTiles.push(discard);
    // リーチの後、自分が次に牌を捨てたら一発は消える（リーチの宣言牌なら、declareRiichi がこの後で立て直す）
    this._ippatsu = false;
    // 自分が牌を捨てたら、同巡内フリテンは解ける（鳴いたあとの打牌も含む）。リーチの後の見逃しは、局が終わるまで解けない
    if (!this._riichi) {
      this._passedRon = false;
    }

    logger.debug(`${this.name}が${Tile.toEmojiMoji(tile.kind)}を捨てました`, { hand: this.hand.debugStatus(), discards: this.debugDiscardStatus() });
    return discard;
  }

  drawTile(tile: DrawTile) {
    this.hand.drawTile(tile);

    logger.debug(`${this.name}が${tile.kingsTile ? "王牌から" : ""}${Tile.toEmojiMoji(tile.tile)}をツモりました`, this.hand.debugStatus());
  }

  drawTiles(tiles: readonly 卓牌[]) {
    this.hand.addTiles(tiles);

    logger.debug(`${this.name}が牌を${tiles.length}枚とりました`, {
      tiles: this.hand.tiles,
      length: this.hand.tiles.length,
    });
  }

  sortHandTiles(): void {
    this.hand.sortTiles();

    logger.debug(`${this.name}が牌を並び替えました`, {
      tiles: this.hand.tiles.join(""),
      length: this.hand.tiles.length,
      emoji: Tile.toEmojiArray(this.hand.tiles),
      moji2: Tile.toMojiArray(this.hand.tiles),
    });
  }
}
