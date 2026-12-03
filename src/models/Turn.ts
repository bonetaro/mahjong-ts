/* eslint-disable no-case-declarations */
/* eslint-disable no-constant-condition */
import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { askOtherPlayersWhatCommand, askOtherPlayersWhetherDoChankanIfPossible, askPlayerWhatCommand } from "../lib/AskPlayer.js";
import { logger } from "../lib/logging.js";
import type { GameRoundHand } from "./GameRoundHand.js";
import { OtherPlayersTurnResult, PlayerTurnResult, type TurnResult } from "./TurnResult.js";
import type { 牌 } from "../types/MahjongTypes.js";

/**
 * プレイヤーが牌を積もって、捨てる => ほかのプレイヤーがアクションするまでの一連の流れ
 */
export class Turn {
  constructor(private roundHand: GameRoundHand) {}

  run = async (): Promise<TurnResult> => {
    this.roundHand.currentPlayer.drawTile(this.roundHand.pickWallTile());

    // 牌をツモったプレイヤーのターン（ツモか牌を捨てるか）
    const playerTurnResult = await this.playerTurn();

    // ツモもしくは槍槓
    if (playerTurnResult.playerWin) {
      return playerTurnResult;
    }

    const command = playerTurnResult.command;
    if (command.kind === "discard") {
      // 牌をツモったプレイヤー以外のプレイヤーのターン(プレイヤーが捨てた牌へのアクション。鳴いた後に捨てた牌をさらに鳴く処理も含まれる)
      // kind で絞られているので、command は DiscardCommand 型になり、tile が使える
      return await this.otherPlayersTurn(command.tile);
    }

    throw new CustomError(playerTurnResult);
  };

  // 牌をツモったプレイヤーのターン（槍槓も含まれる）
  playerTurn = async (): Promise<PlayerTurnResult | OtherPlayersTurnResult> => {
    while (true) {
      logger.info(this.roundHand.progressStatus);
      logger.info(this.roundHand.riverStatus);
      const playerCommand = await askPlayerWhatCommand(this.roundHand.currentPlayer);

      switch (playerCommand.kind) {
        case "tsumo":
        case "discard":
          this.roundHand.executeCommand(playerCommand);
          return new PlayerTurnResult(playerCommand);

        case "ankan":
        case "kakan": {
          // todo 槍槓の場合は、カン自体は成立しないらしいので、このタイミング(kanCommandの実行前に)で実行
          const chankanCommand = askOtherPlayersWhetherDoChankanIfPossible(playerCommand);
          if (chankanCommand) {
            return new OtherPlayersTurnResult(chankanCommand);
          }

          // カン（暗槓 or 加槓）を実行
          this.roundHand.executeCommand(playerCommand);

          // カンした場合は、PlayerTurnを繰り返す
          continue;
        }

        default:
          return Helper.assertNever(playerCommand);
      }
    }
  };

  // 牌を捨てたプレイヤーに対するアクション（その牌を鳴いて捨てた牌をさらに鳴くアクションも含まれる）
  otherPlayersTurn = async (playerDiscardTile: 牌): Promise<OtherPlayersTurnResult> => {
    let discardTile = playerDiscardTile;

    while (true) {
      // 河は、選択肢を出すときだけ askOtherPlayersWhatCommand の中で表示する
      const otherPlayerCommand = await askOtherPlayersWhatCommand(this.roundHand, discardTile);

      // 鳴きよりもロンが最優先で処理される
      // 誰も反応しなかったら、次のプレイヤーのツモ番（ターンが終わる）
      switch (otherPlayerCommand.kind) {
        case "nothing":
        case "ron":
        case "chankan":
          return new OtherPlayersTurnResult(otherPlayerCommand);

        case "pon":
        case "chi":
        case "daiminkan":
          // 鳴いた人に手番を変更する
          this.roundHand.setCurrentPlayer(otherPlayerCommand.who);
          // 鳴きを実行
          discardTile = await this.roundHand.executeMeldCommand(otherPlayerCommand, otherPlayerCommand.who);

          // 捨てた牌に対し、ほかのプレイヤーにアクションをさせるために、whileループを繰り返す
          continue;

        default:
          return Helper.assertNever(otherPlayerCommand);
      }
    }
  };
}
