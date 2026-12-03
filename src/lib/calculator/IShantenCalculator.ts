import type { PlayerHand } from "../../models/PlayerHand.js";
import type { HandTilesParser } from "./HandTilesParser.js";

export interface IShantenCalculator {
  calculateShanten(parser?: HandTilesParser): number;
}

export abstract class BaseShantenCalculator implements IShantenCalculator {
  constructor(protected hand: PlayerHand) {}

  abstract calculateShanten(parser?: HandTilesParser): number;
}
