import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GamesListPage } from './GamesListPage.component';

jest.mock('aws-amplify', () => ({}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (select: (state: unknown) => unknown) =>
    select({
      leagues: { selectedLeague: { membership: [] } },
      games: {
        data: {
          seasons: [{ id: 'cup', name: 'Cup' }],
          games: ['one', 'two'].map((gameId) => ({
            gameId,
            seasonId: 'cup',
            data: { config: { datePlayed: 0 }, playerStats: {} },
          })),
        },
      },
    }),
}));

test('keeps the season filter above the list and only the view link on each game', () => {
  render(
    <MemoryRouter>
      <GamesListPage />
    </MemoryRouter>,
  );
  expect(screen.getByText('All seasons')).toBeInTheDocument();
  const list = within(screen.getByRole('list'));
  expect(list.queryByText('Season')).not.toBeInTheDocument();
  expect(list.getAllByLabelText('view')).toHaveLength(2);
});
