import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CreateGamePage } from './CreateGamePage.component';

jest.mock('react-redux', () => ({ useSelector: () => ({ leagueKey: 'office' }) }));
jest.mock('store/leagues/slice', () => ({ selectors: {} }));
jest.mock('store/games/slice', () => ({ hooks: { useMonitoredData: () => ({ data: { seasons: [] } }) } }));
jest.mock('aws-amplify', () => ({
  API: {
    get: async () => ({
      leagueKey: 'office',
      membership: [
        { email: 'legacy@example.com' },
        { email: 'active@example.com', inactive: false },
        { email: 'former@example.com', inactive: true },
      ],
    }),
  },
}));

test('only offers active and legacy members for new games', async () => {
  render(
    <MemoryRouter>
      <CreateGamePage />
    </MemoryRouter>,
  );
  fireEvent.mouseDown(await screen.findByLabelText('Players'));
  expect(await screen.findByText('legacy@example.com')).toBeInTheDocument();
  expect(screen.getByText('active@example.com')).toBeInTheDocument();
  expect(screen.queryByText('former@example.com')).not.toBeInTheDocument();
});
