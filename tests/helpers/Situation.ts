import type { HandSituation } from "../../src/models/HandSituation.js";

// 局の状況を作る。指定しなければ、東場・ドラなし・山の残り70枚（リーチもカンもできる）
export const situation = (overrides: Partial<HandSituation> = {}): HandSituation => ({
  roundWind: "ew",
  doras: [],
  uraDoras: [],
  restTilesCount: 70,
  chankan: false,
  noCallsYet: false,
  kanCount: 0,
  ...overrides,
});
