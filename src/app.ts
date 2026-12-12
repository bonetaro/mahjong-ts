import { parseArgs } from "node:util";
import { ConsoleInput } from "./cli/ConsoleInput.js";
import { ConsoleView } from "./cli/ConsoleView.js";
import { gameOption } from "./config.js";
import { Game } from "./models/Game.js";
import type { GameOption } from "./models/GameOption.js";
import { EventBus } from "./lib/EventBus.js";
import type { GameEvent } from "./models/GameEvent.js";
import { seededRandom } from "./lib/Random.js";
import { logger } from "./lib/logging.js";

// 乱数の種。--seed=123 で指定できる（同じ種と同じ選択なら、同じ対局になる）。指定がなければ作る
const seedOf = (): number => {
  const { values } = parseArgs({ options: { seed: { type: "string" } } });
  if (values.seed === undefined) {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  const seed = Number(values.seed);
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) {
    throw new Error(`--seed は 0 以上 4294967295 以下の整数で指定する: ${values.seed}`);
  }
  return seed;
};

const main = async (option: GameOption) => {
  // 出来事を流すバスを作り、コンソールの表示に購読させてから、ゲームに渡す
  const events = new EventBus<GameEvent>();
  new ConsoleView(events);

  const seed = seedOf();
  logger.info(`乱数の種: ${seed}（--seed=${seed} で同じ配牌を再現できる）`);

  const game = new Game(option, { input: new ConsoleInput(), events, random: seededRandom(seed) });
  game.init();

  do {
    game.startRoundHand();
    await game.roundHandLoop();
  } while (await game.nextRoundHand());

  game.end();
};

main(gameOption);
