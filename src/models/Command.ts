import { AnKanMentsu, ChiMentsu, type IMentsu, Mentsu, MinKanMentsu, MinKouMentsu } from "./Mentsu.js";
import type { GameRoundHand } from "./GameRoundHand.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import { CustomError } from "../lib/CustomError.js";
import { type DiscardTile, kindsOf } from "./TableTile.js";
import { Tile } from "./Tile.js";
import type { PlayerDirection, 卓牌, 牌 } from "../types/MahjongTypes.js";

// コマンドの種類は、各クラスの kind（リテラル型）で見分ける。kind はクラスごとに一意
// メニューで選ぶ選択肢（CommandType：ポン・カン…）とは別。たとえばメニューの「カン」は、暗槓・加槓・大明槓の3種類のコマンドになる
// 「誰が」（who）は、それを持つコマンドの基底クラス（BasePlayerCommand・BaseOtherPlayersCommand）で持つ
// ロン・槍槓は和了する人が2人のこともあるので、who ではなく winners を持つ（BaseRonCommand）。何もしない（NothingCommand）は持たない
export abstract class BaseCommand {
  abstract readonly kind: string;

  abstract execute(roundHand: GameRoundHand): void;
}

//-----------------------------

// ツモ番のプレイヤーのコマンド
export abstract class BasePlayerCommand extends BaseCommand {
  constructor(public readonly who: GameRoundHandPlayer) {
    super();
  }
}

// 牌を捨てる
export class DiscardCommand extends BasePlayerCommand {
  readonly kind = "discard";

  constructor(
    who: GameRoundHandPlayer,
    public readonly tableTile: 卓牌
  ) {
    super(who);
  }

  // 種類（ほかの人の選択肢・ルールの判定に使う）
  get tile(): 牌 {
    return this.tableTile.kind;
  }

  execute(roundHand: GameRoundHand): void {
    const discard = this.who.discardTile(this.tableTile);
    this.who.sortHandTiles();

    roundHand.events.publish({ type: "tile-discarded", seat: this.who.seat, tile: discard.tableTile, tsumogiri: discard.tsumogiri });
    // 大明槓・加槓のカンドラは、打牌のときにめくる
    roundHand.revealPendingKanDora();
  }
}

// 牌を捨ててリーチする（宣言牌を捨てる。リーチが成立するのは、宣言牌でロンされなかったとき）
export class RiichiCommand extends BasePlayerCommand {
  readonly kind = "riichi";

  constructor(
    who: GameRoundHandPlayer,
    public readonly tableTile: 卓牌
  ) {
    super(who);
  }

  // 種類（ほかの人の選択肢・ルールの判定に使う）
  get tile(): 牌 {
    return this.tableTile.kind;
  }

  execute(roundHand: GameRoundHand): void {
    // 宣言牌を捨てる前に、第一巡か（ダブルリーチか）を確かめる
    const double = this.who.isFirstTurn(roundHand.situation);
    const discard = this.who.declareRiichi(this.tableTile, double);
    this.who.sortHandTiles();

    roundHand.events.publish({ type: "riichi-declared", seat: this.who.seat, tile: discard.tableTile, double });
    roundHand.events.publish({ type: "tile-discarded", seat: this.who.seat, tile: discard.tableTile, tsumogiri: discard.tsumogiri });
    roundHand.revealPendingKanDora();
  }
}

// ツモ
export class TsumoCommand extends BasePlayerCommand {
  readonly kind = "tsumo";

  constructor(who: GameRoundHandPlayer) {
    super(who);
  }

  execute(_roundHand: GameRoundHand): void {}
}

// 九種九牌で流局にする
export class NineTerminalsCommand extends BasePlayerCommand {
  readonly kind = "nine-terminals";

  constructor(who: GameRoundHandPlayer) {
    super(who);
  }

  execute(roundHand: GameRoundHand): void {
    roundHand.abortiveDrawEnd("nine-terminals", this.who);
  }
}

// 暗槓
export class AnKanCommand extends BasePlayerCommand {
  readonly kind = "ankan";

  constructor(
    who: GameRoundHandPlayer,
    public readonly tile: 牌
  ) {
    super(who);
  }

  // 暗槓の面子をさらし、その面子を返す（出来事に載せる）
  furo(): AnKanMentsu {
    const tiles = this.who.hand.removeTiles([this.tile, this.tile, this.tile, this.tile]);
    const ankan = new AnKanMentsu(this.tile, tiles);
    this.who.hand.openMentsuList.push(ankan);
    return ankan;
  }

  execute(roundHand: GameRoundHand): void {
    const ankan = this.furo();
    roundHand.events.publish({ type: "melded", seat: this.who.seat, meld: ankan.toTableMeld(), from: null });
    roundHand.recordCall();
    // 暗槓のカンドラは、すぐにめくる
    roundHand.declareKan("ankan");

    // 打牌せずに嶺上牌をツモるので、もとのツモ牌を手牌に並べてからツモる（手牌は打牌のときにしか並べ替えないため）
    this.who.sortHandTiles();
    roundHand.drawTile(this.who, roundHand.pickKingsTile());
  }
}

// 加槓
export class KaKanCommand extends BasePlayerCommand {
  readonly kind = "kakan";

  constructor(
    who: GameRoundHandPlayer,
    public readonly tile: 牌
  ) {
    super(who);
  }

  // 加槓した面子（明槓子）をさらし、その面子を返す（出来事に載せる）
  furo(): MinKanMentsu {
    const openMentsuList = this.who.hand.openMentsuList;
    const isBaseMinkou = (mentsu: IMentsu): mentsu is MinKouMentsu => mentsu instanceof MinKouMentsu && mentsu.tiles.includes(this.tile);

    // 加槓される明刻はちょうど1つのはず。linqts の Single と同じく、1つでなければ例外にする
    const minkouMentsuList = openMentsuList.filter(isBaseMinkou);
    if (minkouMentsuList.length !== 1) {
      throw new CustomError({ message: "加槓できる明刻が1つではない", tile: this.tile, openMentsuList });
    }

    // 加槓する牌を手牌から除く
    const added = this.who.hand.removeTile(this.tile);
    // 加槓される明刻から鳴いた相手を取り出し、明槓子を作る（加槓でできたことを持たせる。槓子になったあとでは大明槓と見分けられない）
    const [minkou] = minkouMentsuList;
    const minkanMentsu = new MinKanMentsu(this.tile, minkou.fromPlayerDirection, "kakan", [...minkou.tableTiles, added]);
    // ベースとなった明刻を除き、作成した明槓子をさらす
    this.who.hand.openMentsuList = [...openMentsuList.filter((mentsu) => !isBaseMinkou(mentsu)), minkanMentsu];
    return minkanMentsu;
  }

  execute(roundHand: GameRoundHand): void {
    const minkan = this.furo();
    roundHand.events.publish({ type: "melded", seat: this.who.seat, meld: minkan.toTableMeld(), from: null });
    roundHand.recordCall();
    // 加槓のカンドラは、打牌のときにめくる
    roundHand.declareKan("minkan");

    // 暗槓と同じく、もとのツモ牌を手牌に並べてから嶺上牌をツモる
    this.who.sortHandTiles();
    roundHand.drawTile(this.who, roundHand.pickKingsTile());
  }
}

// ---------------------------------------

// ツモ番以外のプレイヤーのコマンド（鳴き）
// 鳴く牌（tile。捨てた人の河の最後の牌）と、手牌から出す牌（ownTiles）を卓の牌で持ち、その牌をそのまま動かす
// 赤い5を使うかどうかは選択肢（Choices.ts）の段階で決まっているので、コマンドは牌を選ばない
export abstract class BaseOtherPlayersCommand extends BaseCommand {
  constructor(
    public readonly who: GameRoundHandPlayer,
    public readonly direction: PlayerDirection,
    public readonly tile: 卓牌,
    public readonly ownTiles: readonly 卓牌[]
  ) {
    super();
  }

  whomPlayer(roundHand: GameRoundHand): GameRoundHandPlayer {
    return roundHand.getPlayerByDirection(this.who, this.direction);
  }

  // 鳴かれる牌（牌を捨てた人の河の最後の牌）。この牌でなければ例外（手牌や河を変える前に確かめる）
  protected calledDiscard(roundHand: GameRoundHand): DiscardTile {
    const discard = this.whomPlayer(roundHand).discardTiles.at(-1);
    if (discard === undefined || discard.tableTile.id !== this.tile.id) {
      throw new CustomError({ message: "鳴く牌が、捨てた人の河の最後の牌ではない", tile: this.tile, discard });
    }
    return discard;
  }
}

// 何もしない。誰が・どの牌に、を持たないので、BaseOtherPlayersCommand ではなく BaseCommand を直接継承する
export class NothingCommand extends BaseCommand {
  readonly kind = "nothing";

  execute(): void {
    // do nothing
  }
}

// ロン・槍槓の共通部分。和了する人（winners。1人か2人で、牌を出した人に近い順）・牌を出した人（from）・和了牌
// 和了する人ごとに牌を出した人の方向が違うので、方向ではなく牌を出した人を持つ
export abstract class BaseRonCommand extends BaseCommand {
  constructor(
    public readonly winners: readonly GameRoundHandPlayer[],
    public readonly from: GameRoundHandPlayer,
    // 和了牌（捨てられた牌。槍槓ならカンする牌）。赤ドラを数えるので、卓の牌
    public readonly tile: 卓牌
  ) {
    super();
  }

  execute(_roundHand: GameRoundHand): void {}
}

// ロン
export class RonCommand extends BaseRonCommand {
  readonly kind = "ron";
}

// 槍槓
// kind（"ron" と "chankan"）はリテラル型として両立しないので、RonCommand は継承せず、共通部分を基底クラスにする
export class ChankanRonCommand extends BaseRonCommand {
  readonly kind = "chankan";
}

export class PonCommand extends BaseOtherPlayersCommand {
  readonly kind = "pon";

  execute(roundHand: GameRoundHand): void {
    const called = this.calledDiscard(roundHand);
    // 面子を先に作る（手牌から出す牌の種類が合わなければここで例外になり、手牌は変わらない）
    const minkouMentsu = new MinKouMentsu(this.tile.kind, this.direction, [called.tableTile, ...this.ownTiles]);
    this.who.hand.removeTableTiles(this.ownTiles);
    this.who.hand.openMentsuList.push(minkouMentsu);

    // 牌を捨てた人の捨て牌から取り除く（実際はflagをたてるだけ）
    called.meld = true;

    roundHand.events.publish({ type: "melded", seat: this.who.seat, meld: minkouMentsu.toTableMeld(), from: this.whomPlayer(roundHand).seat });
    roundHand.recordCall();
    recordPao(roundHand, this);
  }
}

// ポン・大明槓で大三元・大四喜が確定したら、牌を捨てた人を包にして、出来事を流す（加槓・暗槓は誰の捨て牌でもないので、包は生まれない）
const recordPao = (roundHand: GameRoundHand, command: PonCommand | DaiMinKanCommand): void => {
  const from = command.whomPlayer(roundHand).seat;
  const yaku = command.who.recordPao(command.tile.kind, from);
  if (yaku !== null) {
    roundHand.events.publish({ type: "pao-established", seat: command.who.seat, pao: from, yaku });
  }
};

// 大明槓
export class DaiMinKanCommand extends BaseOtherPlayersCommand {
  readonly kind = "daiminkan";

  execute(roundHand: GameRoundHand): void {
    const called = this.calledDiscard(roundHand);
    // ポンと同じく、面子を先に作ってから手牌の牌を取り除く
    const minkanMentsu = new MinKanMentsu(this.tile.kind, this.direction, "daiminkan", [called.tableTile, ...this.ownTiles]);
    this.who.hand.removeTableTiles(this.ownTiles);
    this.who.hand.openMentsuList.push(minkanMentsu);

    // 牌を捨てた人の捨て牌から取り除く（実際はflagをたてるだけ）
    called.meld = true;

    roundHand.events.publish({ type: "melded", seat: this.who.seat, meld: minkanMentsu.toTableMeld(), from: this.whomPlayer(roundHand).seat });
    roundHand.recordCall();
    recordPao(roundHand, this);

    // 大明槓のカンドラは、打牌のときにめくる
    roundHand.declareKan("minkan");

    // 嶺上牌をツモる（そのあとの手番は、Turn がふつうの手番と同じように進める）
    roundHand.drawTile(this.who, roundHand.pickKingsTile());
  }
}

// チー
export class ChiCommand extends BaseOtherPlayersCommand {
  readonly kind = "chi";

  execute(roundHand: GameRoundHand): void {
    const called = this.calledDiscard(roundHand);
    // 手牌から出す2枚が塔子（鳴く牌を足すと順子）でなければ例外。ポン・大明槓と同じく、手牌を変える前に確かめる
    const tatsu = Tile.sortTiles(kindsOf(this.ownTiles));
    if (!Mentsu.isTatsu(tatsu) || !Mentsu.isRunMentsu([this.tile.kind, ...tatsu])) {
      throw new CustomError({ message: "チーに使う牌が塔子ではない", tile: this.tile, ownTiles: this.ownTiles });
    }

    const chiMentsu = new ChiMentsu(Tile.toSuits(this.tile.kind), tatsu, [called.tableTile, ...this.ownTiles]);
    this.who.hand.removeTableTiles(this.ownTiles);
    this.who.hand.openMentsuList.push(chiMentsu);

    // 牌を捨てた人の捨て牌から取り除く（実際はflagをたてるだけ）
    called.meld = true;

    roundHand.events.publish({ type: "melded", seat: this.who.seat, meld: chiMentsu.toTableMeld(), from: this.whomPlayer(roundHand).seat });
    roundHand.recordCall();
  }
}

// ---------------------------------------
// 判別可能なユニオン。kind で switch すると、各 case の中で型が絞られる

// ツモ番のプレイヤーのコマンド
export type PlayerCommand = DiscardCommand | RiichiCommand | TsumoCommand | NineTerminalsCommand | AnKanCommand | KaKanCommand;

// 鳴きのコマンド
export type MeldCommand = PonCommand | ChiCommand | DaiMinKanCommand;

// ツモ番以外のプレイヤーのコマンド
export type OtherPlayersCommand = MeldCommand | RonCommand | ChankanRonCommand | NothingCommand;

export type Command = PlayerCommand | OtherPlayersCommand;
