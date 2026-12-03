import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../../src/models/PlayerInput.js";
import type { 牌 } from "../../src/types/MahjongTypes.js";

/**
 * テスト用の入力。あらかじめ並べた答えを、聞かれた順に返す
 * 答えが残っていないのに聞かれたら例外にする（入力待ちで止まらず、想定外の問い合わせにすぐ気づける）
 */
export class ScriptedInput implements PlayerInput {
  constructor(
    private readonly script: {
      playerActions?: PlayerChoice[];
      otherPlayersActions?: OtherPlayersChoice[];
      discardTiles?: 牌[];
    } = {}
  ) {}

  async choosePlayerAction(): Promise<PlayerChoice> {
    return this.next(this.script.playerActions, "choosePlayerAction");
  }

  async chooseOtherPlayersAction(): Promise<OtherPlayersChoice> {
    return this.next(this.script.otherPlayersActions, "chooseOtherPlayersAction");
  }

  // 引数は使わないので書かない（引数の少ない関数は、多い関数の型に代入できる）
  async chooseDiscardTile(): Promise<牌> {
    return this.next(this.script.discardTiles, "chooseDiscardTile");
  }

  async confirmNextHand(): Promise<void> {}

  private next<T>(answers: T[] | undefined, name: string): T {
    const answer = answers?.shift();
    if (answer === undefined) {
      throw new Error(`${name} の答えが用意されていない`);
    }

    return answer;
  }
}
