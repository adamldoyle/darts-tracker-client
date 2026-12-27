import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CricketGamePage } from './CricketGamePage.component';

jest.mock('aws-amplify', () => ({ API: { get: jest.fn(), put: jest.fn() } }));
jest.mock('react-redux', () => ({ useSelector: (selector: (state: unknown) => unknown) => selector({}) }));
jest.mock('store/leagues/slice', () => {
  const emails: string[] = [];
  return {
    selectors: {
      selectLeaguePlayerEmails: () => emails,
      selectPlayerColorMap: () => undefined,
      selectPlayerDisplayMap: () => undefined,
    },
  };
});
jest.mock('store/games/slice', () => ({ selectors: {}, hooks: {} }));

describe('CricketGamePage', () => {
  const throwDart = (bed: string, score: number) => {
    act(() => {
      document.querySelector('#dartboard')?.dispatchEvent(new CustomEvent('throw', { detail: { bed, ring: '', score } }));
    });
  };

  const renderWithFirstTurn = () => {
    render(
      <MemoryRouter>
        <CricketGamePage />
      </MemoryRouter>,
    );
    throwDart('T20', 60);
    throwDart('S20', 20);
    throwDart('S19', 19);
    fireEvent.click(screen.getByText('Save score'));
  };

  test('editing a past dart removes points it had scored', () => {
    renderWithFirstTurn();
    expect(screen.getByText('Score: 20')).toBeInTheDocument();

    fireEvent.click(screen.getByText('S20'));
    throwDart('S1', 1);

    expect(screen.queryByText('Score: 20')).not.toBeInTheDocument();
    expect(screen.getAllByText('Score: 0')).toHaveLength(2);
    expect(screen.getByText('Current player: Player 2')).toBeInTheDocument();
  });

  test('editing a past dart adds points it now scores', () => {
    renderWithFirstTurn();

    fireEvent.click(screen.getByText('S19'));
    throwDart('D20', 40);

    expect(screen.getByText('Score: 60')).toBeInTheDocument();
  });

  test('the game continues until every scoring number is closed', () => {
    renderWithFirstTurn();
    expect(screen.queryByText('Game over!')).not.toBeInTheDocument();
  });

  test('a winning dart can be corrected after the game is over', () => {
    const config = { datePlayed: 0, players: ['Player 1', 'Player 2'], scoringNumbers: [20] };
    render(
      <MemoryRouter initialEntries={[{ pathname: '/cricket', state: { config } }]}>
        <CricketGamePage />
      </MemoryRouter>,
    );
    throwDart('T20', 60);
    throwDart('S20', 20);
    fireEvent.click(screen.getByText('Save score'));
    expect(screen.getByText('Game over!')).toBeInTheDocument();
    expect(document.querySelector('#dartboard')).toBeNull();

    fireEvent.click(screen.getByText('S20'));
    expect(document.querySelector('#dartboard')).toBeInTheDocument();
    throwDart('S1', 1);

    expect(screen.queryByText('Game over!')).not.toBeInTheDocument();
    expect(document.querySelector('#dartboard')).toBeInTheDocument();
  });
});
