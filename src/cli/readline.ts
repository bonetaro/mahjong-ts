import { select } from "@inquirer/prompts";
import * as readline from "node:readline/promises";
import { logger } from "../lib/logging.js";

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
  while (true) {
    const ans = await readInput(message);

    if (!condition || condition(ans)) {
      return ans;
    }

    logger.info(`無効です。もう一度入力してください。`);
  }
};

// 一覧から矢印キーで1つ選ぶ。選んだ選択肢の value がそのまま戻り値になる
export const selectChoices = async (message: string, choices: Array<{ name: string; value: string }>): Promise<string> => {
  return select({ message, choices, pageSize: choices.length });
};
