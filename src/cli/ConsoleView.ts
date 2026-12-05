import { WindNameList } from "../constants.js";
import type { EventBus } from "../lib/EventBus.js";
import { Helper } from "../lib/helper.js";
import { logger } from "../lib/logging.js";
import type { GameEvent, MeldKind, WonYaku } from "../models/GameEvent.js";
import type { HandResult } from "../models/HandSettlement.js";
import { meldFromSnapshot } from "../models/Mentsu.js";
import { Tile } from "../models/Tile.js";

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
      return `${event.name}\nドラ: ${event.doras.map((dora) => Tile.toEmojiMoji(dora)).join(" ")}${kyotaku}\n持ち点: ${scores}`;
    }
    case "round-hand-ended": {
      const lines = event.deltas.map((delta, seat) => `  ${fullName(seat)} ${formatDelta(delta)} → ${event.scores[seat]}`);
      const next = event.renchan ? `連荘します（次は${event.honba}本場）` : "親が移ります";
      return [`局の結果: ${formatResult(event.result, fullName)}`, ...lines, next].join("\n");
    }
    case "turn-changed":
      return `${fullName(event.seat)}の手番です`;
    case "tile-drawn":
      return `${names[event.seat]}が${event.kingsTile ? "王牌から" : ""}${Tile.toEmojiMoji(event.tile)}をツモりました`;
    case "tile-discarded":
      return `${names[event.seat]}が${Tile.toEmojiMoji(event.tile)}を捨てました`;
    case "riichi-declared":
      return `${fullName(event.seat)}が${Tile.toEmojiMoji(event.tile)}でリーチしました`;
    case "melded": {
      const from = event.from === null ? "" : `${fullName(event.from)}から`;
      return `${fullName(event.seat)}が${from}${Tile.toEmojiMoji(event.tile)}を${meldKindNames[event.kind]}しました`;
    }
    case "dora-revealed":
      return `ドラが増えました ドラ: ${event.doras.map((dora) => Tile.toEmojiMoji(dora)).join(" ")}`;
    case "ron-passed":
      return `${names[event.seat]}はロンを見逃したので、次に牌を捨てるまでフリテンです`;
    case "won": {
      const how =
        event.method === "tsumo"
          ? `${Tile.toEmojiMoji(event.tile)}でツモ和了しました${event.rinshan ? "（嶺上開花）" : ""}`
          : `${fullName(event.from)}から${Tile.toEmojiMoji(event.tile)}でロン和了しました`;

      const emojis = Tile.toEmojiArray([...event.hand]);
      const melds = event.melds.length > 0 ? ` 副露 [${event.melds.map((meld) => meldFromSnapshot(meld).status()).join("  ")}]` : "";
      const hand = `${names[event.seat]}の手牌 [${emojis}${Tile.paddingAfter(emojis)}(${Tile.toMojiArray([...event.hand])})]${melds}`;

      return `${fullName(event.seat)}が${how}\n${hand}\n${formatYaku(event.yaku)}`;
    }
    case "exhaustive-draw":
      return "流局しました";
    default:
      // 出来事を増やして、ここに書き足すのを忘れると、型チェックで気づける
      return Helper.assertNever(event);
  }
};

// 局の結果の要約。例: "流局（テンパイ: 東家 Aさん）"、"南家 Bさんのロン和了（東家 Aさんから）"
const formatResult = (result: HandResult, fullName: (seat: number) => string): string => {
  switch (result.kind) {
    case "tsumo":
      return `${fullName(result.winner)}のツモ和了`;
    case "ron":
      return `${fullName(result.winner)}のロン和了（${fullName(result.from)}から）`;
    case "exhaustive-draw": {
      const tenpai = result.tenpai.length > 0 ? result.tenpai.map((seat) => fullName(seat)).join("、") : "なし";
      return `流局（テンパイ: ${tenpai}）`;
    }
    default:
      return Helper.assertNever(result);
  }
};

// 和了の役。例: "役: 立直 1翻、門前清自摸和 1翻、ドラ 2  計4翻"、"役: 国士無双  役満"
const formatYaku = (yaku: WonYaku): string => {
  if (yaku.yakuman) {
    return `役: ${yaku.yaku.map(({ name }) => name).join("、")}  役満`;
  }

  const items = [...yaku.yaku.map(({ name, han }) => `${name} ${han}翻`), ...(yaku.dora > 0 ? [`ドラ ${yaku.dora}`] : [])];
  return `役: ${items.join("、")}  計${yaku.han}翻`;
};

// 点の増減。例: "+3000"、"-1000"、"±0"
const formatDelta = (delta: number): string => {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return "±0";
};

const meldKindNames = { pon: "ポン", chi: "チー", daiminkan: "大明槓", kakan: "加槓", ankan: "暗槓" } satisfies Record<MeldKind, string>;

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
