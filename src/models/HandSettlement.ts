import type { FourMembers, PlayerIndex } from "../types/MahjongTypes.js";
import { ManganPoints, totalWinPoints, type WinPoints, winPoints } from "../lib/yaku/Score.js";

// 局の精算（局の結果から、点の増減・次の本場・供託・連荘かを決める）
// ルールの判断だけを行う純粋な関数にする（入力だけで結果が決まり、何も書き換えない）。当てはめるのは Game の仕事
//
// | 結果             | 点の移動                         | 親                                  | 本場   |
// | 親が和了         | 和了の点・本場・供託             | 連荘                                | +1     |
// | 子が和了         | 和了の点・本場・供託             | 次の人へ                            | 0      |
// | 流局（山が尽きた）| ノーテン罰符（場に3000点）       | 親がテンパイなら連荘、ノーテンなら次へ | +1     |
// | 流し満貫         | 満貫ツモの点（ノーテン罰符の代わり。本場・供託はもらわない） | 親がテンパイなら連荘 | +1 |
// | 途中流局（三家和も）| なし                           | 連荘                                | +1     |
//
// リーチ棒：リーチが成立した人は1000点を供託に出す。和了した人がもらい、流局なら次の局に持ち越す
//
// ダブロン（2人がロン）：和了した人ごとに、和了の点を振り込んだ人からもらう。本場の点と供託は、振り込んだ人に近い人（先頭）だけがもらう（上家取り）
// 和了した人に親がいれば連荘して本場を積み、いなければ親が移って本場は0に戻る
//
// 包（大三元・大四喜を確定させる牌を鳴かせた人）があるとき、払う人だけが変わる（点はそのまま。供託は和了した人がもらう）
// - ツモ：包の人が和了の点の全額と本場の点を払う
// - 包の人以外からのロン：振り込んだ人と包の人が和了の点を半分ずつ払い、本場の点は包の人が払う
// - 包の人からのロン：両方の半分を同じ人が払うので、ふつうのロンと同じになる
// - ダブロンなら、包は和了した人ごとに当てはめる（包のない人の分は、振り込んだ人が払う）

export const StartingScore = 25000; // 持ち点の初期値
export const HonbaRonPoints = 300; // ロンのとき、本場1本につき振り込んだ人が払う点
export const HonbaTsumoPoints = 100; // ツモのとき、本場1本につき和了した人以外の3人がそれぞれ払う点
export const KyotakuPoints = 1000; // 供託（リーチ棒）1本の点
export const NotenPenalty = 3000; // ノーテン罰符（場に）

// 親は、局の中ではいつも席 0（東家）
const DealerSeat: PlayerIndex = 0;
const Seats: readonly PlayerIndex[] = [0, 1, 2, 3];

// 途中流局の理由。九種九牌・四風連打・四家立直・四開槓・三家和
export type AbortiveDrawReason = "nine-terminals" | "four-winds" | "four-riichi" | "four-kans" | "triple-ron";

// ロンで和了した1人分。誰がいくら払うか（points。本場・供託は含まない）と、包の人の席（pao。なければ null）
export type RonWin = { readonly winner: PlayerIndex; readonly points: WinPoints; readonly pao: PlayerIndex | null };

// 局の結果。人は席の番号で表す。和了なら、誰がいくら払うか（points。本場・供託は含まない）と、包の人の席（pao。なければ null）も持つ
// ロンは和了した人が2人のこともある（ダブロン）。wins は、振り込んだ人（from）に近い順
export type HandResult =
  | { readonly kind: "tsumo"; readonly winner: PlayerIndex; readonly points: WinPoints; readonly pao: PlayerIndex | null }
  | { readonly kind: "ron"; readonly from: PlayerIndex; readonly wins: readonly RonWin[] }
  // 流局（山が尽きた）。nagashi は流し満貫の人の席（いなければ空）
  | { readonly kind: "exhaustive-draw"; readonly tenpai: readonly PlayerIndex[]; readonly nagashi: readonly PlayerIndex[] }
  | { readonly kind: "abortive-draw"; readonly reason: AbortiveDrawReason };

export type HandSettlement = {
  readonly deltas: Readonly<FourMembers<number>>; // 席ごとの点の増減
  readonly renchan: boolean; // 連荘か（親が移らないか）
  readonly honba: number; // 次の局の本場
  readonly kyotaku: number; // 次の局に持ち越す供託の本数
};

// current.riichi は、この局でリーチが成立した人の席
export const settleHand = (
  result: HandResult,
  current: { readonly honba: number; readonly kyotaku: number; readonly riichi: readonly PlayerIndex[] }
): HandSettlement => {
  const deltas: FourMembers<number> = [0, 0, 0, 0];
  const { honba, riichi } = current;

  // リーチ棒：リーチした人は1000点を出し、供託に加える（このあと和了した人がもらうか、持ち越す）
  riichi.forEach((seat) => {
    deltas[seat] -= KyotakuPoints;
  });
  const kyotaku = current.kyotaku + riichi.length;

  switch (result.kind) {
    case "tsumo": {
      const payers = Seats.filter((seat) => seat !== result.winner);
      if (result.pao !== null) {
        // 包：包の人が、3人分の和了の点と本場をまとめて払う
        const payment = totalWinPoints(result.points) + HonbaTsumoPoints * honba * payers.length;
        deltas[result.pao] -= payment;
        deltas[result.winner] += payment;
      } else {
        // 和了の点と本場：和了した人以外の3人が、それぞれの点と100点×本場を払う
        payers.forEach((seat) => {
          const payment = tsumoPayment(result.points, seat) + HonbaTsumoPoints * honba;
          deltas[seat] -= payment;
          deltas[result.winner] += payment;
        });
      }
      // 供託は、和了した人がもらう
      deltas[result.winner] += KyotakuPoints * kyotaku;

      return winSettlement(deltas, [result.winner], honba);
    }

    case "ron": {
      result.wins.forEach((win, index) => {
        const { winner, pao } = win;
        const points = ronPayment(win.points);
        // 本場の点は、振り込んだ人に近い人（先頭）だけがもらう（上家取り）
        const honbaPoints = index === 0 ? HonbaRonPoints * honba : 0;
        if (pao !== null) {
          // 包：振り込んだ人と包の人が和了の点を半分ずつ払い、本場は包の人が払う（包の人が振り込んだら、同じ人が全部払う）
          deltas[result.from] -= points / 2;
          deltas[pao] -= points / 2 + honbaPoints;
        } else {
          // 和了の点と本場：振り込んだ人が、和了の点と300点×本場を払う
          deltas[result.from] -= points + honbaPoints;
        }
        deltas[winner] += points + honbaPoints;
      });
      // 供託も、振り込んだ人に近い人がもらう
      const [first] = result.wins;
      deltas[first.winner] += KyotakuPoints * kyotaku;

      return winSettlement(
        deltas,
        result.wins.map(({ winner }) => winner),
        honba
      );
    }

    case "exhaustive-draw": {
      const tenpaiCount = result.tenpai.length;
      if (result.nagashi.length > 0) {
        // 流し満貫：ノーテン罰符の代わりに、流し満貫の人ごとに満貫ツモの点を3人から受け取る（本場の点・供託はもらわない）
        result.nagashi.forEach((winner) => {
          const points = winPoints(ManganPoints, winner === DealerSeat, "tsumo");
          Seats.filter((seat) => seat !== winner).forEach((seat) => {
            const payment = tsumoPayment(points, seat);
            deltas[seat] -= payment;
            deltas[winner] += payment;
          });
        });
      } else if (tenpaiCount > 0 && tenpaiCount < 4) {
        // ノーテン罰符：テンパイの人とノーテンの人がどちらもいるときだけ。ノーテンの人が等分して払い、テンパイの人が等分して受け取る
        Seats.forEach((seat) => {
          deltas[seat] += result.tenpai.includes(seat) ? NotenPenalty / tenpaiCount : -NotenPenalty / (4 - tenpaiCount);
        });
      }

      // 親がテンパイなら連荘。本場は、親が移ってもいつも積む。供託は次の局に持ち越す
      return { deltas, renchan: result.tenpai.includes(DealerSeat), honba: honba + 1, kyotaku };
    }

    case "abortive-draw":
      // 途中流局：ノーテン罰符はなく、親はそのまま（連荘）。本場を積み、供託（リーチ棒も）は次の局に持ち越す
      return { deltas, renchan: true, honba: honba + 1, kyotaku };
  }
};

// ツモのとき、この席の人が払う和了の点。親のツモなら子が同じ点ずつ、子のツモなら親と子で違う
const tsumoPayment = (points: WinPoints, seat: PlayerIndex): number => {
  switch (points.kind) {
    case "dealer-tsumo":
      return points.each;
    case "non-dealer-tsumo":
      return seat === DealerSeat ? points.dealer : points.nonDealer;
    case "ron":
      throw new Error("ツモの結果に、ロンの点数が入っている");
  }
};

const ronPayment = (points: WinPoints): number => {
  if (points.kind !== "ron") {
    throw new Error("ロンの結果に、ツモの点数が入っている");
  }
  return points.points;
};

// 和了したとき：和了した人に親がいれば連荘して本場を積み、いなければ親が移って本場は0に戻る。供託は和了した人がもらったので0
const winSettlement = (deltas: FourMembers<number>, winners: readonly PlayerIndex[], honba: number): HandSettlement => {
  const renchan = winners.includes(DealerSeat);
  return { deltas, renchan, honba: renchan ? honba + 1 : 0, kyotaku: 0 };
};
