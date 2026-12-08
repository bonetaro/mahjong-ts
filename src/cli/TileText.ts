import type * as Constants from "../constants.js";
import { Tile } from "../models/Tile.js";
import type { 卓牌, 牌 } from "../types/MahjongTypes.js";

// 牌をコンソールに表示するための文字（絵文字と書き方）。表示は CLI の都合なので、モデル（Tile.ts）には置かない
// GUI は絵文字ではなく画像で描くので、ここは使わない

const ManzuEmojis = ["🀇", "🀈", "🀉", "🀊", "🀋", "🀌", "🀍", "🀎", "🀏"];
const PinzuEmojis = ["🀙", "🀚", "🀛", "🀜", "🀝", "🀞", "🀟", "🀠", "🀡"];
const SouzuEmojis = ["🀐", "🀑", "🀒", "🀓", "🀔", "🀕", "🀖", "🀗", "🀘"];
// satisfies は値の型を変えずに「この形を満たしているか」だけを確かめる。文字が1つ欠けていればコンパイルエラーになる
const KazehaiEmojis = { e: "🀀", s: "🀁", w: "🀂", n: "🀃" } satisfies Record<(typeof Constants.WindChars)[number], string>;
const SangenpaiEmojis = { w: "🀆", g: "🀅", r: "🀄" } satisfies Record<(typeof Constants.DragonChars)[number], string>;
const HiddenTileEmoji = "🀫";

// 牌の絵文字。hide なら裏向きの牌（暗槓の両端）
export const toEmoji = (value: 牌, hide = false): string => {
  if (hide) {
    return HiddenTileEmoji;
  }

  if (Tile.isManzu(value)) {
    return ManzuEmojis[Number(value[0]) - 1];
  } else if (Tile.isPinzu(value)) {
    return PinzuEmojis[Number(value[0]) - 1];
  } else if (Tile.isSouzu(value)) {
    return SouzuEmojis[Number(value[0]) - 1];
  } else if (Tile.isKazehai(value)) {
    return KazehaiEmojis[new Tile(value).toWindTile().value];
  } else if (Tile.isSangenpai(value)) {
    return SangenpaiEmojis[new Tile(value).toDragonTile().value];
  } else {
    return "?";
  }
};

// 牌の絵文字は1マス幅として扱われるのに、絵は1マスからはみ出して描かれる。そのため後ろに半角スペースを置いて、はみ出す分の場所にする
// 🀄 だけは標準で絵文字として2マス幅で表示されるので、スペースは要らない
export const paddingAfter = (text: string): string => (text.endsWith("🀄") ? "" : " ");

// 表示用の文字列を並べてつなぐ。間には、直前の文字列に応じたスペース（paddingAfter）を挟む
export const joinEmojis = (parts: readonly string[]): string =>
  parts.map((part, index) => (index === 0 ? part : `${paddingAfter(parts[index - 1])}${part}`)).join("");

// 絵文字のあとに、はみ出し用のスペース（paddingAfter）を付ける。例: "🀇 " "🀄"
export const toPaddedEmoji = (tile: 牌): string => {
  const emoji = toEmoji(tile);
  return `${emoji}${paddingAfter(emoji)}`;
};

// 鳴いた牌は横向きにする代わりに「( )」で囲む。例: "(🀇 )" "(🀄)"
export const toCalledEmoji = (tile: 牌): string => `(${toPaddedEmoji(tile)})`;

export const toEmojiArray = (values: readonly 牌[]): string => joinEmojis(values.map((value) => toEmoji(value)));

// 牌の文字（書き方と同じ。例: "1m" "ew"）
export const toMoji = (value: 牌): string => value;

// 並びを保ったまま、続いている同じ種類の数牌をまとめて書く（例: "11112233449m 24s 7p"）。字牌は1枚ずつ書く
export const toMojiArray = (values: readonly 牌[]): string => {
  const groups: string[] = [];
  let previous: 牌 | null = null;

  for (const value of values) {
    const continues = previous !== null && Tile.isSuits(previous) && Tile.isSuits(value) && Tile.isSameColor(previous, value);
    const last = groups.at(-1);

    if (continues && last !== undefined) {
      // 直前のまとまりの種類の文字（末尾）の前に数字を差し込む
      groups[groups.length - 1] = `${last.slice(0, -1)}${value[0]}${value[1]}`;
    } else {
      groups.push(toMoji(value));
    }

    previous = value;
  }

  return groups.join(" ");
};

// 絵文字と文字。例: "🀇 (1m)"
export const toEmojiMoji = (tile: 牌): string => `${toPaddedEmoji(tile)}(${toMoji(tile)})`;

// 卓の牌を表示用の文字にする（絵文字と書き方）
// 赤い5は「赤」を書き添える（todo 赤ドラ②-2b で、赤い字にする）
export const tableTileText = (tile: 卓牌): string => `${toEmojiMoji(tile.kind)}${tile.red ? "赤" : ""}`;
