import { IMonitoredState } from '@adamldoyle/reduxjs-toolkit-monitored-slice';

export interface IPlayer {
  email: string;
  inactive?: boolean;
  displayName?: string;
  colorCode?: string;
}

export interface ISeason {
  id: string;
  name: string;
}

export interface ILeague {
  seasons?: ISeason[];
  currentSeasonId?: string | null;
  leagueKey: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ILeagueWithMembers extends ILeague {
  membership: IPlayer[];
}

export interface ILeaguesState extends IMonitoredState<ILeague[]> {
  selectedLeague: ILeagueWithMembers | null;
  // Older persisted selections contain a single season ID.
  seasonFilter?: string | string[];
  eloKFactor: number;
}
