import { IMonitoredState } from '@adamldoyle/reduxjs-toolkit-monitored-slice';
import { DartboardClickDetails } from '../../scoreboard/components';

export interface IPlayerGameStats {
  email: string;
  total: number;
  remaining: number;
  roundsPlayed: number;
  ranking: number;
  busts: number;
  zeroes: number;
  forfeit?: boolean;
}

export interface IGameConfig {
  datePlayed: number;
  players: string[];
  goal: number;
  forfeits?: string[];
}

export type IRounds = Record<string, number>[];
export type IEditRounds = Record<string, string>[];
export type IAllPlayerGameStats = Record<string, IPlayerGameStats>;

export interface IGameData {
  config: IGameConfig;
  rounds: IRounds;
  /**
   * Darts behind each total in `rounds`, by the same round index. Turns entered before darts were tracked have no entry.
   * A null dart was not thrown because the turn had already ended.
   */
  dartRounds?: DartRound[];
  playerStats: IAllPlayerGameStats;
}

export interface IGame {
  leagueKey: string;
  gameId: string;
  data: IGameData;
  createdAt: number;
  updatedAt: number;
}

export type ILeagueGamesState = IMonitoredState<IGame[]>;


/**
 * Cricket
 */

export enum GameMode {
  OHONE = 'OHONE',
  CRICKET = 'CRICKET',
}

export const GameModeOptions = [
  { value: GameMode.OHONE, label: 'Oh-One (Default)'},
  { value: GameMode.CRICKET, label: 'CRICKET'},
]

export interface IPlayerCricketStats {
  roundsPlayed: number;
  scoringNumberStatus: Record<number, number>;
  scoringTotal: number;
}

export type DartThrow = DartboardClickDetails | null;
export type DartRound = Record<string, [DartThrow, DartThrow ,DartThrow]>;

export interface RoundInfo {
  player: string;
  round: number;
  dart: number | null;
  /** Present when an event condenses multiple darts from the same round. */
  darts?: number[];
}

export interface GameEventReaction {
  image: string;
  label: string;
}

export interface GameEvent {
  roundInfo: RoundInfo;
  eventName: string;
  eventDescription: string;
  sticky?: boolean;
  reaction?: GameEventReaction;
}

export interface ICricketGameData {
  config: {
    datePlayed: number;
    players: string[];
    /**
     * Set of numbers to play
     */
    scoringNumbers?: number[];
  };
  rounds: DartRound[];
  playerStats: Record<string, IPlayerCricketStats>;
  events: GameEvent[];
}

export const defaultCricketNumbers = [20, 19, 18, 17, 16, 15, 25];