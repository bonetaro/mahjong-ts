import type { PlayerHand } from "../../src/models/PlayerHand.js";
import { notationOf, type 牌表記 } from "../../src/models/TableTile.js";
import type { 卓牌 } from "../../src/types/MahjongTypes.js";

// 手牌から、この書き方（"1m"・"0m"）の牌を1枚選ぶ。ツモ牌が同じ書き方ならツモ牌（ツモ切り）、なければ例外
// 打牌は卓の牌（1枚）で指定するので、テストでは書き方から手牌の1枚を探す
export const handTile = (hand: PlayerHand, notation: 牌表記): 卓牌 => {
  const sameNotation = hand.tableTiles.filter((tile) => notationOf(tile) === notation);
  const drawnId = hand.drawingTile?.tableTile.id;
  const tile = sameNotation.find((candidate) => candidate.id === drawnId) ?? sameNotation[0];
  if (tile === undefined) {
    throw new Error(`手牌に ${notation} がない`);
  }
  return tile;
};
