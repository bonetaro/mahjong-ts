import type { MeldSnapshot } from "../../models/Mentsu.js";
import { TileKinds } from "../../models/Tile.js";
import type { 牌 } from "../../types/MahjongTypes.js";
import { CustomError } from "../CustomError.js";

// 和了形の面子分解。和了した手牌を「雀頭＋4面子」に分ける（七対子・国士無双は別の形）
// 1つの手に分け方が複数あることがある（例: 111222333m は刻子3つとも、順子3つとも取れる）。役は分け方ごとに判定し、いちばん高いものを採る

// 面子（ブロック）。和了形を分けたときの部品の1つ
export type Block = {
  readonly kind: "shuntsu" | "koutsu" | "kantsu";
  // 順子はいちばん小さい牌、刻子・槓子はその牌
  readonly tile: 牌;
  // 鳴いて作った面子か（暗槓は鳴いていないので false）
  readonly open: boolean;
};

// 待ちの形。和了牌が、どの部品を完成させたかで決まる
// 両面（23 で 1・4 待ち）、嵌張（13 で 2 待ち）、辺張（12 で 3 待ち・89 で 7 待ち）、単騎（雀頭）、双碰（対子2つのどちらか）
export type WaitShape = "ryanmen" | "kanchan" | "penchan" | "tanki" | "shanpon";

export type Decomposition =
  | {
      readonly kind: "standard";
      readonly pair: 牌;
      // 手の中の面子と副露を合わせた4つ
      readonly blocks: readonly Block[];
      readonly wait: WaitShape;
    }
  | { readonly kind: "seven-pairs"; readonly pairs: readonly 牌[] }
  | { readonly kind: "thirteen-orphans" };

/**
 * 和了形を、すべての分け方に分ける。和了形でなければ空の配列を返す
 * @param tiles 手の中の牌（和了牌を含む。副露の牌は含まない）
 * @param melds 副露（鳴いた面子と暗槓）
 * @param winningTile 和了牌（ツモ牌か、ロンした牌）
 */
export const decompose = (tiles: readonly 牌[], melds: readonly MeldSnapshot[], winningTile: 牌): Decomposition[] => {
  if (tiles.length !== 14 - melds.length * 3 || !tiles.includes(winningTile)) {
    throw new CustomError({ message: "和了の手牌の枚数が合わないか、和了牌が手牌にない", tiles, melds, winningTile });
  }

  const counts = toCounts(tiles);
  const meldBlocks = melds.map((meld) => meldToBlock(meld));

  return [
    ...decomposeStandard(counts, meldBlocks, winningTile),
    ...(melds.length === 0 && isSevenPairs(counts) ? [sevenPairs(counts)] : []),
    ...(melds.length === 0 && isThirteenOrphans(counts) ? [{ kind: "thirteen-orphans" } as const] : []),
  ];
};

// 34種の牌ごとの枚数（添字は TileKinds の並び）。数牌の順子は添字が1つずつ続くので、足し算で隣の牌を探せる
const toCounts = (tiles: readonly 牌[]): number[] => {
  const counts = TileKinds.map(() => 0);
  for (const tile of tiles) {
    counts[TileKinds.indexOf(tile)]++;
  }
  return counts;
};

// 順子を始められる添字か（数牌の1〜7。字牌は順子にならない）
const canStartRun = (index: number): boolean => index < 27 && index % 9 <= 6;

const decomposeStandard = (counts: number[], meldBlocks: readonly Block[], winningTile: 牌): Decomposition[] => {
  const results: Decomposition[] = [];

  // 雀頭の候補を1つずつ試す
  counts.forEach((count, index) => {
    if (count < 2) return;

    counts[index] -= 2;
    for (const blocks of extractBlocks(counts)) {
      const pair = TileKinds[index];
      for (const wait of waitShapes(pair, blocks, winningTile)) {
        results.push({ kind: "standard", pair, blocks: [...blocks, ...meldBlocks], wait });
      }
    }
    counts[index] += 2;
  });

  return results;
};

/**
 * 残りの牌を、面子だけで使い切る分け方をすべて返す（使い切れなければ空の配列）
 * いちばん小さい牌は、必ずどこかの面子に入る。その牌を「刻子にする」か「順子の頭にする」かの2通りを試し、残りを同じように分ける（再帰）
 * いちばん小さい牌から決めるので、同じ分け方を2回数えることはない
 * counts は試すあいだだけ書き換え、戻るときに元に戻す（バックトラック）
 */
const extractBlocks = (counts: number[]): Block[][] => {
  const index = counts.findIndex((count) => count > 0);
  if (index < 0) {
    // 全部使い切った。面子のない分け方が1つ
    return [[]];
  }

  const tile = TileKinds[index];
  const results: Block[][] = [];

  if (counts[index] >= 3) {
    counts[index] -= 3;
    for (const rest of extractBlocks(counts)) {
      results.push([{ kind: "koutsu", tile, open: false }, ...rest]);
    }
    counts[index] += 3;
  }

  if (canStartRun(index) && counts[index + 1] > 0 && counts[index + 2] > 0) {
    counts[index]--;
    counts[index + 1]--;
    counts[index + 2]--;
    for (const rest of extractBlocks(counts)) {
      results.push([{ kind: "shuntsu", tile, open: false }, ...rest]);
    }
    counts[index]++;
    counts[index + 1]++;
    counts[index + 2]++;
  }

  return results;
};

// 和了牌が完成させた部品から、待ちの形を出す。和了牌が入る部品が複数あれば、形も複数になる（例: 34455m に 5m は両面とも嵌張とも取れる）
// 同じ形を2回数えないように Set にする（同じ順子が2つあるときなど）
const waitShapes = (pair: 牌, blocks: readonly Block[], winningTile: 牌): WaitShape[] => {
  const shapes = new Set<WaitShape>();

  if (pair === winningTile) {
    shapes.add("tanki");
  }

  for (const block of blocks) {
    if (block.kind === "koutsu" && block.tile === winningTile) {
      shapes.add("shanpon");
    }

    if (block.kind === "shuntsu") {
      const position = TileKinds.indexOf(winningTile) - TileKinds.indexOf(block.tile);
      const startNumber = TileKinds.indexOf(block.tile) % 9; // 0 なら 1、6 なら 7 から始まる順子

      if (position === 1) {
        shapes.add("kanchan");
      } else if ((position === 2 && startNumber === 0) || (position === 0 && startNumber === 6)) {
        // 12 で 3 待ち、89 で 7 待ち
        shapes.add("penchan");
      } else if (position === 0 || position === 2) {
        shapes.add("ryanmen");
      }
    }
  }

  return [...shapes];
};

/**
 * 暗刻・暗槓か（符と三暗刻で使う）。順子なら false
 * 鳴いた面子は明刻。ロンで完成した双碰の刻子も、他家の牌で作ったので明刻と同じに数える
 */
export const isConcealedTriplet = (block: Block, wait: WaitShape, winningTile: 牌, method: "tsumo" | "ron"): boolean => {
  if (block.kind === "shuntsu" || block.open) {
    return false;
  }
  const completedByRon = method === "ron" && wait === "shanpon" && block.kind === "koutsu" && block.tile === winningTile;
  return !completedByRon;
};

// 副露を部品にする。チーの順子は、鳴いた牌と塔子のいちばん小さい牌で表す
const meldToBlock = (meld: MeldSnapshot): Block => {
  switch (meld.kind) {
    case "ankan":
      return { kind: "kantsu", tile: meld.tile, open: false };
    case "pon":
      return { kind: "koutsu", tile: meld.tile, open: true };
    case "daiminkan":
    case "kakan":
      return { kind: "kantsu", tile: meld.tile, open: true };
    case "chi": {
      const [smallest] = [meld.tile, ...meld.tatsu].toSorted((a, b) => TileKinds.indexOf(a) - TileKinds.indexOf(b));
      return { kind: "shuntsu", tile: smallest, open: true };
    }
  }
};

// 七対子：7種の対子。同じ牌4枚を2つの対子とは数えない
const isSevenPairs = (counts: readonly number[]): boolean => counts.filter((count) => count === 2).length === 7;

const sevenPairs = (counts: readonly number[]): Decomposition => ({
  kind: "seven-pairs",
  pairs: TileKinds.filter((_, index) => counts[index] === 2),
});

// 国士無双：么九牌13種を1枚ずつと、そのうち1種をもう1枚。么九牌以外がなければ、13種がそろっていることだけ確かめればよい
const terminalAndHonorIndexes = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

const isThirteenOrphans = (counts: readonly number[]): boolean =>
  terminalAndHonorIndexes.every((index) => counts[index] >= 1) && counts.every((count, index) => count === 0 || terminalAndHonorIndexes.includes(index));
