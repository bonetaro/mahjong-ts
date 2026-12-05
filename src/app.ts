import { ConsoleInput } from "./cli/ConsoleInput.js";
import { ConsoleView } from "./cli/ConsoleView.js";
import { gameOption } from "./config.js";
import { Game } from "./models/Game.js";
import type { GameOption } from "./models/GameOption.js";
import { EventBus } from "./lib/EventBus.js";
import type { GameEvent } from "./models/GameEvent.js";

const main = async (option: GameOption) => {
  // 出来事を流すバスを作り、コンソールの表示に購読させてから、ゲームに渡す
  const events = new EventBus<GameEvent>();
  new ConsoleView(events);

  const game = new Game(option, new ConsoleInput(), events);
  game.init();

  do {
    game.startRoundHand();
    await game.roundHandLoop();
  } while (await game.nextRoundHand());

  game.end();
};

main(gameOption);
