import { PlayerIndexList } from "../constants.js";
import { Helper } from "../lib/helper.js";
import type { PlayerIndex } from "./MahjongTypes.js";

export const isPlayerIndex = (num: unknown): num is PlayerIndex => Helper.includes(PlayerIndexList, num);
