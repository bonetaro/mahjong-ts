import type { PlayerChoice } from "../../src/models/PlayerInput.js";
import { notationOf } from "../../src/models/TableTile.js";
import type { 卓牌 } from "../../src/types/MahjongTypes.js";

// 手番の選択肢を、比べやすい文字にする（"tsumo"・"ankan 9p"・"discard 1m"）。卓の牌は書き方で書く
// drawn（ツモ牌）を渡すと、ツモ牌を選ぶ選択肢の後ろに「*」を付ける（ツモ切りかを確かめるとき）
export const choiceTexts = (choices: readonly PlayerChoice[], drawn: 卓牌 | null = null): string[] =>
  choices.map((choice) => {
    if (!("tile" in choice)) {
      return choice.kind;
    }
    if (typeof choice.tile === "string") {
      return `${choice.kind} ${choice.tile}`;
    }
    return `${choice.kind} ${notationOf(choice.tile)}${choice.tile.id === drawn?.id ? "*" : ""}`;
  });
