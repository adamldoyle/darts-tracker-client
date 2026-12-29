import { FC, FormEvent, Fragment, ReactNode, useEffect, useRef } from 'react';
import { Box, Button, Grid, Slide, Tooltip, Typography, makeStyles } from '@material-ui/core';
import { DartThrow } from 'store/games/types';
import { playerUtils } from 'shared/utils';
import { DartScore } from '../DartScore';

const DEFAULT_PLAYER_COLOR = '#808080';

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
    transition: 'box-shadow 200ms ease, transform 200ms ease',
  },
  highlightedPlayerRound: {
    boxShadow: '0 0 0 2px #ffffff, 0 0 12px rgba(255, 255, 255, 0.7)',
    transform: 'translateY(-2px)',
  },
}));

export interface GameTickerProps {
  title: string;
  /** Scores keyed by player for each round; the score shape is up to the game. */
  rounds: Record<string, unknown>[];
  renderPlayerRound: (player: string, roundIndex: number) => ReactNode;
  playerColors: Record<string, string>;
  playerDisplayNames?: Record<string, string>;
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
  /** Highlights and scrolls to a specific player's round in the ticker. */
  highlightedRound?: { player: string; round: number } | null;
  /** Extra content for a round's tooltip, shown below its player and number. */
  renderRoundTooltip?: (player: string, roundIndex: number) => ReactNode;
}

export const GameTicker: FC<GameTickerProps> = ({
  title,
  rounds,
  renderPlayerRound,
  playerColors,
  playerDisplayNames,
  currentPlayer,
  darts,
  selectedDart,
  onSelectDart,
  onSubmit,
  disabled = false,
  submitDisabled = false,
  onStatsClick,
  highlightedRound,
  renderRoundTooltip,
}) => {
  const classes = useStyles();
  const roundRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const getDisplayName = (player: string) => playerDisplayNames?.[player] ?? playerUtils.displayName(player);

  useEffect(() => {
    if (!highlightedRound) {
      return;
    }
    const key = `${highlightedRound.player}_${highlightedRound.round}`;
    roundRefs.current[key]?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [highlightedRound]);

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
    <Box className={classes.ticker}>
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
                    {Object.keys(round).map((player) => {
                      const isHighlighted =
                        highlightedRound?.player === player && highlightedRound?.round === index;
                      return (
                        <Slide key={`${player}_round_${index}_scores`} direction="right" in={true} timeout={800}>
                          <div
                            ref={(el) => {
                              roundRefs.current[`${player}_${index}`] = el;
                            }}
                            style={{ display: 'flex' }}
                          >
                            <Tooltip
                              title={
                                <>
                                  {`${getDisplayName(player)} round # ${index + 1}`}
                                  {renderRoundTooltip?.(player, index)}
                                </>
                              }
                            >
                              <Box
                                display="flex"
                                className={`${classes.playerRound} ${isHighlighted ? classes.highlightedPlayerRound : ''}`}
                                justifyContent="row-reverse"
                                style={{
                                  backgroundColor: playerColors[player] ?? DEFAULT_PLAYER_COLOR,
                                  borderColor: playerColors[player] ?? DEFAULT_PLAYER_COLOR,
                                }}
                              >
                                {renderPlayerRound(player, index)}
                              </Box>
                            </Tooltip>
                          </div>
                        </Slide>
                      );
                    })}
                  </Fragment>
                ))}
              </Box>
            </Box>
          </Box>
        </Grid>
        <Grid item xs={12} md="auto">
          <Box display="flex" height="100%" justifyContent="space-between" paddingX={2} alignItems="center">
            {currentPlayer ? (
              <>
                <Typography variant="h6" style={{ marginRight: 16 }}>
                  Current player: {getDisplayName(currentPlayer)}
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
