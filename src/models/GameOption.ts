import type { FourMembers } from "../types/MahjongTypes.js";
import type { Player } from "./GameRoundHandPlayer.js";
import type { PlayerDrawTiles } from "./PlayerDrawTiles.js";

export class GameOption {
  constructor(public players: FourMembers<Player>, public cheatOption?: CheatOption) {}
}

export class CheatOption {
  constructor(public playerDrawTilesList: FourMembers<PlayerDrawTiles>) {}
}
