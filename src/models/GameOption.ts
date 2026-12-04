import type { FourMembers } from "../types/MahjongTypes.js";
import type { Person } from "./Person.js";
import type { PlayerDrawTiles } from "./PlayerDrawTiles.js";

export class GameOption {
  constructor(
    public players: FourMembers<Person>,
    public cheatOption?: CheatOption
  ) {}
}

export class CheatOption {
  constructor(public playerDrawTilesList: FourMembers<PlayerDrawTiles>) {}
}
