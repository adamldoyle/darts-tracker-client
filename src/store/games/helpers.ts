import {
  DartRound,
  DartThrow,
  IPlayerGameStats,
  IGameData,
  IAllPlayerGameStats,
  IGameConfig,
  IRounds,
  RoundInfo,
} from './types';
import { isDoubleScore, MISSED_DART } from '../../scoreboard/components/DartboardWrapper';

export const comparePlayerStats = (player1Stats: IPlayerGameStats, player2Stats: IPlayerGameStats): -1 | 0 | 1 => {
  if (player1Stats.forfeit) {
    if (player2Stats.forfeit) {
      return 0;
    }
    return 1;
  } else if (player2Stats.forfeit) {
    return -1;
  }
  if (player1Stats.total > player2Stats.total) {
    return -1;
  }
  if (player1Stats.total < player2Stats.total) {
    return 1;
  }
  if (player1Stats.roundsPlayed < player2Stats.roundsPlayed) {
    return -1;
  }
  return 0;
};

export const calculatePlayerStats = (gameData: IGameData) => {
  const playerStats = gameData.rounds.reduce<IAllPlayerGameStats>(
    (acc, round) => {
      Object.entries(round).forEach(([email, roundScore]) => {
        const playerStats = acc[email];
        playerStats.total = playerStats.total + Math.max(roundScore, 0);
        playerStats.remaining = gameData.config.goal - playerStats.total;
        playerStats.roundsPlayed++;
        if (playerStats.remaining !== 0) {
          if (roundScore === -1) {
            playerStats.busts++;
          } else if (roundScore === 0) {
            playerStats.zeroes++;
          }
        }
      });
      return acc;
    },
    gameData.config.players.reduce<IAllPlayerGameStats>((acc, player) => {
      acc[player] = {
        email: player,
        total: 0,
        remaining: gameData.config.goal,
        roundsPlayed: 0,
        ranking: 1,
        busts: 0,
        zeroes: 0,
        forfeit: gameData.config.forfeits?.includes(player),
      };
      return acc;
    }, {}),
  );
  const sortedPlayers = Object.values(playerStats).sort(comparePlayerStats);
  for (let i = 0; i < sortedPlayers.length; i++) {
    if (i > 0 && comparePlayerStats(sortedPlayers[i - 1], sortedPlayers[i]) === 0) {
      sortedPlayers[i].ranking = sortedPlayers[i - 1].ranking;
    } else {
      sortedPlayers[i].ranking = i + 1;
    }
  }
  gameData.playerStats = playerStats;
};

export const buildGameData = (config: IGameConfig, rounds: IRounds, dartRounds?: DartRound[]): IGameData => {
  const gameData: IGameData = { config, rounds, playerStats: {}, ...(dartRounds && { dartRounds }) };
  calculatePlayerStats(gameData);
  if (
    Object.values(gameData.playerStats).find((stats) => stats.remaining > 0) &&
    !Object.values(gameData.playerStats).find(
      (stats) => !stats.forfeit && stats.remaining > 0 && stats.roundsPlayed < gameData.rounds.length,
    )
  ) {
    gameData.rounds.push({});
  }
  return gameData;
};

export const sumDarts = (darts: DartThrow[]): number => darts.reduce((acc, dart) => acc + (dart?.score ?? 0), 0);

/** Round total for a turn, or -1 for a bust. Darts after the turn closes or busts don't count. */
export const scoreTurn = (darts: DartThrow[], remaining: number, doubleOut = false): number => {
  let total = 0;
  let finishThrow: DartThrow | undefined;
  for (const dart of darts) {
    total += dart?.score ?? 0;
    if (total >= remaining) {
      finishThrow = dart;
      break;
    }
  }
  const isTotalBust = total > remaining;
  if (doubleOut) {
    const isNonDoubleFinish = finishThrow && !isDoubleScore(finishThrow.bed) && total === remaining;
    return (isTotalBust || isNonDoubleFinish) ? -1 : total;
  }
  return isTotalBust ? -1 : total;
};

/** Records darts left blank as misses, or as not thrown if the turn had already closed or bust. */
export const completeTurn = ([dart1, dart2, dart3]: DartRound[string], remaining: number): DartRound[string] => {
  let left = remaining;
  const complete = (dart: DartThrow): DartThrow => {
    if (left <= 0) {
      return null;
    }
    const thrown = dart ?? MISSED_DART;
    left -= thrown.score;
    return thrown;
  };
  return [complete(dart1), complete(dart2), complete(dart3)];
};

/**
 * Replays a game after an edit, since changing one turn can turn later ones into (or out of) busts.
 * Turns after a player has closed are removed and counted in `removedTurns`.
 */
export const rescoreRounds = (config: IGameConfig, rounds: IRounds, dartRounds: DartRound[] = [], doubleOut = false) => {
  const newRounds = rounds.map((round) => ({ ...round }));
  const newDartRounds = rounds.map((_, i) => ({ ...dartRounds[i] }));
  let removedTurns = 0;

  // FIXME: how should we be handling removed?
  config.players.forEach((player) => {
    let remaining = config.goal;
    newRounds.forEach((round, i) => {
      if (round[player] === undefined) {
        return;
      }
      if (remaining === 0) {
        delete round[player];
        delete newDartRounds[i][player];
        removedTurns++;
        return;
      }
      const darts = newDartRounds[i][player];
      if (darts) {
        round[player] = scoreTurn(darts, remaining, doubleOut);
      } else if (round[player] > remaining) {
        round[player] = -1;
      }
      remaining -= Math.max(round[player], 0);
    });
  });

  while (newRounds.length > 0 && Object.keys(newRounds[newRounds.length - 1]).length === 0) {
    newRounds.pop();
    newDartRounds.pop();
  }

  return { rounds: newRounds, dartRounds: newDartRounds, removedTurns };
};

export const getIsSameRound = (aRound?: RoundInfo | null, bRound?: RoundInfo | null) => {
  if (aRound && bRound) {
    if (aRound.round !== bRound.round || aRound.player !== bRound.player) {
      return false;
    }
    if (aRound.darts && bRound.dart !== null) {
      return aRound.darts.includes(bRound.dart);
    }
    return aRound.dart === bRound.dart;
  }
  return false;
};