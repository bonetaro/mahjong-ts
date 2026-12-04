import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { logger } from "../lib/logging.js";
import { CommandParser } from "../lib/CommandParser.js";
import { KanCalculator } from "../lib/calculator/MentsuCalculator.js";
import * as Commands from "./Command.js";
import type { GameRoundHand } from "./GameRoundHand.js";
import type { OtherPlayersCandidates, PlayerInput } from "./PlayerInput.js";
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
      const playerCommand = await this.decidePlayerCommand();

      switch (playerCommand.kind) {
        case "tsumo":
        case "discard":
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

  // 手番のプレイヤーに選ばせ、選んだものが候補にあるかを確かめてからコマンドにする
  private async decidePlayerCommand(): Promise<Commands.PlayerCommand> {
    const player = this.roundHand.currentPlayer;
    const candidates = new CommandParser(player.hand).parseAsPlayerCommand();

    const choice = await this.input.choosePlayerAction(this.roundHand, player, candidates);

    switch (choice.kind) {
      case "discard":
        if (!candidates.get("discard")?.includes(choice.tile)) {
          throw new CustomError({ message: "捨てられない牌が選ばれた", choice });
        }

        return new Commands.DiscardCommand(player, choice.tile);

      case "tsumo":
        if (!candidates.has("tsumo")) {
          throw new CustomError({ message: "ツモ和了できないのに選ばれた", choice });
        }

        return new Commands.TsumoCommand(player);

      case "kan": {
        if (!candidates.get("kan")?.includes(choice.tile)) {
          throw new CustomError({ message: "カンできない牌が選ばれた", choice });
        }

        // 暗槓か加槓かは、牌と手牌から決まる
        const calculator = new KanCalculator(player.hand);
        if (calculator.canKakan(choice.tile)) {
          return new Commands.KaKanCommand(player, choice.tile);
        }

        if (calculator.getAnkanCandidateTiles().includes(choice.tile)) {
          return new Commands.AnKanCommand(player, choice.tile);
        }

        throw new CustomError({ message: "暗槓でも加槓でもない", choice });
      }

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

  // 他家に選ばせ、選んだものが候補にあるかを確かめてからコマンドにする
  private async decideOtherPlayersCommand(discardTile: 牌): Promise<Commands.OtherPlayersCommand> {
    const currentPlayer = this.roundHand.currentPlayer;
    const otherPlayers = this.roundHand.players.filter((player) => player.id !== currentPlayer.id);

    const candidates: OtherPlayersCandidates = new Map(
      otherPlayers.map((player) => [
        player,
        new CommandParser(player.hand).parseAsOtherPlayersCommand(discardTile, currentPlayer.isLeftPlayerOf(player), player.isFuriten),
      ])
    );

    // 「何もしない」しか選べないなら、聞かずに進める（河やほかのプレイヤーの表示も出さない）
    const canAct = Array.from(candidates.values()).some((commands) => Array.from(commands.keys()).some((type) => type !== "nothing"));
    if (!canAct) {
      logger.debug(`${Tile.toEmojiMoji(discardTile)}に対して、誰もアクションできないので次へ進みます`);
      return new Commands.NothingCommand();
    }

    const choice = await this.input.chooseOtherPlayersAction(this.roundHand, discardTile, candidates);

    // ロンできたのに選ばなかった人は、同巡内フリテンになる（ほかの人のポンやロンが選ばれた場合も含む）
    candidates.forEach((commands, player) => {
      if (commands.has("ron") && !(choice.kind === "ron" && choice.who.id === player.id)) {
        player.passRon();
      }
    });

    if (choice.kind === "nothing") {
      return new Commands.NothingCommand();
    }

    // 鳴く人の候補
    const whoCandidates = candidates.get(choice.who);
    if (whoCandidates === undefined) {
      throw new CustomError({ message: "鳴けるプレイヤーではない", who: choice.who.name });
    }

    const direction = currentPlayer.getDirectionOf(choice.who);

    switch (choice.kind) {
      case "ron":
        if (!whoCandidates.has("ron")) {
          throw new CustomError({ message: "ロンできないのに選ばれた", who: choice.who.name });
        }

        return new Commands.RonCommand(choice.who, direction, discardTile);

      case "pon":
        if (!whoCandidates.has("pon")) {
          throw new CustomError({ message: "ポンできないのに選ばれた", who: choice.who.name });
        }

        return new Commands.PonCommand(choice.who, direction, discardTile);

      case "daiminkan":
        if (!whoCandidates.has("kan")) {
          throw new CustomError({ message: "カンできないのに選ばれた", who: choice.who.name });
        }

        return new Commands.DaiMinKanCommand(choice.who, direction, discardTile);

      case "chi": {
        const [first, second] = choice.tatsu;
        const chiCandidates = whoCandidates.get("chi") ?? [];
        if (!chiCandidates.some((tiles) => tiles[0] === first && tiles[1] === second)) {
          throw new CustomError({ message: "チーできない塔子が選ばれた", who: choice.who.name, tatsu: choice.tatsu });
        }

        return new Commands.ChiCommand(choice.who, direction, Tile.toSuits(discardTile), choice.tatsu);
      }

      default:
        return Helper.assertNever(choice);
    }
  }
}
