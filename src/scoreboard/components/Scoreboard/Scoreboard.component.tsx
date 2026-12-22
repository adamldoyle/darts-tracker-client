import { useState, useEffect, FC, FormEvent, ChangeEvent, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { API } from 'aws-amplify';
import { useSelector } from 'react-redux';
import { Box, Button, CircularProgress, Tooltip, Typography } from '@material-ui/core';
import { selectors as leagueSelectors } from 'store/leagues/slice';
import { DartboardWrapper, DartboardClickDetails, MISSED_DART } from '../DartboardWrapper';
import { DartScore } from '../DartScore';
import { DartRound, GameEvent, IEditRounds, IGameData, IRounds, RoundInfo } from 'store/games/types';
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
import { GameTicker } from '../GameTicker';
import { useDartThrows, usePlayerColors } from '../../hooks';
import { IRootState } from 'store/types';
import { DEFAULT_ELO, calculateGameElos } from 'store/games/elo';
import lawOfAverages from '../../../images/law-of-averages.gif';
import bagOfDicks from '../../../images/bag-of-dicks.gif';
import shanghai from '../../../images/shanghai.gif';

export interface ScoreboardProps {}

const NO_PLAYERS: string[] = [];

const NOT_THROWN: DartboardClickDetails = { bed: '–', ring: '', score: 0 };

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
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;

  const { finalElo: preGameElo } = useSelector((state: IRootState) =>
    gamesSelectors.selectFilteredEloHistory(state, gameId),
  );

  const eloKFactor = useSelector(leagueSelectors.selectEloKFactor);
  const selectedLeague = useSelector(leagueSelectors.selectSelectedLeague);
  const { makeStale: makeGamesStale } = gameHooks.useMonitoredData();

  const [gameData, setGameData] = useState<IGameData | undefined>();
  const { darts, selectedDart, throwDart, toggleSelectedDart, clearSelectedDart, clearDarts } = useDartThrows();
  const [editScore, setEditScore] = useState<RoundInfo | null>(null);
  // FIXME: Only covers scores entered since the page loaded, can we store or recalculate for advanced stats?
  const [gameEvents, setGameEvents] = useState<GameEvent[]>([]);
  const [saving, setSaving] = useState(false);
  const [editModeScores, setEditModeScores] = useState<IEditRounds | undefined>();
  const [responsePop, setResponsePop] = useState<string | undefined>();

  const playerColors = usePlayerColors(gameData?.config.players ?? NO_PLAYERS);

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
      })();
    }
  }, [gameId, selectedLeague]);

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

  const scoreReaction = (player: string, _throws?: number[]) => {
    const standardDeviation = (arr: number[], average: number) => {
      const variance = arr.reduce((acc, score) => acc + (score - average) ** 2) / arr.length;
      return Math.sqrt(variance);
    };
    const playerScores = rounds.map((round) => {
      return round[currentPlayer];
    });
    const average = formatDivision(playerStats[player].total, playerStats[player].roundsPlayed, 1);
    const stdDev = standardDeviation(playerScores, average);

    const scoresRev = [...playerScores].reverse();
    const scoreLeft = playerStats[player].remaining;
    // Determine a reaction
    if (stdDev > 40 && scoresRev[0] < scoresRev[1] && scoreLeft > CLOSE_BREAKPOINT) {
      showReaction(lawOfAverages);
    }
    if ((_throws?.length ?? 0) > 0) {
      if (_throws?.includes(20) && _throws?.includes(5) && _throws?.includes(1)) {
        showReaction(bagOfDicks);
      }
      const lowestValue = _throws?.sort()?.[0];
      if (lowestValue && _throws?.includes(lowestValue * 2) && _throws?.includes(lowestValue * 3)) {
        showReaction(shanghai);
      }
    }
  };

  const addScoreEvent = (player: string, roundNum: number, newScore: number, remaining: number) => {
    const name = playerUtils.displayName(player);
    const roundInfo = { player, round: roundNum, dart: null };
    let event: GameEvent;
    if (newScore === -1) {
      event = { roundInfo, eventName: 'Bust', eventDescription: `${name} stays at ${remaining}` };
    } else if (remaining === 0) {
      event = { roundInfo, eventName: 'Finished', eventDescription: `${name} closed with ${newScore}` };
    } else {
      event = { roundInfo, eventName: 'Score', eventDescription: `${name} scored ${newScore}, ${remaining} remaining` };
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
    const newScore = scoreTurn(turn, remaining);
    const newRounds = [...rounds];
    newRounds[roundNum][currentPlayer] = newScore;
    const newDartRounds = rounds.map((_, i) => ({ ...gameData.dartRounds?.[i] }));
    newDartRounds[roundNum][currentPlayer] = turn;
    scoreReaction(
      currentPlayer,
      turn.flatMap((dart) => (dart ? [dart.score] : [])),
    );
    const newGameData = buildGameData(gameData.config, newRounds, newDartRounds);
    addScoreEvent(currentPlayer, roundNum, newScore, newGameData.playerStats[currentPlayer].remaining);
    clearDarts();
    await persistGame(newGameData);
  };

  /** Returns false if the user backed out. */
  const saveEdit = async (editedRounds: IRounds, editedDartRounds?: DartRound[]) => {
    const rescored = rescoreRounds(gameData.config, editedRounds, editedDartRounds);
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
      return <input value={roundScore} onChange={onEditScoreChange(roundNum, player)} />;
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
      return <>&#128037;</>;
    } else if (isWinner(player)) {
      return <>&#128081;</>;
    } else if (isLeader(player)) {
      return <>&#11088;</>;
    } else if (isLoser(player)) {
      return <>&#128169;</>;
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

  const renderDartboard = () => (
    <div style={{ marginTop: 20 }}>
      {editScore && (
        <Typography>
          Throw a replacement for {playerUtils.displayName(editScore.player)}'s dart {(editScore.dart ?? 0) + 1} in round{' '}
          {editScore.round + 1}
        </Typography>
      )}
      <DartboardWrapper size={(window.innerHeight * (80/100))} onClick={handleDartboardClick} />
      <Button variant="outlined" onClick={() => handleDartboardClick(MISSED_DART)}>
        Miss
      </Button>
    </div>
  );

  return (
    <>
      <div
        style={{
          display: 'flex',
          gap: 20,
          marginTop: 20,
          flexWrap: 'wrap',
          alignContent: 'flex-start',
          minHeight: '100vh',
        }}
      >
        <div style={{ flex: '1 0 min-content', overflowX: 'scroll', maxWidth: '100%' }}>
          <h2 style={{ textAlign: 'center' }}>Scores</h2>
          {newGame && <>Click player name to toggle their forfeit status prior to game beginning.</>}
          <table style={{ borderWidth: 1, borderStyle: 'solid', width: '100%' }}>
            <thead>
              <tr>
                <td></td>
                {gameConfig.players.map((player) => (
                  <td key={player} style={{ fontWeight: 'bold' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        textDecoration: gameData.config.forfeits?.includes(player) ? 'line-through' : undefined,
                      }}
                      onClick={() => toggleForfeit(player)}
                    >
                      {playerUtils.displayName(player)} {playerEmoji(player)}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td></td>
                {gameConfig.players.map((player) => (
                  <td key={player} style={{ fontWeight: 'bold', fontSize: '.8em' }}>
                    {formatNumber(preGameElo?.[player] ?? DEFAULT_ELO, 1)}
                  </td>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.map((round, roundNum) => (
                <tr key={roundNum}>
                  <td style={{ fontWeight: 'bold' }}>{roundNum + 1}</td>
                  {gameConfig.players.map((player) => (
                    <td key={player}>{renderScore(roundNum, player)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td style={{ fontWeight: 'bold' }}>Remaining</td>
                {gameConfig.players.map((player) => (
                  <td key={player} style={{ fontWeight: 'bold' }}>
                    {playerStats[player].remaining}
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ fontWeight: 'bold' }}>Average</td>
                {gameConfig.players.map((player) => (
                  <td key={player}>
                    {playerStats[player].roundsPlayed
                      ? formatDivision(playerStats[player].total, playerStats[player].roundsPlayed, 1)
                      : ''}
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ fontWeight: 'bold' }}>Ranking</td>
                {gameConfig.players.map((player) => (
                  <td key={player} style={{ fontWeight: 'bold' }}>
                    {playerStats[player].ranking}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
          <div style={{ marginTop: 5 }}>
            {(editModeScores || hasUntrackedTurns) && (
              <input
                type="button"
                onClick={() => (editModeScores ? toggleEditMode() : openEditMode())}
                value={editModeScores ? 'Save changes' : 'Oops'}
              />
            )}
            {editModeScores && <input type="button" onClick={() => toggleEditMode(true)} value="Cancel" />}
          </div>
          <div style={{ display: 'flex', marginTop: 5, justifyContent: 'end' }}>
            {responsePop && <img src={responsePop} alt="Score reaction" width="50%" />}
          </div>
        </div>
        {!gameOver && (
          <div style={{ flex: '1 0 auto' }}>
            <h2>Current player</h2>
            <h3>Name: {playerUtils.displayName(currentPlayer ?? '')}</h3>
            <h3>Current round: {currentRound + 1}</h3>
            <h3>
              Remaining: {playerStats[currentPlayer].remaining}{' '}
              <DartsToClose remaining={playerStats[currentPlayer].remaining} />
            </h3>
            <h3>This turn: {turnTotal > playerStats[currentPlayer].remaining ? 'Bust!' : turnTotal}</h3>
            {renderDartboard()}
          </div>
        )}
        {gameOver && (
          <div style={{ flex: '1 0 auto' }}>
            <h2>Rankings</h2>
            {sortedPlayers.map((sortedPlayer) => (
              <h3 key={sortedPlayer.email}>
                {sortedPlayer.ranking}. {playerUtils.displayName(sortedPlayer.email)} {playerEmoji(sortedPlayer.email)}{' '}
                {displayElo(sortedPlayer.email, preGameElo, postGameEloData)}
              </h3>
            ))}
            {editScore && renderDartboard()}
          </div>
        )}
      </div>
      <GameTicker
        title={`${gameConfig.goal}`}
        rounds={rounds}
        renderPlayerRound={renderTickerScore}
        playerColors={playerColors}
        events={gameEvents}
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
      />
    </>
  );
};
