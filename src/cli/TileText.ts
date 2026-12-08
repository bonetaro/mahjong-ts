import { Tile } from "../models/Tile.js";
import type { 卓牌 } from "../types/MahjongTypes.js";

// 卓の牌を表示用の文字にする（絵文字と書き方）
// 赤い5は「赤」を書き添える（todo 赤ドラ②-2 で、赤い字にする）
export const tableTileText = (tile: 卓牌): string => `${Tile.toEmojiMoji(tile.kind)}${tile.red ? "赤" : ""}`;
