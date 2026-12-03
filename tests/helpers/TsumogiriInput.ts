import type { GameRoundHand } from "../../src/models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../../src/models/GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../../src/models/PlayerInput.js";
import type { 牌 } from "../../src/types/MahjongTypes.js";

/**
 * テスト用の入力。ツモった牌をそのまま捨て（ツモ切り）、鳴かない
 * 決まった方針で自動で答えるので、局の最後まで流れを通せる（いちばん単純な CPU プレイヤー）
 */
export class TsumogiriInput implements PlayerInput {
  async choosePlayerAction(_roundHand: GameRoundHand, player: GameRoundHandPlayer): Promise<PlayerChoice> {
    const drawingTile = player.hand.drawingTile;
    if (drawingTile === null) {
      throw new Error("ツモ牌がない");
    }

    return { kind: "discard", tile: drawingTile.tile };
  }

  async chooseOtherPlayersAction(): Promise<OtherPlayersChoice> {
    return { kind: "nothing" };
  }

  // 鳴かないので、鳴いたあとの打牌は聞かれないはず
  async chooseDiscardTile(): Promise<牌> {
    throw new Error("鳴いていないのに、鳴いたあとの打牌を聞かれた");
  }

  async confirmNextHand(): Promise<void> {}
}
