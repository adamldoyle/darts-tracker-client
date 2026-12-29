import { selectors } from './slice';
import { buildGameData } from './helpers';
import { IRootState } from 'store/types';

jest.mock('aws-amplify', () => ({}));

const game = (gameId: string, day: number, seasonId?: string) => ({
  gameId,
  seasonId,
  leagueKey: 'work',
  createdAt: 0,
  updatedAt: 0,
  data: buildGameData({ datePlayed: new Date(2025, 1, day).getTime(), players: ['a', 'b'], goal: 20 }, [
    { a: 20, b: 10 },
  ]),
});
const games = [game('3', 3, 'cup'), game('2', 2, 'open'), game('1', 1)];
const state = (seasonFilter?: string | string[]) =>
  ({
    leagues: { seasonFilter, eloKFactor: 10 },
    games: {
      data: {
        games,
        seasons: [
          { id: 'cup', name: 'Cup' },
          { id: 'open', name: 'Open' },
        ],
        currentSeasonId: 'cup',
      },
    },
  } as IRootState);

test('events in the same month have separate games, totals, history and starting Elo', () => {
  const cup = state('cup');
  expect(selectors.selectGames(cup)).toEqual([games[0]]);
  expect(selectors.selectGames(state('open'))).toEqual([games[1]]);
  expect(selectors.selectTotalWinsRankings(cup)[0]).toEqual(['a', 1]);
  expect(selectors.selectEloHistory(cup).finalElo.a).toBe(1505);
  expect(selectors.selectEloHistory(cup).eloHistory).toHaveLength(1);
  expect(selectors.selectFilteredEloHistory(cup, '3').finalElo).toEqual({});
});

test('legacy games are unassigned and count in continuous all-season Elo', () => {
  expect(selectors.selectGames(state('none'))).toEqual([games[2]]);
  expect(selectors.selectGames(state())).toEqual(games);
  expect(selectors.selectEloHistory(state('all')).eloHistory).toHaveLength(3);
  expect(selectors.selectEloHistory(state('all')).finalElo.a).toBeGreaterThan(1510);
  expect(selectors.selectFilteredEloHistory(state('all'), '3').eloHistory).toHaveLength(2);
});

test('selected seasons share one chronological Elo history, including on the scoreboard', () => {
  const combined = state(['cup', 'open']);
  expect(selectors.selectGames(combined)).toEqual(games.slice(0, 2));
  expect(selectors.selectTotalWinsRankings(combined)[0]).toEqual(['a', 2]);
  expect(selectors.selectEloHistory(combined).finalElo.a).toBeGreaterThan(1505);
  expect(selectors.selectEloHistory(combined).eloHistory).toHaveLength(2);
  expect(selectors.selectFilteredEloHistory(combined, '3').finalElo.a).toBe(1505);
  expect(selectors.selectFilteredEloHistory(state(['open']), '3').finalElo).toEqual({});
});

test('No season combines with named seasons and stale IDs are ignored', () => {
  expect(selectors.selectGames(state(['cup', 'none']))).toEqual([games[0], games[2]]);
  expect(selectors.selectGames(state(['removed', 'open']))).toEqual([games[1]]);
  expect(selectors.selectGames(state(['removed']))).toEqual(games);
  expect(selectors.selectGames(state([]))).toEqual([]);
});
