import { FC, useState } from 'react';
import { API } from 'aws-amplify';
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from '@material-ui/core';
import { useDispatch, useSelector } from 'react-redux';
import { actions, selectSelectedLeague } from 'store/leagues/slice';
import { selectors, actions as gameActions } from 'store/games/slice';

export const SeasonView: FC = ({ children }) => {
  const dispatch = useDispatch();
  const league = useSelector(selectSelectedLeague);
  const { seasons, currentSeasonId } = useSelector(selectors.selectData);
  const filter = useSelector(selectors.selectSeasonFilter);
  const games = useSelector(selectors.selectGames);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [makeCurrent, setMakeCurrent] = useState(true);
  const [name, setName] = useState('');
  const [current, setCurrent] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const duplicate = seasons.some((s) => s.name.toLowerCase() === name.trim().toLowerCase());
  const save = async () => {
    setSaving(true);
    try {
      await API.patch('leagues', `/leagues/${league?.leagueKey}/seasons`, {
        body: creating ? { name: name.trim(), makeCurrent } : { currentSeasonId: current || null },
      });
      setOpen(false);
      dispatch(gameActions.makeStale(null));
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  const options = seasons.map((s) => (
    <MenuItem key={s.id} value={s.id}>
      {s.name}
      {s.id === currentSeasonId ? ' (current)' : ''}
    </MenuItem>
  ));
  return (
    <>
      <Box display="flex" alignItems="center" flexWrap="wrap" gridGap={16} mb={2}>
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
        <Button
          color="primary"
          onClick={() => {
            setCreating(false);
            setCurrent(currentSeasonId ?? '');
            setError(false);
            setOpen(true);
          }}
        >
          Manage seasons
        </Button>
      </Box>
      <Dialog open={open} fullWidth maxWidth="xs" onClose={() => !saving && setOpen(false)}>
        <DialogTitle>{creating ? 'Create season' : 'Manage seasons'}</DialogTitle>
        <DialogContent>
          {!creating ? (
            <>
              <TextField
                select
                fullWidth
                label="Current season"
                helperText="The default for new games in this league."
                value={current || 'none'}
                disabled={saving}
                onChange={(e) => setCurrent(e.target.value === 'none' ? '' : e.target.value)}
              >
                <MenuItem value="none">No season</MenuItem>
                {options}
              </TextField>
              <Box mt={2}>
                <Button
                  color="primary"
                  disabled={saving}
                  onClick={() => {
                    setCreating(true);
                    setName('');
                    setMakeCurrent(true);
                    setError(false);
                  }}
                >
                  Create season
                </Button>
              </Box>
            </>
          ) : (
            <>
              <TextField
                fullWidth
                margin="normal"
                label="New season name"
                inputProps={{ maxLength: 80 }}
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={duplicate}
                helperText={duplicate && 'That name is already in use.'}
                disabled={saving}
                autoFocus
              />
              <FormControlLabel
                control={
                  <Checkbox
                    color="primary"
                    checked={makeCurrent}
                    disabled={saving}
                    onChange={(e) => setMakeCurrent(e.target.checked)}
                  />
                }
                label="Make this the current season"
              />
            </>
          )}
          {error && <p role="alert">Could not save seasons. Refresh and try again.</p>}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            color="primary"
            disabled={saving || (creating ? duplicate || !name.trim() : current === (currentSeasonId ?? ''))}
            onClick={save}
          >
            {creating ? 'Create season' : 'Save current season'}
          </Button>
        </DialogActions>
      </Dialog>
      {games.length ? children : <p>No games in this selection.</p>}
    </>
  );
};
