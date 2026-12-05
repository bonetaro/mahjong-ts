import { Tile } from "../../models/Tile.js";
import type { 牌 } from "../../types/MahjongTypes.js";
import type { Block, WaitShape } from "./Decomposer.js";
import type { YakuContext } from "./Yaku.js";

// 符の計算。符の内訳（何で何符付いたか）をデータとして返し、合計と10符単位の切り上げもここで行う
// 内訳を言葉にするのは表示の側（ConsoleView）。計算と言葉を分けておく

export type FuItem =
  // 副底（和了すれば必ず付く20符）
  | { readonly kind: "base"; readonly fu: number }
  // 門前でロンした
  | { readonly kind: "menzen-ron"; readonly fu: number }
  // ツモ和了した（平和のツモには付けない）
  | { readonly kind: "tsumo"; readonly fu: number }
  // 嵌張・辺張・単騎待ち
  | { readonly kind: "wait"; readonly wait: WaitShape; readonly fu: number }
  // 役牌の雀頭（三元牌・自風・場風。連風牌なら自風と場風の両方で4符）
  | { readonly kind: "pair"; readonly tile: 牌; readonly fu: number }
  // 刻子・槓子。concealed は暗刻・暗槓か（ロンで完成した双碰の刻子は明刻）
  | { readonly kind: "meld"; readonly block: Block; readonly concealed: boolean; readonly fu: number }
  // 鳴いた平和の形（符が副底だけ）でロンしたときは、30符にする
  | { readonly kind: "open-pinfu"; readonly fu: number }
  // 七対子は25符で決まり（切り上げない）
  | { readonly kind: "seven-pairs"; readonly fu: number };

export type FuResult = {
  readonly items: readonly FuItem[];
  // 内訳の合計（切り上げ前）
  readonly raw: number;
  // 10符単位に切り上げたもの（七対子は25符のまま）
  readonly total: number;
};

/**
 * 符を計算する
 * @param context 和了の材料（分け方・ツモかロンか・自風・場風・門前か）
 * @param pinfu 平和が付いているか（平和のツモは、ツモの2符を付けない）
 */
export const calculateFu = (context: YakuContext, pinfu: boolean): FuResult => {
  const { decomposition } = context;

  switch (decomposition.kind) {
    case "seven-pairs":
      return { items: [{ kind: "seven-pairs", fu: 25 }], raw: 25, total: 25 };
    case "thirteen-orphans":
      // 役満は符を使わない
      return { items: [], raw: 0, total: 0 };
    case "standard":
      break;
  }

  const items: FuItem[] = [{ kind: "base", fu: 20 }];

  if (context.menzen && context.method === "ron") {
    items.push({ kind: "menzen-ron", fu: 10 });
  }

  if (context.method === "tsumo" && !pinfu) {
    items.push({ kind: "tsumo", fu: 2 });
  }

  const { wait } = decomposition;
  if (wait === "kanchan" || wait === "penchan" || wait === "tanki") {
    items.push({ kind: "wait", wait, fu: 2 });
  }

  const pairFu = valuePairFu(context, decomposition.pair);
  if (pairFu > 0) {
    items.push({ kind: "pair", tile: decomposition.pair, fu: pairFu });
  }

  for (const block of decomposition.blocks) {
    if (block.kind === "shuntsu") continue;

    // ロンで完成した双碰の刻子は、他家の牌で作ったので明刻と同じに数える
    const completedByRon = context.method === "ron" && wait === "shanpon" && !block.open && block.kind === "koutsu" && block.tile === context.winningTile;
    const concealed = !block.open && !completedByRon;
    items.push({ kind: "meld", block, concealed, fu: meldFu(block, concealed) });
  }

  const raw = sumFu(items);

  // 鳴いていて副底しかない（鳴いた平和の形のロン）なら、30符にする
  if (!context.menzen && raw === 20) {
    items.push({ kind: "open-pinfu", fu: 10 });
    return { items, raw, total: 30 };
  }

  return { items, raw, total: Math.ceil(raw / 10) * 10 };
};

// 雀頭の符。三元牌・自風・場風なら2符ずつ（連風牌なら自風と場風で4符）
const valuePairFu = (context: YakuContext, pair: 牌): number =>
  (Tile.isSangenpai(pair) ? 2 : 0) + (pair === context.seatWind ? 2 : 0) + (pair === context.roundWind ? 2 : 0);

// 刻子・槓子の符。明刻の中張牌が2符で、么九牌なら2倍、暗刻なら2倍、槓子なら4倍
const meldFu = (block: Block, concealed: boolean): number => {
  const terminalOrHonor = Tile.isTerminalOrHonourTile(block.tile) ? 2 : 1;
  const hidden = concealed ? 2 : 1;
  const kan = block.kind === "kantsu" ? 4 : 1;
  return 2 * terminalOrHonor * hidden * kan;
};

const sumFu = (items: readonly FuItem[]): number => items.reduce((sum, item) => sum + item.fu, 0);
