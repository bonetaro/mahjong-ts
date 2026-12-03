import { select } from "@inquirer/prompts";
import * as readline from "node:readline/promises";
import { logger } from "./logging.js";
import type { PlayerHand } from "../models/PlayerHand.js";
import { Tile } from "../models/Tile.js";
import type { CommandType } from "../types/MahjongTypes.js";
import { isCommandType } from "../types/MahjongTypeGuards.js";
import { CommandTypeNames } from "../constants.js";
import { CustomError } from "./CustomError.js";

// 1行の文字入力を受け取る。readline/promises の question は Promise を返すので、そのまま await できる
const readInput = async (message: string): Promise<string> => {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    return await rl.question(message);
  } finally {
    rl.close();
  }
};

export const readCommand = async (message: string, condition?: (input: string) => boolean): Promise<string> => {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const ans = await readInput(message);

    if (!condition || condition(ans)) {
      return ans;
    }

    logger.info(`無効です。もう一度入力してください。`);
  }
};

export const selectDicardTile = async (message: string, hand: PlayerHand): Promise<number> => {
  const answer = await selectCommand(message, hand, ["discard"]);
  if (answer.kind === "tile") {
    return answer.index;
  }

  throw new CustomError({ message: "捨てる牌が選ばれなかった", answer });
};

// 選んだもの。コマンドを選んだか、捨てる牌（手牌の番号）を選んだかを kind で見分ける
export type SelectedChoice = { kind: "command"; type: CommandType } | { kind: "tile"; index: number };

// 牌を選ぶ選択肢（discard）を出さないときは、hand に null を渡す
export const selectCommand = async (message: string, hand: PlayerHand | null, commandTypeList: CommandType[]): Promise<SelectedChoice> => {
  // todo 食い替えを禁止する対応

  let tileChoices: Array<{ name: string; value: string }> = [];
  if (commandTypeList.includes("discard")) {
    if (hand === null) {
      throw new CustomError("牌を選ぶ選択肢を出すのに、手牌がない");
    }

    tileChoices = hand.tiles.map((tile, index) => {
      return {
        name: Tile.toEmojiMoji(tile),
        value: index.toString(),
      };
    });
  }

  const commandChoices = commandTypeList
    .filter((type) => type != "discard") // 捨てるコマンドは、牌の選択肢を表示するので不要
    .map((type) => {
      return {
        name: CommandTypeNames[type],
        value: type.toString(),
      };
    });

  const choice = await selectChoices(message, commandChoices.concat(tileChoices));

  if (isCommandType(choice)) {
    return { kind: "command", type: choice };
  }

  // 手牌の番号は 0 〜 枚数-1。枚数と同じ番号は範囲の外
  const index = Number(choice);
  if (hand !== null && Number.isInteger(index) && 0 <= index && index < hand.tiles.length) {
    return { kind: "tile", index };
  }

  throw new CustomError({ message: "選んだ値がコマンドでも牌の番号でもない", choice });
};

// 一覧から矢印キーで1つ選ぶ。選んだ選択肢の value がそのまま戻り値になる
const selectChoices = async (message: string, choices: Array<{ name: string; value: string }>): Promise<string> => {
  return select({ message, choices, pageSize: choices.length });
};

export default selectChoices;
