import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../../src/models/PlayerInput.js";
import type { 牌 } from "../../src/types/MahjongTypes.js";

/**
 * テスト用の入力。あらかじめ並べた答えを、聞かれた順に返す
 * 答えが残っていないのに聞かれたら例外にする（入力待ちで止まらず、想定外の問い合わせにすぐ気づける）
 * 答えはテストの中で push して並べる（鳴く人など、局を作ってからでないと決まらないものがあるため）
 */
export class ScriptedInput implements PlayerInput {
  readonly playerActions: PlayerChoice[] = [];
  readonly otherPlayersActions: OtherPlayersChoice[] = [];
  readonly discardTiles: 牌[] = [];

  // 並べた答えを、すべて使い切ったか
  get isFinished(): boolean {
    return this.playerActions.length === 0 && this.otherPlayersActions.length === 0 && this.discardTiles.length === 0;
  }

  async choosePlayerAction(): Promise<PlayerChoice> {
    return this.next(this.playerActions, "choosePlayerAction");
  }

  async chooseOtherPlayersAction(): Promise<OtherPlayersChoice> {
    return this.next(this.otherPlayersActions, "chooseOtherPlayersAction");
  }

  // 引数は使わないので書かない（引数の少ない関数は、多い関数の型に代入できる）
  async chooseDiscardTile(): Promise<牌> {
    return this.next(this.discardTiles, "chooseDiscardTile");
  }

  async confirmNextHand(): Promise<void> {}

  private next<T>(answers: T[], name: string): T {
    const answer = answers.shift();
    if (answer === undefined) {
      throw new Error(`${name} の答えが用意されていない`);
    }

    return answer;
  }
}
