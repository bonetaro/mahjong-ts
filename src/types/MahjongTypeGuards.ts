import { CommandTypeList, MeldCommandTypeList, PlayerIndexList } from "../constants.js";
import { Helper } from "../lib/helper.js";
import type { CommandType, MeldCommandType, PlayerIndex } from "./MahjongTypes.js";

export const isPlayerIndex = (num: unknown): num is PlayerIndex => Helper.includes(PlayerIndexList, num);

export const isCommandType = (type: unknown): type is CommandType => {
  return Helper.includes(CommandTypeList, type);
};

export const isMeldCommandType = (type: unknown): type is MeldCommandType => {
  return Helper.includes(MeldCommandTypeList, type);
};
