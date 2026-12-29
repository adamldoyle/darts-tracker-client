import { FC } from 'react';
import { Box, Checkbox, FormControl, InputLabel, MenuItem, Select } from '@material-ui/core';
import { useDispatch, useSelector } from 'react-redux';
import { actions } from 'store/leagues/slice';
import { selectors } from 'store/games/slice';

export const SeasonView: FC = ({ children }) => {
  const dispatch = useDispatch();
  const { seasons, currentSeasonId } = useSelector(selectors.selectData);
  const filter = useSelector(selectors.selectSeasonFilter);
  const games = useSelector(selectors.selectGames);
  const options = [...seasons, { id: 'none', name: 'No season' }];
  const selected = filter === 'all' ? options.map((option) => option.id) : filter;
  const allSelected = selected.length === options.length;
  const labels = options.filter((option) => selected.includes(option.id)).map((option) => option.name);

  const changeSelection = (ids: string[]) => {
    if (ids.includes('toggle-all')) {
      dispatch(actions.setSeasonFilter(allSelected ? [] : 'all'));
    } else {
      dispatch(actions.setSeasonFilter(ids.length === options.length ? 'all' : ids));
    }
  };

  return (
    <>
      <Box mb={2}>
        <FormControl style={{ width: 360, maxWidth: '100%' }}>
          <InputLabel shrink id="season-filter-label">
            Seasons
          </InputLabel>
          <Select
            labelId="season-filter-label"
            multiple
            displayEmpty
            value={selected}
            onChange={(event) => changeSelection(event.target.value as string[])}
            renderValue={() => {
              if (allSelected) return 'All seasons';
              if (!selected.length) return 'Select seasons';
              return labels.length > 2 ? `${labels.length} selected` : labels.join(', ');
            }}
            MenuProps={{ getContentAnchorEl: null, anchorOrigin: { vertical: 'bottom', horizontal: 'left' } }}
          >
            <MenuItem value="toggle-all" divider>
              {allSelected ? 'Clear all' : 'Select all'}
            </MenuItem>
            {options.map(({ id, name }) => (
              <MenuItem key={id} value={id}>
                <Checkbox checked={selected.includes(id)} color="primary" tabIndex={-1} disableRipple />
                {name}
                {id === currentSeasonId ? ' (current)' : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      {!selected.length ? (
        <p>Select at least one season to view games.</p>
      ) : games.length ? (
        children
      ) : (
        <p>No games in this selection.</p>
      )}
    </>
  );
};
