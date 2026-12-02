import { gameOption } from "./config.js";
import { Game, type GameOption } from "./models/index.js";

const main = async (option: GameOption) => {
  const game = new Game(option);
  game.init();

  do {
    game.startRoundHand();
    await game.roundHandLoop();
  } while (await game.nextRoundHand());

  game.end();
};

main(gameOption);
