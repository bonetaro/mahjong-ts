import type * as Commands from "./Command.js";

// C は結果に入るコマンドの型。PlayerTurnResult なら command は PlayerCommand に絞られる
export abstract class TurnResult<C extends Commands.Command = Commands.Command> {
  constructor(public readonly command: C) {}

  get playerWin(): boolean {
    const kind = this.command.kind;
    return kind === "tsumo" || kind === "ron" || kind === "chankan";
  }
}

export class PlayerTurnResult extends TurnResult<Commands.PlayerCommand> {}

export class OtherPlayersTurnResult extends TurnResult<Commands.OtherPlayersCommand> {}
