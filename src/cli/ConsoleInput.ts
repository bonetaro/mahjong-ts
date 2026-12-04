import { CommandTextCreator } from "./CommandTextCreator.js";
import { readCommand, selectChoices, selectCommand, selectDicardTile } from "./readline.js";
import { CustomError } from "../lib/CustomError.js";
import { Helper } from "../lib/helper.js";
import { logger } from "../lib/logging.js";
import type { GameRoundHand } from "../models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../models/GameRoundHandPlayer.js";
import { Mentsu } from "../models/Mentsu.js";
import type { OtherPlayersCandidates, OtherPlayersChoice, PlayerCandidates, PlayerChoice, PlayerInput } from "../models/PlayerInput.js";
import { Tile } from "../models/Tile.js";
import type { OtherPlayersCommandType, 塔子like, 牌 } from "../types/MahjongTypes.js";

// 他家のメニューに並べる順。ロンは鳴きより優先するので、「何もしない」のすぐ後に置く
const OtherPlayersCommandOrder: readonly OtherPlayersCommandType[] = ["nothing", "ron", "pon", "kan", "chi"];

/**
 * コンソールでの入力。選ぶ前に、判断に要る情報（河・残り枚数など）も表示する
 */
export class ConsoleInput implements PlayerInput {
  async choosePlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, candidates: PlayerCandidates): Promise<PlayerChoice> {
    logger.info(roundHand.progressStatus);
    logger.info(roundHand.riverStatus);

    const commandTypeList = Array.from(candidates.keys());
    const commandText = new CommandTextCreator(commandTypeList).createPlayerCommandText(player);

    const answer = await selectCommand(commandText, player.hand, commandTypeList);

    // 牌を選んだら、その牌を捨てる
    if (answer.kind === "tile") {
      return { kind: "discard", tile: player.hand.tiles[answer.index] };
    }

    switch (answer.type) {
      case "tsumo":
        return { kind: "tsumo" };
      case "kan": {
        // Map.get はキーがなければ undefined を返す。カンを選べたなら候補はあるはずなので、なければ例外にする
        const kanTiles = candidates.get("kan");
        if (kanTiles === undefined) {
          throw new CustomError("カンの候補がない");
        }

        return { kind: "kan", tile: await this.selectKanTile(kanTiles) };
      }
    }

    throw new CustomError(answer);
  }

  async chooseOtherPlayersAction(roundHand: GameRoundHand, _discardTile: 牌, candidates: OtherPlayersCandidates): Promise<OtherPlayersChoice> {
    // 各プレイヤーが選べるコマンドを、重複を除いて1つの一覧にする
    // プレイヤーごとに並び順が違うので、決まった順（何もしない・ロン・ポン・カン・チー）に並べ替える
    const commandTypeList = [...new Set(Array.from(candidates.values()).flatMap((value) => Array.from(value.keys())))].sort(
      (a, b) => OtherPlayersCommandOrder.indexOf(a) - OtherPlayersCommandOrder.indexOf(b)
    );
    const commandText = new CommandTextCreator(commandTypeList).createOtherPlayersCommandText();

    logger.info(roundHand.riverStatus);
    logger.info(
      `ほかのプレイヤー\n${Array.from(candidates.keys())
        .map((player) => `${player.windName}(${player.index}) ${player.status}`)
        .join("\n")}`
    );

    // 実行したいコマンドを選ぶ
    const answer = await selectCommand(commandText, null, commandTypeList);

    if (answer.kind !== "command" || !Helper.includes(commandTypeList, answer.type)) {
      throw new CustomError({ message: "選んだ値が選択肢にない", answer, commandTypeList });
    }

    const type = answer.type;
    switch (type) {
      case "nothing":
        return { kind: "nothing" };
      case "pon":
        return { kind: "pon", who: this.findWho(candidates, type) };
      case "kan":
        return { kind: "daiminkan", who: this.findWho(candidates, type) };
      case "chi": {
        const who = this.findWho(candidates, type);
        return { kind: "chi", who, tatsu: await this.selectTatsu(candidates.get(who)?.get("chi") ?? []) };
      }
      case "ron":
        // ロンできる人は複数いることがある（ポン・チー・カンと違う）ので、2人以上なら選ばせる
        // 和了するのは1人だけ。誰かを選べば、ほかの人は見逃したことになる
        return { kind: "ron", who: await this.selectRonPlayer(candidates) };
      default:
        return Helper.assertNever(type);
    }
  }

  async chooseDiscardTile(_roundHand: GameRoundHand, player: GameRoundHandPlayer): Promise<牌> {
    const commandText = new CommandTextCreator(["discard"]).createPlayerCommandText(player);
    const index = await selectDicardTile(commandText, player.hand);

    return player.hand.tiles[index];
  }

  async confirmNextHand(): Promise<void> {
    await readCommand("次の局に進みます... [press any key]");
  }

  private async selectRonPlayer(candidates: OtherPlayersCandidates): Promise<GameRoundHandPlayer> {
    const ronPlayers = Array.from(candidates.keys()).filter((player) => candidates.get(player)?.has("ron"));

    if (ronPlayers.length === 0) {
      throw new CustomError("ロンできるプレイヤーがいない");
    }

    if (ronPlayers.length === 1) {
      return ronPlayers[0];
    }

    const index = await selectChoices(
      "誰がロンしますか",
      ronPlayers.map((player, index) => ({ name: player.fullName, value: index.toString() }))
    );

    return ronPlayers[Number(index)];
  }

  // 鳴ける人はちょうど1人のはず。linqts の Single と同じく、1人でなければ例外にする
  private findWho(candidates: OtherPlayersCandidates, type: "pon" | "kan" | "chi"): GameRoundHandPlayer {
    const whoList = Array.from(candidates).filter(([, commands]) => commands.has(type));
    if (whoList.length !== 1) {
      throw new CustomError({ message: "鳴けるプレイヤーが1人ではない", type, count: whoList.length });
    }

    return whoList[0][0];
  }

  // 暗槓できる状態で、加槓できる牌を持ってくる場合もあるため、候補が複数なら選ばせる
  private async selectKanTile(candidateTiles: 牌[]): Promise<牌> {
    if (candidateTiles.length === 1) {
      return candidateTiles[0];
    }

    const emojis = Tile.toEmojiArray(candidateTiles);
    const answer = await readCommand(
      `${emojis}${Tile.paddingAfter(emojis)}どの牌をカンしますか？ [0-${candidateTiles.length - 1}] >\n`,
      (input) => 0 <= Number(input) && Number(input) < candidateTiles.length
    );

    return candidateTiles[Number(answer)];
  }

  // 候補は鳴きの種類ごとに 牌[][] で持っている（Map の値の型はキーによって変えられない）。型ガードで 塔子like に絞る
  private async selectTatsu(candidatesList: 牌[][]): Promise<塔子like> {
    const tatsuList = candidatesList.filter((tiles) => Mentsu.isTatsu(tiles));

    if (tatsuList.length === 0) {
      throw new CustomError("チーの候補がない");
    }

    if (tatsuList.length === 1) {
      return tatsuList[0];
    }

    const index = await selectChoices(
      "どの塔子でチーしますか",
      tatsuList.map((values, index) => {
        return { name: Tile.toEmojiArray(values), value: index.toString() };
      })
    );

    return tatsuList[Number(index)];
  }
}
