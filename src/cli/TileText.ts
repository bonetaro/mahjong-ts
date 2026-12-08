import { stripVTControlCharacters, styleText } from "node:util";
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
// 色の記号（画面には出ないが、文字列の一部）は取り除いてから、末尾を見る
export const paddingAfter = (text: string): string => (stripVTControlCharacters(text).endsWith("🀄") ? "" : " ");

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
export const toMojiArray = (values: readonly 牌[]): string => mojiGroups(values.map((kind) => ({ kind, red: false })));

// 卓の牌の並びを、まとめて書く。赤い5は数字（5）だけを赤い字にする（"345m" なら 5 だけが赤）
export const toTableMojiArray = (tiles: readonly 卓牌[]): string => mojiGroups(tiles);

const mojiGroups = (tiles: readonly { readonly kind: 牌; readonly red: boolean }[]): string => {
  const groups: string[] = [];
  let previous: 牌 | null = null;

  for (const { kind, red } of tiles) {
    const continues = previous !== null && Tile.isSuits(previous) && Tile.isSuits(kind) && Tile.isSameColor(previous, kind);
    const digit = red ? redText(kind[0]) : kind[0];
    const last = groups.at(-1);

    if (continues && last !== undefined) {
      // 直前のまとまりの種類の文字（末尾）の前に数字を差し込む
      groups[groups.length - 1] = `${last.slice(0, -1)}${digit}${kind[1]}`;
    } else {
      groups.push(Tile.isSuits(kind) ? `${digit}${kind[1]}` : toMoji(kind));
    }

    previous = kind;
  }

  return groups.join(" ");
};

// 絵文字と文字。例: "🀇 (1m)"
export const toEmojiMoji = (tile: 牌): string => `${toPaddedEmoji(tile)}(${toMoji(tile)})`;

// 赤い字にする。色を付けるかは styleText が決める（出力先が端末でなければ、NO_COLOR があれば、付けない。FORCE_COLOR があれば付ける）
export const redText = (text: string): string => styleText("red", text);

// 卓の牌の絵文字。赤い5は赤い字にする。hide（裏向き）なら色を付けない
export const toTableEmoji = (tile: 卓牌, hide = false): string => (tile.red && !hide ? redText(toEmoji(tile.kind)) : toEmoji(tile.kind, hide));

// 卓の牌の絵文字に、はみ出し用のスペースを付ける
export const toPaddedTableEmoji = (tile: 卓牌): string => {
  const emoji = toTableEmoji(tile);
  return `${emoji}${paddingAfter(emoji)}`;
};

// 鳴いた卓の牌（横向きの代わりに「( )」で囲む）
export const toCalledTableEmoji = (tile: 卓牌): string => `(${toPaddedTableEmoji(tile)})`;

export const toTableEmojiArray = (tiles: readonly 卓牌[]): string => joinEmojis(tiles.map((tile) => toTableEmoji(tile)));

// 卓の牌の文字。赤い5は "5m" を赤い字にする
export const toTableMoji = (tile: 卓牌): string => (tile.red ? redText(toMoji(tile.kind)) : toMoji(tile.kind));

// 卓の牌を表示用の文字にする（絵文字と書き方）。例: "🀇 (1m)"。赤い5は両方を赤い字にする
export const tableTileText = (tile: 卓牌): string => `${toPaddedTableEmoji(tile)}(${toTableMoji(tile)})`;
