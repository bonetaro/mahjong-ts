import type { GameRoundHand } from "./GameRoundHand.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import type { PlayerIndex, 卓牌, 牌 } from "../types/MahjongTypes.js";

// 手番のプレイヤーの選択。選べるものの一覧は、モデルが作る（Choices.ts の listPlayerChoices）
// リーチ（riichi）は「この牌を捨ててリーチする」という1つの選択（宣言と打牌を分けて聞かない）
// 九種九牌（nine-terminals）は、第一巡で么九牌が9種以上あるとき、流局にする選択
// 打牌とリーチは、手牌の1枚（卓の牌）ごとに選ぶ（赤い5と普通の5、ツモ切りと手出しを選び分けられる）。同じ選択かは番号で比べる
// 鳴いた（ポン・チー）あとの打牌も、打牌だけの一覧でこれを聞く
export type PlayerChoice =
  | { kind: "discard"; tile: 卓牌 }
  | { kind: "riichi"; tile: 卓牌 }
  | { kind: "tsumo" }
  | { kind: "nine-terminals" }
  | { kind: "ankan"; tile: 牌 }
  | { kind: "kakan"; tile: 牌 };

// 他家の選択。選べるものの一覧は、モデルが人ごとに作る（Choices.ts の listOtherPlayersChoices）
// 1人ずつ自分の分を選び、何が起きるかは調停役（Arbiter.ts）が優先順位で決める
// ポン・大明槓・チーは、手牌から出す卓の牌（tiles）を持つ。赤い5を使うか使わないかで、別の選択肢になる。同じ選択かは番号で比べる
// 誰の選択かは席の番号（seat）で表す（モデルのオブジェクトを持たない。選択肢・答えは JSON にして保存・送信できるデータにする）
export type OtherPlayersChoice =
  | { kind: "nothing" }
  | { kind: "ron"; seat: PlayerIndex }
  | { kind: "pon"; seat: PlayerIndex; tiles: readonly 卓牌[] }
  | { kind: "daiminkan"; seat: PlayerIndex; tiles: readonly 卓牌[] }
  | { kind: "chi"; seat: PlayerIndex; tiles: readonly 卓牌[] };

/**
 * プレイヤーの入力。ゲームの側（models）が「何を聞きたいか」を決め、CLI やテストの側が実装する
 * ゲームの側が「選べるものの一覧」を渡し、実装の側は一覧から1つ選んで返す（何が選べるかの判断はしない）
 * 返すのはコマンドではなく「何を選んだか」というデータ。一覧にあるかどうかは、ゲームの側が確かめる
 */
export interface PlayerInput {
  // 手番の行動（ツモ和了・九種九牌・暗槓・加槓・リーチ・打牌）。鳴いたあとの打牌もこれで聞く（一覧は打牌だけ）
  choosePlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, choices: PlayerChoice[]): Promise<PlayerChoice>;

  // 捨てられた牌に対する、他家1人の行動（何もしない・ロン・ポン・チー・大明槓）。槍槓（加槓・暗槓した牌へのロン）もこれで聞く
  // 選べるものがある人に、打牌者に近い人から1人ずつ聞く
  chooseOtherPlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, tile: 卓牌, choices: OtherPlayersChoice[]): Promise<OtherPlayersChoice>;

  // 局が終わり、次の局に進む前の確認
  confirmNextHand(): Promise<void>;
}
