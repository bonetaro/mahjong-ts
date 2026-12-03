import { ConsoleInput } from "./cli/ConsoleInput.js";
import { gameOption } from "./config.js";
import { Game } from "./models/Game.js";
import type { GameOption } from "./models/GameOption.js";

const main = async (option: GameOption) => {
  const game = new Game(option, new ConsoleInput());
  game.init();

  do {
    game.startRoundHand();
    await game.roundHandLoop();
  } while (await game.nextRoundHand());

  game.end();
};

main(gameOption);
