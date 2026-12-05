import type { PlayerHand } from "../../models/PlayerHand.js";
import { Mentsu, MinKouMentsu } from "../../models/Mentsu.js";
import { Tile } from "../../models/Tile.js";
import { Helper } from "../helper.js";
import type { 牌, 塔子like } from "../../types/MahjongTypes.js";

abstract class MentsuCalculator {
  constructor(protected readonly hand: PlayerHand) {}
}

export class KanCalculator extends MentsuCalculator {
  getAnkanCandidateTiles(): 牌[] {
    // リーチの後にできる暗槓（待ちが変わらないときだけ）は、Choices.ts で絞る

    // 同じ牌ごとにまとめ、4枚そろっている牌を返す
    const group = Object.groupBy(this.hand.tiles, (t) => t);

    return Object.values(group)
      .filter((sameTiles) => sameTiles.length === 4)
      .map((sameTiles) => sameTiles[0]);
  }

  canKakan(tile: 牌): boolean {
    return this.hand.openMentsuList.some((mentsu) => mentsu instanceof MinKouMentsu && mentsu.tiles.includes(tile));
  }

  // 手牌（ツモ牌を含む）の中で加槓できる牌。ツモ牌だけでなく、前から手牌にある牌でも加槓できる
  getKakanCandidateTiles(): 牌[] {
    return [...new Set(this.hand.tiles)].filter((tile) => this.canKakan(tile));
  }

  canDaiminkan(tile: 牌): boolean {
    return this.hand.tiles.filter((t) => t === tile).length === 3;
  }
}

export class PonCalculator extends MentsuCalculator {
  canPon(tile: 牌): boolean {
    return this.hand.tiles.filter((t) => t === tile).length >= 2;
  }
}

export class ChiCalculator extends MentsuCalculator {
  chiCandidates(pai: 牌): 塔子like[] {
    if (!Tile.isSuits(pai)) {
      return [];
    }

    // 同じ色の数牌2枚の組み合わせのうち、塔子で、鳴く牌を足すと順子になるもの
    // 条件が2つあるので型の絞り込みは推論されない。戻り値に「pair is 塔子like」と書き、isTatsu で確かめたことを型にする
    const sameColorSuitTiles = this.hand.tiles.filter((t) => Tile.isSuits(t) && Tile.isSameColor(pai, t));

    return Helper.combination(sameColorSuitTiles, 2).filter((pair): pair is 塔子like => Mentsu.isTatsu(pair) && Mentsu.isRunMentsu([...pair, pai]));
  }
}
