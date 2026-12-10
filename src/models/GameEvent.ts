import type { AbortiveDrawReason, HandResult } from "./HandSettlement.js";
import type { FuResult } from "../lib/yaku/Fu.js";
import type { Limit, WinPoints } from "../lib/yaku/Score.js";
import type { MeldSnapshot, TableMeld } from "./Mentsu.js";
import type { PlayerIndex, 卓牌, 牌 } from "../types/MahjongTypes.js";

// ゲームの出来事。モデルがイベントバスに流し、表示・ログ・牌譜などが購読する
//
// 決まり
// - 中身は変わらないデータにする（readonly）。モデルのオブジェクト（手牌・プレイヤーなど）は載せず、必要な値を写して載せる
//   → そのまま JSON にでき、牌譜・通信・AI に渡すのにも使える
// - 人は、局の中の席の番号（seat。0 が東家）で表す。名前などは round-hand-started で一度だけ渡す
// - type は「何が起きたか」を過去形で書く（tile-discarded など）。命令（〜せよ）ではなく、起きた事実

// 鳴きの種類（暗槓・加槓も含む）
export type MeldKind = MeldSnapshot["kind"];

// 包（責任払い）のある役満
export type PaoYaku = "大三元" | "大四喜";

// 局に座っている人と、その時点の持ち点
export type SeatPlayer = { readonly id: string; readonly name: string; readonly score: number };

// 半荘の最終の順位（順位の高い順）
export type RankedPlayer = { readonly id: string; readonly name: string; readonly score: number };

// 和了の役。yakuman は役満の数（0なら役満でない。役満ならドラは数えない）。han は役の翻とドラ・裏ドラの合計
// uraDora は裏ドラの数（リーチしていなければ0）
// 役の判定の結果（YakuResult）から、分け方（decomposition）を除いたもの
export type WonYaku = {
  readonly yaku: readonly { readonly name: string; readonly han: number }[];
  readonly yakuman: number;
  readonly dora: number;
  readonly uraDora: number;
  readonly akaDora: number;
  readonly han: number;
};

// 和了の点数。符の内訳、満貫などの上限（届いていなければ null）、誰がいくら払うか（本場・供託は含まない）
export type WonScore = {
  readonly fu: FuResult;
  readonly limit: Limit | null;
  readonly points: WinPoints;
};

export type GameEvent =
  | { readonly type: "game-started" }
  | { readonly type: "game-ended"; readonly ranking: readonly RankedPlayer[] }
  // 局が始まった（配牌のあと）。players は席の順（東家から）。name は「東1局 1本場」のような局の名前
  | {
      readonly type: "round-hand-started";
      readonly name: string;
      readonly honba: number;
      readonly kyotaku: number;
      readonly players: readonly SeatPlayer[];
      readonly doras: readonly 牌[];
    }
  // 局が終わり、精算した。deltas は席ごとの点の増減、scores は精算後の持ち点（どちらも席の順）
  // honba・kyotaku は次の局の本場と供託。renchan は親が続けるか
  | {
      readonly type: "round-hand-ended";
      readonly result: HandResult;
      readonly deltas: readonly number[];
      readonly scores: readonly number[];
      readonly renchan: boolean;
      readonly honba: number;
      readonly kyotaku: number;
    }
  | { readonly type: "turn-changed"; readonly seat: PlayerIndex }
  // 牌をツモった。kingsTile は嶺上牌か
  // todo 他家には見せない情報（ツモった牌）を含む。全員向けと本人向けに分けるのは、プレイヤーごとの見え方を作るとき
  // 卓の牌の番号からは種類がわかる（番号 = 種類×4＋何枚目）ので、他家向けには番号ごと載せない
  | { readonly type: "tile-drawn"; readonly seat: PlayerIndex; readonly tile: 卓牌; readonly kingsTile: boolean }
  // 牌を捨てた。tsumogiri はツモった牌をそのまま捨てたか（手出しなら false）
  | { readonly type: "tile-discarded"; readonly seat: PlayerIndex; readonly tile: 卓牌; readonly tsumogiri: boolean }
  // リーチを宣言した（このあと宣言牌の tile-discarded が続く）。宣言牌でロンされたら成立しない
  // double はダブルリーチ（第一巡のリーチ）か
  | { readonly type: "riichi-declared"; readonly seat: PlayerIndex; readonly tile: 卓牌; readonly double: boolean }
  // 鳴いた（暗槓・加槓も含む）。from は牌を出した人（暗槓・加槓は null）
  | { readonly type: "melded"; readonly seat: PlayerIndex; readonly kind: MeldKind; readonly tile: 牌; readonly from: PlayerIndex | null }
  // 包が決まった。seat は鳴いた人（和了すれば yaku が確定する）、pao は確定させる牌を捨てた人
  | { readonly type: "pao-established"; readonly seat: PlayerIndex; readonly pao: PlayerIndex; readonly yaku: PaoYaku }
  // ドラが増えた（カンのとき）。doras は増えたあとのドラ全部
  | { readonly type: "dora-revealed"; readonly doras: readonly 牌[] }
  // ロンできたのに見逃した（同巡内フリテンになる）
  | { readonly type: "ron-passed"; readonly seat: PlayerIndex }
  // 和了した。hand は和了牌を除いた手牌、melds は副露、yaku は役・ドラ・翻
  | ({
      readonly type: "won";
      readonly seat: PlayerIndex;
      // 和了牌・手牌（和了牌を除く）・副露は卓の牌（赤い5を表示できるように）
      readonly tile: 卓牌;
      readonly hand: readonly 卓牌[];
      readonly melds: readonly TableMeld[];
      readonly yaku: WonYaku;
      readonly score: WonScore;
      // 裏ドラ（ドラになる牌）。リーチした人の和了のときだけ見せる（リーチでなければ空）
      readonly uraDoras: readonly 牌[];
      // 包の人の席（なければ null）
      readonly pao: PlayerIndex | null;
    } & ({ readonly method: "tsumo"; readonly rinshan: boolean } | { readonly method: "ron"; readonly from: PlayerIndex }))
  // 流局（山が尽きた）。nagashi は流し満貫の人の席（いなければ空）
  | { readonly type: "exhaustive-draw"; readonly nagashi: readonly PlayerIndex[] }
  // 途中流局。九種九牌なら、流局にした人と手牌（ツモ牌を含む14枚）も載せる
  | ({ readonly type: "abortive-draw" } & (
      | { readonly reason: "nine-terminals"; readonly seat: PlayerIndex; readonly hand: readonly 牌[] }
      | { readonly reason: Exclude<AbortiveDrawReason, "nine-terminals"> }
    ));
