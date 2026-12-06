import { readCommand, selectChoices } from "./readline.js";
import { logger } from "../lib/logging.js";
import type { GameRoundHand } from "../models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../models/GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../models/PlayerInput.js";
import { Tile } from "../models/Tile.js";
import { Helper } from "../lib/helper.js";
import type { 牌 } from "../types/MahjongTypes.js";

// 選択肢を、メニューに出す文字にする（何が選べるかはモデルが決めている。ここでは見せ方だけを決める）

export const playerChoiceLabel = (choice: PlayerChoice): string => {
  switch (choice.kind) {
    case "tsumo":
      return "ツモ";
    case "nine-terminals":
      return "九種九牌（流局）";
    case "ankan":
      return `暗槓 ${Tile.toEmojiMoji(choice.tile)}`;
    case "kakan":
      return `加槓 ${Tile.toEmojiMoji(choice.tile)}`;
    case "riichi":
      return `リーチ ${Tile.toEmojiMoji(choice.tile)}`;
    case "discard":
      return Tile.toEmojiMoji(choice.tile);
    default:
      return Helper.assertNever(choice);
  }
};

export const otherPlayersChoiceLabel = (choice: OtherPlayersChoice): string => {
  switch (choice.kind) {
    case "nothing":
      return "何もしない";
    case "ron":
      return `ロン（${choice.who.fullName}）`;
    case "pon":
      return `ポン（${choice.who.fullName}）`;
    case "daiminkan":
      return `カン（${choice.who.fullName}）`;
    case "chi":
      return `チー ${Tile.toEmojiArray(choice.tatsu)}（${choice.who.fullName}）`;
    default:
      return Helper.assertNever(choice);
  }
};

// 一覧をメニューにして、選んだ要素をそのまま返す（メニューの値には、一覧の番号を使う）
const selectFrom = async <T>(message: string, items: T[], label: (item: T) => string): Promise<T> => {
  const index = await selectChoices(
    message,
    items.map((item, index) => ({ name: label(item), value: index.toString() }))
  );

  return items[Number(index)];
};

/**
 * コンソールでの入力。選ぶ前に、判断に要る情報（河・残り枚数など）も表示する
 * 選べるものの一覧はモデルから受け取るので、ここでは表示して1つ選ばせるだけ
 */
export class ConsoleInput implements PlayerInput {
  async choosePlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, choices: PlayerChoice[]): Promise<PlayerChoice> {
    logger.info(roundHand.progressStatus);
    logger.info(roundHand.riverStatus);

    return selectFrom(player.status, choices, playerChoiceLabel);
  }

  async chooseOtherPlayersAction(roundHand: GameRoundHand, discardTile: 牌, choices: OtherPlayersChoice[]): Promise<OtherPlayersChoice> {
    const otherPlayers = roundHand.players.filter((player) => player.id !== roundHand.currentPlayer.id);

    logger.info(roundHand.riverStatus);
    logger.info(`ほかのプレイヤー\n${otherPlayers.map((player) => `${player.windName}(${player.index}) ${player.status}`).join("\n")}`);

    // 槍槓（カンした牌）でも聞くので、「捨てられた」とは書かない
    return selectFrom(`${Tile.toEmojiMoji(discardTile)}に対して、どうしますか`, choices, otherPlayersChoiceLabel);
  }

  async chooseDiscardTile(_roundHand: GameRoundHand, player: GameRoundHandPlayer, tiles: 牌[]): Promise<牌> {
    return selectFrom(player.status, tiles, (tile) => Tile.toEmojiMoji(tile));
  }

  async confirmNextHand(): Promise<void> {
    await readCommand("次の局に進みます... [press any key]");
  }
}
