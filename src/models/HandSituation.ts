import type { 四風牌, 牌 } from "../types/MahjongTypes.js";

// 局の状況。選択肢を作るときと、和了の判定に使う（同じものを渡して、「和了できると出たのに役がない」ずれを防ぐ）
// プレイヤーごとの状態（手牌・リーチ・自風）は含まない。それはプレイヤーが持っている
export type HandSituation = {
  // 場風（東場なら東）
  readonly roundWind: 四風牌;
  // ドラ（表示牌ではなく、ドラになる牌）
  readonly doras: readonly 牌[];
  // 裏ドラ（めくった表示牌の数だけ）。リーチした人の和了だけ数える（役の判定が決める）
  readonly uraDoras: readonly 牌[];
  // 山の残り枚数。0なら、最後の牌のツモ（海底）・最後の捨て牌のロン（河底）になり、鳴き・カンはできない。リーチできるか（4枚以上）にも使う
  readonly restTilesCount: number;
  // 槍槓の判定か（加槓・暗槓した牌でのロン）。ふつうは false で、槍槓を判定するときだけ true にする
  readonly chankan: boolean;
  // まだ誰も鳴いていないか（ポン・チー・カン。暗槓も含む）。自分がまだ牌を捨てていなければ第一巡（ダブルリーチ・天和・地和）
  readonly noCallsYet: boolean;
  // この局でしたカンの数（全員の合計）。4回したら、それ以上カンできない（嶺上牌は4枚）
  readonly kanCount: number;
};
