import type { MeldSnapshot } from "../../models/Mentsu.js";
import { Tile } from "../../models/Tile.js";
import type { 四風牌, 牌 } from "../../types/MahjongTypes.js";
import { type Block, type Decomposition, decompose, isConcealedTriplet } from "./Decomposer.js";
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
  // ダブルリーチか（第一巡で、まだ誰も鳴いていないときのリーチ）。riichi も true にする
  readonly doubleRiichi: boolean;
  // 一発か（リーチしてから自分が次に牌を捨てるまでに、誰も鳴いていない（暗槓も含む））
  readonly ippatsu: boolean;
  // 第一巡か（自分がまだ牌を捨てておらず、まだ誰も鳴いていない（暗槓も含む））。ツモ和了なら天和（親）・地和（子）
  readonly firstTurn: boolean;
  // ドラ（表示牌ではなく、ドラになる牌）
  readonly doras: readonly 牌[];
  // 裏ドラ（表示牌ではなく、ドラになる牌）。リーチしていなければ数えない
  readonly uraDoras: readonly 牌[];
  // 赤ドラ（赤い5）の枚数。手牌・和了牌・副露のすべてで数える
  // 赤かどうかは牌の1枚ごとの性質で、面子の分け方には関係しないので、牌の種類ではなく枚数で受け取る（数えるのは呼ぶ側）
  readonly akaDora: number;
  // 山が残っていないときの和了か（最後の牌のツモ＝海底摸月、最後の捨て牌のロン＝河底撈魚）
  readonly lastTile: boolean;
  // 嶺上牌（カンのあとに王牌からツモる牌）でのツモ和了か
  readonly rinshan: boolean;
  // 槍槓（加槓・暗槓した牌でのロン）か
  readonly chankan: boolean;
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
  // この役が付いたら付かなくなる役の名前（上位の役が下位の役を打ち消す。例: 二盃口が付いたら一盃口は付かない）
  readonly supersedes?: readonly string[];
  readonly test: (context: YakuContext) => boolean;
};

// ---- 条件の部品 ----

const isDragon = (tile: 牌): boolean => Tile.isSangenpai(tile);

// 刻子か槓子で、その牌のものがあるか（役牌に使う）
const hasTriplet = (context: YakuContext, tile: 牌): boolean =>
  context.decomposition.kind === "standard" && context.decomposition.blocks.some((block) => block.kind !== "shuntsu" && block.tile === tile);

// 雀頭にすると符が付く牌（役牌）か。三元牌・自風・場風
const isValuePair = (context: YakuContext, tile: 牌): boolean => isDragon(tile) || tile === context.seatWind || tile === context.roundWind;

// 標準形の4面子（七対子・国士無双なら空）
const blocksOf = ({ decomposition }: YakuContext): readonly Block[] => (decomposition.kind === "standard" ? decomposition.blocks : []);

// 順子のいちばん小さい牌
const runsOf = (context: YakuContext): 牌[] =>
  blocksOf(context)
    .filter((block) => block.kind === "shuntsu")
    .map((block) => block.tile);

// 刻子と槓子
const tripletsOf = (context: YakuContext): Block[] => blocksOf(context).filter((block) => block.kind !== "shuntsu");

// 牌の文字列は「数字（字牌は英字）＋種類」。数牌の種類は m・p・s
const Suits = ["m", "p", "s"] as const;

// 萬子・筒子・索子の3種類に、同じ数のものがそろっているか（三色同順・三色同刻）。字牌は種類が m・p・s でないので、そろわない
const hasSameNumberInAllSuits = (tiles: readonly 牌[]): boolean =>
  tiles.some((tile) => Suits.every((suit) => tiles.some((other) => other[0] === tile[0] && other[1] === suit)));

// 同じ順子の組の数（同じ順子が2つで1組。4つなら2組）。一盃口・二盃口
const identicalRunPairs = (context: YakuContext): number => {
  const counts = new Map<牌, number>();
  for (const tile of runsOf(context)) {
    counts.set(tile, (counts.get(tile) ?? 0) + 1);
  }
  return [...counts.values()].reduce((sum, count) => sum + Math.floor(count / 2), 0);
};

// 暗刻・暗槓の数（ロンで完成した双碰の刻子は数えない）
const concealedTripletCount = (context: YakuContext): number => {
  const { decomposition } = context;
  if (decomposition.kind !== "standard") return 0;
  return decomposition.blocks.filter((block) => isConcealedTriplet(block, decomposition.wait, context.winningTile, context.method)).length;
};

const isYaochu = (tile: 牌): boolean => Tile.isTerminalOrHonourTile(tile);

// 面子に么九牌（一・九・字牌）を含むか。順子は 123 か 789 のとき
const blockHasYaochu = (block: Block): boolean => (block.kind === "shuntsu" ? block.tile[0] === "1" || block.tile[0] === "7" : isYaochu(block.tile));

// 4面子と雀頭のすべてに么九牌を含むか（混全帯么九・純全帯么九）
const allSetsHaveYaochu = (context: YakuContext): boolean =>
  context.decomposition.kind === "standard" && isYaochu(context.decomposition.pair) && context.decomposition.blocks.every(blockHasYaochu);

const hasHonor = (context: YakuContext): boolean => context.allTiles.some((tile) => Tile.isHonours(tile));

// 数牌の種類の数（混一色・清一色）
const suitCount = (context: YakuContext): number => new Set(context.allTiles.filter((tile) => Tile.isSuits(tile)).map((tile) => tile[1])).size;

const isWind = (tile: 牌): boolean => Tile.isKazehai(tile);

// 刻子・槓子のうち、条件に合う牌のものの数（三元牌の刻子の数など）
const tripletCountOf = (context: YakuContext, match: (tile: 牌) => boolean): number => tripletsOf(context).filter((block) => match(block.tile)).length;

// 緑一色に使える牌（索子の 2・3・4・6・8 と發）
const GreenTiles: readonly 牌[] = ["2s", "3s", "4s", "6s", "8s", "gd"];

// 九蓮宝燈：副露なしで1種類の数牌だけ、一と九が3枚以上、二〜八が1枚以上（14枚なので、どれか1つがもう1枚ある）
const isNineGates = (context: YakuContext): boolean => {
  if (context.melds.length > 0 || suitCount(context) !== 1 || hasHonor(context)) return false;
  const counts = Array.from({ length: 9 }, (_, index) => context.allTiles.filter((tile) => tile[0] === `${index + 1}`).length);
  return counts.every((count, index) => count >= (index === 0 || index === 8 ? 3 : 1));
};

// ---- 役の表 ----

// 平和は符の計算でも使う（平和のツモは20符）ので、名前を定数にしておく
const PinfuName = "平和";
// 一盃口は二盃口に打ち消されるので、名前を定数にしておく
const IipeikouName = "一盃口";
const ChantaName = "混全帯么九";
const JunchanName = "純全帯么九";
const HonitsuName = "混一色";
const RiichiName = "立直";

export const YakuList: readonly Yaku[] = [
  { name: RiichiName, han: 1, openHan: null, test: (context) => context.riichi },
  { name: "ダブル立直", han: 2, openHan: null, supersedes: [RiichiName], test: (context) => context.riichi && context.doubleRiichi },
  { name: "一発", han: 1, openHan: null, test: (context) => context.riichi && context.ippatsu },
  { name: "門前清自摸和", han: 1, openHan: null, test: (context) => context.method === "tsumo" },
  // ---- 和了したときの状況で付く役（状況役） ----
  // 嶺上牌は山の牌ではないので、山が残っていなくても海底にはならない
  { name: "海底摸月", han: 1, openHan: 1, test: (context) => context.method === "tsumo" && context.lastTile && !context.rinshan },
  { name: "河底撈魚", han: 1, openHan: 1, test: (context) => context.method === "ron" && context.lastTile },
  { name: "嶺上開花", han: 1, openHan: 1, test: (context) => context.method === "tsumo" && context.rinshan },
  { name: "槍槓", han: 1, openHan: 1, test: (context) => context.method === "ron" && context.chankan },
  // ---- 手の形で付く役 ----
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
  // 同じ順子が2つ。2組あれば二盃口になり、一盃口は付かない
  { name: IipeikouName, han: 1, openHan: null, test: (context) => identicalRunPairs(context) >= 1 },
  { name: "役牌 白", han: 1, openHan: 1, test: (context) => hasTriplet(context, "wd") },
  { name: "役牌 發", han: 1, openHan: 1, test: (context) => hasTriplet(context, "gd") },
  { name: "役牌 中", han: 1, openHan: 1, test: (context) => hasTriplet(context, "rd") },
  // 自風と場風が同じ（連風牌）なら、両方が付いて2翻になる
  { name: "自風牌", han: 1, openHan: 1, test: (context) => hasTriplet(context, context.seatWind) },
  { name: "場風牌", han: 1, openHan: 1, test: (context) => hasTriplet(context, context.roundWind) },
  { name: "七対子", han: 2, openHan: null, test: ({ decomposition }) => decomposition.kind === "seven-pairs" },
  // 萬子・筒子・索子で、同じ数の順子（例: 123m 123p 123s）
  { name: "三色同順", han: 2, openHan: 1, test: (context) => hasSameNumberInAllSuits(runsOf(context)) },
  // 同じ種類で 123・456・789 の順子
  {
    name: "一気通貫",
    han: 2,
    openHan: 1,
    test: (context) => {
      const runs = runsOf(context);
      return Suits.some((suit) => ["1", "4", "7"].every((number) => runs.some((tile) => tile === `${number}${suit}`)));
    },
  },
  // 4面子とも刻子か槓子
  { name: "対々和", han: 2, openHan: 2, test: (context) => context.decomposition.kind === "standard" && tripletsOf(context).length === 4 },
  // 暗刻が4つなら四暗刻（役満）になり、ふつうの役は数えない
  { name: "三暗刻", han: 2, openHan: 2, test: (context) => concealedTripletCount(context) >= 3 },
  // 萬子・筒子・索子で、同じ数の刻子か槓子（例: 555m 555p 555s）
  { name: "三色同刻", han: 2, openHan: 2, test: (context) => hasSameNumberInAllSuits(tripletsOf(context).map((block) => block.tile)) },
  // 槓子が4つなら四槓子（役満）
  { name: "三槓子", han: 2, openHan: 2, test: (context) => tripletsOf(context).filter((block) => block.kind === "kantsu").length >= 3 },
  // 三元牌の刻子が2つと、三元牌の雀頭（役牌の2つは別に付く）。刻子が3つなら大三元（役満）
  {
    name: "小三元",
    han: 2,
    openHan: 2,
    test: (context) => context.decomposition.kind === "standard" && isDragon(context.decomposition.pair) && tripletCountOf(context, isDragon) === 2,
  },
  { name: "二盃口", han: 3, openHan: null, supersedes: [IipeikouName], test: (context) => identicalRunPairs(context) >= 2 },
  // 4面子と雀頭のすべてに么九牌を含む（順子が1つもなければ混老頭になる）
  { name: ChantaName, han: 2, openHan: 1, test: (context) => allSetsHaveYaochu(context) },
  // 混全帯么九のうち、字牌を含まないもの
  { name: JunchanName, han: 3, openHan: 2, supersedes: [ChantaName], test: (context) => allSetsHaveYaochu(context) && !hasHonor(context) },
  // 么九牌だけ（七対子の形でも付く）。字牌だけなら字一色、一・九だけなら清老頭（どちらも役満）
  { name: "混老頭", han: 2, openHan: 2, supersedes: [ChantaName, JunchanName], test: (context) => context.allTiles.every(isYaochu) },
  // 数牌が1種類（字牌はあってもよい）
  { name: HonitsuName, han: 3, openHan: 2, test: (context) => suitCount(context) === 1 },
  // 数牌が1種類で、字牌がない
  { name: "清一色", han: 6, openHan: 5, supersedes: [HonitsuName], test: (context) => suitCount(context) === 1 && !hasHonor(context) },
  // ---- 役満（違う役満が複数あれば複合する。1つの役だけでダブル役満にはしない） ----
  { name: "国士無双", han: 13, openHan: null, yakuman: true, test: ({ decomposition }) => decomposition.kind === "thirteen-orphans" },
  // 暗刻が4つ（ロンで完成した双碰の刻子は暗刻に数えないので、三暗刻・対々和になる）
  { name: "四暗刻", han: 13, openHan: null, yakuman: true, test: (context) => concealedTripletCount(context) === 4 },
  { name: "大三元", han: 13, openHan: 13, yakuman: true, test: (context) => tripletCountOf(context, isDragon) === 3 },
  // 風牌の刻子が3つと、風牌の雀頭
  {
    name: "小四喜",
    han: 13,
    openHan: 13,
    yakuman: true,
    test: (context) => context.decomposition.kind === "standard" && isWind(context.decomposition.pair) && tripletCountOf(context, isWind) === 3,
  },
  { name: "大四喜", han: 13, openHan: 13, yakuman: true, test: (context) => tripletCountOf(context, isWind) === 4 },
  // 字牌だけ（七対子の形でも付く）
  { name: "字一色", han: 13, openHan: 13, yakuman: true, test: (context) => context.allTiles.every((tile) => Tile.isHonours(tile)) },
  // 發がなくてもよい
  { name: "緑一色", han: 13, openHan: 13, yakuman: true, test: (context) => context.allTiles.every((tile) => GreenTiles.includes(tile)) },
  // 一と九だけ
  { name: "清老頭", han: 13, openHan: 13, yakuman: true, test: (context) => context.allTiles.every((tile) => isYaochu(tile) && !Tile.isHonours(tile)) },
  { name: "四槓子", han: 13, openHan: 13, yakuman: true, test: (context) => tripletsOf(context).filter((block) => block.kind === "kantsu").length === 4 },
  { name: "九蓮宝燈", han: 13, openHan: null, yakuman: true, test: isNineGates },
  // 第一巡のツモ和了（まだ誰も鳴いていないので、門前）。親なら天和、子なら地和
  { name: "天和", han: 13, openHan: null, yakuman: true, test: (context) => context.method === "tsumo" && context.firstTurn && context.seatWind === "ew" },
  { name: "地和", han: 13, openHan: null, yakuman: true, test: (context) => context.method === "tsumo" && context.firstTurn && context.seatWind !== "ew" },
];

// ---- 判定 ----

export type YakuResult = {
  readonly decomposition: Decomposition;
  readonly yaku: readonly { readonly name: string; readonly han: number }[];
  // 役満の数（0なら役満でない）。違う役満が2つならダブル役満
  readonly yakuman: number;
  readonly dora: number;
  // 裏ドラの数（リーチしていなければ0）
  readonly uraDora: number;
  // 赤ドラの数
  readonly akaDora: number;
  // 役の翻とドラ・裏ドラ・赤ドラの合計（役満なら役の翻だけ）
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
    .map((context) => judgeDecomposition(context, countDora(context.allTiles, input.doras), input.riichi ? countDora(context.allTiles, input.uraDoras) : 0))
    .filter((result) => result !== null);

  return results.reduce<YakuResult | null>((best, result) => (best === null || isHigher(result, best) ? result : best), null);
};

// ドラの数。同じ牌が2回ドラになっていれば（表示牌が同じ牌のとき）、1枚で2つ数える
const countDora = (tiles: readonly 牌[], doras: readonly 牌[]): number => doras.reduce((sum, dora) => sum + tiles.filter((tile) => tile === dora).length, 0);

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

const judgeDecomposition = (context: YakuContext, dora: number, uraDora: number): YakuResult | null => {
  const candidates = YakuList.filter((yaku) => (context.menzen || yaku.openHan !== null) && yaku.test(context));
  // 上位の役に打ち消される役を除く
  const superseded = new Set(candidates.flatMap((yaku) => yaku.supersedes ?? []));
  const matched = candidates.filter((yaku) => !superseded.has(yaku.name));
  if (matched.length === 0) {
    return null;
  }

  // 役満があれば、役満だけを数える（ふつうの役とドラ・赤ドラは数えない）。違う役満が複数あれば複合する
  const yakuman = matched.filter((yaku) => yaku.yakuman);
  if (yakuman.length > 0) {
    const yaku = yakuman.map(({ name, han }) => ({ name, han }));
    const han = sumHan(yaku);
    return {
      decomposition: context.decomposition,
      yaku,
      yakuman: yakuman.length,
      dora: 0,
      uraDora: 0,
      akaDora: 0,
      han,
      fu: calculateFu(context, false),
      basicPoints: basicPoints(han, 0, yakuman.length),
    };
  }

  const yaku = matched.map(({ name, han, openHan }) => ({ name, han: context.menzen ? han : (openHan ?? han) }));
  const han = sumHan(yaku) + dora + uraDora + context.akaDora;
  const fu = calculateFu(
    context,
    // 平和のツモは、ツモの2符を付けない
    matched.some((yaku) => yaku.name === PinfuName)
  );
  return {
    decomposition: context.decomposition,
    yaku,
    yakuman: 0,
    dora,
    uraDora,
    akaDora: context.akaDora,
    han,
    fu,
    basicPoints: basicPoints(han, fu.total, 0),
  };
};

const sumHan = (yaku: readonly { han: number }[]): number => yaku.reduce((sum, { han }) => sum + han, 0);

// 副露の牌（槓子は4枚）
export const meldTiles = (meld: MeldSnapshot): 牌[] => {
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
