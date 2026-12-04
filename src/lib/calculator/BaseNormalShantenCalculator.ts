import type { 牌 } from "../../types/MahjongTypes.js";
import { HandTilesParser } from "./HandTilesParser.js";
import { SevenPairsCalculator } from "./SevenPairsCalculator.js";
import { TerminalsAndHonorsCalculator } from "./TerminalsAndHonorsCalculator.js";
import { BaseShantenCalculator } from "./IShantenCalculator.js";
import { Mentsu } from "../../models/Mentsu.js";
import { DragonChar, DragonChars, ManduChar, PinduChar, SouduChar, WindChar, WindChars } from "../../constants.js";

// 34種の牌の並び（萬子1〜9、筒子1〜9、索子1〜9、風牌4種、三元牌3種）。手牌を「種類ごとの枚数」の配列にするときの添字に使う
// テンプレートリテラルに as const を付けると、string ではなく "1m" などのリテラル型として推論される
const TileKinds: readonly 牌[] = [
  ...([ManduChar, PinduChar, SouduChar] as const).flatMap((color) => ([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((num) => `${num}${color}` as const)),
  ...WindChars.map((char) => `${char}${WindChar}` as const),
  ...DragonChars.map((char) => `${char}${DragonChar}` as const),
];

// 数牌の種類数（添字がこれより小さければ数牌）
const SuitKindsCount = 27;

// 手牌の分け方1通りでの、各ブロックの数
type Blocks = { shuntsu: number; koutsu: number; pair: number; tatsu: number };

// 手牌を「34種それぞれ何枚あるか」の配列にする
const toCounts = (tiles: 牌[]): number[] => {
  const counts = new Array<number>(TileKinds.length).fill(0);
  tiles.forEach((tile) => {
    counts[TileKinds.indexOf(tile)]++;
  });
  return counts;
};

export abstract class BaseNormalShantenCalculator extends BaseShantenCalculator {
  // 手牌の分け方1通りについて、シャンテン数を計算する
  // 引数は副露を含む各ブロックの数。pairCount は雀頭も含めた対子の数
  abstract calculate(shuntsuCount: number, koutsuCount: number, pairCount: number, tatsuCount: number): number;

  // シャンテン数に数えられるブロックの数を求める（引き算方式・足し算方式で共通）
  // 4面子1雀頭のうち、雀頭以外の4つの枠に入るのは面子か塔子（雀頭以外の対子を含む）だけなので、面子と塔子は合わせて4つまでしか数えない
  protected countUsableBlocks(shuntsuCount: number, koutsuCount: number, pairCount: number, tatsuCount: number) {
    const mentsu = shuntsuCount + koutsuCount;
    const hasHead = pairCount > 0;
    const tatsuLike = pairCount - (hasHead ? 1 : 0) + tatsuCount; // 雀頭にしない対子と塔子
    const usableTatsu = Math.min(tatsuLike, 4 - mentsu);

    return { mentsu, hasHead, usableTatsu };
  }

  calculateShanten(): number {
    const parser = new HandTilesParser(this.hand);

    const furoShuntsuCount = this.hand.openMentsuList.filter((mentsu) => Mentsu.isRunMentsu(mentsu.tiles)).length;
    // 副露槓子は刻子として扱う
    const furoKotsuCount = this.hand.openMentsuList.filter((mentsu) => Mentsu.isKoutsuMentsu(mentsu.tiles) || Mentsu.isKanMentsu(mentsu.tiles)).length;

    // 手牌全体の、すべての分け方を試して最小値をとる
    // 打牌前（3n+2枚）でも同じ式で数えられる。そのときの値は「最善の打牌をしたあとのシャンテン数」で、和了していれば -1 になる
    let normalResult = Infinity;
    this.searchBlocks(toCounts(this.hand.tiles), 0, { shuntsu: 0, koutsu: 0, pair: 0, tatsu: 0 }, (blocks) => {
      const shanten = this.calculate(blocks.shuntsu + furoShuntsuCount, blocks.koutsu + furoKotsuCount, blocks.pair, blocks.tatsu);
      normalResult = Math.min(normalResult, shanten);
    });

    const chitoitsuResult = new SevenPairsCalculator(this.hand).calculateShanten(parser);
    const kokushiResult = new TerminalsAndHonorsCalculator(this.hand).calculateShanten();

    return Math.min(normalResult, chitoitsuResult, kokushiResult);
  }

  // 手牌の分け方をすべて試す（バックトラック）。分け方が1通り決まるたびに visit を呼ぶ
  // 前の種類から順に、その種類の牌を「刻子・順子・対子・塔子・浮き牌」のどれとして取るかを試す
  private searchBlocks(counts: number[], index: number, blocks: Blocks, visit: (blocks: Blocks) => void): void {
    // 牌が残っている種類まで進める
    while (index < counts.length && counts[index] === 0) {
      index++;
    }

    // すべての牌の取り方が決まった
    if (index >= counts.length) {
      visit(blocks);
      return;
    }

    // indexes の牌を取り除いて続きを探し、終わったら戻す
    const take = (indexes: number[], next: Blocks) => {
      indexes.forEach((i) => {
        counts[i]--;
      });
      this.searchBlocks(counts, index, next, visit);
      indexes.forEach((i) => {
        counts[i]++;
      });
    };

    const isSuit = index < SuitKindsCount;
    const num = (index % 9) + 1; // 数牌のときの数字

    // 刻子
    if (counts[index] >= 3) {
      take([index, index, index], { ...blocks, koutsu: blocks.koutsu + 1 });
    }

    // 順子
    if (isSuit && num <= 7 && counts[index + 1] > 0 && counts[index + 2] > 0) {
      take([index, index + 1, index + 2], { ...blocks, shuntsu: blocks.shuntsu + 1 });
    }

    // 対子
    if (counts[index] >= 2) {
      take([index, index], { ...blocks, pair: blocks.pair + 1 });
    }

    // 塔子（両面・辺張）
    if (isSuit && num <= 8 && counts[index + 1] > 0) {
      take([index, index + 1], { ...blocks, tatsu: blocks.tatsu + 1 });
    }

    // 塔子（嵌張）
    if (isSuit && num <= 7 && counts[index + 2] > 0) {
      take([index, index + 2], { ...blocks, tatsu: blocks.tatsu + 1 });
    }

    // 浮き牌（どのブロックにも使わない）
    take([index], blocks);
  }
}
