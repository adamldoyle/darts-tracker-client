import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { reducer as leagues } from 'store/leagues/slice';
import { selectors } from 'store/games/slice';
import { IRootState } from 'store/types';
import { SeasonView } from './SeasonView';

jest.mock('aws-amplify', () => ({}));

test('clears, combines and restores seasons without closing the menu', () => {
  const data = {
    seasons: [
      { id: 'cup', name: 'Cup' },
      { id: 'open', name: 'Open' },
    ],
    currentSeasonId: 'cup',
    games: [{ seasonId: 'cup' }, { seasonId: 'open' }, { seasonId: null }],
  };
  const store = configureStore({ reducer: { leagues, games: () => ({ data }) } });
  const visible = () => selectors.selectGames(store.getState() as IRootState);
  render(
    <Provider store={store}>
      <SeasonView>Results</SeasonView>
    </Provider>,
  );
  fireEvent.mouseDown(screen.getByText('All seasons'));
  const pick = (name: string) => fireEvent.click(screen.getByRole('option', { name }));
  pick('Clear all');
  expect(visible()).toEqual([]);
  pick('Cup (current)');
  pick('No season');
  expect(visible()).toEqual([data.games[0], data.games[2]]);
  pick('Select all');
  expect(visible()).toEqual(data.games);
  pick('No season');
  expect(visible()).toEqual(data.games.slice(0, 2));
});
