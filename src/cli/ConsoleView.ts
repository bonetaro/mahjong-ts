import { WindNameList } from "../constants.js";
import type { EventBus } from "../lib/EventBus.js";
import { Helper } from "../lib/helper.js";
import { logger } from "../lib/logging.js";
import type { GameEvent, WonScore, WonYaku } from "../models/GameEvent.js";
import type { WaitShape } from "../lib/yaku/Decomposer.js";
import type { FuItem, FuResult } from "../lib/yaku/Fu.js";
import type { Limit, WinPoints } from "../lib/yaku/Score.js";
import type { AbortiveDrawReason, HandResult } from "../models/HandSettlement.js";
import { meldEmojiText, meldKindNames, meldMojiText, meldText } from "./TableText.js";
import { paddingAfter, tableTileText, toEmojiArray, toEmojiMoji, toMojiArray, toTableEmojiArray, toTableMojiArray } from "./TileText.js";

// 出来事を、コンソールに出す文にする
// names は席の順（東家から）の名前。出来事には席の番号しかないので、表示する側が名前を覚えておく
export const formatEvent = (event: GameEvent, names: readonly string[]): string => {
  const fullName = (seat: number) => `${WindNameList[seat]}家 ${names[seat]}`;

  switch (event.type) {
    case "game-started":
      return "半荘開始";
    case "game-ended":
      return ["半荘終了", ...event.ranking.map((player, index) => `${index + 1}位 ${player.name} ${player.score}`)].join("\n");
    case "round-hand-started": {
      const kyotaku = event.kyotaku > 0 ? ` 供託: ${event.kyotaku}本` : "";
      const scores = event.players.map((player, seat) => `${WindNameList[seat]}家 ${player.name} ${player.score}`).join("  ");
      return `${event.name}\nドラ: ${event.doras.map((dora) => toEmojiMoji(dora)).join(" ")}${kyotaku}\n持ち点: ${scores}`;
    }
    case "round-hand-ended": {
      const lines = event.deltas.map((delta, seat) => `  ${fullName(seat)} ${formatDelta(delta)} → ${event.scores[seat]}`);
      const next = event.renchan ? `連荘します（次は${event.honba}本場）` : "親が移ります";
      return [`局の結果: ${formatResult(event.result, fullName)}`, ...lines, next].join("\n");
    }
    case "turn-changed":
      return `${fullName(event.seat)}の手番です`;
    case "tile-drawn":
      return `${names[event.seat]}が${event.kingsTile ? "王牌から" : ""}${tableTileText(event.tile)}をツモりました`;
    case "tile-discarded":
      return `${names[event.seat]}が${tableTileText(event.tile)}を${event.tsumogiri ? "ツモ切りしました" : "捨てました"}`;
    case "riichi-declared":
      return `${fullName(event.seat)}が${tableTileText(event.tile)}で${event.double ? "ダブルリーチ" : "リーチ"}しました`;
    case "melded": {
      const from = event.from === null ? "" : `${fullName(event.from)}から`;
      // 面子を、手牌の副露と同じ形で添える（赤い5は赤い字になる）
      const meld = event.meld;
      return `${fullName(event.seat)}が${from}${meldKindNames[meld.kind]}しました ${meldEmojiText(meld, meld.tableTiles)} ${meldMojiText(meld, meld.tableTiles)}`;
    }
    case "pao-established":
      return `${fullName(event.pao)}が包になりました（${fullName(event.seat)}の${event.yaku}）`;
    case "dora-revealed":
      return `ドラが増えました ドラ: ${event.doras.map((dora) => toEmojiMoji(dora)).join(" ")}`;
    case "ron-passed":
      return `${names[event.seat]}はロンを見逃したので、次に牌を捨てるまでフリテンです`;
    case "won": {
      const how =
        event.method === "tsumo"
          ? `${tableTileText(event.tile)}でツモ和了しました${event.rinshan ? "（嶺上開花）" : ""}`
          : `${fullName(event.from)}から${tableTileText(event.tile)}でロン和了しました`;

      const emojis = toTableEmojiArray(event.hand);
      const melds = event.melds.length > 0 ? ` 副露 [${event.melds.map((meld) => meldText(meld, meld.tableTiles)).join("  ")}]` : "";
      const hand = `${names[event.seat]}の手牌 [${emojis}${paddingAfter(emojis)}(${toTableMojiArray(event.hand)})]${melds}`;

      const score = formatScore(event.yaku, event.score, event.seat === 0, event.method);
      // 裏ドラは、リーチした人の和了のときだけ見せる
      const uraDoras = event.uraDoras.length > 0 ? [`裏ドラ: ${event.uraDoras.map((dora) => toEmojiMoji(dora)).join(" ")}`] : [];
      const pao = event.pao === null ? [] : [`包: ${fullName(event.pao)}`];
      return [`${fullName(event.seat)}が${how}`, hand, ...uraDoras, formatYaku(event.yaku), ...score, ...pao].join("\n");
    }
    case "exhaustive-draw":
      return ["流局しました", ...event.nagashi.map((seat) => `${fullName(seat)}の流し満貫です`)].join("\n");
    case "abortive-draw": {
      if (event.reason === "nine-terminals") {
        const emojis = toEmojiArray([...event.hand]);
        const hand = `${names[event.seat]}の手牌 [${emojis}${paddingAfter(emojis)}(${toMojiArray([...event.hand])})]`;
        return [`${fullName(event.seat)}が九種九牌で流局にしました`, hand].join("\n");
      }
      return `${abortiveDrawNames[event.reason]}で流局しました`;
    }
    default:
      // 出来事を増やして、ここに書き足すのを忘れると、型チェックで気づける
      return Helper.assertNever(event);
  }
};

// 局の結果の要約。例: "流局（テンパイ: 東家 Aさん）"、"南家 Bさんのロン和了（東家 Aさんから）"
const formatResult = (result: HandResult, fullName: (seat: number) => string): string => {
  switch (result.kind) {
    case "tsumo":
      return `${fullName(result.winner)}のツモ和了${result.pao === null ? "" : `（包: ${fullName(result.pao)}）`}`;
    case "ron": {
      // ダブロンなら、和了した人を「・」でつなぐ。包は和了した人ごとに書く
      const winners = result.wins.map(({ winner, pao }) => `${fullName(winner)}${pao === null ? "" : `（包: ${fullName(pao)}）`}`);
      return `${winners.join("・")}のロン和了（${fullName(result.from)}から）`;
    }
    case "exhaustive-draw": {
      const tenpai = result.tenpai.length > 0 ? result.tenpai.map((seat) => fullName(seat)).join("、") : "なし";
      const nagashi = result.nagashi.length > 0 ? `、流し満貫: ${result.nagashi.map((seat) => fullName(seat)).join("、")}` : "";
      return `流局（テンパイ: ${tenpai}${nagashi}）`;
    }
    case "abortive-draw":
      return `途中流局（${abortiveDrawNames[result.reason]}）`;
    default:
      return Helper.assertNever(result);
  }
};

// 和了の役。例: "役: 立直 1翻、門前清自摸和 1翻、ドラ 2、裏ドラ 1  計5翻"、"役: 字一色、大四喜  ダブル役満"
const formatYaku = (yaku: WonYaku): string => {
  if (yaku.yakuman > 0) {
    return `役: ${yaku.yaku.map(({ name }) => name).join("、")}  ${yakumanName(yaku.yakuman)}`;
  }

  const items = [
    ...yaku.yaku.map(({ name, han }) => `${name} ${han}翻`),
    ...(yaku.dora > 0 ? [`ドラ ${yaku.dora}`] : []),
    ...(yaku.uraDora > 0 ? [`裏ドラ ${yaku.uraDora}`] : []),
    ...(yaku.akaDora > 0 ? [`赤ドラ ${yaku.akaDora}`] : []),
  ];
  return `役: ${items.join("、")}  計${yaku.han}翻`;
};

// 符の内訳と点数の行。役満なら符は使わないので、点数の行だけ
// 例: "符: 副底 20、門前加符 10、嵌張待ち 2 → 32 → 40符"、"40符 2翻 子のロン 2600点"、"5翻 満貫 親のツモ 4000点オール"
const formatScore = (yaku: WonYaku, score: WonScore, dealer: boolean, method: "tsumo" | "ron"): string[] => {
  const head =
    yaku.yakuman > 0 ? yakumanName(yaku.yakuman) : score.limit === null ? `${score.fu.total}符 ${yaku.han}翻` : `${yaku.han}翻 ${limitNames[score.limit]}`;
  const pointsLine = `${head} ${dealer ? "親" : "子"}の${method === "tsumo" ? "ツモ" : "ロン"} ${formatWinPoints(score.points)}`;

  return yaku.yakuman > 0 ? [pointsLine] : [formatFu(score.fu), pointsLine];
};

// 役満の数の呼び名。例: 1 は "役満"、2 は "ダブル役満"、4 は "4倍役満"
const yakumanName = (count: number): string => ["役満", "ダブル役満", "トリプル役満"][count - 1] ?? `${count}倍役満`;

// 符の内訳。内訳の合計と、10符単位に切り上げた符が違えば、両方を出す
const formatFu = (fu: FuResult): string => {
  const sum = fu.items.reduce((total, item) => total + item.fu, 0);
  const rounded = sum === fu.total ? "" : ` → ${sum}`;
  return `符: ${fu.items.map((item) => `${fuItemName(item)} ${item.fu}`).join("、")}${rounded} → ${fu.total}符`;
};

const fuItemName = (item: FuItem): string => {
  switch (item.kind) {
    case "base":
      return "副底";
    case "menzen-ron":
      return "門前加符";
    case "tsumo":
      return "ツモ";
    case "wait":
      return waitNames[item.wait];
    case "pair":
      return `雀頭 ${toEmojiMoji(item.tile)}`;
    case "meld":
      return `${item.concealed ? "暗" : "明"}${item.block.kind === "kantsu" ? "槓" : "刻"} ${toEmojiMoji(item.block.tile)}`;
    case "open-pinfu":
      return "鳴いた平和形";
    case "seven-pairs":
      return "七対子";
    default:
      return Helper.assertNever(item);
  }
};

// 誰がいくら払うか。例: "3900点"、"2000点オール"、"500・1000点"（子・親）
const formatWinPoints = (points: WinPoints): string => {
  switch (points.kind) {
    case "ron":
      return `${points.points}点`;
    case "dealer-tsumo":
      return `${points.each}点オール`;
    case "non-dealer-tsumo":
      return `${points.nonDealer}・${points.dealer}点`;
    default:
      return Helper.assertNever(points);
  }
};

const limitNames = { mangan: "満貫", haneman: "跳満", baiman: "倍満", sanbaiman: "三倍満", yakuman: "役満" } satisfies Record<Limit, string>;

const waitNames = { ryanmen: "両面待ち", kanchan: "嵌張待ち", penchan: "辺張待ち", tanki: "単騎待ち", shanpon: "双碰待ち" } satisfies Record<WaitShape, string>;

// 点の増減。例: "+3000"、"-1000"、"±0"
const formatDelta = (delta: number): string => {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return "±0";
};

const abortiveDrawNames = {
  "nine-terminals": "九種九牌",
  "four-winds": "四風連打",
  "four-riichi": "四家立直",
  "four-kans": "四開槓",
  "triple-ron": "三家和",
} satisfies Record<AbortiveDrawReason, string>;

/**
 * コンソールの表示。イベントバスを購読して、出来事を文にしてログ（コンソールとファイル）に出す
 * 表示のために、席と名前の対応を自分で覚えておく（局が始まるたびに更新する）
 */
export class ConsoleView {
  private names: readonly string[] = [];

  constructor(
    events: EventBus<GameEvent>,
    // 出し先。テストでは、出した文を集める関数を渡せる
    private readonly write: (text: string) => void = (text) => logger.info(text)
  ) {
    events.subscribeAll((event) => this.show(event));
  }

  private show(event: GameEvent): void {
    if (event.type === "round-hand-started") {
      this.names = event.players.map((player) => player.name);
    }

    this.write(formatEvent(event, this.names));
  }
}
