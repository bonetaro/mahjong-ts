import type { FourMembers, PlayerDirection, PlayerIndex, 牌 } from "../types/MahjongTypes.js";
import { isPlayerIndex } from "../types/MahjongTypeGuards.js";
import { DrawTile, Tile } from "./Tile.js";
import type { Game } from "./Game.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import { GameTable } from "./GameTable.js";
import { Turn } from "./Turn.js";
import type { TurnResult } from "./TurnResult.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import * as Commands from "./Command.js";
import { WindNameList } from "../constants.js";
import type { PlayerInput } from "./PlayerInput.js";
import { listDiscardTiles } from "./Choices.js";

// 局
export class GameRoundHand {
  private _isDraw = false; // 流局
  private _playerIndex: PlayerIndex = 0;

  constructor(
    public players: FourMembers<GameRoundHandPlayer>,
    private readonly input: PlayerInput,
    public readonly table = new GameTable()
  ) {
    logger.debug("gameRoundHand create");
  }

  get isDraw(): boolean {
    return this._isDraw;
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

  // 局の進み具合。例: "残り：40牌 ドラ: 🀇 (1m)"
  // 巡目は、ポンやチーで手番が飛ぶと意味がなくなるので出さない
  get progressStatus(): string {
    const doras = this.table.kingsWall.doras.map((dora) => Tile.toEmojiMoji(dora)).join(" ");

    return `残り：${this.table.restTilesCount}牌 ドラ: ${doras}`;
  }

  name(game: Game): string {
    return `${WindNameList[game.roundCount - 1]}${game.currentRound.hands.length}局`;
  }

  dealTiles(num: number): Array<牌> {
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

  // ポン、チー、カン(大明槓)を実行
  // 引数の型が MeldCommand なので、ポン・チー・大明槓以外は渡せない（実行時に確かめなくてよい）
  executeMeldCommand = async (command: Commands.MeldCommand, player: GameRoundHandPlayer): Promise<牌> => {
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

  // 局のループ
  mainLoop = async () => {
    while (true) {
      const turnResult = await new Turn(this, this.input).run();

      if (turnResult.playerWin) {
        this.playerWinEnd(turnResult);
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

      logger.info(`${this.currentPlayer.fullName}の手番です`);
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

  // 和了した人の手牌（副露を含む）と和了牌を表示する。点数計算と連荘はまだない
  tsumoEnd(command: Commands.TsumoCommand): void {
    const drawingTile = command.who.hand.drawingTile;
    if (drawingTile === null) {
      throw new CustomError({ message: "ツモ牌がないのにツモ和了した", who: command.who.name });
    }

    const rinshan = drawingTile.kingsTile ? "（嶺上開花）" : "";
    logger.info(`${command.who.fullName}が${Tile.toEmojiMoji(drawingTile.tile)}でツモ和了しました${rinshan}`);
    logger.info(command.who.status);
  }

  // ロンした人（who）・振り込んだ人（whomPlayer）・和了牌と、ロンした人の手牌を表示する。点数計算と連荘はまだない
  ronEnd(command: Commands.RonCommand | Commands.ChankanRonCommand): void {
    const winner = command.who;
    logger.info(`${winner.fullName}が${command.whomPlayer(this).fullName}から${Tile.toEmojiMoji(command.tile)}でロン和了しました`);
    // 和了牌は手牌に入れていないので、足した手牌を作って表示する
    logger.info(`${winner.name}の手牌 ${winner.hand.withTile(command.tile).status}`);
  }

  drawEnd(): void {
    logger.info("流局しました");

    this._isDraw = true;
  }
}
