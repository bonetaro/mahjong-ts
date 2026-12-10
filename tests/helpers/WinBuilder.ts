import type { WinInput } from "../../src/lib/yaku/Yaku.js";
import { Tile } from "../../src/models/Tile.js";
import type { 牌 } from "../../src/types/MahjongTypes.js";

// 和了の状況を作る。指定しなければ、南家・東場・ロン・リーチなし・ドラなし（赤ドラもなし）・山の最後でない・嶺上でない。和了牌は手牌の最後の牌
export const win = (tiles: string, overrides: Partial<WinInput> = {}): WinInput => {
  const parsed = Tile.parse(tiles);
  return {
    tiles: parsed,
    melds: [],
    winningTile: parsed.at(-1) as 牌,
    method: "ron",
    seatWind: "sw",
    roundWind: "ew",
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    firstTurn: false,
    doras: [],
    uraDoras: [],
    akaDora: 0,
    lastTile: false,
    rinshan: false,
    chankan: false,
    ...overrides,
  };
};
