import { SeasonView } from '../SeasonView';
import { FC } from 'react';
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
import { hooks, selectors as gameSelectors } from 'store/games/slice';
import { useSelector } from 'react-redux';
import { selectors as leagueSelectors } from 'store/leagues/slice';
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
      <ListItemSecondaryAction>
        <IconButton edge="end" aria-label="view" component={Link} to={`/game/${game.gameId}`}>
          <SearchIcon />
        </IconButton>
      </ListItemSecondaryAction>
    </ListItem>
  );
};

export const GamesListPage: FC<GamesListPageProps> = () => {
  const selectedLeague = useSelector(leagueSelectors.selectSelectedLeague);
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
