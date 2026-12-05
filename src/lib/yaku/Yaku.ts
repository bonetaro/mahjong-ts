import type { MeldSnapshot } from "../../models/Mentsu.js";
import { Tile } from "../../models/Tile.js";
import type { 四風牌, 牌 } from "../../types/MahjongTypes.js";
import { type Decomposition, decompose } from "./Decomposer.js";
import { calculateFu, type FuResult } from "./Fu.js";
import { type BasicPoints, basicPoints } from "./Score.js";

// 役の判定。役は「名前・翻・条件」を持つデータにして、表（配列）に並べる（Specification パターン）
// 役を足すときは、表に1行足すだけでよい。判定の流れ（judgeYaku）は変えない

// 和了したときの状況。判定に使う材料をまとめたもの
export type WinInput = {
  // 手の中の牌（和了牌を含む。副露の牌は含まない）
  readonly tiles: readonly 牌[];
  readonly melds: readonly MeldSnapshot[];
  readonly winningTile: 牌;
  readonly method: "tsumo" | "ron";
  readonly seatWind: 四風牌;
  readonly roundWind: 四風牌;
  readonly riichi: boolean;
  // ドラ（表示牌ではなく、ドラになる牌）
  readonly doras: readonly 牌[];
};

// 1つの分け方について、役の条件を確かめるための材料
export type YakuContext = WinInput & {
  readonly decomposition: Decomposition;
  // 門前か（鳴いた面子がないか。暗槓だけなら門前）
  readonly menzen: boolean;
  // 副露を含めた、すべての牌
  readonly allTiles: readonly 牌[];
};

export type Yaku = {
  readonly name: string;
  // 門前のときの翻
  readonly han: number;
  // 鳴いたときの翻（食い下がり）。null なら門前でなければ付かない（門前限定）
  readonly openHan: number | null;
  readonly yakuman?: true;
  readonly test: (context: YakuContext) => boolean;
};

// ---- 条件の部品 ----

const isDragon = (tile: 牌): boolean => Tile.isSangenpai(tile);

// 刻子か槓子で、その牌のものがあるか（役牌に使う）
const hasTriplet = (context: YakuContext, tile: 牌): boolean =>
  context.decomposition.kind === "standard" && context.decomposition.blocks.some((block) => block.kind !== "shuntsu" && block.tile === tile);

// 雀頭にすると符が付く牌（役牌）か。三元牌・自風・場風
const isValuePair = (context: YakuContext, tile: 牌): boolean => isDragon(tile) || tile === context.seatWind || tile === context.roundWind;

// ---- 役の表 ----

// 平和は符の計算でも使う（平和のツモは20符）ので、名前を定数にしておく
const PinfuName = "平和";

export const YakuList: readonly Yaku[] = [
  { name: "立直", han: 1, openHan: null, test: (context) => context.riichi },
  { name: "門前清自摸和", han: 1, openHan: null, test: (context) => context.method === "tsumo" },
  {
    name: PinfuName,
    han: 1,
    openHan: null,
    // 4つとも順子、雀頭が役牌でない、両面待ち
    test: (context) => {
      const { decomposition } = context;
      return (
        decomposition.kind === "standard" &&
        decomposition.blocks.every((block) => block.kind === "shuntsu") &&
        !isValuePair(context, decomposition.pair) &&
        decomposition.wait === "ryanmen"
      );
    },
  },
  // 喰いタンあり（鳴いても付く）
  { name: "断么九", han: 1, openHan: 1, test: (context) => context.allTiles.every((tile) => !Tile.isTerminalOrHonourTile(tile)) },
  {
    name: "一盃口",
    han: 1,
    openHan: null,
    // 同じ順子が2つ（二盃口はまだ扱わないので、同じ順子が2組あっても一盃口1つ）
    test: ({ decomposition }) => {
      if (decomposition.kind !== "standard") return false;
      const runs = decomposition.blocks.filter((block) => block.kind === "shuntsu").map((block) => block.tile);
      return runs.some((tile, index) => runs.indexOf(tile) !== index);
    },
  },
  { name: "役牌 白", han: 1, openHan: 1, test: (context) => hasTriplet(context, "wd") },
  { name: "役牌 發", han: 1, openHan: 1, test: (context) => hasTriplet(context, "gd") },
  { name: "役牌 中", han: 1, openHan: 1, test: (context) => hasTriplet(context, "rd") },
  // 自風と場風が同じ（連風牌）なら、両方が付いて2翻になる
  { name: "自風牌", han: 1, openHan: 1, test: (context) => hasTriplet(context, context.seatWind) },
  { name: "場風牌", han: 1, openHan: 1, test: (context) => hasTriplet(context, context.roundWind) },
  { name: "七対子", han: 2, openHan: null, test: ({ decomposition }) => decomposition.kind === "seven-pairs" },
  { name: "国士無双", han: 13, openHan: null, yakuman: true, test: ({ decomposition }) => decomposition.kind === "thirteen-orphans" },
];

// ---- 判定 ----

export type YakuResult = {
  readonly decomposition: Decomposition;
  readonly yaku: readonly { readonly name: string; readonly han: number }[];
  readonly yakuman: boolean;
  readonly dora: number;
  // 役の翻とドラの合計（役満なら役の翻だけ）
  readonly han: number;
  readonly fu: FuResult;
  readonly basicPoints: BasicPoints;
};

/**
 * 和了形の役を判定する。分け方ごとに役・符・点数を出し、点数（基本点）がいちばん高いものを返す
 * 和了形でないか、役が1つもなければ null（ドラは役ではないので、ドラだけでは和了できない）
 */
export const judgeYaku = (input: WinInput): YakuResult | null => {
  const results = createYakuContexts(input)
    .map((context) => judgeDecomposition(context, context.allTiles.filter((tile) => input.doras.includes(tile)).length))
    .filter((result) => result !== null);

  return results.reduce<YakuResult | null>((best, result) => (best === null || isHigher(result, best) ? result : best), null);
};

// 点数が高いほうを採る。同じ点数なら翻が多いほう。それも同じなら先に見つかったもの
const isHigher = (a: YakuResult, b: YakuResult): boolean => {
  if (a.basicPoints.points !== b.basicPoints.points) {
    return a.basicPoints.points > b.basicPoints.points;
  }
  return a.han > b.han;
};

// 分け方ごとの、役の判定の材料。和了形でなければ空（符の計算のテストでも使う）
export const createYakuContexts = (input: WinInput): YakuContext[] => {
  const menzen = input.melds.every((meld) => meld.kind === "ankan");
  const allTiles = [...input.tiles, ...input.melds.flatMap((meld) => meldTiles(meld))];

  return decompose(input.tiles, input.melds, input.winningTile).map((decomposition) => ({ ...input, decomposition, menzen, allTiles }));
};

const judgeDecomposition = (context: YakuContext, dora: number): YakuResult | null => {
  const matched = YakuList.filter((yaku) => (context.menzen || yaku.openHan !== null) && yaku.test(context));
  if (matched.length === 0) {
    return null;
  }

  // 役満があれば、役満だけを数える（ふつうの役とドラは数えない）
  const yakuman = matched.filter((yaku) => yaku.yakuman);
  if (yakuman.length > 0) {
    const yaku = yakuman.map(({ name, han }) => ({ name, han }));
    const han = sumHan(yaku);
    return { decomposition: context.decomposition, yaku, yakuman: true, dora: 0, han, fu: calculateFu(context, false), basicPoints: basicPoints(han, 0, true) };
  }

  const yaku = matched.map(({ name, han, openHan }) => ({ name, han: context.menzen ? han : (openHan ?? han) }));
  const han = sumHan(yaku) + dora;
  const fu = calculateFu(
    context,
    // 平和のツモは、ツモの2符を付けない
    matched.some((yaku) => yaku.name === PinfuName)
  );
  return { decomposition: context.decomposition, yaku, yakuman: false, dora, han, fu, basicPoints: basicPoints(han, fu.total, false) };
};

const sumHan = (yaku: readonly { han: number }[]): number => yaku.reduce((sum, { han }) => sum + han, 0);

// 副露の牌（槓子は4枚）
const meldTiles = (meld: MeldSnapshot): 牌[] => {
  switch (meld.kind) {
    case "ankan":
    case "daiminkan":
    case "kakan":
      return [meld.tile, meld.tile, meld.tile, meld.tile];
    case "pon":
      return [meld.tile, meld.tile, meld.tile];
    case "chi":
      return [meld.tile, ...meld.tatsu];
  }
};
