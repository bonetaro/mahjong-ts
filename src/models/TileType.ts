import * as Constants from "../constants.js";
import type { 数牌の色 } from "../types/MahjongTypes.js";

export class TileType {
  // 数牌の色（萬子・筒子・索子）の文字か。型ガードなので、true のとき char は 数牌の色 に絞られる
  static isSuitsType(char: string): char is 数牌の色 {
    return char === Constants.ManduChar || char === Constants.PinduChar || char === Constants.SouduChar;
  }
}
