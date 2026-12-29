import { fireEvent, render, screen } from '@testing-library/react';
import { DartRound } from 'store/games/types';
import { MISSED_DART } from '../DartboardWrapper';
import { DartboardHeatmap } from './DartboardHeatmap.component';

const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';

const dart = (bed: string, ring: string, score: number) => ({ bed, ring, score });

const DART_ROUNDS: DartRound[] = [
  {
    [ALICE]: [dart('D20', 'double', 40), dart('S20', 'innerSingle', 20), dart('S20', 'outerSingle', 20)],
    [BOB]: [dart('D20', 'double', 40), MISSED_DART, dart('M5', 'border', 0)],
  },
  { [ALICE]: [dart('DB50', 'innerBull', 50), null, null], [BOB]: [dart('B25', 'outerBull', 25), null, null] },
];

describe('DartboardHeatmap', () => {
  const renderComponent = (dartRounds = DART_ROUNDS) =>
    render(<DartboardHeatmap dartRounds={dartRounds} players={[ALICE, BOB]} playerDisplayNames={{ [BOB]: 'Bobby' }} />);

  test('represents every section of the board', () => {
    const { container } = renderComponent([]);
    expect(container.querySelectorAll('title')).toHaveLength(82);
    expect(screen.getByText('Darts: 0 | Misses: 0')).toBeInTheDocument();
  });

  test('counts throws by section, leaving out darts that were not thrown', () => {
    renderComponent();
    ['D20: 2', 'S20 inner: 1', 'S20 outer: 1', 'DB50: 1', 'B25: 1', 'T20: 0'].forEach((title) =>
      expect(screen.getByText(title)).toBeInTheDocument(),
    );
    expect(screen.getByText('Darts: 8 | Misses: 2')).toBeInTheDocument();
  });

  test('filters by player', () => {
    renderComponent();
    fireEvent.click(screen.getByText('Bobby'));
    expect(screen.getByText('D20: 1')).toBeInTheDocument();
    expect(screen.getByText('DB50: 0')).toBeInTheDocument();
    expect(screen.getByText('Darts: 4 | Misses: 2')).toBeInTheDocument();
  });
});
