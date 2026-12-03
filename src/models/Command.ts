import { AnKanMentsu, ChiMentsu, type GameRoundHand, type IMentsu, MinKanMentsu, MinKouMentsu, type GameRoundHandPlayer, Tile } from "./index.js";
import { CustomError, logger } from "../lib/index.js";
import type { CommandType, PlayerDirection, 塔子like, 数牌, 牌 } from "../types/index.js";

export abstract class BaseCommand {
  protected _type: CommandType;

  constructor(public readonly who: GameRoundHandPlayer) {}

  get type(): CommandType {
    return this._type;
  }

  abstract execute(roundHand: GameRoundHand): void;
}

//-----------------------------

// ツモ番のプレイヤーのコマンド
export abstract class PlayerCommand extends BaseCommand {
  constructor(who: GameRoundHandPlayer) {
    super(who);
  }
}

// 牌を捨てる
export class DiscardCommand extends PlayerCommand {
  constructor(who: GameRoundHandPlayer, public readonly tile: 牌) {
    super(who);
    this._type = "discard";
  }

  execute(roundHand: GameRoundHand): void {
    this.who.discardTile(this.tile);
    this.who.sortHandTiles();
  }
}

// ツモ
export class TsumoCommand extends PlayerCommand {
  constructor(who: GameRoundHandPlayer) {
    super(who);
    this._type = "tsumo";
  }

  execute(roundHand: GameRoundHand): void {}
}

// 暗槓
export class AnKanCommand extends PlayerCommand {
  constructor(who: GameRoundHandPlayer, public readonly tile: 牌) {
    super(who);
    this._type = "kan";
  }

  furo(): void {
    this.who.hand.removeTiles([this.tile, this.tile, this.tile, this.tile]);
    this.who.hand.openMentsuList.push(new AnKanMentsu(this.tile));
  }

  execute(roundHand: GameRoundHand): void {
    logger.info(`「${this.who.name}」が${Tile.toPaddedEmoji(this.tile)}を暗槓しました`);

    this.furo();
    // 打牌せずに嶺上牌をツモるので、もとのツモ牌を手牌に並べてからツモる（手牌は打牌のときにしか並べ替えないため）
    this.who.sortHandTiles();
    this.who.drawTile(roundHand.pickKingsTile());
  }
}

// 加槓
export class KaKanCommand extends PlayerCommand {
  constructor(who: GameRoundHandPlayer, public readonly tile: 牌) {
    super(who);
    this._type = "kan";
  }

  furo(): void {
    const openMentsuList = this.who.hand.openMentsuList;
    const isBaseMinkou = (mentsu: IMentsu): mentsu is MinKouMentsu => mentsu instanceof MinKouMentsu && mentsu.tiles.includes(this.tile);

    // 加槓される明刻はちょうど1つのはず。linqts の Single と同じく、1つでなければ例外にする
    const minkouMentsuList = openMentsuList.filter(isBaseMinkou);
    if (minkouMentsuList.length !== 1) {
      throw new CustomError({ message: "加槓できる明刻が1つではない", tile: this.tile, openMentsuList });
    }

    // 加槓する牌を手牌から除く
    this.who.hand.removeTile(this.tile);
    // 加槓される明刻から鳴いた相手を取り出し、明槓子を作る
    const minkanMentsu = new MinKanMentsu(this.tile, minkouMentsuList[0].fromPlayerDirection);
    // ベースとなった明刻を除き、作成した明槓子をさらす
    this.who.hand.openMentsuList = [...openMentsuList.filter((mentsu) => !isBaseMinkou(mentsu)), minkanMentsu];
  }

  execute(roundHand: GameRoundHand): void {
    this.furo();
    // 暗槓と同じく、もとのツモ牌を手牌に並べてから嶺上牌をツモる
    this.who.sortHandTiles();
    this.who.drawTile(roundHand.pickKingsTile());

    logger.info(`「${this.who.name}」が${Tile.toPaddedEmoji(this.tile)}を加槓しました`);
  }
}

// ---------------------------------------

// ツモ番以外のプレイヤーのコマンド
export abstract class OtherPlayersCommand extends BaseCommand {
  constructor(who: GameRoundHandPlayer, public readonly direction: PlayerDirection, public readonly tile: 牌) {
    super(who);
  }

  whomPlayer(roundHand: GameRoundHand): GameRoundHandPlayer {
    return roundHand.getPlayerByDirection(this.who, this.direction);
  }
}

// 何もしない
export class NothingCommand extends OtherPlayersCommand {
  constructor() {
    super(null, null, null);
    this._type = "nothing";
  }

  execute(): void {
    // do nothing
  }
}

// ロン
export class RonCommand extends OtherPlayersCommand {
  constructor(who: GameRoundHandPlayer, direction: PlayerDirection, tile: 牌) {
    super(who, direction, tile);
    this._type = "ron";
  }

  execute(roundHand: GameRoundHand): void {}
}

// 槍槓
export class ChankanRonCommand extends RonCommand {
  constructor(who: GameRoundHandPlayer, direction: PlayerDirection, tile: 牌) {
    super(who, direction, tile);
  }

  override execute(roundHand: GameRoundHand): void {}
}

export class PonCommand extends OtherPlayersCommand {
  constructor(who: GameRoundHandPlayer, direction: PlayerDirection, tile: 牌) {
    super(who, direction, tile);
    this._type = "pon";
  }

  execute(roundHand: GameRoundHand): void {
    this.who.hand.removeTiles([this.tile, this.tile]);
    const minkouMentsu = new MinKouMentsu(this.tile, this.direction);
    this.who.hand.openMentsuList.push(minkouMentsu);

    // 牌を捨てた人の捨て牌から取り除く（実際はflagをたてるだけ）
    this.whomPlayer(roundHand).discardTiles.slice(-1)[0].meld = true;

    logger.info(`「${this.who.name}」が${Tile.toPaddedEmoji(this.tile)}をポンしました`, {
      hand: this.who.hand.debugStatus(),
      discards: this.who.debugDiscardStatus(),
    });
  }
}

// 大明槓
export class DaiMinKanCommand extends OtherPlayersCommand {
  constructor(who: GameRoundHandPlayer, direction: PlayerDirection, tile: 牌) {
    super(who, direction, tile);
    this._type = "kan";
  }

  execute(roundHand: GameRoundHand): void {
    this.who.hand.removeTiles([this.tile, this.tile, this.tile]);
    const minkanMentsu = new MinKanMentsu(this.tile, this.direction);
    this.who.hand.openMentsuList.push(minkanMentsu);

    // 牌を捨てた人の捨て牌から取り除く（実際はflagをたてるだけ）
    this.whomPlayer(roundHand).discardTiles.slice(-1)[0].meld = true;

    logger.info(`「${this.who.name}」が${Tile.toPaddedEmoji(this.tile)}を大明槓しました`);

    // 嶺上牌をツモる
    // todo 嶺上開花（ツモ和了）と続けてのカンは未対応。executeMeldCommand は打牌しか選ばせない
    this.who.drawTile(roundHand.pickKingsTile());
  }
}

// チー
export class ChiCommand extends OtherPlayersCommand {
  private _tiles: 塔子like; // 順子のもとになったターツ

  // チーできるのは数牌だけなので、親の tile（牌）を 数牌 に絞って宣言しなおす（declare は値を作らず、型だけを変える）
  declare readonly tile: 数牌;

  constructor(who: GameRoundHandPlayer, direction: PlayerDirection, tile: 数牌, tiles: 塔子like) {
    super(who, direction, tile);
    this._tiles = tiles;
    this._type = "chi";
  }

  execute(roundHand: GameRoundHand): void {
    // ポン・大明槓と同じく removeTiles を使う（手牌にない牌なら例外になり、手牌は変わらない）
    this.who.hand.removeTiles(this._tiles);

    const chiMentsu = new ChiMentsu(this.tile, this._tiles);
    this.who.hand.openMentsuList.push(chiMentsu);

    // 牌を捨てた人の捨て牌から取り除く（実際はflagをたてるだけ）
    this.whomPlayer(roundHand).discardTiles.slice(-1)[0].meld = true;

    logger.info(`「${this.who.name}」が${Tile.toEmojiMoji(this.tile)}をチーしました`, {
      hand: this.who.hand.debugStatus(),
      discards: this.who.debugDiscardStatus(),
    });
  }
}
