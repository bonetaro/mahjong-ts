import type { GameRoundHand } from "./GameRoundHand.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "./PlayerInput.js";
import type { PlayerIndex, 卓牌 } from "../types/MahjongTypes.js";

// 記録の1件。どの問いへの、誰（席）の答えか
// 再実行するときに、記録の順番と問いが食い違ったら（ルールを変えて古い記録が合わなくなったなど）、すぐに気づけるように、答えだけでなく問いの種類と席も持つ
// 答えはデータ（JSON にできる）。選択肢の一覧は、再実行すればモデルがまた作るので記録しない
export type RecordedAnswer =
  | { readonly question: "player-action"; readonly seat: PlayerIndex; readonly answer: PlayerChoice }
  | { readonly question: "other-player-action"; readonly seat: PlayerIndex; readonly answer: OtherPlayersChoice };

/**
 * 選択を記録する入力（Decorator）。本物の入力（inner）を包み、聞かれて返した答えを順に記録する
 * Game・Turn は、記録されていることを知らない。どの入力（コンソール・CPU・テスト用）でも、包むだけで記録できる
 * 聞かれなかった問い（選択肢が1つで聞かずに進めた手番など）は、再実行でも聞かれないので、記録しなくても列はそろう
 * 局の間の確認（confirmNextHand）は答えがないので、記録しない
 */
export class RecordingInput implements PlayerInput {
  private readonly _answers: RecordedAnswer[] = [];

  constructor(private readonly inner: PlayerInput) {}

  // 記録した答え（聞かれた順）
  get answers(): readonly RecordedAnswer[] {
    return this._answers;
  }

  async choosePlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, choices: PlayerChoice[]): Promise<PlayerChoice> {
    const answer = await this.inner.choosePlayerAction(roundHand, player, choices);
    this._answers.push({ question: "player-action", seat: player.seat, answer });
    return answer;
  }

  async chooseOtherPlayerAction(roundHand: GameRoundHand, player: GameRoundHandPlayer, tile: 卓牌, choices: OtherPlayersChoice[]): Promise<OtherPlayersChoice> {
    const answer = await this.inner.chooseOtherPlayerAction(roundHand, player, tile, choices);
    this._answers.push({ question: "other-player-action", seat: player.seat, answer });
    return answer;
  }

  async confirmNextHand(): Promise<void> {
    await this.inner.confirmNextHand();
  }
}
