import { DiscardTile, type DrawTile, Tile } from "./Tile.js";
import { PlayerHand } from "./PlayerHand.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import type { PlayerDirection, PlayerIndex, 牌 } from "../types/MahjongTypes.js";
import { isPlayerIndex } from "../types/MahjongTypeGuards.js";
import { PlayerDirectionList, WindNameList } from "../constants.js";
import type { Person } from "./Person.js";

// 局の中のプレイヤー（ある人が、この局のこの席に座っている状態）
// 人（Person）を継承せずに持つ。局が変わっても同じ人は同じ Person を指すので、id を写す必要がない
export class GameRoundHandPlayer {
  private _discardTiles: DiscardTile[] = [];
  // 同巡内フリテン（ロンできたのに見逃した）。自分が次に牌を捨てるまで続く
  private _passedRon = false;

  constructor(
    public readonly person: Person,
    public index: number,
    public hand = new PlayerHand()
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
    return `${this.name}の手牌 ${this.hand.status}${this.isFuriten ? " フリテン" : ""}`;
  }

  // 捨て牌フリテン：待ち牌のどれかが自分の河にある（鳴かれて河から消えた牌も含む）
  get isDiscardFuriten(): boolean {
    const discards = this._discardTiles.map((discard) => discard.tile);
    return this.hand.waitingTiles().some((tile) => discards.includes(tile));
  }

  // フリテンならロンできない（ツモ和了はできる）
  get isFuriten(): boolean {
    return this._passedRon || this.isDiscardFuriten;
  }

  // ロンできたのに見逃した（同巡内フリテンになる）
  passRon(): void {
    this._passedRon = true;
    logger.debug(`${this.name}はロンを見逃したので、次に牌を捨てるまでフリテンです`);
  }

  // 河（1人分）。例: "東家 Aさん: [🀇 🀙 1m 1p]"
  get riverStatus(): string {
    return `${this.fullName}: ${this.discardStatus}`;
  }

  get discardTiles(): DiscardTile[] {
    return this._discardTiles;
  }

  get discardStatus(): string {
    let status = "";

    if (this.discardTiles.length > 0) {
      status = Tile.joinEmojis(this.discardTiles.map((t) => (t.meld ? Tile.toCalledEmoji(t.tile) : Tile.toEmoji(t.tile))));
      status += Tile.paddingAfter(status) + this.discardTiles.map((t) => (t.meld ? `(${Tile.toMoji(t.tile)})` : Tile.toMoji(t.tile))).join(" ");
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
  }

  debugDiscardStatus() {
    return {
      tiles: this.discardStatus,
      length: this._discardTiles.length,
    };
  }

  discardTile(tile: 牌): void {
    this.hand.discardTile(tile);

    this._discardTiles.push(new DiscardTile(tile));
    // 自分が牌を捨てたら、同巡内フリテンは解ける（鳴いたあとの打牌も含む）
    this._passedRon = false;

    logger.debug(`${this.name}が${Tile.toEmojiMoji(tile)}を捨てました`, { hand: this.hand.debugStatus(), discards: this.debugDiscardStatus() });
  }

  drawTile(tile: DrawTile) {
    this.hand.drawTile(tile);

    logger.debug(`${this.name}が${tile.kingsTile ? "王牌から" : ""}${Tile.toEmojiMoji(tile.tile)}をツモりました`, this.hand.debugStatus());
  }

  drawTiles(tiles: Array<牌>) {
    this.hand.tiles = this.hand.tiles.concat(tiles);

    logger.debug(`${this.name}が牌を${tiles.length}枚とりました`, {
      tiles: this.hand.tiles,
      length: this.hand.tiles.length,
    });
  }

  sortHandTiles(): void {
    this.hand.tiles = this.hand.sortTiles();

    logger.debug(`${this.name}が牌を並び替えました`, {
      tiles: this.hand.tiles.join(""),
      length: this.hand.tiles.length,
      emoji: Tile.toEmojiArray(this.hand.tiles),
      moji2: Tile.toMojiArray(this.hand.tiles),
    });
  }
}
