import type { FourMembers } from "../types/index.js";
import type { Player, PlayerDrawTiles } from "./index.js";

export class GameOption {
  constructor(public players: FourMembers<Player>, public cheatOption?: CheatOption) {}
}

export class CheatOption {
  constructor(public playerDrawTilesList: FourMembers<PlayerDrawTiles>) {}
}
