import { FC } from 'react';
import { Box, Typography, makeStyles } from '@material-ui/core';
import { DartboardClickDetails, DartboardWrapper, MISSED_DART } from '../DartboardWrapper';

const BOARD_PADDING = 16;

const useStyles = makeStyles((theme) => ({
  editing: {
    background: `radial-gradient(circle at center, ${theme.palette.secondary.main} 0, ${theme.palette.grey[200]} 100%)`,
  },
  missButton: {
    position: 'absolute',
    right: theme.spacing(1),
    bottom: theme.spacing(1),
    // Kept small so it stays in the corner outside the round board instead of covering its beds
    padding: theme.spacing(1),
    borderRadius: theme.spacing(20),
    '&:hover': {
      cursor: 'pointer',
      background: `linear-gradient(0deg, #171717, 30%, ${theme.palette.background.paper})`,
    },
  },
}));

export interface GameBoardProps {
  /** Side length of the space available, as given by GameLayout. */
  size: number;
  onThrow: (details: DartboardClickDetails) => void;
  /** Highlights the board while a past dart is being replaced. */
  editing?: boolean;
}

export const GameBoard: FC<GameBoardProps> = ({ size, onThrow, editing = false }) => {
  const classes = useStyles();

  return (
    <>
      <Box padding={`${BOARD_PADDING}px`} className={editing ? classes.editing : ''} style={{ borderRadius: '50%' }}>
        <DartboardWrapper size={Math.max(size - 2 * BOARD_PADDING, 0)} onClick={onThrow} />
      </Box>
      <Box onClick={() => onThrow(MISSED_DART)} className={classes.missButton}>
        <Typography variant="h6">MISS</Typography>
      </Box>
    </>
  );
};
