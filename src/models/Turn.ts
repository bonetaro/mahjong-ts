import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { logger } from "../lib/logging.js";
import * as Commands from "./Command.js";
import type { GameRoundHand } from "./GameRoundHand.js";
import { findInChoices, listChankanChoices, listDiscardChoices, listOtherPlayersChoices, listPlayerChoices, type OtherPlayerChoices } from "./Choices.js";
import { arbitrate, type MeldChoice } from "./Arbiter.js";
import type { OtherPlayersChoice, PlayerInput } from "./PlayerInput.js";
import { OtherPlayersTurnResult, PlayerTurnResult, type TurnResult } from "./TurnResult.js";
import { notationOf } from "./TableTile.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import type { PlayerIndex, 卓牌 } from "../types/MahjongTypes.js";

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

    // ツモもしくは槍槓。九種九牌で局が終わったときも、他家の番には進まない
    if (playerTurnResult.playerWin || this.roundHand.isEnded) {
      return playerTurnResult;
    }

    // 牌をツモったプレイヤー以外のプレイヤーのターン(プレイヤーが捨てた牌へのアクション。鳴いた後に捨てた牌をさらに鳴く処理も含まれる)
    return await this.otherPlayersTurn(discardedTileOf(playerTurnResult));
  };

  // 牌をツモったプレイヤーのターン（槍槓も含まれる）
  playerTurn = async (): Promise<PlayerTurnResult | OtherPlayersTurnResult> => {
    while (true) {
      const playerCommand = await this.decidePlayerCommand();

      switch (playerCommand.kind) {
        case "tsumo":
        case "nine-terminals":
        case "discard":
        case "riichi":
          this.roundHand.executeCommand(playerCommand);
          return new PlayerTurnResult(playerCommand);

        case "ankan":
        case "kakan": {
          // 槍槓できる人がいれば、カンを実行する前に聞く（槍槓されたら、カンは成り立たない）
          const chankanCommand = await this.decideChankanCommand(playerCommand);
          if (chankanCommand !== null) {
            return new OtherPlayersTurnResult(chankanCommand);
          }
          // 槍槓が三家和になったときも、カンは成り立たずに局が終わる
          if (this.roundHand.isEnded) {
            return new PlayerTurnResult(playerCommand);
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
  // 大明槓のあとの嶺上開花（ツモ和了）や槍槓で終わることもあるので、結果は手番のプレイヤーの結果のこともある
  otherPlayersTurn = async (playerDiscardTile: 卓牌): Promise<TurnResult> => {
    let discardTile = playerDiscardTile;

    while (true) {
      // ロンされなければ途中流局になる打牌か（四風連打・四家立直・四開槓）。そのときは、ロンだけを聞く
      const abortiveReason = this.roundHand.abortiveDrawReasonAfterDiscard();
      const otherPlayerCommand = await this.decideOtherPlayersCommand(discardTile, abortiveReason !== null);

      // 三家和で、局がもう終わっている（ほかの途中流局よりも先に決まる）
      if (this.roundHand.isEnded) {
        return new OtherPlayersTurnResult(otherPlayerCommand);
      }

      // 誰もロンしなかったので、途中流局
      if (abortiveReason !== null && otherPlayerCommand.kind === "nothing") {
        this.roundHand.abortiveDrawEnd(abortiveReason);
        return new OtherPlayersTurnResult(otherPlayerCommand);
      }

      // 鳴きよりもロンが最優先で処理される
      // 誰も反応しなかったら、次のプレイヤーのツモ番（ターンが終わる）
      switch (otherPlayerCommand.kind) {
        case "nothing":
        case "ron":
        case "chankan":
          return new OtherPlayersTurnResult(otherPlayerCommand);

        case "daiminkan": {
          // 大明槓は嶺上牌をツモるので、そのあとはふつうの手番と同じ（嶺上開花のツモ和了・続けてのカン・打牌）
          this.roundHand.setCurrentPlayer(otherPlayerCommand.who);
          this.roundHand.executeCommand(otherPlayerCommand);

          // 嶺上開花・槍槓で和了したか、槍槓の三家和で局が終わったら抜ける
          const result = await this.playerTurn();
          if (result.playerWin || this.roundHand.isEnded) {
            return result;
          }
          discardTile = discardedTileOf(result);
          continue;
        }

        case "pon":
        case "chi": {
          // 鳴いた人に手番を変更する
          this.roundHand.setCurrentPlayer(otherPlayerCommand.who);
          // 鳴きを実行し、捨てる牌を選ばせる（大明槓と違って嶺上牌をツモらないので、打牌だけ）
          this.roundHand.executeCommand(otherPlayerCommand);
          const discardCommand = await this.decideDiscardAfterCall();
          this.roundHand.executeCommand(discardCommand);
          discardTile = discardCommand.tableTile;

          // 捨てた牌に対し、ほかのプレイヤーにアクションをさせるために、whileループを繰り返す
          continue;
        }

        default:
          return Helper.assertNever(otherPlayerCommand);
      }
    }
  };

  // 手番のプレイヤーに選ばせ、選んだものが一覧にあるかを確かめてからコマンドにする
  private async decidePlayerCommand(): Promise<Commands.PlayerCommand> {
    const player = this.roundHand.currentPlayer;
    const choices = listPlayerChoices(player, this.roundHand.situation);

    // 選べるものが1つ（リーチの後のツモ切りなど）なら、聞かずに進める
    const answer = choices.length === 1 ? choices[0] : await this.input.choosePlayerAction(this.roundHand, player, choices);
    const choice = findInChoices(choices, answer);

    switch (choice.kind) {
      case "discard":
        return new Commands.DiscardCommand(player, choice.tile);
      case "riichi":
        return new Commands.RiichiCommand(player, choice.tile);
      case "tsumo":
        return new Commands.TsumoCommand(player);
      case "nine-terminals":
        return new Commands.NineTerminalsCommand(player);
      case "ankan":
        return new Commands.AnKanCommand(player, choice.tile);
      case "kakan":
        return new Commands.KaKanCommand(player, choice.tile);
      default:
        return Helper.assertNever(choice);
    }
  }

  // 槍槓。カンした牌でロンできる人に聞く。ロンする人がいなければ null（本当に「ない」ことがあるので、型に書く）
  // 3人がロンを選んだら、三家和で局を終えて null を返す（呼ぶ側は、局が終わったかを確かめる）
  private async decideChankanCommand(command: Commands.AnKanCommand | Commands.KaKanCommand): Promise<Commands.ChankanRonCommand | null> {
    const kanPlayer = command.who;
    const otherPlayers = this.roundHand.players.filter((player) => player.id !== kanPlayer.id);
    // 奪われる牌は、カンに使う手牌の1枚（カンと同じ選び方。赤でない牌が先）
    const robbedTile = kanPlayer.hand.chooseTile(command.tile);
    const list = listChankanChoices(kanPlayer, otherPlayers, robbedTile, command.kind, this.roundHand.situation);

    const answers = await this.askOtherPlayers(robbedTile, list);
    this.recordPassedRons(list, answers);

    // 槍槓の選択肢はロンと何もしないだけなので、鳴きにはならない
    const arbitration = arbitrate(answers);
    switch (arbitration.kind) {
      case "ron":
        return new Commands.ChankanRonCommand(this.playersAt(arbitration.winners), kanPlayer, robbedTile);
      case "triple-ron":
        this.roundHand.abortiveDrawEnd("triple-ron");
        return null;
      default:
        return null;
    }
  }

  // 鳴いた（ポン・チー）あとの打牌を選ばせる。一覧は打牌だけなので、手番の選択と同じ形で聞く
  private async decideDiscardAfterCall(): Promise<Commands.DiscardCommand> {
    const player = this.roundHand.currentPlayer;
    const choices = listDiscardChoices(player);
    const choice = findInChoices(choices, await this.input.choosePlayerAction(this.roundHand, player, choices));
    if (choice.kind !== "discard") {
      throw new CustomError({ message: "鳴いたあとに打牌でないものが選ばれた", choice });
    }
    return new Commands.DiscardCommand(player, choice.tile);
  }

  // 選べるものがある人に、1人ずつ聞く（打牌者に近い人から）。選んだものが、その人の一覧にあるかを確かめる
  private async askOtherPlayers(tile: 卓牌, list: OtherPlayerChoices[]): Promise<OtherPlayersChoice[]> {
    const answers: OtherPlayersChoice[] = [];
    for (const { player, choices } of list) {
      const answer = await this.input.chooseOtherPlayerAction(this.roundHand, player, tile, choices);
      answers.push(findInChoices(choices, answer));
    }
    return answers;
  }

  // ロンできたのにロンを選ばなかった人は、見逃したことになり、同巡内フリテンになる（ほかの人の和了・鳴きになった場合も含む）
  // answers は list と同じ順（askOtherPlayers が返したもの）
  private recordPassedRons(list: OtherPlayerChoices[], answers: OtherPlayersChoice[]): void {
    list.forEach(({ player, choices }, index) => {
      if (choices.some((choice) => choice.kind === "ron") && answers[index].kind !== "ron") {
        player.passRon();
        this.roundHand.events.publish({ type: "ron-passed", seat: player.seat });
      }
    });
  }

  // 他家に1人ずつ聞き、調停役が決めたものをコマンドにする
  // ronOnly は、ロンされなければ途中流局になる打牌か（鳴きは選択肢に出ない）
  private async decideOtherPlayersCommand(discardTile: 卓牌, ronOnly: boolean): Promise<Commands.OtherPlayersCommand> {
    const currentPlayer = this.roundHand.currentPlayer;
    const otherPlayers = this.roundHand.players.filter((player) => player.id !== currentPlayer.id);
    const list = listOtherPlayersChoices(currentPlayer, otherPlayers, discardTile, this.roundHand.situation, ronOnly);

    // 誰も「何もしない」しか選べないなら、聞かずに進める（河やほかのプレイヤーの表示も出さない）
    if (list.length === 0) {
      logger.debug(`${notationOf(discardTile)}に対して、誰もアクションできないので次へ進みます`);
      return new Commands.NothingCommand();
    }

    const answers = await this.askOtherPlayers(discardTile, list);
    this.recordPassedRons(list, answers);

    const arbitration = arbitrate(answers);
    switch (arbitration.kind) {
      case "nothing":
        return new Commands.NothingCommand();
      case "ron":
        return new Commands.RonCommand(this.playersAt(arbitration.winners), currentPlayer, discardTile);
      case "triple-ron":
        // 3人がロンを選んだら、誰も和了せずに途中流局（三家和）
        this.roundHand.abortiveDrawEnd("triple-ron");
        return new Commands.NothingCommand();
      case "meld":
        return this.meldCommand(arbitration.choice, discardTile);
      default:
        return Helper.assertNever(arbitration);
    }
  }

  // 調停役が決めた鳴きを、コマンドにする。手牌から出す牌は、選ばれた選択肢のもの（赤い5を使うかも、選択肢で決まっている）
  private meldCommand(choice: MeldChoice, discardTile: 卓牌): Commands.MeldCommand {
    const who = this.roundHand.playerAt(choice.seat);
    // 牌を捨てた人（currentPlayer）が、鳴く人から見てどの方向にいるか
    const direction = this.roundHand.currentPlayer.getDirectionOf(who);
    switch (choice.kind) {
      case "pon":
        return new Commands.PonCommand(who, direction, discardTile, choice.tiles);
      case "daiminkan":
        return new Commands.DaiMinKanCommand(who, direction, discardTile, choice.tiles);
      case "chi":
        return new Commands.ChiCommand(who, direction, discardTile, choice.tiles);
      default:
        return Helper.assertNever(choice);
    }
  }

  // 選択肢・調停役の結果の席の番号を、コマンドに渡す人に戻す（データとモデルの境目）
  private playersAt(seats: readonly PlayerIndex[]): GameRoundHandPlayer[] {
    return seats.map((seat) => this.roundHand.playerAt(seat));
  }
}

// 手番のプレイヤーが捨てた牌（打牌かリーチの宣言牌）。和了でない手番の結果は、どちらかのはず
const discardedTileOf = (result: TurnResult): 卓牌 => {
  const command = result.command;
  if (command.kind === "discard" || command.kind === "riichi") {
    return command.tableTile;
  }
  throw new CustomError(result);
};
