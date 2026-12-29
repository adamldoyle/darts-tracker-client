import { buildGameData } from 'store/games/helpers';
import { DartRound, IRounds } from 'store/games/types';
import { buildRoundEvents, buildRoundHighlights, combineHighlightStyles } from './roundEvents';

jest.mock('store/games/slice', () => ({ CLOSE_BREAKPOINT: 30 }));

const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';

const dart = (bed: string, score: number) => ({ bed, ring: '', score });

describe('roundEvents', () => {
  const build = (rounds: IRounds, goal = 501, dartRounds?: DartRound[]) =>
    buildGameData({ datePlayed: 0, players: [ALICE, BOB], goal }, rounds, dartRounds);
  const highlightIds = (...args: Parameters<typeof build>) =>
    buildRoundHighlights(build(...args)).map((round) => (round[ALICE] ?? []).map(({ id }) => id));

  test('describes scores, busts and closing turns', () => {
    const events = buildRoundEvents(build([{ [ALICE]: 20, [BOB]: 40 }, { [ALICE]: -1 }], 40), { [BOB]: 'Bobby' });
    expect(events.map(({ eventName, eventDescription }) => [eventName, eventDescription])).toEqual([
      ['Score', 'alice 20 --> 20'],
      ['Finished', 'Bobby closed with 40'],
      ['Bust', 'alice stays at 20'],
    ]);
  });

  test('detects a law of averages drop without needing individual darts', () => {
    expect(highlightIds([{ [ALICE]: 140 }, { [ALICE]: 20 }]).slice(0, 2)).toEqual([
      ['highest'],
      ['lawOfAverages', 'lowest'],
    ]);
  });

  test('uses only the first reaction a turn matches', () => {
    const turn: DartRound = { [ALICE]: [dart('S20', 20), dart('S5', 5), dart('S1', 1)] };
    const rounds = [{ [ALICE]: 140 }, { [ALICE]: 26 }];
    expect(highlightIds(rounds, 501, [{}, turn])[1]).toEqual(['bagOfDicks', 'lowest']);
    expect(buildRoundEvents(build(rounds, 501, [{}, turn]))[1].reaction?.image).toBe('bag-of-dicks.gif');
  });

  test('combines the styles of every highlight on a turn', () => {
    const data = build([{ [ALICE]: 30, [BOB]: 10 }], 30, [
      { [ALICE]: [dart('S5', 5), dart('D5', 10), dart('T5', 15)] },
    ]);
    const highlights = buildRoundHighlights(data)[0][ALICE];
    expect(highlights.map(({ id }) => id)).toEqual(['closing', 'shanghai', 'highest']);
    const [closing, shanghai, highest] = highlights;
    expect(combineHighlightStyles(highlights)).toEqual({
      ...shanghai.style,
      color: closing.style.color,
      fontWeight: 700,
      borderTop: highest.style.borderTop,
    });
  });
});
