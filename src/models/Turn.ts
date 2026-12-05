import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { logger } from "../lib/logging.js";
import * as Commands from "./Command.js";
import type { GameRoundHand } from "./GameRoundHand.js";
import { isSameChoice, listOtherPlayersChoices, listPlayerChoices } from "./Choices.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "./PlayerInput.js";
import { Tile } from "./Tile.js";
import { OtherPlayersTurnResult, PlayerTurnResult, type TurnResult } from "./TurnResult.js";
import type { 牌 } from "../types/MahjongTypes.js";

/**
 * プレイヤーが牌を積もって、捨てる => ほかのプレイヤーがアクションするまでの一連の流れ
 */
export class Turn {
  // 入力は外から受け取る（コンソール・テスト用など、実装を取り替えられる）
  constructor(
    private roundHand: GameRoundHand,
    private input: PlayerInput
  ) {}

  run = async (): Promise<TurnResult> => {
    this.roundHand.drawTile(this.roundHand.currentPlayer, this.roundHand.pickWallTile());

    // 牌をツモったプレイヤーのターン（ツモか牌を捨てるか）
    const playerTurnResult = await this.playerTurn();

    // ツモもしくは槍槓
    if (playerTurnResult.playerWin) {
      return playerTurnResult;
    }

    const command = playerTurnResult.command;
    if (command.kind === "discard" || command.kind === "riichi") {
      // 牌をツモったプレイヤー以外のプレイヤーのターン(プレイヤーが捨てた牌へのアクション。鳴いた後に捨てた牌をさらに鳴く処理も含まれる)
      // kind で絞られているので、command は DiscardCommand か RiichiCommand 型になり、tile が使える
      return await this.otherPlayersTurn(command.tile);
    }

    throw new CustomError(playerTurnResult);
  };

  // 牌をツモったプレイヤーのターン（槍槓も含まれる）
  playerTurn = async (): Promise<PlayerTurnResult | OtherPlayersTurnResult> => {
    while (true) {
      const playerCommand = await this.decidePlayerCommand();

      switch (playerCommand.kind) {
        case "tsumo":
        case "discard":
        case "riichi":
          this.roundHand.executeCommand(playerCommand);
          return new PlayerTurnResult(playerCommand);

        case "ankan":
        case "kakan": {
          // todo 槍槓の場合は、カン自体は成立しないらしいので、このタイミング(kanCommandの実行前に)で実行
          const chankanCommand = this.decideChankanCommand(playerCommand);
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
      const otherPlayerCommand = await this.decideOtherPlayersCommand(discardTile);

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

  // 手番のプレイヤーに選ばせ、選んだものが一覧にあるかを確かめてからコマンドにする
  private async decidePlayerCommand(): Promise<Commands.PlayerCommand> {
    const player = this.roundHand.currentPlayer;
    const choices = listPlayerChoices(player, this.roundHand.table.restTilesCount, this.roundHand.roundWind);

    // 選べるものが1つ（リーチの後のツモ切りなど）なら、聞かずに進める
    const choice = choices.length === 1 ? choices[0] : await this.input.choosePlayerAction(this.roundHand, player, choices);
    ensureInChoices(choices, choice);

    switch (choice.kind) {
      case "discard":
        return new Commands.DiscardCommand(player, choice.tile);
      case "riichi":
        return new Commands.RiichiCommand(player, choice.tile);
      case "tsumo":
        return new Commands.TsumoCommand(player);
      case "ankan":
        return new Commands.AnKanCommand(player, choice.tile);
      case "kakan":
        return new Commands.KaKanCommand(player, choice.tile);
      default:
        return Helper.assertNever(choice);
    }
  }

  // 槍槓できる人がいなければ null（本当に「ない」ことがあるので、型に書く）
  private decideChankanCommand(command: Commands.AnKanCommand | Commands.KaKanCommand): Commands.ChankanRonCommand | null {
    // todo 槍槓
    logger.debug("槍槓は未実装", { kind: command.kind });
    return null;
  }

  // 他家に選ばせ、選んだものが一覧にあるかを確かめてからコマンドにする
  private async decideOtherPlayersCommand(discardTile: 牌): Promise<Commands.OtherPlayersCommand> {
    const currentPlayer = this.roundHand.currentPlayer;
    const otherPlayers = this.roundHand.players.filter((player) => player.id !== currentPlayer.id);
    const choices = listOtherPlayersChoices(currentPlayer, otherPlayers, discardTile, this.roundHand.roundWind);

    // 「何もしない」しか選べないなら、聞かずに進める（河やほかのプレイヤーの表示も出さない）
    if (choices.length === 1) {
      logger.debug(`${Tile.toEmojiMoji(discardTile)}に対して、誰もアクションできないので次へ進みます`);
      return new Commands.NothingCommand();
    }

    const choice = await this.input.chooseOtherPlayersAction(this.roundHand, discardTile, choices);
    ensureInChoices(choices, choice);

    // ロンできたのに選ばなかった人は、同巡内フリテンになる（ほかの人のポンやロンが選ばれた場合も含む）
    choices.forEach((other) => {
      if (other.kind === "ron" && !isSameChoice(other, choice)) {
        other.who.passRon();
        this.roundHand.events.publish({ type: "ron-passed", seat: other.who.seat });
      }
    });

    if (choice.kind === "nothing") {
      return new Commands.NothingCommand();
    }

    // 牌を捨てた人（currentPlayer）が、鳴く人から見てどの方向にいるか
    const direction = currentPlayer.getDirectionOf(choice.who);

    switch (choice.kind) {
      case "ron":
        return new Commands.RonCommand(choice.who, direction, discardTile);
      case "pon":
        return new Commands.PonCommand(choice.who, direction, discardTile);
      case "daiminkan":
        return new Commands.DaiMinKanCommand(choice.who, direction, discardTile);
      case "chi":
        return new Commands.ChiCommand(choice.who, direction, Tile.toSuits(discardTile), choice.tatsu);
      default:
        return Helper.assertNever(choice);
    }
  }
}

// 選んだものが一覧にあるかを確かめる（確かめるのはここだけ。種類ごとに確かめると書き漏らしやすい）
const ensureInChoices = <T extends PlayerChoice | OtherPlayersChoice>(choices: T[], choice: T): void => {
  if (!choices.some((c) => isSameChoice(c, choice))) {
    throw new CustomError({ message: "選択肢にないものが選ばれた", choice });
  }
};
