import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { API } from 'aws-amplify';
import { EditLeagueModal } from './EditLeagueModal.component';

jest.mock('aws-amplify', () => ({ API: { patch: jest.fn() } }));

const league = {
  leagueKey: 'office',
  name: 'Office',
  createdAt: new Date(),
  updatedAt: new Date(),
  membership: [],
  seasons: [
    { id: 'cup', name: 'Cup' },
    { id: 'open', name: 'Open' },
  ],
  currentSeasonId: 'cup',
};

const edit = () => render(<EditLeagueModal league={league} open onSubmit={jest.fn()} onCancel={jest.fn()} />);

beforeEach(() => jest.clearAllMocks());

test('creates a season without changing the default or rewriting membership', async () => {
  edit();
  fireEvent.click(screen.getByText('Create season'));
  fireEvent.change(screen.getByLabelText('New season name'), { target: { value: ' Winter ' } });
  fireEvent.click(screen.getByLabelText('Make this the current season'));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() =>
    expect(API.patch).toHaveBeenCalledWith('leagues', '/leagues/office/seasons', {
      body: { name: 'Winter', makeCurrent: false },
    }),
  );
  expect(API.patch).toHaveBeenCalledTimes(1);
});

test('switches the default for the league being edited', async () => {
  edit();
  fireEvent.mouseDown(screen.getByText('Cup'));
  fireEvent.click(await screen.findByText('Open'));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() =>
    expect(API.patch).toHaveBeenCalledWith('leagues', '/leagues/office/seasons', {
      body: { currentSeasonId: 'open' },
    }),
  );
});

test('cancelling a new season makes no requests', () => {
  edit();
  fireEvent.click(screen.getByText('Create season'));
  fireEvent.click(screen.getByText('Cancel new season'));
  expect(screen.getByText('Cup')).toBeInTheDocument();
  expect(API.patch).not.toHaveBeenCalled();
});

test.each([undefined, true])('toggles inactive from %s without losing player details', async (inactive) => {
  const member = { email: 'former@example.com', displayName: 'Sam', colorCode: 'abc123', inactive };
  const self = { email: 'me@example.com' };
  render(
    <EditLeagueModal
      league={{ ...league, membership: [self, member] }}
      currentEmail={self.email}
      open
      onSubmit={jest.fn()}
      onCancel={jest.fn()}
    />,
  );
  expect(screen.getByLabelText('Inactive me@example.com')).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Inactive former@example.com'));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() =>
    expect(API.patch).toHaveBeenCalledWith('leagues', '/leagues/office/membership', {
      body: [self, { ...member, inactive: !inactive }],
    }),
  );
});
