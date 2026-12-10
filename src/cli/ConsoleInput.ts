import { readCommand, selectChoices } from "./readline.js";
import { logger } from "../lib/logging.js";
import type { GameRoundHand } from "../models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../models/GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../models/PlayerInput.js";
import { Helper } from "../lib/helper.js";
import { notationOf } from "../models/TableTile.js";
import type { 卓牌 } from "../types/MahjongTypes.js";
import { playerText, progressText, riversText } from "./TableText.js";
import { tableTileText, toEmojiMoji, toTableEmojiArray } from "./TileText.js";

// 選択肢を、メニューに出す文字にする（何が選べるかはモデルが決めている。ここでは見せ方だけを決める）
// drawn はツモ牌（ポン・チーのあとはない）。ツモ牌を捨てる選択肢には「ツモ切り」と付ける

export const playerChoiceLabel = (choice: PlayerChoice, drawn: 卓牌 | null = null): string => {
  switch (choice.kind) {
    case "tsumo":
      return "ツモ";
    case "nine-terminals":
      return "九種九牌（流局）";
    case "ankan":
      return `暗槓 ${toEmojiMoji(choice.tile)}`;
    case "kakan":
      return `加槓 ${toEmojiMoji(choice.tile)}`;
    case "riichi":
      return `リーチ${choice.tile.id === drawn?.id ? "（ツモ切り）" : ""} ${tableTileText(choice.tile)}`;
    case "discard":
      return `${choice.tile.id === drawn?.id ? "ツモ切り " : ""}${tableTileText(choice.tile)}`;
    default:
      return Helper.assertNever(choice);
  }
};

export const otherPlayersChoiceLabel = (choice: OtherPlayersChoice): string => {
  switch (choice.kind) {
    case "nothing":
      return "何もしない";
    case "ron":
      return "ロン";
    case "pon":
      return `ポン ${toTableEmojiArray(choice.tiles)}`;
    case "daiminkan":
      return "カン";
    case "chi":
      return `チー ${toTableEmojiArray(choice.tiles)}`;
    default:
      return Helper.assertNever(choice);
  }
};

// 打牌・リーチは手牌の1枚ずつが選択肢になっているので、メニューでは同じものをまとめる
// 同じ面（種類と赤）で、ツモ牌かどうかも同じなら、どれを選んでも同じ（どれか1枚を選んだことにする）
export const groupPlayerChoices = (choices: readonly PlayerChoice[], drawn: 卓牌 | null): PlayerChoice[] => {
  const keyOf = (choice: PlayerChoice): string => {
    if (choice.kind === "discard" || choice.kind === "riichi") {
      return `${choice.kind}:${notationOf(choice.tile)}:${choice.tile.id === drawn?.id}`;
    }
    return "tile" in choice ? `${choice.kind}:${choice.tile}` : choice.kind;
  };

  const seen = new Set<string>();
  return choices.filter((choice) => {
    const key = keyOf(choice);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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
    logger.info(progressText(roundHand));
    logger.info(riversText(roundHand));

    const drawn = player.hand.drawingTile?.tableTile ?? null;
    return selectFrom(playerText(player), groupPlayerChoices(choices, drawn), (choice) => playerChoiceLabel(choice, drawn));
  }

  // 1人ずつ聞くので、誰の選択か（名前と手牌）を見せる
  async chooseOtherPlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, tile: 卓牌, choices: OtherPlayersChoice[]): Promise<OtherPlayersChoice> {
    logger.info(riversText(roundHand));

    // 槍槓（カンした牌）でも聞くので、「捨てられた」とは書かない
    return selectFrom(`${player.fullName} ${playerText(player)}\n${tableTileText(tile)}に対して、どうしますか`, choices, otherPlayersChoiceLabel);
  }

  async confirmNextHand(): Promise<void> {
    await readCommand("次の局に進みます... [press any key]");
  }
}
