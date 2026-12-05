/* eslsnt-disable no-constant-condition */
import { Dice } from "./Dice.js";
import type { GameOption } from "./GameOption.js";
import { GameRound } from "./GameRound.js";
import { GameRoundHand } from "./GameRoundHand.js";
import { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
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

export class Game {
  private _dices = [new Dice(), new Dice()];
  private _rounds: GameRound[] = [];

  // 入力は外から受け取る（app.ts ではコンソール、テストでは決めた答えを返すもの）
  // 出来事を流す先（イベントバス）も外から受け取る。表示などは、ここを購読する。省略したら新しく作る
  constructor(
    public readonly gameOption: GameOption,
    private readonly input: PlayerInput,
    public readonly events = new EventBus<GameEvent>()
  ) {
    logger.debug(`game create`);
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
  };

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
      name: roundHand.name(this),
      players: roundHand.players.map((player) => ({ id: player.id, name: player.name })),
      doras: [...roundHand.table.kingsWall.doras],
    });
  };

  nextRoundHand = async (): Promise<boolean> => {
    if (this.isLastRoundHand()) {
      return false;
    }

    await this.input.confirmNextHand();

    // todo 連荘未実装
    this.createRoundHand();

    return true;
  };

  // 局生成
  createRoundHand() {
    if (this.roundCount === 0 || this.currentRound.hands.length % 4 === 0) {
      this.createRound();
    }

    // 半荘の最初の局か（局を追加する前に判定する）
    const isFirstRoundHand = this.roundCount === 1 && this.currentRound.hands.length === 0;

    const players = this.createRoundHandPlayers(this.currentRound.hands.length + 1);
    this.currentRound.hands.push(new GameRoundHand(players, this.input, this.createGameTable(isFirstRoundHand), this.events));
  }

  isLastRoundHand(): boolean {
    // 南4局で終わり
    return this._rounds.length === 2 && this.currentRound.hands.length === 4;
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
    const create = (index: number) => new GameRoundHandPlayer(this.players[(index + roundHandNumber - 1) % this.players.length], index);
    return [create(0), create(1), create(2), create(3)];
  }

  status(option: { round: boolean; player: boolean; dora: boolean }): string {
    const label: string[] = [];

    option ??= { round: true, player: true, dora: true };

    if (option.round) {
      label.push(this.currentRoundHand.name(this));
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

  // 半荘終了
  end(): void {
    this.events.publish({ type: "game-ended" });
  }
}
