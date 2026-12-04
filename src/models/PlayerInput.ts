import type { GameRoundHand } from "./GameRoundHand.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import type { OtherPlayersCommandType, PlayerCommandType, 塔子like, 牌 } from "../types/MahjongTypes.js";

// 手番のプレイヤーが選べるもの。コマンドの種類ごとに、対象の牌の候補を持つ
export type PlayerCandidates = Map<PlayerCommandType, 牌[]>;

// 他家が選べるもの。プレイヤーごとに、コマンドの種類と対象の牌の候補を持つ
export type OtherPlayersCandidates = Map<GameRoundHandPlayer, Map<OtherPlayersCommandType, 牌[][]>>;

// 手番のプレイヤーが選んだもの。カンは牌だけを選び、暗槓か加槓かはゲームの側が決める
export type PlayerChoice = { kind: "discard"; tile: 牌 } | { kind: "tsumo" } | { kind: "kan"; tile: 牌 };

// 他家が選んだもの。1つのメニューで1つだけ選ぶので、誰かが選べば、ほかの人は何もしない（見逃す）ことになる
export type OtherPlayersChoice =
  | { kind: "nothing" }
  | { kind: "ron"; who: GameRoundHandPlayer }
  | { kind: "pon"; who: GameRoundHandPlayer }
  | { kind: "daiminkan"; who: GameRoundHandPlayer }
  | { kind: "chi"; who: GameRoundHandPlayer; tatsu: 塔子like };

/**
 * プレイヤーの入力。ゲームの側（models）が「何を聞きたいか」を決め、CLI やテストの側が実装する
 * 返すのはコマンドではなく「何を選んだか」というデータ。候補にあるかどうかは、ゲームの側が確かめる
 */
export interface PlayerInput {
  // 牌をツモったあとの行動（打牌・ツモ和了・カン）
  choosePlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, candidates: PlayerCandidates): Promise<PlayerChoice>;

  // 捨てられた牌に対する、他家の行動（何もしない・ロン・ポン・チー・大明槓）
  chooseOtherPlayersAction(roundHand: GameRoundHand, discardTile: 牌, candidates: OtherPlayersCandidates): Promise<OtherPlayersChoice>;

  // 鳴いたあとに捨てる牌
  chooseDiscardTile(roundHand: GameRoundHand, player: GameRoundHandPlayer): Promise<牌>;

  // 局が終わり、次の局に進む前の確認
  confirmNextHand(): Promise<void>;
}
