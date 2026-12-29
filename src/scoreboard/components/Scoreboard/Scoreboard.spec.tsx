import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import { API } from 'aws-amplify';
import { buildGameData } from 'store/games/helpers';
import { DartRound, IRounds } from 'store/games/types';
import { MISSED_DART } from '../DartboardWrapper';
import { Scoreboard, ScoreboardProps } from './Scoreboard.component';

jest.mock('aws-amplify', () => ({ API: { get: jest.fn(), put: jest.fn() } }));
jest.mock('react-redux', () => ({ useSelector: (selector: (state: unknown) => unknown) => selector({}) }));
jest.mock('store/leagues/slice', () => {
  const league = { leagueKey: 'league' };
  const emails = ['alice@example.com', 'bob@example.com'];
  return {
    selectors: {
      selectEloKFactor: () => 32,
      selectSelectedLeague: () => league,
      selectLeaguePlayerEmails: () => emails,
      selectPlayerColorMap: () => undefined,
      selectPlayerDisplayMap: () => undefined,
    },
  };
});
jest.mock('store/games/slice', () => {
  const eloHistory = { finalElo: {}, eloHistory: [] };
  return {
    CLOSE_BREAKPOINT: 30,
    selectors: { selectFilteredEloHistory: () => eloHistory },
    hooks: { useMonitoredData: () => ({ makeStale: () => undefined }) },
  };
});

const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';

describe('Scoreboard', () => {
  const DEFAULT_PROPS: ScoreboardProps = {};

  const renderComponent = async (rounds: IRounds = [{}], goal = 301, dartRounds?: DartRound[]) => {
    (API.get as jest.Mock).mockResolvedValue({
      game: { data: buildGameData({ datePlayed: 0, players: [ALICE, BOB], goal }, rounds, dartRounds) },
    });
    (API.put as jest.Mock).mockResolvedValue({});
    render(
      <MemoryRouter initialEntries={['/game/game1']}>
        <Route path="/game/:gameId">
          <Scoreboard {...DEFAULT_PROPS} />
        </Route>
      </MemoryRouter>,
    );
    await screen.findAllByText('AVG');
  };

  const throwDart = (bed: string, score: number) => {
    act(() => {
      document.querySelector('#dartboard')?.dispatchEvent(new CustomEvent('throw', { detail: { bed, ring: '', score } }));
    });
  };

  const save = async () => {
    fireEvent.click(screen.getByText('Save score'));
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    await act(async () => undefined);
  };

  const dart = (bed: string, score: number) => ({ bed, ring: '', score });
  const savedRounds = () => (API.put as jest.Mock).mock.calls[0][2].body.rounds;
  const savedDartRounds = () => (API.put as jest.Mock).mock.calls[0][2].body.dartRounds;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders', async () => {
    await renderComponent();
    expect(screen.getByText('Current player: alice')).toBeInTheDocument();
  });

  test('saves the darts with their total, filling blanks as misses, and advances the player', async () => {
    await renderComponent();
    throwDart('T20', 60);
    throwDart('S5', 5);
    expect(screen.getByText('This turn: 65')).toBeInTheDocument();
    await save();
    expect(savedRounds()).toEqual([{ [ALICE]: 65 }]);
    expect(savedDartRounds()).toEqual([{ [ALICE]: [dart('T20', 60), dart('S5', 5), MISSED_DART] }]);
    expect(screen.getByText('Current player: bob')).toBeInTheDocument();
  });

  test('requires a dart before saving', async () => {
    await renderComponent();
    expect(screen.getByText('Save score').closest('button')).toBeDisabled();
    fireEvent.click(screen.getByText('MISS'));
    await save();
    expect(savedRounds()).toEqual([{ [ALICE]: 0 }]);
  });

  test('replaces a selected dart', async () => {
    await renderComponent();
    throwDart('T20', 60);
    throwDart('S5', 5);
    fireEvent.click(screen.getByText('T20'));
    throwDart('S1', 1);
    expect(screen.getByText('This turn: 6')).toBeInTheDocument();
  });

  test('ignores a fourth dart', async () => {
    await renderComponent();
    [1, 2, 3, 4].forEach((score) => throwDart(`S${score}`, score));
    expect(screen.getByText('This turn: 6')).toBeInTheDocument();
  });

  test('ends the turn on a bust and keeps the darts', async () => {
    await renderComponent([{ [ALICE]: 30, [BOB]: 10 }], 40);
    throwDart('S20', 20);
    throwDart('S1', 1);
    await save();
    expect(savedRounds()[1]).toEqual({ [ALICE]: -1 });
    expect(savedDartRounds()).toEqual([{}, { [ALICE]: [dart('S20', 20), null, null] }]);
  });

  test('editing a past dart rescores the game', async () => {
    await renderComponent([{ [ALICE]: 30, [BOB]: 10 }, { [ALICE]: -1 }], 40, [
      { [ALICE]: [dart('S18', 18), dart('S12', 12), MISSED_DART], [BOB]: [dart('S10', 10), MISSED_DART, MISSED_DART] },
      { [ALICE]: [dart('S20', 20), null, null] },
    ]);
    fireEvent.click(screen.getByText('S18'));
    throwDart('S2', 2);
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    await act(async () => undefined);
    expect(savedRounds()).toEqual([{ [ALICE]: 14, [BOB]: 10 }, { [ALICE]: 20 }]);
  });

  test('confirms before an edit removes later turns', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    await renderComponent([{ [ALICE]: 10, [BOB]: 1 }, { [ALICE]: 5 }], 40, [
      { [ALICE]: [dart('S10', 10), MISSED_DART, MISSED_DART], [BOB]: [dart('S1', 1), MISSED_DART, MISSED_DART] },
      { [ALICE]: [dart('S5', 5), MISSED_DART, MISSED_DART] },
    ]);
    fireEvent.click(screen.getByText('S10'));
    throwDart('D20', 40);
    expect(confirm).toHaveBeenCalled();
    expect(API.put).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  test('a player reopened by an edit catches up on the rounds they missed', async () => {
    const miss: DartRound[string] = [MISSED_DART, MISSED_DART, MISSED_DART];
    await renderComponent([{ [ALICE]: 40, [BOB]: 0 }, { [BOB]: 0 }, {}], 40, [
      { [ALICE]: [dart('D20', 40), null, null], [BOB]: miss },
      { [BOB]: miss },
    ]);
    fireEvent.click(screen.getByText('D20'));
    throwDart('S7', 7);
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    await act(async () => undefined);
    expect(screen.getByText('Current player: alice')).toBeInTheDocument();
    (API.put as jest.Mock).mockClear();
    throwDart('S3', 3);
    await save();
    expect(savedRounds().slice(0, 2)).toEqual([{ [ALICE]: 7, [BOB]: 0 }, { [ALICE]: 3, [BOB]: 0 }]);
  });

  test('turns without darts show their total and are corrected through edit mode', async () => {
    await renderComponent([{ [ALICE]: 37 }]);
    const scores = screen.getAllByText('37');
    fireEvent.click(scores[scores.length - 1]);
    fireEvent.change(screen.getByDisplayValue('37'), { target: { value: '41' } });
    fireEvent.click(screen.getByDisplayValue('Save changes'));
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    await act(async () => undefined);
    expect(savedRounds()).toEqual([{ [ALICE]: 41 }]);
    expect(savedDartRounds()).toBeUndefined();
  });

  test('clicking a previous round score in the sidebar highlights it for editing', async () => {
    await renderComponent([{ [ALICE]: 30, [BOB]: 10 }], 100, [
      { [ALICE]: [dart('S18', 18), dart('S12', 12), MISSED_DART], [BOB]: [dart('S10', 10), MISSED_DART, MISSED_DART] },
    ]);
    fireEvent.click(screen.getAllByText('30')[0]);
    expect(screen.getByText("Throw a replacement for alice's dart 1 in round 1")).toBeInTheDocument();
    throwDart('S2', 2);
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    await act(async () => undefined);
    expect(savedRounds()).toEqual([{ [ALICE]: 14, [BOB]: 10 }, {}]);
  });

  test('attaches reaction graphic to score events', async () => {
    await renderComponent([{}], 301);
    throwDart('S5', 5);
    throwDart('D5', 10);
    throwDart('T5', 15);
    await save();
    expect(await screen.findByText(/30 --> 271/)).toBeInTheDocument();
    const images = document.querySelectorAll('img[src="shanghai.gif"]');
    expect(images.length).toBeGreaterThanOrEqual(1);
  });

  test('replays past round events when loading a game', async () => {
    await renderComponent([{ [ALICE]: 30, [BOB]: 10 }], 301, [
      { [ALICE]: [dart('S5', 5), dart('D5', 10), dart('T5', 15)], [BOB]: [dart('S10', 10), MISSED_DART, MISSED_DART] },
    ]);
    expect(await screen.findByText(/30 --> 271/)).toBeInTheDocument();
    expect(await screen.findByText(/10 --> 291/)).toBeInTheDocument();
    expect(document.querySelector('img[src="shanghai.gif"]')).toBeInTheDocument();
  });

  test('shows a heatmap that includes newly saved darts', async () => {
    await renderComponent([{ [ALICE]: 60 }], 301, [{ [ALICE]: [dart('T20', 60), MISSED_DART, MISSED_DART] }]);
    fireEvent.click(screen.getByText('Stats'));
    expect(screen.getByText('T20: 1')).toBeInTheDocument();
    throwDart('T20', 60);
    await save();
    expect(screen.getByText('T20: 2')).toBeInTheDocument();
  });

  test('detects a non-double bust when editing a throw with double-out enabled', async () => {
    await renderComponent([{ [ALICE]: 10, [BOB]: 10 }], 20, [
      { [ALICE]: [dart('S10', 10), MISSED_DART, MISSED_DART], [BOB]: [dart('S10', 10), MISSED_DART, MISSED_DART] },
    ]);
    fireEvent.click(screen.getAllByText('S10')[0]);
    throwDart('S20', 20);
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    await act(async () => undefined);
    expect(savedRounds()[0]).toEqual({ [ALICE]: -1, [BOB]: 10 });
  });

  test('applies independent highlights for highest, lowest, bust, closing, and reaction rounds', async () => {
    await renderComponent([{ [ALICE]: 30, [BOB]: 10 }, { [ALICE]: -1 }], 30, [
      {
        [ALICE]: [dart('S5', 5), dart('D5', 10), dart('T5', 15)],
        [BOB]: [dart('S10', 10), MISSED_DART, MISSED_DART],
      },
      { [ALICE]: [dart('S20', 20), null, null] },
    ]);
    const aliceRound1Chip = screen.getAllByText('30')[0];
    expect(aliceRound1Chip).toHaveAttribute('data-highlights', 'closing shanghai highest');
    const bobRound1Chip = screen.getAllByText('10')[0];
    expect(bobRound1Chip).toHaveAttribute('data-highlights', 'lowest');
    const aliceBustChip = screen.getAllByText('x')[0];
    expect(aliceBustChip).toHaveAttribute('data-highlights', 'bust');
  });

  test('explains every highlight on a round in the score and ticker tooltips', async () => {
    await renderComponent([{ [ALICE]: 30, [BOB]: 10 }], 30, [
      {
        [ALICE]: [dart('S5', 5), dart('D5', 10), dart('T5', 15)],
        [BOB]: [dart('S10', 10), MISSED_DART, MISSED_DART],
      },
    ]);
    const explanations = [/Closed out the game/, /Shanghai: single, double and triple/, /Highest round score/];

    const chip = screen.getAllByText('30')[0];
    fireEvent.mouseOver(chip);
    const chipTooltip = await screen.findByRole('tooltip');
    explanations.forEach((text) => expect(chipTooltip).toHaveTextContent(text));
    expect(chipTooltip).not.toHaveTextContent(/Lowest|Bust/);
    fireEvent.mouseLeave(chip);
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());

    fireEvent.mouseOver(screen.getByText('D5'));
    const tickerTooltip = await screen.findByRole('tooltip');
    [/alice round # 1/, ...explanations].forEach((text) => expect(tickerTooltip).toHaveTextContent(text));
  });

  test.each([
    { scoringScores: [10, 10], startColumn: 3 },
    { scoringScores: [4, 4, 4, 4, 4], startColumn: 1 },
  ])('wraps closing-range scores starting in column $startColumn', async ({ scoringScores, startColumn }) => {
    const scores = [...scoringScores, 7, 6];
    await renderComponent(
      scores.map((score) => ({ [ALICE]: score })),
      50,
    );
    const scoringChips = document.querySelectorAll('[data-phase="scoring"] span');
    const closingChips = document.querySelectorAll<HTMLElement>('[data-phase="closing"] span');
    expect(Array.from(scoringChips).map((chip) => chip.textContent)).toEqual(scoringScores.map(String));
    expect(Array.from(closingChips).map((chip) => chip.textContent)).toEqual(['7', '6']);
    expect(closingChips[0].style.gridColumnStart).toBe(`${startColumn}`);
    expect(closingChips[1].style.gridColumnStart).toBeFalsy();
    expect(screen.getByText('Closing (≤ 30)')).toBeInTheDocument();
  });
});
