import { useState, useEffect, FC, FormEvent, ChangeEvent, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { API } from 'aws-amplify';
import { useSelector } from 'react-redux';
import {
  Badge,
  Box,
  Checkbox,
  CircularProgress,
  Drawer,
  fade,
  FormControlLabel,
  IconButton,
  makeStyles,
  Tooltip,
  Typography,
} from '@material-ui/core';
import { Close } from '@material-ui/icons';
import { selectors as leagueSelectors } from 'store/leagues/slice';
import { DartboardClickDetails, isDoubleScore, isTripleScore } from '../DartboardWrapper';
import { DartboardHeatmap } from '../DartboardHeatmap';
import { DartScore } from '../DartScore';
import {
  DartRound,
  DartThrow,
  GameEvent,
  GameEventReaction,
  IEditRounds,
  IGameData,
  IRounds,
  RoundInfo,
} from 'store/games/types';
import {
  buildGameData,
  comparePlayerStats,
  completeTurn,
  getIsSameRound,
  rescoreRounds,
  scoreTurn,
  sumDarts,
} from 'store/games/helpers';
import { CLOSE_BREAKPOINT, selectors as gamesSelectors } from 'store/games/slice';
import { playerUtils } from 'shared/utils';
import { formatDivision, formatNumber } from 'shared/utils/numbers';
import { hooks as gameHooks } from 'store/games/slice';
import { DartsToClose } from '../DartsToClose';
import { GameBoard } from '../GameBoard';
import { GameLayout } from '../GameLayout';
import { GameTicker } from '../GameTicker';
import { TickerGameEvents } from '../TickerGameEvents';
import { useDartThrows, usePlayerColors } from '../../hooks';
import { IRootState } from 'store/types';
import { DEFAULT_ELO, calculateGameElos } from 'store/games/elo';
import lawOfAverages from '../../../images/law-of-averages.gif';
import bagOfDicks from '../../../images/bag-of-dicks.gif';
import shanghai from '../../../images/shanghai.gif';

export interface ScoreboardProps {}

const NO_PLAYERS: string[] = [];
const NO_DART_ROUNDS: DartRound[] = [];
// FIXME: should we fallback charts and displays to original color options?
const DEFAULT_PLAYER_COLOR = '#808080';
const ACTIVE_TINT_OPACITY = 0.25;

const NOT_THROWN: DartboardClickDetails = { bed: '–', ring: '', score: 0 };

const standardDeviation = (arr: number[], average: number) => {
  if (arr.length === 0) {
    return 0;
  }
  const variance = arr.reduce((acc, score) => acc + (score - average) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
};

const getTurnReaction = (
  playerScores: number[],
  total: number,
  remaining: number,
  throws?: DartThrow[],
): GameEventReaction | undefined => {
  const throwSegments = throws?.map((t) => t?.bed ?? '');
  const throwValues = throws?.map((t) => t?.score ?? 0);
  if ((throws?.length ?? 0) > 0) {
    // FIXME: Reactions are words, so they work for now
    if (throwValues?.includes(20) && throwValues?.includes(5) && throwValues?.includes(1)) {
      return { image: bagOfDicks, label: '' };
    }
    const lowestValue = [...(throwValues ?? [])].sort((a, b) => a - b)[0];
    const hasDoubleTriple = !!throwSegments?.find(isDoubleScore) && !!throwSegments?.find(isTripleScore)
    if (hasDoubleTriple && lowestValue && throwValues?.includes(lowestValue * 2) && throwValues?.includes(lowestValue * 3)) {
      return { image: shanghai, label: '' };
    }
  }

  const average = formatDivision(total, playerScores.length, 1);
  const stdDev = standardDeviation(playerScores, average);
  const scoresRev = [...playerScores].reverse();
  if (stdDev > 40 && scoresRev[0] < scoresRev[1] && remaining > CLOSE_BREAKPOINT) {
    return { image: lawOfAverages, label: '' };
  }
  return undefined;
};

const createScoreEvent = (
  player: string,
  roundNum: number,
  newScore: number,
  remaining: number,
  reaction?: GameEventReaction,
  playerDisplayNames?: Record<string, string>,
): GameEvent => {
  const name = playerDisplayNames?.[player] ?? playerUtils.displayName(player);
  const eventInfo = { roundInfo: { player, round: roundNum, dart: null }, sticky: true, reaction };
  const flavor = reaction?.label ? ` — ${reaction.label}` : '';
  if (newScore === -1) {
    return { ...eventInfo, eventName: 'Bust', eventDescription: `${name} stays at ${remaining}${flavor}` };
  }
  if (remaining === 0) {
    return { ...eventInfo, eventName: 'Finished', eventDescription: `${name} closed with ${newScore}${flavor}` };
  }
  return { ...eventInfo, eventName: 'Score', eventDescription: `${name} ${newScore} --> ${remaining}${flavor}` };
};

const buildScoreboardEvents = (data: IGameData, playerDisplayNames?: Record<string, string>): GameEvent[] => {
  const events: GameEvent[] = [];
  const runningRemaining: Record<string, number> = {};
  const runningTotal: Record<string, number> = {};
  const runningScores: Record<string, number[]> = {};

  data.config.players.forEach((player) => {
    runningRemaining[player] = data.config.goal;
    runningTotal[player] = 0;
    runningScores[player] = [];
  });

  data.rounds.forEach((round, roundNum) => {
    data.config.players.forEach((player) => {
      const score = round[player];
      if (score === undefined) {
        return;
      }
      const turnDarts = data.dartRounds?.[roundNum]?.[player];
      const validScore = score === -1 ? 0 : score;
      runningTotal[player] += validScore;
      runningRemaining[player] -= validScore;
      runningScores[player].push(score);

      const reaction = getTurnReaction(runningScores[player], runningTotal[player], runningRemaining[player], turnDarts);
      events.push(createScoreEvent(player, roundNum, score, runningRemaining[player], reaction, playerDisplayNames));
    });
  });

  return events;
};

const useStyles = makeStyles((theme) => ({
  statsDrawer: {
    marginTop: 80,
    border: `1px solid grey`,
    height: 'calc(100% - 95px)',
    width: 500,
    maxWidth: '100%',
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
  },
  // Contributes no width of its own, so changing text can't resize the sidebar
  turnInfo: {
    width: 0,
    minWidth: '100%',
    boxSizing: 'border-box',
    padding: theme.spacing(1),
  },
  playerTable: {
    width: '100%',
    borderCollapse: 'separate',
    borderSpacing: theme.spacing(0, 1),
    '& td': {
      padding: theme.spacing(1),
      verticalAlign: 'middle',
    },
  },
  playerRow: {
    backgroundColor: '#222222',
    transition: 'background-color 200ms ease, box-shadow 200ms ease',
  },
  // Takes up any spare width, leaving the score and stats columns sized to their content
  historyCell: {
    width: '100%',
    borderLeft: '4px solid transparent',
  },
  scoreCell: {
    textAlign: 'right',
  },
  bigScore: {
    display: 'inline-block',
    fontFamily: 'monospace',
    fontSize: '2.75rem',
    fontWeight: 700,
    lineHeight: 1,
    textAlign: 'right',
  },
  playerHeader: {
    fontWeight: 700,
    fontSize: '1.1rem',
    marginBottom: theme.spacing(0.5),
  },
  roundScores: {
    maxWidth: 150,
  },
  roundScoresList: {
    display: 'flex',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: theme.spacing(0.5),
  },
  roundScoreChip: {
    padding: theme.spacing(0.25, 0.75),
    backgroundColor: '#171717',
    border: `1px solid ${theme.palette.grey[800]}`,
    borderRadius: theme.shape.borderRadius,
    fontFamily: 'monospace',
    fontSize: '0.85rem',
    cursor: 'pointer',
    transition: 'background-color 150ms ease, border-color 150ms ease',
    '&:hover': {
      borderColor: theme.palette.grey[500],
    },
  },
  statsCell: {
    borderLeft: `1px solid ${theme.palette.grey[800]}`,
    whiteSpace: 'nowrap',
  },
  stat: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  statLabel: {
    fontSize: '0.65rem',
    color: theme.palette.grey[400],
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    marginRight: theme.spacing(0.5),
  },
  statValue: {
    fontFamily: 'monospace',
    fontSize: '0.9rem',
    fontWeight: 700,
  },
}));

export const saveGame = async (leagueKey: string | undefined, gameId: string, gameData: IGameData) => {
  if (!leagueKey) {
    return;
  }
  await API.put('leagues', `/leagues/${leagueKey}/games/${gameId}`, {
    body: gameData,
  });
};

const displayElo = (
  email: string,
  preGameElo?: Partial<Record<string, number>>,
  postGameEloData?: {
    postGameElo: Partial<Record<string, number>>;
    eloChanges: Partial<Record<string, { opponentEmail: string; change: number }[]>>;
  },
) => {
  const playerPreElo = formatNumber(preGameElo?.[email] ?? DEFAULT_ELO, 1);
  const playerPostElo = formatNumber(postGameEloData?.postGameElo?.[email] ?? preGameElo?.[email] ?? DEFAULT_ELO, 1);
  const playerChanges = postGameEloData?.eloChanges?.[email] ?? [];
  return (
    <Tooltip
      title={
        <>
          <Typography variant="subtitle1">ELO changes:</Typography>
          {playerChanges.map((playerChange) => (
            <Typography key={playerChange.opponentEmail} variant="subtitle2">
              {playerChange.opponentEmail}:{' '}
              <span style={{ color: playerChange.change > 0 ? undefined : 'red' }}>
                {playerChange.change > 0 ? '+' : ''}
                {formatNumber(playerChange.change, 1)}
              </span>
            </Typography>
          ))}
        </>
      }
    >
      <span>
        ({playerPreElo} &mdash;&gt; {playerPostElo})
      </span>
    </Tooltip>
  );
};

export const Scoreboard: FC<ScoreboardProps> = () => {
  const classes = useStyles();
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;

  const { finalElo: preGameElo } = useSelector((state: IRootState) =>
    gamesSelectors.selectFilteredEloHistory(state, gameId),
  );

  const eloKFactor = useSelector(leagueSelectors.selectEloKFactor);
  const selectedLeague = useSelector(leagueSelectors.selectSelectedLeague);
  const playerDisplayNames = useSelector(leagueSelectors.selectPlayerDisplayMap);
  const getDisplayName = (player: string) => playerDisplayNames?.[player] ?? playerUtils.displayName(player);
  const { makeStale: makeGamesStale } = gameHooks.useMonitoredData();

  const [gameData, setGameData] = useState<IGameData | undefined>();
  const { darts, selectedDart, throwDart, toggleSelectedDart, clearSelectedDart, clearDarts } = useDartThrows();
  const [editScore, setEditScore] = useState<RoundInfo | null>(null);
  const [gameEvents, setGameEvents] = useState<GameEvent[]>([]);
  const [saving, setSaving] = useState(false);
  const [editModeScores, setEditModeScores] = useState<IEditRounds | undefined>();
  const [responsePop, setResponsePop] = useState<string | undefined>();
  const [doubleOut, setDoubleOut] = useState<boolean>(true);
  const [showStats, setShowStats] = useState(false);

  const players = gameData?.config.players ?? NO_PLAYERS;
  const playerColors = usePlayerColors(players);

  const postGameEloData = useMemo(() => {
    if (!gameData) {
      return undefined;
    }

    const postGameElo = { ...preGameElo };
    const eloChanges = calculateGameElos(gameData, postGameElo, eloKFactor);
    return { postGameElo, eloChanges };
  }, [eloKFactor, preGameElo, gameData]);

  useEffect(() => {
    if (gameId && selectedLeague) {
      (async () => {
        const { game } = await API.get('leagues', `/leagues/${selectedLeague.leagueKey}/games/${gameId}`, {});
        setGameData(game.data);
        setGameEvents(buildScoreboardEvents(game.data, playerDisplayNames));
      })();
    }
  }, [gameId, selectedLeague, playerDisplayNames]);

  if (!gameData) {
    return (
      <Box display="flex" justifyContent="center">
        <CircularProgress size={100} />
      </Box>
    );
  }

  const gameConfig = gameData.config;
  const rounds = gameData.rounds;
  const currentRound = rounds.length - 1;
  const playerStats = gameData.playerStats;
  const sortedPlayers = Object.values(playerStats).sort(comparePlayerStats);
  const finishedPlayers = sortedPlayers.filter((sp) => sp.remaining === 0);

  const remainingRoundPlayers = gameConfig.players.filter(
    (player) =>
      !playerStats[player].forfeit &&
      playerStats[player].remaining !== 0 &&
      playerStats[player].roundsPlayed !== rounds.length,
  );
  const currentPlayer = remainingRoundPlayers[0];
  const gameOver = !currentPlayer;
  const turnTotal = sumDarts(darts);
  const turnOver = !gameOver && turnTotal >= playerStats[currentPlayer].remaining;
  const hasUntrackedTurns = rounds.some((round, roundNum) =>
    Object.keys(round).some((player) => !gameData.dartRounds?.[roundNum]?.[player]),
  );
  const newGame = currentRound === 0 && sortedPlayers.every((other) => other.roundsPlayed === 0);

  const showReaction = async (image: string) => {
    setResponsePop(image);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    setResponsePop(undefined);
  };

  const getScoreReaction = (player: string, _throws?: DartThrow[]): GameEventReaction | undefined => {
    const playerScores = rounds.map((round) => round[player]).filter((score) => score !== undefined);
    return getTurnReaction(playerScores, playerStats[player].total, playerStats[player].remaining, _throws);
  };

  const addScoreEvent = (
    player: string,
    roundNum: number,
    newScore: number,
    remaining: number,
    reaction?: GameEventReaction,
  ) => {
    const event = createScoreEvent(player, roundNum, newScore, remaining, reaction, playerDisplayNames);
    if (reaction) {
      showReaction(reaction.image);
    }
    setGameEvents((prevEvents) => [...prevEvents, event]);
  };

  const persistGame = async (newGameData: IGameData) => {
    setGameData(newGameData);
    await saveGame(selectedLeague?.leagueKey, gameId, newGameData);
    makeGamesStale();
    setSaving(false);
  };

  const addScore = async (evt?: FormEvent) => {
    evt?.preventDefault();
    if (saving || !currentPlayer || !darts[0]) {
      return;
    }
    setSaving(true);
    const { remaining } = playerStats[currentPlayer];
    // An edit can reopen a player who had closed, leaving them behind the current round
    const roundNum = rounds.findIndex((round) => round[currentPlayer] === undefined);
    const turn = completeTurn(darts, remaining);
    const newScore = scoreTurn(turn, remaining, doubleOut);
    const newRounds = [...rounds];
    newRounds[roundNum][currentPlayer] = newScore;
    const newDartRounds = rounds.map((_, i) => ({ ...gameData.dartRounds?.[i] }));
    newDartRounds[roundNum][currentPlayer] = turn;
    const reaction = getScoreReaction(
      currentPlayer,
      turn,
    );
    const newGameData = buildGameData(gameData.config, newRounds, newDartRounds);
    addScoreEvent(currentPlayer, roundNum, newScore, newGameData.playerStats[currentPlayer].remaining, reaction);
    clearDarts();
    await persistGame(newGameData);
  };

  /** Returns false if the user backed out. */
  const saveEdit = async (editedRounds: IRounds, editedDartRounds?: DartRound[]) => {
    const rescored = rescoreRounds(gameData.config, editedRounds, editedDartRounds, doubleOut);
    if (
      rescored.removedTurns > 0 &&
      !window.confirm(
        `This edit closes a player's game early and removes ${rescored.removedTurns} later turn(s). Continue?`,
      )
    ) {
      return false;
    }
    setSaving(true);
    await persistGame(
      buildGameData(gameData.config, rescored.rounds, gameData.dartRounds ? rescored.dartRounds : undefined),
    );
    return true;
  };

  const saveEditedDart = async ({ player, round, dart: dartIndex }: RoundInfo, dart: DartboardClickDetails) => {
    if (saving || dartIndex === null) {
      return;
    }
    const newDartRounds = rounds.map((_, i) => ({ ...gameData.dartRounds?.[i] }));
    const turn: DartRound[string] = [...newDartRounds[round][player]];
    turn[dartIndex] = dart;
    newDartRounds[round][player] = turn;
    setEditScore(null);
    await saveEdit(rounds, newDartRounds);
  };

  const handleDartboardClick = ({ bed, ring, score }: DartboardClickDetails) => {
    if (editModeScores) {
      return;
    }
    const dart = { bed, ring, score };
    if (editScore) {
      saveEditedDart(editScore, dart);
    } else if (!turnOver || selectedDart !== null) {
      throwDart(dart);
    }
  };

  const onEditScoreChange = (roundNum: number, player: string) => (evt: ChangeEvent<HTMLInputElement>) => {
    if (!editModeScores) {
      return;
    }

    const newScores = [...editModeScores];
    newScores[roundNum][player] = evt.target.value;
    setEditModeScores(newScores);
  };

  const renderRoundScore = (roundNum: number, player: string) => {
    const roundScore = rounds[roundNum]?.[player];
    return roundScore === -1 ? 'x' : roundScore;
  };

  const renderScore = (roundNum: number, player: string) => {
    // Totals with darts behind them are corrected by editing the darts
    if (editModeScores && rounds[roundNum]?.[player] !== undefined && !gameData.dartRounds?.[roundNum]?.[player]) {
      const roundScore = editModeScores[roundNum]?.[player];
      return <input value={roundScore} onChange={onEditScoreChange(roundNum, player)} style={{ width: '4em' }} />;
    } else {
      return renderRoundScore(roundNum, player);
    }
  };

  const toggleForfeit = async (player: string) => {
    if (!newGame) {
      return;
    }

    setSaving(true);
    const forfeit = !gameData.config.forfeits?.includes(player);
    const newGameData = buildGameData(
      {
        ...gameData.config,
        forfeits: forfeit
          ? [...(gameData.config.forfeits ?? []), player]
          : gameData.config.forfeits?.filter((other) => other !== player) ?? [],
      },
      rounds,
      gameData.dartRounds,
    );
    setGameData(newGameData);
    await saveGame(selectedLeague?.leagueKey, gameId, newGameData);
    setSaving(false);
  };

  const toggleEditMode = async (cancel: boolean = false) => {
    if (editModeScores) {
      if (!cancel) {
        const saved = await saveEdit(
          editModeScores.map((round) =>
            Object.entries(round).reduce<Record<string, number>>((acc, [email, score]) => {
              if (score !== '') {
                acc[email] = parseInt(score);
              }
              return acc;
            }, {}),
          ),
          gameData.dartRounds,
        );
        if (!saved) {
          return;
        }
      }
      setEditModeScores(undefined);
      } else {
      setEditModeScores(
        rounds.map((round) =>
          Object.entries(round).reduce<Record<string, string>>((acc, [email, score]) => {
            acc[email] = score.toString();
            return acc;
          }, {}),
        ),
      );
    }
  };

  const openEditMode = () => {
    if (!editModeScores && !saving) {
      setEditScore(null);
      toggleEditMode();
    }
  };

  const isWinner = (player: string) => {
    return playerStats[player].remaining === 0 && playerStats[player].ranking === 1;
  };
  const isLeader = (player: string) => {
    const playersAverage = Object.keys(playerStats).map((p) => formatDivision(playerStats[p].total, playerStats[p].roundsPlayed, 1)).sort().reverse();
    return !isWinner(player) && playerStats[player].total > 0 && formatDivision(playerStats[player].total, playerStats[player].roundsPlayed, 1) === playersAverage?.[0];
  };
  const isLoser = (player: string) => {
    const nonQuitters = sortedPlayers.filter((other) => !other.forfeit);
    return (
      !playerStats[player].forfeit &&
      rounds.length > 1 &&
      !isLeader(player) &&
      playerStats[player].ranking === nonQuitters[nonQuitters.length - 1].ranking
    );
  };
  const isQuitter = (player: string) => {
    return playerStats[player].forfeit;
  };

  const playerEmoji = (player: string) => {
    if (isQuitter(player)) {
      return <Tooltip title="Forfeitted, like a quitter"><span>&#128037;</span></Tooltip>;
    } else if (isWinner(player)) {
      return <Tooltip title="Winner"><span>&#128081;</span></Tooltip>;
    } else if (isLeader(player)) {
      return <Tooltip title="Highest scoring average."><span>&#11088;</span></Tooltip>;
    } else if (isLoser(player)) {
      return <Tooltip title="Lowest scoring average"><span>&#128169;</span></Tooltip>;
    }
    return null;
  };

  const renderTickerScore = (player: string, roundNum: number) => {
    const turn = gameData.dartRounds?.[roundNum]?.[player];
    if (!turn) {
      return (
        <Box paddingX={2} paddingY={1} style={{ backgroundColor: '#171717', cursor: 'pointer' }} onClick={openEditMode}>
          <Typography>{renderRoundScore(roundNum, player)}</Typography>
        </Box>
      );
    }
    return turn.map((dart, idx) => {
      const roundInfo = { player, round: roundNum, dart: idx };
      const selected = getIsSameRound(editScore, roundInfo);
      return (
        <DartScore
          key={idx}
          position={idx === 0 ? 'left' : idx === turn.length - 1 ? 'right' : 'default'}
          dart={dart ?? NOT_THROWN}
          onClick={() => {
            if (editModeScores) {
              return;
            }
            clearSelectedDart();
            setEditScore(selected ? null : roundInfo);
          }}
          selected={selected}
        />
      );
    });
  };

  const handleRoundScoreClick = (player: string, roundNum: number) => {
    if (editModeScores || saving) {
      return;
    }
    if (!gameData.dartRounds?.[roundNum]?.[player]) {
      openEditMode();
      return;
    }
    clearSelectedDart();
    const isSameRound = editScore?.player === player && editScore?.round === roundNum;
    setEditScore(isSameRound ? null : { player, round: roundNum, dart: 0 });
  };

  // FIXME: move this to a pop out next to the current player
  const renderTurnInfo = () => {
    if (editScore) {
      return (
        <Typography>
          Throw a replacement for {getDisplayName(editScore.player)}'s dart {(editScore.dart ?? 0) + 1} in round{' '}
          {editScore.round + 1}
        </Typography>
      );
    }
    if (gameOver) {
      return null;
    }
    const { remaining } = playerStats[currentPlayer];
    return (
      <>
        <Typography variant="h6">This turn: {turnTotal > remaining ? 'Bust!' : turnTotal}</Typography>
        <Typography>
          Remaining: {remaining} <DartsToClose remaining={remaining} />
        </Typography>
      </>
    );
  };

  const renderPlayerRow = (player: string, closed?: boolean) => {
    const color = playerColors[player] ?? DEFAULT_PLAYER_COLOR;
    const isActive = !gameOver && player === currentPlayer;
    const stats = playerStats[player];
    const playerRoundIndices = rounds
      .map((round, idx) => (round[player] !== undefined ? idx : -1))
      .filter((idx) => idx !== -1)
      .reverse();

    return (
      <tr
        key={player}
        className={classes.playerRow}
        style={{
          backgroundColor: isActive ? fade(color, ACTIVE_TINT_OPACITY) : undefined,
          boxShadow: isActive ? `0 0 0 1px ${fade(color, 0.6)}, 0 4px 12px rgba(0, 0, 0, 0.5)` : undefined,
        }}
      >
        <td className={classes.historyCell} style={{ borderLeftColor: color }}>
          <div
            className={classes.playerHeader}
            style={{
              cursor: newGame ? 'pointer' : undefined,
              textDecoration: gameConfig.forfeits?.includes(player) ? 'line-through' : undefined,
              color,
            }}
            onClick={() => toggleForfeit(player)}
          >
            {isActive ? '> ' : ''}
            {getDisplayName(player)}
            {gameConfig.forfeits?.includes(player) ? (<b> FORFEIT</b>) : closed && (<b> CLOSED</b>)}
          </div>
          <div className={classes.roundScores}>
            <div className={classes.roundScoresList}>
              {playerRoundIndices.map((roundNum) => {
                const isSelectedRound = editScore?.player === player && editScore?.round === roundNum;
                return (
                  <span
                    key={roundNum}
                    className={classes.roundScoreChip}
                    onClick={() => handleRoundScoreClick(player, roundNum)}
                    style={
                      isSelectedRound
                        ? { borderColor: color, backgroundColor: fade(color, 0.25) }
                        : undefined
                    }
                  >
                    {renderScore(roundNum, player)}
                  </span>
                );
              })}
            </div>
          </div>
        </td>
        <td className={classes.scoreCell}>
          <Badge badgeContent={playerEmoji(player)}>
            {/* Sized for the starting score, so the column stays put as scores lose digits */}
            <span className={classes.bigScore} style={{ minWidth: `${`${gameConfig.goal}`.length}ch` }}>
              {stats.remaining}
            </span>
          </Badge>
        </td>
        <td className={classes.statsCell}>
          <div className={classes.stat}>
            <span className={classes.statLabel}>AVG</span>
            <span className={classes.statValue}>
              {stats.roundsPlayed ? formatDivision(stats.total, stats.roundsPlayed, 1) : '–'}
            </span>
          </div>
          <div className={classes.stat}>
            <span className={classes.statLabel}>ELO</span>
            <span className={classes.statValue}>{formatNumber(preGameElo?.[player] ?? DEFAULT_ELO, 1)}</span>
          </div>
          <div className={classes.stat}>
            <span className={classes.statLabel}>Rounds: </span>
            <span className={classes.statValue}>{stats.roundsPlayed ?? '-'}</span>
          </div>
        </td>
      </tr>
    );
  }

  const renderSidebar = () => (
    <>
      <div className={classes.turnInfo}>
        <FormControlLabel
          control={
            <Checkbox
              checked={doubleOut}
              onChange={() => setDoubleOut(!doubleOut)}
              color="primary"
            />
          }
          label="Double Out"
        />
        {renderTurnInfo()}
        {newGame && (
          <Typography variant="body2">
            Click player name to toggle their forfeit status prior to game beginning.
          </Typography>
        )}
      </div>
      <table className={classes.playerTable}>
        <tbody>
          {finishedPlayers.length > 0 && (<tr>
            <td>
              <div
                className={classes.playerHeader}
              >
                Playing:
              </div>
            </td>
          </tr>)}
          {gameConfig.players.filter((p) => !finishedPlayers.find((sp) => sp.email === p)).map((player) => renderPlayerRow(player))}
          {finishedPlayers.length > 0 && (<tr>
            <td>
              <div
                className={classes.playerHeader}
              >
                Finished:
              </div>
            </td>
          </tr>)}
          {finishedPlayers.map((sp) => renderPlayerRow(sp.email, true))}
        </tbody>
      </table>
      <Box padding={1}>
        {(editModeScores || hasUntrackedTurns) && (
          <input
            type="button"
            onClick={() => (editModeScores ? toggleEditMode() : openEditMode())}
            value={editModeScores ? 'Save changes' : 'Oops'}
          />
        )}
        {editModeScores && <input type="button" onClick={() => toggleEditMode(true)} value="Cancel" />}
      </Box>
    </>
  );

  const renderStatsDrawer = () => (
    <Drawer anchor="left" open={showStats} variant="persistent" classes={{ paper: classes.statsDrawer }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" paddingX={3} paddingTop={3}>
        <Typography component="h3" variant="h5">
          Throw Heatmap
        </Typography>
        <Tooltip title="Close drawer">
          <IconButton onClick={() => setShowStats(false)} size="small">
            <Close />
          </IconButton>
        </Tooltip>
      </Box>
      {showStats && (
        <Box padding={3} style={{ overflowY: 'auto' }}>
          <DartboardHeatmap
            dartRounds={gameData.dartRounds ?? NO_DART_ROUNDS}
            players={gameConfig.players}
            playerColors={playerColors}
            playerDisplayNames={playerDisplayNames}
          />
          {hasUntrackedTurns && (
            <Typography variant="body2" align="center">
              Turns saved without individual darts are not included.
            </Typography>
          )}
        </Box>
      )}
    </Drawer>
  );

  return (
    <>
      <GameLayout
        eventBanner={
          <TickerGameEvents events={gameEvents} playerColors={playerColors} playerDisplayNames={playerDisplayNames} />
        }
        sidebar={renderSidebar()}
        ticker={
          <GameTicker
            title={`${gameConfig.goal}`}
            rounds={rounds}
            renderPlayerRound={renderTickerScore}
            playerColors={playerColors}
            playerDisplayNames={playerDisplayNames}
            currentPlayer={currentPlayer}
            darts={darts}
            selectedDart={selectedDart}
            onSelectDart={(index) => {
              setEditScore(null);
              toggleSelectedDart(index);
            }}
            onSubmit={addScore}
            disabled={saving || !!editScore || !!editModeScores}
            submitDisabled={!darts[0]}
            onStatsClick={() => setShowStats(true)}
            highlightedRound={editScore ? { player: editScore.player, round: editScore.round } : null}
          />
        }
      >
        {(boardSize) => (
          <>
            {!gameOver || editScore ? (
              <GameBoard size={boardSize} onThrow={handleDartboardClick} editing={!!editScore} />
            ) : (
              <Box maxHeight="100%" padding={2} style={{ overflowY: 'auto' }}>
                <h2>Rankings</h2>
                {sortedPlayers.map((sortedPlayer) => (
                  <h3 key={sortedPlayer.email}>
                    {sortedPlayer.ranking}. {getDisplayName(sortedPlayer.email)}{' '}
                    {playerEmoji(sortedPlayer.email)} {displayElo(sortedPlayer.email, preGameElo, postGameEloData)}
                  </h3>
                ))}
              </Box>
            )}
            {responsePop && (
              <img
                src={responsePop}
                alt="Score reaction"
                style={{ position: 'absolute', width: '50%', maxHeight: '100%', objectFit: 'contain', pointerEvents: 'none' }}
              />
            )}
          </>
        )}
      </GameLayout>
      {renderStatsDrawer()}
    </>
  );
};
