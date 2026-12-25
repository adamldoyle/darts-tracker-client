import { FC, FormEvent, useEffect, useState } from 'react';
import { Box, Drawer, Typography, IconButton, Tooltip, fade, makeStyles, useTheme, Badge } from '@material-ui/core';
import { DartRound, DartThrow, GameEvent, ICricketGameData, IPlayerCricketStats, RoundInfo } from 'store/games/types';
import { RadioButtonChecked, RadioButtonUnchecked, Close } from '@material-ui/icons';
import {
  DartboardClickDetails,
  DartboardWrapper,
  getScoringNumberFromBed,
  isDoubleScore, isMissScore,
  isTripleScore, MISSED_DART, GameLayout, GameTicker, TickerGameEvents,
} from '../../../scoreboard/components';
import { useHistory } from 'react-router-dom';
import { playerUtils } from 'shared/utils';
import { DartScore } from '../../../scoreboard/components/DartScore';
import { getIsSameRound } from '../../../store/games/helpers';
import { useDartThrows, usePlayerColors } from '../../../scoreboard/hooks';

const useStyles = makeStyles((theme) => ({
  formField: {
    maxWidth: 400,
  },
  cricketTable: {
    width: '100%',
    height: '100%',
    borderCollapse: 'collapse',
    '& tr td:nth-child(even)': {
      backgroundColor: '#2b2b2b',
    },
    '& tr td': {
      padding: '8px',
      transition: 'background-color 200ms ease, box-shadow 200ms ease',
    },
    // The default icon colors are meant for light backgrounds
    '& .MuiSvgIcon-colorDisabled': {
      color: theme.palette.grey[700],
    },
    '& .MuiSvgIcon-colorPrimary': {
      color: theme.palette.primary.light,
    },
  },
  activePlayerColumn: {
    position: 'relative',
    zIndex: 1,
    '$cricketTable tr &': {
      paddingLeft: theme.spacing(3),
      paddingRight: theme.spacing(3),
    },
    // Lighter than the other columns' icons to stand out from the player color tint
    '$cricketTable & .MuiSvgIcon-colorDisabled': {
      color: 'rgba(255, 255, 255, 0.5)',
    },
    '$cricketTable & .MuiSvgIcon-colorPrimary': {
      color: '#c5cae9',
    },
    '$cricketTable & .MuiSvgIcon-colorSecondary': {
      color: '#ff80ab',
    },
  },
  // Fits more players in the sidebar before it has to scroll sideways
  compactTable: {
    '&$cricketTable tr td': {
      paddingLeft: theme.spacing(0.5),
      paddingRight: theme.spacing(0.5),
    },
    '&$cricketTable tr $activePlayerColumn': {
      paddingLeft: theme.spacing(2),
      paddingRight: theme.spacing(2),
    },
  },
  drawer: {
    marginTop: 80,
    border: `1px solid grey`,
    height: 'calc(100% - 95px)',
    width: 500,
  },
  largeDrawer: {
    marginTop: 80,
    border: `1px solid grey`,
    height: 'calc(100% - 95px)',
    width: 750,
  },
  drawerLeft: {
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
  },
  drawerRight: {
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
  },
  title: {
    marginTop: theme.spacing(3),
    marginLeft: theme.spacing(3),
    marginRight: theme.spacing(3),
  },
  editingModeDartBoard: {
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

const BOARD_PADDING = 16;
const COMPACT_TABLE_PLAYERS = 5;
const DEFAULT_PLAYER_COLOR = '#808080';
// Low enough that white text stays readable on the dark background, even if the player's color is white
const ACTIVE_TINT_OPACITY = 0.3;

const calculateNumberOfHits = (scoringNumber: number, player: string, rounds: DartRound[]) => {
  const playerScores = rounds.map((round) => {
    return round[player];
  }).flat();
  const matchingScores = playerScores?.filter((dart) => dart?.bed && getScoringNumberFromBed(dart.bed) === scoringNumber) ?? [];
  let numberOfHits = 0;
  matchingScores.forEach((dart) => {
    if (!dart) return;
    if (isDoubleScore(dart?.bed)) {
      numberOfHits = numberOfHits + 2;
    } else if (isTripleScore(dart?.bed)) {
      numberOfHits = numberOfHits + 3;
    } else if (isMissScore(dart?.bed)) {
      //no change
    } else {
      numberOfHits++;
    }
  });
  return numberOfHits;
};

const iterateScoresForPlayerRoundScore = (playerStats: Record<string, IPlayerCricketStats>, roundScore: [DartThrow, DartThrow, DartThrow], player: string, scoringNumbers: number[] = [], addEvent: (event: GameEvent) => void) => {
  const currentRound = playerStats[player]?.roundsPlayed ?? 1;
  const hitsByNumber: Record<number, { count: number; darts: number[] }> = {};

  roundScore.forEach((dartThrown, index) => {
    const hitNumber = getScoringNumberFromBed(dartThrown?.bed);
    if (isNaN(hitNumber)) return;
    const currentPlayerScoringStatus = playerStats[player]?.scoringNumberStatus ?? {};
    const hitCountWithDart = isDoubleScore(dartThrown?.bed) ? 2 : isTripleScore(dartThrown?.bed) ? 3 : isMissScore(dartThrown?.bed) ? 0 : 1;
    if (Object.keys(currentPlayerScoringStatus).includes(`${hitNumber}`) && scoringNumbers.includes(hitNumber) && hitCountWithDart > 0) {
      const hitTotal = (currentPlayerScoringStatus[hitNumber] ?? 0) + hitCountWithDart;
      const playersKeysToIterate = Object.keys(playerStats).filter((pk) => (playerStats[pk].scoringNumberStatus?.[hitNumber] ?? 0) < 3 && pk !== player);
      if (hitTotal > 3) {
        let _scoreEventDescription = `${playerUtils.displayName(player)} scores on`;
        playersKeysToIterate.forEach((pk) => {
          if ((currentPlayerScoringStatus[hitNumber] ?? 0) < 3) {
            const partialMultipleScore = (((hitCountWithDart + (currentPlayerScoringStatus[hitNumber] ?? 0)) - 3) * hitNumber);
            playerStats[pk].scoringTotal += partialMultipleScore;
            _scoreEventDescription += ` ${playerUtils.displayName(pk)} (+${partialMultipleScore})`;
          } else {
            const fullScore = hitCountWithDart * hitNumber;
            playerStats[pk].scoringTotal += fullScore;
            _scoreEventDescription += ` ${playerUtils.displayName(pk)} (+${fullScore})`;
          }
        });
        if (playersKeysToIterate.length > 0) {
          addEvent({
            roundInfo: { player, round: currentRound, dart: index },
            eventName: 'Score',
            eventDescription: _scoreEventDescription,
            sticky: true,
          });
        }
      }
    }
    // iterate on number of hits
    if (currentPlayerScoringStatus[hitNumber] !== undefined) {
      currentPlayerScoringStatus[hitNumber] += hitCountWithDart;
    } else {
      currentPlayerScoringStatus[hitNumber] = hitCountWithDart;
    }
    if (scoringNumbers.includes(hitNumber) && hitCountWithDart > 0) {
      if (!hitsByNumber[hitNumber]) {
        hitsByNumber[hitNumber] = { count: 0, darts: [] };
      }
      hitsByNumber[hitNumber].count += hitCountWithDart;
      hitsByNumber[hitNumber].darts.push(index);
    }
  });

  Object.entries(hitsByNumber).forEach(([hitNumber, { count, darts }]) => {
    addEvent({
      roundInfo: { player, round: currentRound, dart: darts[0], darts },
      eventName: 'Hit',
      eventDescription: `${playerUtils.displayName(player)} hit scoring number [${hitNumber}] ${count} time(s)`,
      sticky: true,
    });
  });
};

const buildCricketGameData = (config: {
  datePlayed: number;
  players: string[];
  scoringNumbers?: number[];
}, rounds: DartRound[]): ICricketGameData => {
  const gameEvents: GameEvent[] = [];
  const playerStats = rounds.reduce<Record<string, IPlayerCricketStats>>(
    (acc, round) => {
      Object.entries(round).forEach(([player, roundScore]) => {
        const playerStats = acc[player];
        iterateScoresForPlayerRoundScore(acc, roundScore, player, config.scoringNumbers, (event) => gameEvents.push(event));
        playerStats.roundsPlayed++;
      });
      return acc;
    },
    config.players.reduce<Record<string, IPlayerCricketStats>>((acc, player) => {
      acc[player] = {
        roundsPlayed: 0,
        scoringNumberStatus: {},
        scoringTotal: 0,
      };
      return acc;
    }, {}),
  );
  const _gameData: ICricketGameData = { config, rounds, playerStats, events: gameEvents };
  if (
    !Object.values(_gameData.playerStats).find(
      (stats) => stats.roundsPlayed < (rounds.length ?? 0),
    )
  ) {
    _gameData.rounds.push({});
  }
  return _gameData;
};

const getTotalHits = (scoringNumberStatus: Record<number, number>, scoringNums: number[]) => {
  const sumScores = (scores: number[]) => scores.reduce<number>((acc, score) => acc + score, 0);
  return sumScores(Object.entries(scoringNumberStatus).filter(([scoreNum, _]) => scoringNums.includes(parseInt(scoreNum))).map(([_, score]) => score <= 3 ? score : 3));
};

export interface CricketGamePageProps {
}

const CountUpScore = ({ score }: { score: number }) => {
  const [localScore, setLocalScore] = useState(0);

  useEffect(() => {
    const count = score - localScore;
    if (count === 0) return;
    if (localScore > score) {
      setLocalScore(score);
      return;
    }
    const iterations = Math.round(800 / 20);
    let ticks = 0;
    const iterate = setInterval(() => {
      ticks++;
      setLocalScore(score + Math.floor(count * Math.log10(ticks / iterations)));
      if (ticks === iterations) {
        clearInterval(iterate);
      }
    }, 20);
  }, [score]);

  return <b style={localScore < score ? { color: '#ff8a80' } : {}}>{localScore}</b>;
};

export const CricketGamePage: FC<CricketGamePageProps> = () => {
  const classes = useStyles();
  const theme = useTheme();
  const history = useHistory();

  const pageState: Partial<ICricketGameData> = (history?.location?.state ?? {}) as ICricketGameData;

  const [gameData, setGameData] = useState<ICricketGameData>({
    config: {
      datePlayed: pageState.config?.datePlayed ?? new Date().getTime(),
      scoringNumbers: pageState.config?.scoringNumbers ?? [20, 19, 18, 17, 16, 15, 25],
      players: pageState.config?.players ?? ['Player 1', 'Player 2'],
    },
    rounds: [{}],
    playerStats: {},
    events: [{
      eventName: 'New Game',
      eventDescription: 'Cricket game created.',
      roundInfo: { round: 0, player: '_game_', dart: null },
      sticky: true,
    }],
  });

  const { darts, selectedDart, throwDart, toggleSelectedDart, clearSelectedDart, clearDarts } = useDartThrows();
  const [editScore, setEditScore] = useState<RoundInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [showFunStats, setShowFunStats] = useState(false);

  const playerColorMap = usePlayerColors(gameData.config.players);

  const playerStats = gameData?.playerStats ?? {};
  const rounds = gameData?.rounds ?? [{}];
  const currentRound = rounds.length - 1;

  const remainingRoundPlayers = gameData?.config.players.filter(
    (player) => (playerStats[player]?.roundsPlayed ?? 0) !== rounds.length);
  const currentPlayer = remainingRoundPlayers[0];

  const renderPlayerScore = (player: string, scoringNumber: number) => {
    const numberOfHits = calculateNumberOfHits(scoringNumber, player, rounds);
    const notClearedPlayers = gameData?.config.players.filter(
      (player) => (playerStats[player]?.scoringNumberStatus[scoringNumber] ?? 0) < 3);
    const color = notClearedPlayers.length > 0 ? numberOfHits >= 3 ? 'secondary' : 'primary' : 'disabled';
    return (
      <>
        {numberOfHits >= 1 ? <RadioButtonChecked color={color} /> : <RadioButtonUnchecked color={'disabled'} />}
        {numberOfHits >= 2 ? <RadioButtonChecked color={color} /> : <RadioButtonUnchecked color={'disabled'} />}
        {numberOfHits >= 3 ? <RadioButtonChecked color={color} /> : <RadioButtonUnchecked color={'disabled'} />}
      </>
    );
  };

  const saveScore = async (_newScore: DartThrow[]) => {
    if (saving) {
      return;
    }
    setSaving(true);
    if (!gameData?.config) return;
    const newRounds = [...rounds];
    newRounds[currentRound][currentPlayer] = [_newScore?.[0] ?? MISSED_DART, _newScore?.[1] ?? MISSED_DART, _newScore?.[2] ?? MISSED_DART];
    const newGameData = buildCricketGameData(gameData?.config, newRounds);
    setGameData(newGameData);
    clearDarts();
    setSaving(false);
  };

  const saveEditScore = async (_newScore: DartThrow) => {
    if (saving) {
      return;
    }
    setSaving(true);
    if (!gameData?.config || !editScore || editScore.dart === null) return;
    const newRounds = [...rounds];
    const newTurn: DartRound[string] = [...newRounds[editScore.round][editScore.player]];
    newTurn[editScore.dart] = _newScore;
    newRounds[editScore.round] = { ...newRounds[editScore.round], [editScore.player]: newTurn };
    setGameData(buildCricketGameData(gameData.config, newRounds));
    setEditScore(null);
    setSaving(false);
  };

  const addScore = (evt?: FormEvent) => {
    evt?.preventDefault();
    saveScore(darts);
  };

  const handleDartboardClick = (details: DartboardClickDetails) => {
    if (!!editScore) {
      saveEditScore(details);
      clearSelectedDart();
    } else {
      throwDart(details);
    }
  };

  const playerHasMostHits = (player: string) => {
    const userStats = playerStats[player];
    // Calculate total hits
    const totalHits: number = getTotalHits(userStats.scoringNumberStatus, gameData?.config?.scoringNumbers ?? []);
    const allPlayerHitCount = Object.entries(playerStats).filter(([_player, _]) => _player !== player).map(([_, ps]) => getTotalHits(ps.scoringNumberStatus, gameData?.config?.scoringNumbers ?? []));
    return allPlayerHitCount.every((s) => s < totalHits);
  };

  const playerHasWinningScore = (player: string) => {
    const userStats = playerStats[player];
    const otherPlayerStats = Object.entries(playerStats).filter(([_player, _]) => _player !== player).map(([_, ps]) => ps.scoringTotal);
    // Player has least points scored on them
    return otherPlayerStats.every((s) => s > userStats.scoringTotal);
  };

  const playerHasLeastHits = (player: string) => {
    const userStats = playerStats[player];
    // Calculate total hits
    const totalHits: number = getTotalHits(userStats.scoringNumberStatus, gameData?.config?.scoringNumbers ?? []);
    const allPlayerHitCount = Object.entries(playerStats).filter(([_player, _]) => _player !== player).map(([_, ps]) => getTotalHits(ps.scoringNumberStatus, gameData?.config?.scoringNumbers ?? []));
    return allPlayerHitCount.every((s) => s > totalHits);
  };

  const playerHasLosingScore = (player: string) => {
    const userStats = playerStats[player];
    const otherPlayerStats = Object.entries(playerStats).filter(([_player, _]) => _player !== player).map(([_, ps]) => ps.scoringTotal);
    // Player has more points scored on them
    return otherPlayerStats.every((s) => s < userStats.scoringTotal);
  };

  const isWinner = (player: string) => {
    const userStats = playerStats[player];
    if (!userStats) return false;
    const unfinishedEntries = Object.entries(userStats.scoringNumberStatus).filter(([scoreNum, _]) => (gameData?.config?.scoringNumbers ?? []).includes(parseInt(scoreNum))).filter(([_, hits]) => hits < 3);
    const otherPlayerStats = Object.entries(playerStats).filter(([_player, _]) => _player !== player).map(([_, ps]) => ps.scoringTotal);
    const allScoringNumbersScored = !(gameData?.config?.scoringNumbers ?? []).some((scn) => !Object.keys(userStats.scoringNumberStatus).includes(`${scn}`));
    return allScoringNumbersScored && unfinishedEntries?.length === 0 && otherPlayerStats.every((s) => s > userStats.scoringTotal);
  };
  const isLeader = (player: string) => {
    const userStats = playerStats[player];
    if (!userStats) return false;
    return !isWinner(player) && (playerHasWinningScore(player) || playerHasMostHits(player));
  };
  const isLoser = (player: string) => {
    return (
      rounds.length > 1 &&
      !isLeader(player) &&
      (playerHasLosingScore(player) || playerHasLeastHits(player))
    );
  };

  const playerEmoji = (player: string) => {
    if (!playerStats[player]) {
      return null;
    }
    if (isWinner(player)) {
      return <>&#128081;</>;
    }
    return <>
      {playerHasLosingScore(player) && playerHasLeastHits(player) ?
        <Tooltip title="Worst score and least hits"><span>&#128169;</span></Tooltip> : <>
          {playerHasLosingScore(player) && (<Tooltip title="Worst score"><span>&#127987;</span></Tooltip>)}
          {playerHasLeastHits(player) && (
            <Tooltip title="Least hits"><span>&#128584;</span></Tooltip>)}
        </>}
      {playerHasWinningScore(player) && playerHasMostHits(player) ?
        <Tooltip title="Leading score and most hits"><span>&#129431;</span></Tooltip> : <>
          {playerHasWinningScore(player) && (
            <Tooltip title="Score leader"><span>&#127894;</span></Tooltip>)}
          {playerHasMostHits(player) && (<Tooltip title="Most hits"><span>&#127993;</span></Tooltip>)}
        </>}
    </>;
  };

  const gameOver = Object.keys(gameData.playerStats).some((player) => isWinner(player));

  const getColumnProps = (player: string, isHeader = false) => {
    if (gameOver || player !== currentPlayer) {
      return {};
    }
    const color = playerColorMap[player] ?? DEFAULT_PLAYER_COLOR;
    return {
      className: classes.activePlayerColumn,
      style: {
        backgroundColor: isHeader ? color : fade(color, ACTIVE_TINT_OPACITY),
        color: isHeader ? theme.palette.getContrastText(color) : undefined,
        boxShadow: `inset 3px 0 0 ${color}, inset -3px 0 0 ${color}, -10px 0 14px -6px ${color}, 10px 0 14px -6px ${color}`,
      },
    };
  };

  // FIXME: add 'opt out' behavior to skip players when they have soft-won

  return (
    <>
      <GameLayout
        eventBanner={<TickerGameEvents events={gameData.events} playerColors={playerColorMap} />}
        sidebar={
          <table
            className={`${classes.cricketTable} ${
              gameData.config.players.length >= COMPACT_TABLE_PLAYERS ? classes.compactTable : ''
            }`}
          >
            <thead>
            <tr>
              <td></td>
              {gameData?.config.players.map((player) => {
                const headerProps = getColumnProps(player, true);
                return (
                  <td
                    key={player}
                    {...headerProps}
                    style={{
                      ...headerProps.style,
                      borderTopStyle: 'solid',
                      borderTopWidth: '4px',
                      borderTopColor: playerColorMap[player] ?? DEFAULT_PLAYER_COLOR,
                      fontSize: '1.25em',
                    }}
                  >
                    {currentPlayer === player ? '> ' : ''}{playerUtils.displayName(player)}
                  </td>
                );
              })}
            </tr>
            </thead>

            <tbody>
            <tr>
              <td></td>
              {gameData?.config.players.map((player) => (
                <td
                  key={player}
                  {...getColumnProps(player)}
                >
                  <Badge badgeContent={playerEmoji(player)}>
                    <b style={{ fontFamily: 'monospace', fontSize: '2.5em' }}><CountUpScore
                      score={gameData?.playerStats?.[player]?.scoringTotal ?? 0} /></b>
                  </Badge>
                </td>
              ))}
            </tr>
            {gameData?.config.scoringNumbers?.sort().reverse().map((scoringNumber) => (
              <tr key={scoringNumber}>
                <td style={{ fontWeight: 'bold' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      fontSize: '2em',
                    }}
                  >
                    {scoringNumber === 25 ? 'Bull' : scoringNumber}
                  </div>
                </td>
                {gameData?.config.players.map((player) => {
                  const columnProps = getColumnProps(player);
                  return (
                    <td
                      key={`${player}_${scoringNumber}`}
                      {...columnProps}
                      style={{ ...columnProps.style, fontWeight: 'bold' }}
                    >
                      {renderPlayerScore(player, scoringNumber ?? 0)}
                    </td>
                  );
                })}
              </tr>
            ))}
            </tbody>
          </table>
        }
        ticker={
          <GameTicker
            title="Cut-Throat Cricket"
            rounds={rounds}
            renderPlayerRound={(player, index) =>
              rounds[index][player].map((dart, idx, scores) => {
                const roundInfo = { player, round: index, dart: idx };
                const selected = getIsSameRound(editScore, roundInfo);
                return (
                  <DartScore
                    key={`${player}_round_${index}_score_${idx}`}
                    position={idx === 0 ? 'left' : idx === scores.length - 1 ? 'right' : 'default'}
                    dart={dart}
                    onClick={() => {
                      clearSelectedDart();
                      setEditScore(selected ? null : roundInfo);
                    }}
                    selected={selected}
                    roundInfo={roundInfo}
                    gameEvents={gameData.events}
                  />
                );
              })
            }
            playerColors={playerColorMap}
            currentPlayer={currentPlayer}
            darts={darts}
            selectedDart={selectedDart}
            onSelectDart={(index) => {
              setEditScore(null);
              toggleSelectedDart(index);
            }}
            onSubmit={addScore}
            disabled={!!editScore}
            sticky={false}
            onStatsClick={() => setShowFunStats(true)}
          />
        }
      >
        {(boardSize) =>
          !gameOver || editScore ? (
            <>
              <Box
                padding={`${BOARD_PADDING}px`}
                className={editScore ? classes.editingModeDartBoard : ''}
                style={{ borderRadius: '50%' }}
              >
                <DartboardWrapper size={Math.max(boardSize - 2 * BOARD_PADDING, 0)} onClick={handleDartboardClick} />
              </Box>
              <Box onClick={() => handleDartboardClick(MISSED_DART)} className={classes.missButton}>
                <Typography variant="h6">MISS</Typography>
              </Box>
            </>
          ) : (
            <Box>
              <h2>Game over!</h2>
              <p>Winner: {(Object.keys(gameData.playerStats).find((player) => isWinner(player)))}</p>
            </Box>
          )
        }
      </GameLayout>
      <Drawer anchor="left"
              open={showFunStats}
              variant="persistent"
              onClose={() => setShowFunStats(false)}
              classes={{
                paper: `${classes.drawer} ${classes.drawerLeft}`,
              }}
      >
        <Box display="flex" justifyContent="space-between" alignItems="center" className={classes.title}>
          <Box>
            <Typography component="h3" variant="h5">
              Player Stats
            </Typography>
          </Box>
          <Box>
            <Tooltip title="Close drawer">
              <IconButton onClick={() => setShowFunStats(false)} size="small">
                <Close />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
        <Box height="100%" padding={4} style={{ overflowY: 'scroll' }}>
          {!Object.entries(gameData.playerStats).length && (<Typography variant="subtitle1">No stats</Typography>)}
          {Object.entries(gameData.playerStats).map(([player, stats]) => {
            return (
              <div>
                <div><b>{playerUtils.displayName(player)}</b></div>
                <div>
                  <p>Score: {stats.scoringTotal}</p>
                  <p>Rounds: {stats.roundsPlayed}</p>
                  <p>Hits: {Object.entries(stats.scoringNumberStatus).map(([scNum, sc]) => !sc ? '' : `${scNum}: ${sc}, `)}</p>
                </div>
              </div>
            );
          })}
        </Box>
      </Drawer>
    </>
  );
};
