import { WindNameList } from "../constants.js";
import { CustomError } from "../lib/CustomError.js";
import { logger } from "../lib/logging.js";
import type { Game } from "./Game.js";
import type { GameRoundHand } from "./GameRoundHand.js";

// 場（東場、南場）
export class GameRound {
  private _hands: GameRoundHand[] = [];

  constructor() {
    logger.debug("gameRound create");
  }

  get hands(): GameRoundHand[] {
    return this._hands;
  }

  get currentHand(): GameRoundHand {
    const hand = this._hands.at(-1);
    if (hand === undefined) {
      throw new CustomError("局がまだない");
    }

    return hand;
  }

  name(game: Game): string {
    return `${WindNameList[game.roundCount - 1]}場`;
  }

  isEnd(): boolean {
    return false;
  }
}
