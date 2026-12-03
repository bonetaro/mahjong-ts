/* eslint-disable no-case-declarations */
import { CommandParser } from "./CommandParser.js";
import { CommandTextCreator } from "./CommandTextCreator.js";
import { CustomError } from "./CustomError.js";
import { Helper } from "./helper.js";
import { logger } from "./logging.js";
import selectChoices, { readCommand, selectCommand } from "./readline.js";
import type { GameRoundHand } from "../models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../models/GameRoundHandPlayer.js";
import { Mentsu } from "../models/Mentsu.js";
import { Tile } from "../models/Tile.js";
import * as Commands from "../models/Command.js";
import type { OtherPlayersCommandType, PlayerDirection, 塔子like, 牌 } from "../types/MahjongTypes.js";
import { isMeldCommandType } from "../types/MahjongTypeGuards.js";
import { KanCalculator } from "./calculator/MentsuCalculator.js";

export const askAnyKey = async (msg: string): Promise<string> => {
  return readCommand(`${msg} [press any key]`);
};

// 槍槓できる人がいなければ null（本当に「ない」ことがあるので、型に書く）
export const askOtherPlayersWhetherDoChankanIfPossible = (command: Commands.PlayerCommand): Commands.ChankanRonCommand | null => {
  // todo
  return null;
};

const askPlayerWhatTileOnKanCommand = async (player: GameRoundHandPlayer, candidateTiles: 牌[]): Promise<Commands.PlayerCommand> => {
  let tile: 牌;

  if (candidateTiles.length === 1) {
    tile = candidateTiles[0];
  } else {
    const emojis = Tile.toEmojiArray(candidateTiles);
    const answer = await readCommand(
      `${emojis}${Tile.paddingAfter(emojis)}どの牌をカンしますか？ [0-${candidateTiles.length - 1}] >\n`,
      (input) => 0 <= Number(input) && Number(input) < candidateTiles.length
    );

    tile = candidateTiles[Number(answer)];
  }

  const calculator = new KanCalculator(player.hand);

  if (calculator.canKakan(tile)) {
    return new Commands.KaKanCommand(player, tile);
  }

  if (calculator.getAnkanCandidateTiles().includes(tile)) {
    return new Commands.AnKanCommand(player, tile);
  }

  throw new CustomError(tile);
};

export const askPlayerWhatCommand = async (player: GameRoundHandPlayer): Promise<Commands.PlayerCommand> => {
  const playerCommandMap = new CommandParser(player.hand).parseAsPlayerCommand();

  const playerCommandTypeList = Array.from(playerCommandMap.keys());
  const commandText = new CommandTextCreator(playerCommandTypeList).createPlayerCommandText(player);

  const answer = await selectCommand(commandText, player.hand, playerCommandTypeList);

  // 牌を選んだら、その牌を捨てる
  if (answer.kind === "tile") {
    return new Commands.DiscardCommand(player, player.hand.tiles[answer.index]);
  }

  switch (answer.type) {
    case "tsumo":
      return new Commands.TsumoCommand(player);
    case "kan": {
      // 暗カン or 加カン。暗槓できる状態で、加槓できる牌を持ってくる場合もあるため
      // Map.get はキーがなければ undefined を返す。カンを選べたなら候補はあるはずなので、なければ例外にする
      const kanTiles = playerCommandMap.get("kan");
      if (kanTiles === undefined) {
        throw new CustomError("カンの候補がない");
      }

      return await askPlayerWhatTileOnKanCommand(player, kanTiles);
    }
  }

  throw new CustomError(answer);
};

export const askOtherPlayersWhatCommand = async (roundHand: GameRoundHand, discardTile: 牌): Promise<Commands.OtherPlayersCommand> => {
  const currentPlayer = roundHand.currentPlayer;
  const otherPlayers = roundHand.players.filter((player) => player.id != currentPlayer.id);
  const possiblePlayerCommandMap = calculatePossibleOtherPlayersCommandMap(otherPlayers, currentPlayer);

  // 各プレイヤーが選べるコマンドを、重複を除いて1つの一覧にする
  const commandTypeList = [...new Set(Array.from(possiblePlayerCommandMap.values()).flatMap((value) => Array.from(value.keys())))];

  // 「何もしない」しか選べないなら、聞かずに進める（河やほかのプレイヤーの表示も出さない）
  if (commandTypeList.length === 1 && commandTypeList[0] === "nothing") {
    logger.debug(`${Tile.toEmojiMoji(discardTile)}に対して、誰もアクションできないので次へ進みます`);
    return new Commands.NothingCommand();
  }

  const commandText = new CommandTextCreator(commandTypeList).createOtherPlayersCommandText();

  logger.info(roundHand.riverStatus);
  logger.info("ほかのプレイヤー\n" + otherPlayers.map((player) => `${player.windName}(${player.index}) ${player.status}`).join("\n"));

  // 実行したいコマンドを選ぶ
  const answer = await selectCommand(commandText, null, commandTypeList);

  if (answer.kind === "command" && Helper.includes(commandTypeList, answer.type)) {
    return await makeOtherPlayersCommand(answer.type, possiblePlayerCommandMap, currentPlayer, discardTile);
  }

  throw new CustomError({ message: "選んだ値が選択肢にない", answer, commandTypeList });

  function calculatePossibleOtherPlayersCommandMap(otherPlayers: GameRoundHandPlayer[], currentPlayer: GameRoundHandPlayer) {
    const otherPlayersCommandMap = new Map<GameRoundHandPlayer, Map<OtherPlayersCommandType, 牌[][]>>();
    otherPlayers.forEach((player) => {
      otherPlayersCommandMap.set(player, new CommandParser(player.hand).parseAsOtherPlayersCommand(discardTile, currentPlayer.isLeftPlayerOf(player)));
    });

    return otherPlayersCommandMap;
  }

  async function makeOtherPlayersCommand(
    answer: OtherPlayersCommandType,
    possiblePlayerCommandMap: Map<GameRoundHandPlayer, Map<OtherPlayersCommandType, 牌[][]>>,
    whom: GameRoundHandPlayer,
    tile: 牌
  ): Promise<Commands.OtherPlayersCommand> {
    let command: Commands.OtherPlayersCommand;

    if (isMeldCommandType(answer)) {
      // どのコマンドかで、誰が主体かわかるはず
      // キーで get し直すと undefined かもしれない型になるので、[プレイヤー, 選べるコマンド] の組のまま絞る
      const whoList = Array.from(possiblePlayerCommandMap).filter(([, commands]) => commands.has(answer));

      // 鳴ける人はちょうど1人のはず。linqts の Single と同じく、1人でなければ例外にする
      if (whoList.length !== 1) {
        throw new CustomError({ message: "鳴けるプレイヤーが1人ではない", answer, count: whoList.length });
      }

      const [who, whoCommands] = whoList[0];

      const playerDirection = whom.getDirectionOf(who);

      switch (answer) {
        case "pon":
          command = new Commands.PonCommand(who, playerDirection, tile);
          break;
        case "kan":
          command = new Commands.DaiMinKanCommand(who, playerDirection, tile);
          break;
        case "chi": {
          const chiCandidates = whoCommands.get("chi");
          if (chiCandidates === undefined) {
            throw new CustomError("チーの候補がない");
          }

          command = await createChiCommand(who, playerDirection, tile, chiCandidates);
          break;
        }
        default:
          throw new CustomError(answer);
      }
    } else if (answer == "ron") {
      // todo ダブロンの可能性があるので、誰がロンするかは自動判定できない
      // command = new Command.RonCommand(who, playerDirection, tile);
      throw new CustomError("not implementation");
    } else {
      command = new Commands.NothingCommand();
    }

    return command;
  }
};

const createChiCommand = async (who: GameRoundHandPlayer, playerDirection: PlayerDirection, tile: 牌, candidatesList: 牌[][]): Promise<Commands.ChiCommand> => {
  // 候補は鳴きの種類ごとに 牌[][] で持っている（Map の値の型はキーによって変えられない）。型ガードで 塔子like に絞る
  const tatsuList = candidatesList.filter((tiles) => Mentsu.isTatsu(tiles));
  const tarts: 塔子like = await selectTarts();
  const command = new Commands.ChiCommand(who, playerDirection, Tile.toSuits(tile), tarts);

  return command;

  async function selectTarts(): Promise<塔子like> {
    if (tatsuList.length > 1) {
      const index = await selectChoices(
        "どの塔子でチーしますか",
        tatsuList.map((values, index) => {
          return { name: Tile.toEmojiArray(values), value: index.toString() };
        })
      );

      return tatsuList[Number(index)];
    } else {
      return tatsuList[0];
    }
  }
};
