import { ChiCommand, DaiMinKanCommand, PonCommand } from "../../src/models/Command.js";
import type { GameRoundHand } from "../../src/models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../../src/models/GameRoundHandPlayer.js";
import { chooseOfKind, notationOf, tableTileOf, type 牌表記 } from "../../src/models/TableTile.js";
import type { PlayerDirection, 卓牌 } from "../../src/types/MahjongTypes.js";
import { handTiles } from "./handTile.js";

// 鳴きのコマンドを書き方で作る（テスト用）。コマンドは卓の牌を受け取るので、書き方から卓の牌を探す
// 鳴く牌は、捨てた人（direction の方向の人）の河の最後の牌。書き方が違えば、その書き方の別の牌（河の牌ではないので、実行すると例外になる）
// 手牌から出す牌は、書き方で並べれば手牌から探す（handTiles）。省略したら、鳴く牌と同じ種類を赤でない牌から選ぶ

const calledTile = (roundHand: GameRoundHand, who: GameRoundHandPlayer, direction: PlayerDirection, notation: 牌表記): 卓牌 => {
  const last = roundHand.getPlayerByDirection(who, direction).discardTiles.at(-1)?.tableTile;
  return last !== undefined && notationOf(last) === notation ? last : tableTileOf(notation);
};

// 鳴く牌と同じ種類の牌を、手牌から count 枚（赤でない牌から）
const sameKindTiles = (who: GameRoundHandPlayer, called: 卓牌, count: number): 卓牌[] => {
  const rest = [...who.hand.tableTiles];
  return Array.from({ length: count }, () => {
    const tile = chooseOfKind(rest, called.kind);
    if (tile === undefined) {
      throw new Error(`手牌に ${called.kind} が足りない`);
    }
    rest.splice(rest.indexOf(tile), 1);
    return tile;
  });
};

export const ponCommand = (roundHand: GameRoundHand, who: GameRoundHandPlayer, direction: PlayerDirection, notation: 牌表記, own?: 牌表記[]): PonCommand => {
  const called = calledTile(roundHand, who, direction, notation);
  return new PonCommand(who, direction, called, own === undefined ? sameKindTiles(who, called, 2) : handTiles(who.hand, own));
};

export const daiminkanCommand = (roundHand: GameRoundHand, who: GameRoundHandPlayer, direction: PlayerDirection, notation: 牌表記): DaiMinKanCommand => {
  const called = calledTile(roundHand, who, direction, notation);
  return new DaiMinKanCommand(who, direction, called, sameKindTiles(who, called, 3));
};

// チーは上家からしか鳴けないので、方向は上家（toTheLeft）
export const chiCommand = (roundHand: GameRoundHand, who: GameRoundHandPlayer, notation: 牌表記, own: 牌表記[]): ChiCommand =>
  new ChiCommand(who, "toTheLeft", calledTile(roundHand, who, "toTheLeft", notation), handTiles(who.hand, own));
