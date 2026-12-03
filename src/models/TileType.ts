import * as Constants from "../constants.js";

export class TileType {
  static isSuitsType(char: string): boolean {
    return char == Constants.ManduChar || char == Constants.PinduChar || char == Constants.SouduChar;
  }
}
