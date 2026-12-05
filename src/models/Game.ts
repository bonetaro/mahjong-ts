/* eslsnt-disable no-constant-condition */
import { Dice } from "./Dice.js";
import type { GameOption } from "./GameOption.js";
import { GameRound } from "./GameRound.js";
import { GameRoundHand } from "./GameRoundHand.js";
import { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import { PlayerHand } from "./PlayerHand.js";
import type { Person } from "./Person.js";
import { GameTable } from "./GameTable.js";
import { Tile } from "./Tile.js";
import { CheatTableBuilder } from "../lib/CheatTableBuilder.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import type { PlayerInput } from "./PlayerInput.js";
import { EventBus } from "../lib/EventBus.js";
import type { GameEvent } from "./GameEvent.js";
import type { FourMembers } from "../types/MahjongTypes.js";
import { WindNameList } from "../constants.js";
import { settleHand } from "./HandSettlement.js";
import { ScoreBoard } from "./ScoreBoard.js";

// 半荘は、親が8回移ったら（南4局で親が移ったら）終わる
const DealerMovesToEnd = 8;

export class Game {
  private _dices = [new Dice(), new Dice()];
  private _rounds: GameRound[] = [];

  // 親が移った回数（0 が東1局、7 が南4局）。場と局はここから計算する（別々に持つと食い違いうるので、持たない）
  private _dealerMoves = 0;
  private _honba = 0; // 本場
  private _kyotaku = 0; // 供託（リーチ棒）の本数
  readonly scoreBoard: ScoreBoard;

  // 入力は外から受け取る（app.ts ではコンソール、テストでは決めた答えを返すもの）
  // 出来事を流す先（イベントバス）も外から受け取る。表示などは、ここを購読する。省略したら新しく作る
  constructor(
    public readonly gameOption: GameOption,
    private readonly input: PlayerInput,
    public readonly events = new EventBus<GameEvent>()
  ) {
    logger.debug(`game create`);

    this.scoreBoard = new ScoreBoard(gameOption.players);
  }

  get players(): FourMembers<Person> {
    return this.gameOption.players;
  }

  // at(-1) は配列が空なら undefined を返す。場を作る前に呼ぶことは起きないはずなので、例外にする
  get currentRound(): GameRound {
    const round = this._rounds.at(-1);
    if (round === undefined) {
      throw new CustomError("場がまだない");
    }

    return round;
  }

  get currentRoundHand(): GameRoundHand {
    return this.currentRound.currentHand;
  }

  get roundCount(): number {
    return this._rounds.length;
  }

  get honba(): number {
    return this._honba;
  }

  get kyotaku(): number {
    return this._kyotaku;
  }

  // 局の名前。例: "東1局"、"南2局 1本場"
  get roundHandName(): string {
    const wind = WindNameList[Math.floor(this._dealerMoves / 4)];
    const honba = this._honba > 0 ? ` ${this._honba}本場` : "";

    return `${wind}${(this._dealerMoves % 4) + 1}局${honba}`;
  }

  // 半荘が終わったか（南4局で親が移った）
  get isOver(): boolean {
    return this._dealerMoves >= DealerMovesToEnd;
  }

  rollDices(): number {
    this._dices.forEach((dice) => {
      dice.roll();
    });

    logger.debug(`サイコロを振りました: ${this._dices.map((dice) => dice.toEmoji()).join(" ")}`);

    return this._dices.reduce((sum: number, dice: Dice) => (sum += dice.num), 0);
  }

  // 起家決め
  decideFirstDealer(): void {
    logger.debug("decideFirstDealer");

    let players = [...this.players];

    const randomNumber = (): number => this.rollDices() % this.players.length;

    // 仮親決めは、この実装だと意味がないが・・
    logger.debug(`仮親：${players[randomNumber()].name}`);

    const firstDealerNumber = randomNumber();
    players = players.splice(firstDealerNumber).concat(players);
    this.players.forEach((_, index) => {
      this.players[index] = players[index];
    });

    logger.debug(`起家：${this.players[0].name}`);
  }

  roundHandLoop = async (): Promise<void> => {
    await this.currentRoundHand.mainLoop();
    this.settleRoundHand();
  };

  // 局の精算。ルールの判断は settleHand（純粋な関数）に任せ、ここでは結果を当てはめる
  settleRoundHand(): void {
    const roundHand = this.currentRoundHand;
    const riichi = roundHand.players.filter((player) => player.isRiichi).map((player) => player.seat);
    const settlement = settleHand(roundHand.result, { honba: this._honba, kyotaku: this._kyotaku, riichi });

    roundHand.players.forEach((player) => {
      this.scoreBoard.add(player.person, settlement.deltas[player.seat]);
    });
    this._honba = settlement.honba;
    this._kyotaku = settlement.kyotaku;
    if (!settlement.renchan) {
      this._dealerMoves++;
    }

    this.events.publish({
      type: "round-hand-ended",
      result: roundHand.result,
      deltas: [...settlement.deltas],
      scores: roundHand.players.map((player) => this.scoreBoard.scoreOf(player.person)),
      renchan: settlement.renchan,
      honba: settlement.honba,
      kyotaku: settlement.kyotaku,
    });
  }

  startRoundHand = (): void => {
    logger.debug("startRoundHand");

    // プレイヤーの状態を初期化
    this.currentRoundHand.players.forEach((player) => {
      player.init();
    });

    // テーブルに牌の山を積む
    this.currentRoundHand.table.buildWalls();

    // サイコロを振る
    this.rollDices();

    // 王牌作成
    // todo サイコロを振っているが王牌と無関係
    this.currentRoundHand.table.makeKingsWall();

    // 配牌
    this.currentRoundHand.dealStartingTilesToPlayers();

    // 牌を整列
    this.currentRoundHand.players.forEach((player) => {
      player.sortHandTiles();
    });

    // 配牌まで終わったら、局が始まったことを流す（ドラは王牌を作ったあとでないと決まらない）
    const roundHand = this.currentRoundHand;
    this.events.publish({
      type: "round-hand-started",
      name: this.roundHandName,
      honba: this._honba,
      kyotaku: this._kyotaku,
      players: roundHand.players.map((player) => ({ id: player.id, name: player.name, score: this.scoreBoard.scoreOf(player.person) })),
      doras: [...roundHand.table.kingsWall.doras],
    });
  };

  // 次の局へ進む。半荘が終わっていたら false
  // 連荘なら親が移っていない（_dealerMoves が同じ）ので、同じ親の局がもう一度作られる
  nextRoundHand = async (): Promise<boolean> => {
    if (!this.currentRoundHand.isEnded) {
      throw new CustomError("局が終わる前に、次の局に進もうとした");
    }

    if (this.isOver) {
      return false;
    }

    await this.input.confirmNextHand();
    this.createRoundHand();

    return true;
  };

  // 局生成
  createRoundHand() {
    // 半荘の最初の局か（場を作る前に判定する）
    const isFirstRoundHand = this._rounds.length === 0;

    // 場（東・南）が変わったら、場を作る
    if (this._rounds.length <= Math.floor(this._dealerMoves / 4)) {
      this.createRound();
    }

    const players = this.createRoundHandPlayers((this._dealerMoves % 4) + 1);
    // 場風は、親が4回移るごとに東 → 南と変わる
    const roundWind = Tile.windOf(Math.floor(this._dealerMoves / 4));
    this.currentRound.hands.push(new GameRoundHand(players, this.input, this.createGameTable(isFirstRoundHand), this.events, roundWind));
  }

  // チート（配牌固定）は、半荘の最初の局だけに使う
  createGameTable(isFirstRoundHand: boolean): GameTable {
    if (isFirstRoundHand && this.gameOption.cheatOption) {
      const cheatTable = new CheatTableBuilder();

      this.gameOption.cheatOption.playerDrawTilesList.forEach((playerDealedTiles, index) => {
        cheatTable.setPlayerDrawTiles(playerDealedTiles, index);
      });

      return new GameTable(cheatTable.build().washedTiles);
    } else {
      return new GameTable();
    }
  }

  // 場生成
  createRound(): void {
    this._rounds.push(new GameRound());
  }

  createRoundHandPlayers(roundHandNumber: number): FourMembers<GameRoundHandPlayer> {
    // map はタプルの長さを保てない（戻り値が配列になる）ので、4人分を並べてタプルを作る
    // 局の始まりの持ち点も渡す（リーチできるかに使う）
    const create = (index: number) => {
      const person = this.players[(index + roundHandNumber - 1) % this.players.length];
      return new GameRoundHandPlayer(person, index, new PlayerHand(), this.scoreBoard.scoreOf(person));
    };
    return [create(0), create(1), create(2), create(3)];
  }

  status(option: { round: boolean; player: boolean; dora: boolean }): string {
    const label: string[] = [];

    option ??= { round: true, player: true, dora: true };

    if (option.round) {
      label.push(this.roundHandName);
    }

    if (option.dora) {
      const doras = this.currentRoundHand.table.kingsWall.doras;
      label.push(`ドラ: ${doras.map((dora) => Tile.toEmojiMoji(dora)).join(" ")}`);
    }

    if (label.length > 0) {
      label.push("|");
    }

    if (option.player) {
      // 風と席を添字で組にする（linqts の Zip の代わり）
      const playerLabelList = this.players.map((player, index) => `${WindNameList[index]}家: ${player.name}`);

      label.push(playerLabelList.join(" "));
    }

    return label.join(" ");
  }

  // 半荘開始
  init(): void {
    this.events.publish({ type: "game-started" });

    // 起家決め
    this.decideFirstDealer();

    // 東1局生成
    this.createRoundHand();
  }

  // 半荘終了。最終の持ち点と順位を流す（同じ点なら起家に近い人が上）
  end(): void {
    const ranking = this.scoreBoard.ranking(this.players).map(({ person, score }) => ({ id: person.id, name: person.name, score }));
    this.events.publish({ type: "game-ended", ranking });
  }
}
