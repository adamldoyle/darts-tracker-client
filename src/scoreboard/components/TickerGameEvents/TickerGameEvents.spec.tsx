import { act, render, screen } from '@testing-library/react';
import { GameEvent } from 'store/games/types';
import { TickerGameEvents } from './TickerGameEvents.component';

const makeEvent = (round: number, eventName: string, eventDescription: string): GameEvent => ({
  roundInfo: { player: 'alice@example.com', round, dart: 0 },
  eventName,
  eventDescription,
});

describe('TickerGameEvents', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('renders multiple events at the same time in staggered order', () => {
    const events = [
      makeEvent(0, 'Hit', 'alice hit 20'),
      makeEvent(1, 'Score', 'alice scores on bob (+20)'),
    ];

    render(<TickerGameEvents events={events} />);

    act(() => {
      jest.advanceTimersByTime(500);
    });

    expect(screen.getByText('Hit')).toBeInTheDocument();
    expect(screen.getByText('alice hit 20')).toBeInTheDocument();
    expect(screen.getByText('Score')).toBeInTheDocument();
    expect(screen.getByText('alice scores on bob (+20)')).toBeInTheDocument();
  });

  test('does not duplicate events that were already queued', () => {
    const first = makeEvent(0, 'Score', 'alice scores on bob (+20)');
    const { rerender } = render(<TickerGameEvents events={[first]} />);

    act(() => {
      jest.advanceTimersByTime(100);
    });

    rerender(<TickerGameEvents events={[first]} />);

    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(screen.getAllByText('alice scores on bob (+20)')).toHaveLength(1);
  });

  test('highlights the event badge with the actor color and emphasizes scored-on player names', () => {
    const playerColors = {
      'alice@example.com': '#8dd3c7',
      'bob@example.com': '#fb8072',
    };
    const event = makeEvent(0, 'Score', 'alice scores on bob (+20)');

    render(<TickerGameEvents events={[event]} playerColors={playerColors} />);

    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(screen.getByText('Score')).toHaveStyle({ backgroundColor: '#8dd3c7' });
    expect(screen.getByText('alice')).toHaveStyle({ color: '#8dd3c7', fontWeight: '700' });
    expect(screen.getByText('bob')).toHaveStyle({ color: '#fb8072', fontWeight: '700' });
  });
});
