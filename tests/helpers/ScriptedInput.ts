import type { GameRoundHand } from "../../src/models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../../src/models/GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../../src/models/PlayerInput.js";
import { notationOf, tableTileOf, type 牌表記 } from "../../src/models/TableTile.js";
import type { PlayerIndex, 卓牌 } from "../../src/types/MahjongTypes.js";

// 手番の答え。打牌・リーチは、卓の牌の代わりに書き方（"1m"・"0m"）でも書ける
export type ScriptedPlayerAnswer = PlayerChoice | { kind: "discard" | "riichi"; tile: 牌表記 };

// 他家の答え。ポン・大明槓・チーは、手牌から出す牌を卓の牌か書き方（["5m", "0m"]）で書くか、省略できる（省略したら一覧の先頭＝赤を使わないもの）
export type ScriptedOtherAnswer =
  | Extract<OtherPlayersChoice, { kind: "nothing" | "ron" }>
  | { kind: "pon" | "daiminkan" | "chi"; seat: PlayerIndex; tiles?: readonly (卓牌 | 牌表記)[] };

/**
 * テスト用の入力。あらかじめ並べた答えを、聞かれた順に返す
 * 答えが残っていないのに聞かれたら例外にする（入力待ちで止まらず、想定外の問い合わせにすぐ気づける）
 * 答えはテストの中で push して並べる（鳴く人など、局を作ってからでないと決まらないものがあるため）
 * 打牌・リーチを書き方で書いたら、一覧から同じ書き方の選択肢を選ぶ（ツモ牌が同じ書き方ならツモ牌）。一覧になければ、一覧にない選択を返す
 * 鳴いた（ポン・チー）あとの打牌も、手番の答え（playerActions）に並べる
 * 鳴き（ポン・大明槓・チー）は、一覧から同じ人・同じ書き方の選択肢を選ぶ。一覧になければ、一覧にない選択を返す
 */
export class ScriptedInput implements PlayerInput {
  readonly playerActions: ScriptedPlayerAnswer[] = [];
  // 他家の答え。聞かれた順（打牌者に近い人から、選べるものがある人だけ）に並べる
  readonly otherPlayersActions: ScriptedOtherAnswer[] = [];
  // 他家として聞かれた人の席（聞かれた順）
  readonly askedOtherPlayers: number[] = [];
  // 手番の行動を聞かれたときの一覧（聞かれた順）
  readonly askedPlayerChoices: PlayerChoice[][] = [];

  // 並べた答えを、すべて使い切ったか
  get isFinished(): boolean {
    return this.playerActions.length === 0 && this.otherPlayersActions.length === 0;
  }

  async choosePlayerAction(_roundHand: GameRoundHand, player: GameRoundHandPlayer, choices: PlayerChoice[]): Promise<PlayerChoice> {
    this.askedPlayerChoices.push(choices);
    const answer = this.next(this.playerActions, "choosePlayerAction");
    if ((answer.kind !== "discard" && answer.kind !== "riichi") || typeof answer.tile !== "string") {
      return answer as PlayerChoice;
    }

    const notation = answer.tile;
    const drawnId = player.hand.drawingTile?.tableTile.id;
    const candidates = choices.filter((choice) => choice.kind === answer.kind && notationOf(choice.tile) === notation);
    return (
      candidates.find((choice) => "tile" in choice && typeof choice.tile !== "string" && choice.tile.id === drawnId) ??
      candidates[0] ?? { kind: answer.kind, tile: tableTileOf(notation) }
    );
  }

  async chooseOtherPlayerAction(
    _roundHand: GameRoundHand,
    player: GameRoundHandPlayer,
    _tile: 卓牌,
    choices: OtherPlayersChoice[]
  ): Promise<OtherPlayersChoice> {
    this.askedOtherPlayers.push(player.seat);
    const answer = this.next(this.otherPlayersActions, "chooseOtherPlayerAction");
    if (answer.kind === "nothing" || answer.kind === "ron") {
      return answer;
    }

    // 書き方は並びを問わずに比べる（手牌から出す牌の並びは、モデルが決める）
    const keyOf = (notations: readonly 牌表記[]): string => notations.toSorted().join();
    const notations = answer.tiles?.map((tile) => (typeof tile === "string" ? tile : notationOf(tile)));
    const found = choices.find(
      (choice) =>
        choice.kind === answer.kind && choice.seat === answer.seat && (notations === undefined || keyOf(choice.tiles.map(notationOf)) === keyOf(notations))
    );
    return found ?? { kind: answer.kind, seat: answer.seat, tiles: [] };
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
