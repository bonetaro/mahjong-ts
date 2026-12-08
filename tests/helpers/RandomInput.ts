import type { GameRoundHand } from "../../src/models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../../src/models/GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../../src/models/PlayerInput.js";
import type { 牌 } from "../../src/types/MahjongTypes.js";

/**
 * テスト用の入力。渡された選択肢の中から、乱数で1つ選ぶ（ツモ・ロン・鳴き・カン・リーチも選ぶ）
 * どんな選び方をしても成り立つはずの性質（卓の上の牌が1枚ずつあるなど）を、局の最後まで通して確かめるのに使う
 * random は 0 以上 1 未満を返す関数。種から決まる乱数を渡せば、同じ選び方を繰り返せる
 */
export class RandomInput implements PlayerInput {
  constructor(private readonly random: () => number) {}

  private pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.random() * items.length)];
  }

  async choosePlayerAction(_roundHand: GameRoundHand, _player: GameRoundHandPlayer, choices: PlayerChoice[]): Promise<PlayerChoice> {
    return this.pick(choices);
  }

  async chooseOtherPlayerAction(
    _roundHand: GameRoundHand,
    _player: GameRoundHandPlayer,
    _tile: 牌,
    choices: OtherPlayersChoice[]
  ): Promise<OtherPlayersChoice> {
    return this.pick(choices);
  }

  async chooseDiscardTile(_roundHand: GameRoundHand, _player: GameRoundHandPlayer, tiles: 牌[]): Promise<牌> {
    return this.pick(tiles);
  }

  async confirmNextHand(): Promise<void> {}
}

// 種（seed）から決まった乱数列を返す関数（線形合同法）
export const seededRandom = (seed: number) => {
  let state = seed;
  return (): number => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
};
