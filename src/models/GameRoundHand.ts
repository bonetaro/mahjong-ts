import type { FourMembers, PlayerDirection, PlayerIndex, 卓牌, 四風牌, 牌 } from "../types/MahjongTypes.js";
import { isPlayerIndex } from "../types/MahjongTypeGuards.js";
import { Tile } from "./Tile.js";
import { DrawTile } from "./TableTile.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import { GameTable } from "./GameTable.js";
import { Turn } from "./Turn.js";
import type { TurnResult } from "./TurnResult.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import * as Commands from "./Command.js";
import type { PlayerInput } from "./PlayerInput.js";
import { listDiscardTiles, MaxKanCount } from "./Choices.js";
import { EventBus } from "../lib/EventBus.js";
import type { GameEvent, WonScore, WonYaku } from "./GameEvent.js";
import { winPoints } from "../lib/yaku/Score.js";
import type { AbortiveDrawReason, HandResult } from "./HandSettlement.js";
import type { HandSituation } from "./HandSituation.js";

// 局
export class GameRoundHand {
  private _result: HandResult | null = null; // 局の結果。局が終わるまでは null
  private _playerIndex: PlayerIndex = 0;
  // まだめくっていないカンドラの数（大明槓・加槓のカンドラは、打牌のときにめくる）
  private _pendingKanDora = 0;
  // まだ誰も鳴いていないか（ポン・チー・カン。暗槓も含む）。第一巡が途切れたかを見る
  private _noCallsYet = true;

  constructor(
    public players: FourMembers<GameRoundHandPlayer>,
    private readonly input: PlayerInput,
    public readonly table = new GameTable(),
    // 出来事を流す先。省略したら新しく作る（誰も購読していないので、流しても何も起きない）
    public readonly events = new EventBus<GameEvent>(),
    // 場風（東場なら東）。役（場風牌・平和）の判定に使う
    public readonly roundWind: 四風牌 = "ew"
  ) {
    logger.debug("gameRoundHand create");
  }

  // 局の結果。局が終わる前に読むのは誤りなので、例外にする
  get result(): HandResult {
    if (this._result === null) {
      throw new CustomError("局がまだ終わっていない");
    }

    return this._result;
  }

  get isEnded(): boolean {
    return this._result !== null;
  }

  // 流局（途中流局も含む）
  get isDraw(): boolean {
    const kind = this._result?.kind;
    return kind === "exhaustive-draw" || kind === "abortive-draw";
  }

  get currentPlayer(): GameRoundHandPlayer {
    return this.players[this._playerIndex];
  }

  // 河（4人分）。東家から順に並べ、手番のプレイヤーの行に ">" を付ける
  // 鳴いている人（暗槓を含む）は、その下に副露の行を足す。方向（上家など）は、その行の人から見たもの
  get riverStatus(): string {
    const lines = this.players.flatMap((player) => {
      const river = `${player.id === this.currentPlayer.id ? ">" : " "} ${player.riverStatus}`;
      return player.hand.openMentsuList.length > 0 ? [river, `    副露: ${player.hand.meldStatus}`] : [river];
    });
    return ["河", ...lines].join("\n");
  }

  // 局の状況（選択肢を作るときと、和了の判定に使う）
  get situation(): HandSituation {
    return {
      roundWind: this.roundWind,
      doras: this.table.kingsWall.doras,
      uraDoras: this.table.kingsWall.uraDoras,
      restTilesCount: this.table.restTilesCount,
      chankan: false,
      noCallsYet: this._noCallsYet,
      kanCount: this.kanOwners().length,
    };
  }

  // この局でしたカンを、カンした人の席で並べる（1回のカンにつき1つ。数と、何人でしたかに使う）
  private kanOwners(): PlayerIndex[] {
    return this.players.flatMap((player) =>
      player.hand.openMentsuList.filter((mentsu) => ["ankan", "daiminkan", "kakan"].includes(mentsu.toSnapshot().kind)).map(() => player.seat)
    );
  }

  // いま捨てられた牌が、ロンされなければ途中流局になるか。なるならその理由、ならなければ null
  // 四風連打：誰も鳴かずに、4人の最初の打牌が同じ風牌。四家立直：4人ともリーチした
  // 四開槓：4回のカンを2人以上でした（1人で4回なら四槓子のテンパイなので続ける。もうカンはできない）
  abortiveDrawReasonAfterDiscard(): Exclude<AbortiveDrawReason, "nine-terminals" | "triple-ron"> | null {
    const firstDiscards = this.players.map((player) => player.discardTiles.map((discard) => discard.tile));
    if (this._noCallsYet && firstDiscards.every((tiles) => tiles.length === 1 && Tile.isKazehai(tiles[0]) && tiles[0] === firstDiscards[0][0])) {
      return "four-winds";
    }

    if (this.players.every((player) => player.isRiichi)) {
      return "four-riichi";
    }

    const kanOwners = this.kanOwners();
    if (kanOwners.length === MaxKanCount && new Set(kanOwners).size > 1) {
      return "four-kans";
    }

    return null;
  }

  // 局の進み具合。例: "残り：40牌 ドラ: 🀇 (1m)"
  // 巡目は、ポンやチーで手番が飛ぶと意味がなくなるので出さない
  get progressStatus(): string {
    const doras = this.table.kingsWall.doras.map((dora) => Tile.toEmojiMoji(dora)).join(" ");

    return `残り：${this.table.restTilesCount}牌 ドラ: ${doras}`;
  }

  dealTiles(num: number): 卓牌[] {
    const tiles = [...Array(num)].map(() => this.table.pickTile());
    return tiles;
  }

  dealStartingTilesToPlayers(): void {
    logger.debug("game dealStartTilesToPlayers");

    // 各プレイヤー4枚ずつ3回牌をつもる
    [...Array(3)].forEach(() => {
      this.players.forEach((player) => {
        player.drawTiles(this.dealTiles(4));
      });
    });

    // 各プレイヤー1枚牌をつもる
    this.players.forEach((player) => {
      player.drawTiles(this.dealTiles(1));
    });
  }

  // ポン・チーを実行し、捨てる牌を選ばせる（大明槓は嶺上牌をツモるので、Turn がふつうの手番と同じように進める）
  // 引数の型で、ポン・チー以外は渡せない（実行時に確かめなくてよい）
  executeMeldCommand = async (command: Commands.PonCommand | Commands.ChiCommand, player: GameRoundHandPlayer): Promise<牌> => {
    this.executeCommand(command);

    // どの牌を捨てるか。捨てられる牌の一覧を渡して選ばせ、一覧にあるかを確かめる
    const tiles = listDiscardTiles(player);
    const tile = await this.input.chooseDiscardTile(this, player, tiles);
    if (!tiles.includes(tile)) {
      throw new CustomError({ message: "捨てられない牌が選ばれた", tile });
    }

    // 牌を捨てる
    const discardCommand = new Commands.DiscardCommand(player, tile);
    this.executeCommand(discardCommand);

    return discardCommand.tile;
  };

  pickWallTile(): DrawTile {
    return new DrawTile(this.table.pickTile());
  }

  pickKingsTile(): DrawTile {
    // 山の最終牌を王牌に足して、嶺上牌をツモる
    const lastTile = this.table.popTile();
    const tile = this.table.kingsWall.pickTile(lastTile);

    return new DrawTile(tile, true);
  }

  // 鳴き・カン（暗槓も含む）をしたとき。第一巡が途切れ、全員の一発が消える
  recordCall(): void {
    this._noCallsYet = false;
    for (const player of this.players) {
      player.loseIppatsu();
    }
  }

  // カンをしたときのカンドラ。暗槓はすぐにめくり、大明槓・加槓は打牌のときにめくる（めくっていないものとして覚えておく）
  // 前の明槓のカンドラをまだめくっていなければ、先にめくる（続けてカンしたとき）
  declareKan(kind: "ankan" | "minkan"): void {
    this.revealPendingKanDora();

    if (kind === "ankan") {
      this.revealKanDora();
    } else {
      this._pendingKanDora++;
    }
  }

  // まだめくっていないカンドラをめくる（打牌のときと、続けてカンしたとき）
  revealPendingKanDora(): void {
    for (; this._pendingKanDora > 0; this._pendingKanDora--) {
      this.revealKanDora();
    }
  }

  private revealKanDora(): void {
    this.table.kingsWall.revealDora();
    this.events.publish({ type: "dora-revealed", doras: [...this.table.kingsWall.doras] });
  }

  // プレイヤーに牌をツモらせ、出来事を流す（山からも嶺上牌も、ツモはすべてここを通す）
  drawTile(player: GameRoundHandPlayer, tile: DrawTile): void {
    player.drawTile(tile);
    this.events.publish({ type: "tile-drawn", seat: player.seat, tile: tile.tile, kingsTile: tile.kingsTile });
  }

  // 局のループ
  mainLoop = async () => {
    while (true) {
      const turnResult = await new Turn(this, this.input).run();

      if (turnResult.playerWin) {
        this.playerWinEnd(turnResult);
        return;
      }

      // 途中流局で、局がもう終わっている
      if (this.isEnded) {
        return;
      }

      if (!this.hasRestTiles()) {
        this.drawEnd();
        return;
      }

      this.setNextPlayer();
    }
  };

  setCurrentPlayer(player: GameRoundHandPlayer): void {
    const index = this.players.findIndex((p) => p.id === player.id);
    this.setPlayerIndex(index);
  }

  setPlayerIndex(index: number): void {
    const newIndex = index % this.players.length;
    if (isPlayerIndex(newIndex)) {
      this._playerIndex = newIndex;

      this.events.publish({ type: "turn-changed", seat: newIndex });
    } else {
      throw new CustomError(index);
    }
  }

  setNextPlayer(): void {
    this.setPlayerIndex(this._playerIndex + 1);
  }

  getPlayerByDirection(player: GameRoundHandPlayer, direction: PlayerDirection): GameRoundHandPlayer {
    const index = player.calculateIndex(direction);
    return this.players[index];
  }

  executeCommand(command: Commands.BaseCommand): void {
    command.execute(this);
  }

  hasRestTiles(): boolean {
    return this.table.restTilesCount > 0;
  }

  playerWinEnd(turnResult: TurnResult) {
    const command = turnResult.command;

    switch (command.kind) {
      case "tsumo":
        this.tsumoEnd(command);
        return;
      case "ron":
      case "chankan":
        this.ronEnd(command);
        return;
      default:
        // ツモでもロンでもない結果は想定外
        throw new CustomError(turnResult);
    }
  }

  // ツモ和了。結果を覚え、出来事を流す（和了した人・和了牌・手牌と副露）。精算（点の移動・連荘）は Game が行う
  tsumoEnd(command: Commands.TsumoCommand): void {
    const winner = command.who;
    const drawingTile = winner.hand.drawingTile;
    if (drawingTile === null) {
      throw new CustomError({ message: "ツモ牌がないのにツモ和了した", who: winner.name });
    }

    // 和了牌（ツモ牌）は手牌に入っているので、除いた手牌を載せる
    const hand = [...winner.hand.tiles];
    hand.splice(hand.lastIndexOf(drawingTile.tile), 1);

    const { yaku, score } = this.judgeWinningScore(winner, drawingTile.tile, "tsumo");
    this._result = { kind: "tsumo", winner: winner.seat, points: score.points, pao: winner.paoSeat };
    this.events.publish({
      type: "won",
      method: "tsumo",
      seat: winner.seat,
      tile: drawingTile.tile,
      rinshan: drawingTile.kingsTile,
      hand,
      melds: winner.hand.openMentsuList.map((mentsu) => mentsu.toSnapshot()),
      yaku,
      score,
      uraDoras: this.uraDorasOf(winner),
      pao: winner.paoSeat,
    });
  }

  // ロン和了（ダブロンなら2人）。結果を覚え、和了した人ごとに出来事を流す（ロンした人・振り込んだ人・和了牌・手牌と副露）。精算は Game が行う
  ronEnd(command: Commands.RonCommand | Commands.ChankanRonCommand): void {
    const from = command.from.seat;
    // 槍槓は、カンした牌でのロン（役の判定に、槍槓であることを渡す）
    const chankan = command.kind === "chankan";
    const situation = { ...this.situation, chankan };

    const wins = command.winners.map((winner) => {
      const { yaku, score } = this.judgeWinningScore(winner, command.tile, "ron", situation);
      return { winner, yaku, score };
    });
    this._result = { kind: "ron", from, wins: wins.map(({ winner, score }) => ({ winner: winner.seat, points: score.points, pao: winner.paoSeat })) };

    // リーチの宣言牌でロンされたら、リーチは成立しない（リーチ棒を出さない）。槍槓は捨て牌ではないので関係ない
    if (!chankan && command.from.isRiichi && command.from.isLastDiscardRiichiTile) {
      command.from.cancelRiichi();
    }

    // 和了牌は手牌に入っていないので、手牌はそのまま載せる
    for (const { winner, yaku, score } of wins) {
      this.events.publish({
        type: "won",
        method: "ron",
        seat: winner.seat,
        from,
        tile: command.tile,
        hand: [...winner.hand.tiles],
        melds: winner.hand.openMentsuList.map((mentsu) => mentsu.toSnapshot()),
        yaku,
        score,
        uraDoras: this.uraDorasOf(winner),
        pao: winner.paoSeat,
      });
    }
  }

  // 和了した人の役（ドラも数える）と点数。和了は選択肢（役があるときだけ出る）から選ぶので、役がないのは誤り
  // 親は、局の中ではいつも席 0（東家）
  private judgeWinningScore(
    winner: GameRoundHandPlayer,
    tile: 牌,
    method: "tsumo" | "ron",
    situation: HandSituation = this.situation
  ): { yaku: WonYaku; score: WonScore } {
    const result = winner.judgeWin(tile, method, situation);
    if (result === null) {
      throw new CustomError({ message: "役がないのに和了した", who: winner.name, tile, method });
    }

    const { yaku, yakuman, dora, uraDora, han, fu, basicPoints } = result;
    const points = winPoints(basicPoints.points, winner.seat === 0, method);
    return { yaku: { yaku, yakuman, dora, uraDora, han }, score: { fu, limit: basicPoints.limit, points } };
  }

  // 和了の出来事に載せる裏ドラ。リーチした人の和了のときだけ見せる
  private uraDorasOf(winner: GameRoundHandPlayer): 牌[] {
    return winner.isRiichi ? this.table.kingsWall.uraDoras : [];
  }

  // 途中流局。結果を覚え、出来事を流す。九種九牌なら、流局にした人（declarer）の手牌も載せる
  abortiveDrawEnd(reason: AbortiveDrawReason, declarer?: GameRoundHandPlayer): void {
    this._result = { kind: "abortive-draw", reason };

    if (reason === "nine-terminals") {
      if (declarer === undefined) {
        throw new CustomError("九種九牌なのに、流局にした人がいない");
      }
      this.events.publish({ type: "abortive-draw", reason, seat: declarer.seat, hand: [...declarer.hand.tiles] });
    } else {
      this.events.publish({ type: "abortive-draw", reason });
    }
  }

  // 流局（山が尽きた）。テンパイの人（13枚でシャンテン数が0）を結果に入れる
  // todo 待ちの牌を自分で4枚とも持っている形などの細かい例外は、まだ扱わない
  drawEnd(): void {
    const tenpai = this.players.filter((player) => player.hand.calculateShanten() === 0).map((player) => player.seat);
    const nagashi = this.players.filter((player) => player.isNagashiMangan).map((player) => player.seat);
    this._result = { kind: "exhaustive-draw", tenpai, nagashi };

    this.events.publish({ type: "exhaustive-draw", nagashi });
  }
}
