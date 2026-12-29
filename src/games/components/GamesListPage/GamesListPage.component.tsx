import { SeasonView } from '../SeasonView';
import { API } from 'aws-amplify';
import { TextField, MenuItem } from '@material-ui/core';
import { FC, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  makeStyles,
} from '@material-ui/core';
import { Search as SearchIcon } from '@material-ui/icons';
import { hooks, selectors as gameSelectors, actions } from 'store/games/slice';
import { useDispatch, useSelector } from 'react-redux';
import { selectors as leagueSelectors, selectors } from 'store/leagues/slice';
import { IGame } from 'store/games/types';
import { comparePlayerStats } from 'store/games/helpers';

const useStyles = makeStyles((theme) => ({
  listItem: {
    '&:hover': {
      backgroundColor: theme.palette.grey[200],
    },
  },
}));

export interface GamesListPageProps {}

const GameListItem = ({ game }: { game: IGame }) => {
  const classes = useStyles();
  const playerDisplayMap = useSelector(leagueSelectors.selectPlayerDisplayMap);

  const dispatch = useDispatch();
  const { seasons } = useSelector(gameSelectors.selectData);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const assign = async (id: string) => {
    setSaving(true);
    setError(false);
    try {
      await API.patch('leagues', `/leagues/${game.leagueKey}/games/${game.gameId}/season`, {
        body: { seasonId: id === 'none' ? null : id },
      });
      dispatch(actions.makeStale(null));
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  const datePlayed = new Date(game.data.config.datePlayed);
  const sortedPlayers = Object.values(game.data.playerStats).sort(comparePlayerStats);

  return (
    <ListItem className={classes.listItem}>
      <ListItemText
        primary={`${datePlayed.toLocaleDateString()} ${datePlayed.toLocaleTimeString()}`}
        secondary={sortedPlayers
          .map(
            (sortedPlayer) =>
              `${sortedPlayer.ranking}. ${playerDisplayMap?.[sortedPlayer.email] ?? sortedPlayer.email}`,
          )
          .join(', ')}
      />
      {!!seasons.length && (
        <TextField
          select
          label="Season"
          style={{ minWidth: 120, maxWidth: '45%' }}
          value={game.seasonId ?? 'none'}
          disabled={saving}
          error={error}
          helperText={error && 'Could not save'}
          onChange={(e) => assign(e.target.value)}
        >
          <MenuItem value="none">No season</MenuItem>
          {seasons.map((s) => (
            <MenuItem key={s.id} value={s.id}>
              {s.name}
            </MenuItem>
          ))}
        </TextField>
      )}
      <ListItemSecondaryAction>
        <IconButton edge="end" aria-label="view" component={Link} to={`/game/${game.gameId}`}>
          <SearchIcon />
        </IconButton>
      </ListItemSecondaryAction>
    </ListItem>
  );
};

export const GamesListPage: FC<GamesListPageProps> = () => {
  const selectedLeague = useSelector(selectors.selectSelectedLeague);
  const games = useSelector(gameSelectors.selectGames);
  const { loading: gamesLoading } = hooks.useMonitoredData();

  if (gamesLoading || !selectedLeague) {
    return (
      <Box display="flex" justifyContent="center">
        <CircularProgress size={100} />
      </Box>
    );
  }

  return (
    <SeasonView>
      <List>
        {games.map((game) => (
          <GameListItem key={game.gameId} game={game} />
        ))}
      </List>
    </SeasonView>
  );
};
