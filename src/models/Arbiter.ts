import type { OtherPlayersChoice } from "./PlayerInput.js";
import type { PlayerIndex } from "../types/MahjongTypes.js";

// 調停役（Arbiter）。他家それぞれの答えを集めたものから、優先順位で何が起きるかを1つに決める
// 答えを集めること（Turn が1人ずつ聞く）と、決めること（ここ）を分ける。決める側は入力だけで結果が決まる純粋な関数
// 答えも結果もデータ（人は席の番号）。席を人に戻すのは、結果からコマンドを作る側（Turn）
//
// 優先順位：ロン → ポン・大明槓 → チー → 何もしない
// - ロンは、ロンを選んだ人が全員和了する（ダブロン）。答えの並び（打牌者に近い順）のまま返すので、先頭が上家取りで本場・供託をもらう人
// - ロンを選んだ人が3人なら、三家和（途中流局）で誰も和了しない
// - ポン・大明槓とチーは、同じ牌を2人が鳴くことになるので、ポン・大明槓を優先する（ポンと大明槓は、牌の数から同時には選べない）

// 1つの牌で和了できる人の数の上限（これを超えたら三家和）
export const MaxRonWinners = 2;

// 鳴きの選択（ポン・大明槓・チー）
export type MeldChoice = Extract<OtherPlayersChoice, { kind: "pon" | "daiminkan" | "chi" }>;

export type Arbitration =
  | { readonly kind: "nothing" }
  | { readonly kind: "ron"; readonly winners: readonly PlayerIndex[] }
  | { readonly kind: "triple-ron" }
  | { readonly kind: "meld"; readonly choice: MeldChoice };

// answers は、聞いた順（打牌者に近い順）の答え
export const arbitrate = (answers: readonly OtherPlayersChoice[]): Arbitration => {
  const winners = answers.flatMap((answer) => (answer.kind === "ron" ? [answer.seat] : []));
  if (winners.length > MaxRonWinners) {
    return { kind: "triple-ron" };
  }
  if (winners.length > 0) {
    return { kind: "ron", winners };
  }

  const melds = answers.filter((answer): answer is MeldChoice => answer.kind === "pon" || answer.kind === "daiminkan" || answer.kind === "chi");
  const meld = melds.find((answer) => answer.kind !== "chi") ?? melds[0];

  return meld === undefined ? { kind: "nothing" } : { kind: "meld", choice: meld };
};
