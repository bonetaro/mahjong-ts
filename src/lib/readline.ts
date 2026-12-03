import { select } from "@inquirer/prompts";
import * as readline from "node:readline/promises";
import { logger } from "./index.js";
import { type PlayerHand, Tile } from "../models/index.js";
import { type CommandType, isCommandType } from "../types/index.js";
import { CommandTypeNames } from "../constants.js";
import { Helper } from "./helper.js";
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
  if (Helper.isInt(answer)) {
    return Number(answer);
  }

  throw new CustomError(answer);
};

// todo コマンドによって戻り値の型を変える
export const selectCommand = async (message: string, hand: PlayerHand, commandTypeList: CommandType[]): Promise<CommandType | number> => {
  // todo 食い替えを禁止する対応

  const tileChoices = commandTypeList.includes("discard")
    ? hand.tiles.map((tile, index) => {
        return {
          name: Tile.toEmojiMoji(tile),
          value: index.toString(),
        };
      })
    : [];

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
    return choice;
  }

  const num = Number(choice);
  if (Helper.isRangeNumber(num, hand.tiles.length)) {
    return num;
  }

  throw new CustomError({ message: "選んだ値がコマンドでも牌の番号でもない", choice });
};

// 一覧から矢印キーで1つ選ぶ。選んだ選択肢の value がそのまま戻り値になる
const selectChoices = async (message: string, choices: Array<{ name: string; value: string }>): Promise<string> => {
  return select({ message, choices, pageSize: choices.length });
};

export default selectChoices;
