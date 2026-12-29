import { FC } from 'react';
import { Box, MenuItem, TextField } from '@material-ui/core';
import { useDispatch, useSelector } from 'react-redux';
import { actions } from 'store/leagues/slice';
import { selectors } from 'store/games/slice';

export const SeasonView: FC = ({ children }) => {
  const dispatch = useDispatch();
  const { seasons, currentSeasonId } = useSelector(selectors.selectData);
  const filter = useSelector(selectors.selectSeasonFilter);
  const games = useSelector(selectors.selectGames);
  const options = seasons.map((s) => (
    <MenuItem key={s.id} value={s.id}>
      {s.name}
      {s.id === currentSeasonId ? ' (current)' : ''}
    </MenuItem>
  ));
  return (
    <>
      <Box mb={2}>
        <TextField
          select
          label="Season"
          style={{ minWidth: 200 }}
          value={filter}
          onChange={(e) => dispatch(actions.setSeasonFilter(e.target.value))}
        >
          <MenuItem value="all">All seasons</MenuItem>
          {options}
          <MenuItem value="none">No season</MenuItem>
        </TextField>
      </Box>
      {games.length ? children : <p>No games in this selection.</p>}
    </>
  );
};
