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

// 手牌から、書き方の並びの牌を1枚ずつ選ぶ（同じ牌を2度選ばない）。鳴きで手牌から出す牌など。なければ例外
export const handTiles = (hand: PlayerHand, notations: readonly 牌表記[]): 卓牌[] => {
  const rest = [...hand.tableTiles];
  return notations.map((notation) => {
    const tile = rest.find((candidate) => notationOf(candidate) === notation);
    if (tile === undefined) {
      throw new Error(`手牌に ${notation} が足りない`);
    }
    rest.splice(rest.indexOf(tile), 1);
    return tile;
  });
};
