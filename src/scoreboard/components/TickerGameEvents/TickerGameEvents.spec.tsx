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
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('shows events one at a time and disappears after finishing the queue', () => {
    const events = [
      makeEvent(0, 'Hit', 'alice hit 20'),
      makeEvent(1, 'Score', 'alice scores on bob (+20)'),
    ];

    render(<TickerGameEvents events={events} />);

    expect(screen.getByText('Hit')).toBeInTheDocument();
    expect(screen.getByText('alice hit 20')).toBeInTheDocument();
    expect(screen.queryByText('alice scores on bob (+20)')).not.toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(screen.getByText('Score')).toBeInTheDocument();
    expect(screen.getByText('alice scores on bob (+20)')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('slides overflowing text horizontally before dismissing', () => {
    const clientWidthSpy = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const scrollWidthSpy = jest.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(280);

    render(<TickerGameEvents events={[makeEvent(0, 'Score', 'a very long breaking news message that overflows')]} />);

    const textEl = screen.getByText('a very long breaking news message that overflows').parentElement!;
    expect(textEl).toHaveStyle({ transform: 'translateX(-0px)' });

    act(() => {
      jest.advanceTimersByTime(950);
    });

    expect(textEl).toHaveStyle({ transform: 'translateX(-180px)' });

    act(() => {
      jest.advanceTimersByTime(4000);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    clientWidthSpy.mockRestore();
    scrollWidthSpy.mockRestore();
  });
});
