// 点数の計算。翻と符から基本点を出し、誰がいくら払うかにする
// 基本点 = 符 × 2^(翻+2)。満貫（2000）より上は、翻の数で決まる上限にする

// 満貫以上の名前。null なら上限に届いていない（符と翻で計算した点）
export type Limit = "mangan" | "haneman" | "baiman" | "sanbaiman" | "yakuman";

export type BasicPoints = {
  readonly points: number;
  readonly limit: Limit | null;
};

// 翻の数で決まる上限（多い順）。13翻以上は数え役満
const limitsByHan: readonly { readonly han: number; readonly limit: Limit; readonly points: number }[] = [
  { han: 13, limit: "yakuman", points: 8000 },
  { han: 11, limit: "sanbaiman", points: 6000 },
  { han: 8, limit: "baiman", points: 4000 },
  { han: 6, limit: "haneman", points: 3000 },
  { han: 5, limit: "mangan", points: 2000 },
];

// 満貫の基本点（流し満貫の精算にも使う）
export const ManganPoints = 2000;
const YakumanPoints = 8000;

/**
 * 基本点
 * @param han 翻（役とドラの合計）
 * @param fu 符（10符単位に切り上げたもの。七対子は25符）
 * @param yakuman 役満の役の数（0なら役満でない）。役満なら翻と符は使わず、役満の数×8000（2つならダブル役満で16000）
 */
export const basicPoints = (han: number, fu: number, yakuman: number): BasicPoints => {
  if (yakuman > 0) {
    return { points: YakumanPoints * yakuman, limit: "yakuman" };
  }

  const byHan = limitsByHan.find((limit) => han >= limit.han);
  if (byHan !== undefined) {
    return { points: byHan.points, limit: byHan.limit };
  }

  // 4翻以下でも、符が多くて2000を超えたら満貫（切り上げ満貫はしないので、4翻30符・3翻60符は満貫にならない）
  const points = fu * 2 ** (han + 2);
  return points > ManganPoints ? { points: ManganPoints, limit: "mangan" } : { points, limit: null };
};

// 和了の点数（誰がいくら払うか）。払う点は、それぞれ100点単位に切り上げる
export type WinPoints =
  // ロン：振り込んだ人が払う
  | { readonly kind: "ron"; readonly points: number }
  // 親のツモ：子の3人が同じ点ずつ払う（「2000点オール」）
  | { readonly kind: "dealer-tsumo"; readonly each: number }
  // 子のツモ：親と、ほかの子2人が払う（「1000・2000点」は子が1000点、親が2000点）
  | { readonly kind: "non-dealer-tsumo"; readonly dealer: number; readonly nonDealer: number };

const roundUp100 = (points: number): number => Math.ceil(points / 100) * 100;

/**
 * 和了の点数
 * ロンは基本点の4倍（親なら6倍）。ツモは、親が和了したら子が2倍ずつ、子が和了したら親が2倍・子が1倍ずつ払う
 */
export const winPoints = (basic: number, dealerWins: boolean, method: "tsumo" | "ron"): WinPoints => {
  if (method === "ron") {
    return { kind: "ron", points: roundUp100(basic * (dealerWins ? 6 : 4)) };
  }

  return dealerWins
    ? { kind: "dealer-tsumo", each: roundUp100(basic * 2) }
    : { kind: "non-dealer-tsumo", dealer: roundUp100(basic * 2), nonDealer: roundUp100(basic) };
};

// 和了した人が受け取る点の合計（本場・供託は含まない）
export const totalWinPoints = (points: WinPoints): number => {
  switch (points.kind) {
    case "ron":
      return points.points;
    case "dealer-tsumo":
      return points.each * 3;
    case "non-dealer-tsumo":
      return points.dealer + points.nonDealer * 2;
  }
};
