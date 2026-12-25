import { FC, FormEvent, Fragment, ReactNode } from 'react';
import { Box, Button, Grid, Slide, Tooltip, Typography, makeStyles } from '@material-ui/core';
import { DartThrow, GameEvent } from 'store/games/types';
import { playerUtils } from 'shared/utils';
import { DartScore } from '../DartScore';
import { TickerGameEventsProps as TickerGameEvents } from '../TickerGameEvents';

const DEFAULT_PLAYER_COLOR = '#808080';
const QUICK_BAR_HEIGHT = 56;

const useStyles = makeStyles((theme) => ({
  ticker: {
    zIndex: 1,
    width: '100%',
    color: theme.palette.primary.contrastText,
    background: `linear-gradient(0deg, #171717, 80%, ${theme.palette.secondary.main})`,
    borderTopLeftRadius: theme.shape.borderRadius,
    borderTopRightRadius: theme.shape.borderRadius,
    border: `2px inset ${theme.palette.grey[500]}`,
  },
  sticky: {
    position: 'sticky',
    bottom: 0,
    // The app's QuickBar is fixed to the bottom of the viewport at these sizes
    [theme.breakpoints.down('sm')]: {
      bottom: QUICK_BAR_HEIGHT,
    },
  },
  tickerScoresContainer: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
    borderRadius: theme.shape.borderRadius,
  },
  tickerScores: {
    paddingTop: theme.spacing(0.5),
    paddingBottom: theme.spacing(0.5),
    paddingLeft: '32px',
    overflowX: 'scroll',
    scrollbarWidth: 'none',
    backgroundColor: '#171717',
    borderRadius: theme.shape.borderRadius,
    border: `2px inset ${theme.palette.grey[500]}`,
    whiteSpace: 'nowrap',
  },
  tickerRoundNumber: {
    padding: theme.spacing(1),
    backgroundColor: theme.palette.secondary.main,
  },
  playerRound: {
    marginRight: theme.spacing(1),
    marginLeft: theme.spacing(1),
    borderRightStyle: 'solid',
    borderBottomStyle: 'solid',
    borderRightWidth: theme.spacing(0.75),
    borderBottomWidth: theme.spacing(0.75),
    borderRadius: theme.shape.borderRadius,
  },
}));

export interface GameTickerProps {
  title: string;
  /** Scores keyed by player for each round; the score shape is up to the game. */
  rounds: Record<string, unknown>[];
  renderPlayerRound: (player: string, roundIndex: number) => ReactNode;
  playerColors: Record<string, string>;
  /** Omit when events are rendered in a separate banner (such as GameLayout's eventBanner). */
  events?: GameEvent[];
  /** Score entry is hidden when there is no current player. */
  currentPlayer?: string;
  darts: DartThrow[];
  selectedDart: number | null;
  onSelectDart: (index: number) => void;
  onSubmit: (evt: FormEvent) => void;
  disabled?: boolean;
  /** Blocks saving without disabling dart selection. */
  submitDisabled?: boolean;
  onStatsClick?: () => void;
  /** Sticks to the bottom of the viewport. Turn off inside a layout that already places the ticker. */
  sticky?: boolean;
}

export const GameTicker: FC<GameTickerProps> = ({
  title,
  rounds,
  renderPlayerRound,
  playerColors,
  events,
  currentPlayer,
  darts,
  selectedDart,
  onSelectDart,
  onSubmit,
  disabled = false,
  submitDisabled = false,
  onStatsClick,
  sticky = true,
}) => {
  const classes = useStyles();

  const renderDart = (index: number, position: 'default' | 'left' | 'right') => (
    <DartScore
      disabled={disabled}
      onClick={() => onSelectDart(index)}
      position={position}
      dart={darts[index] ?? null}
      selected={selectedDart === index}
    />
  );

  return (
    <Box className={`${classes.ticker} ${sticky ? classes.sticky : ''}`}>
      <Grid container>
        {onStatsClick && (
          <Grid item xs="auto">
            <Box display="flex" height="100%" alignItems="center">
              <Button variant="text" color="secondary" onClick={onStatsClick}>
                Stats
              </Button>
            </Box>
          </Grid>
        )}
        <Grid item xs style={{ minWidth: 0 }}>
          <Box className={classes.tickerScoresContainer}>
            <Box display="flex" width="100%" className={classes.tickerScores}>
              <Box display="flex" flexDirection="row-reverse">
                <Box padding={1}>
                  <Typography>{title}</Typography>
                </Box>
                {rounds.map((round, index) => (
                  <Fragment key={index}>
                    <Box className={classes.tickerRoundNumber}>{index + 1}</Box>
                    {Object.keys(round).map((player) => (
                      <Slide key={`${player}_round_${index}_scores`} direction="right" in={true} timeout={800}>
                        <Box display="flex">
                          <Tooltip title={`${playerUtils.displayName(player)} round # ${index + 1}`}>
                            <Box
                              display="flex"
                              className={classes.playerRound}
                              justifyContent="row-reverse"
                              style={{
                                backgroundColor: playerColors[player] ?? DEFAULT_PLAYER_COLOR,
                                borderColor: playerColors[player] ?? DEFAULT_PLAYER_COLOR,
                              }}
                            >
                              {renderPlayerRound(player, index)}
                            </Box>
                          </Tooltip>
                        </Box>
                      </Slide>
                    ))}
                  </Fragment>
                ))}
              </Box>
            </Box>
            {events && <TickerGameEvents events={events} playerColors={playerColors} />}
          </Box>
        </Grid>
        <Grid item xs={12} md="auto">
          <Box display="flex" height="100%" justifyContent="space-between" paddingX={2} alignItems="center">
            {currentPlayer ? (
              <>
                <Typography variant="h6" style={{ marginRight: 16 }}>
                  Current player: {playerUtils.displayName(currentPlayer)}
                </Typography>
                <form onSubmit={onSubmit}>
                  <Box display="flex" flexDirection="row" justifyContent="flex-end" alignItems="center">
                    {renderDart(2, 'left')}
                    {renderDart(1, 'default')}
                    {renderDart(0, 'right')}
                    <Button disabled={disabled || submitDisabled} type="submit" color="secondary" style={{ whiteSpace: 'nowrap' }}>
                      Save score
                    </Button>
                  </Box>
                </form>
              </>
            ) : (
              <Typography variant="h6">Game over!</Typography>
            )}
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
};
