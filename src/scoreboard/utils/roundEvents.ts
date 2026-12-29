import { CSSProperties } from 'react';
import { fade } from '@material-ui/core';
import { DartThrow, GameEvent, GameEventReaction, IGameData } from 'store/games/types';
import { CLOSE_BREAKPOINT } from 'store/games/slice';
import { playerUtils } from 'shared/utils';
import { formatDivision } from 'shared/utils/numbers';
import { isDoubleScore, isTripleScore } from '../components/DartboardWrapper';
import lawOfAverages from '../../images/law-of-averages.gif';
import bagOfDicks from '../../images/bag-of-dicks.gif';
import shanghai from '../../images/shanghai.gif';

const BUST = -1;

/** A player's turn, with the state of their game once it was scored. */
export interface RoundTurn {
  player: string;
  round: number;
  /** -1 for a bust. */
  score: number;
  total: number;
  remaining: number;
  /** The player's scores up to and including this turn. */
  scores: number[];
  /** Empty for turns saved without individual darts. */
  darts: DartThrow[];
  /** Across every player's turns, not counting busts. */
  highestScore: number;
  lowestScore: number;
}

export interface RoundEventConfig {
  matches: (turn: RoundTurn) => boolean;
  /** Entry in the event strip. The first match is used. */
  banner?: { name: string; describe: (name: string, turn: RoundTurn) => string };
  /** Picture shown over the board and in the event strip. The first match is used, and the rest are ignored. */
  reaction?: GameEventReaction;
  /** Styles for the round's score and darts, explained by the description in their tooltips. */
  highlight?: { description: string; style: CSSProperties };
}

const outcomeStyle = (color: string): CSSProperties => ({ color, fontWeight: 700, backgroundColor: fade(color, 0.14) });

const reactionStyle = (color: string): CSSProperties => ({
  backgroundColor: fade(color, 0.22),
  boxShadow: `inset 0 0 0 1px ${color}`,
});

const dartValues = (turn: RoundTurn) => turn.darts.map((dart) => dart?.score ?? 0);

const standardDeviation = (scores: number[], average: number) =>
  Math.sqrt(scores.reduce((acc, score) => acc + (score - average) ** 2, 0) / scores.length);

/**
 * Everything a 301 turn can trigger. A turn can match several, and their highlights are combined.
 * Order matters: where highlights set the same style property, the later entry wins.
 */
export const ROUND_EVENTS: Record<string, RoundEventConfig> = {
  score: {
    matches: ({ score, remaining }) => score !== BUST && remaining !== 0,
    banner: { name: 'Score', describe: (name, { score, remaining }) => `${name} ${score} --> ${remaining}` },
  },
  closing: {
    matches: ({ score, remaining }) => score !== BUST && remaining === 0,
    banner: { name: 'Finished', describe: (name, { score }) => `${name} closed with ${score}` },
    highlight: { description: 'Closed out the game', style: outcomeStyle('#69f0ae') },
  },
  bust: {
    matches: ({ score }) => score === BUST,
    banner: { name: 'Bust', describe: (name, { remaining }) => `${name} stays at ${remaining}` },
    highlight: { description: 'Bust: no points scored', style: outcomeStyle('#ff5252') },
  },
  // FIXME: Reactions are words, so they work for now
  bagOfDicks: {
    matches: (turn) => [20, 5, 1].every((value) => dartValues(turn).includes(value)),
    reaction: { image: bagOfDicks, label: '' },
    highlight: { description: 'Bag of Dicks: 20, 5 and 1 in one turn', style: reactionStyle('#ba68c8') },
  },
  shanghai: {
    matches: (turn) => {
      const values = dartValues(turn);
      const lowest = Math.min(...values);
      return (
        lowest > 0 &&
        turn.darts.some((dart) => isDoubleScore(dart?.bed)) &&
        turn.darts.some((dart) => isTripleScore(dart?.bed)) &&
        values.includes(lowest * 2) &&
        values.includes(lowest * 3)
      );
    },
    reaction: { image: shanghai, label: '' },
    highlight: {
      description: 'Shanghai: single, double and triple of the same number',
      style: reactionStyle('#ffb300'),
    },
  },
  lawOfAverages: {
    matches: ({ scores, score, total, remaining }) =>
      score < scores[scores.length - 2] &&
      remaining > CLOSE_BREAKPOINT &&
      standardDeviation(scores, formatDivision(total, scores.length, 1)) > 40,
    reaction: { image: lawOfAverages, label: '' },
    highlight: {
      description: 'Law of Averages: scored less than their last turn, with widely varying scores',
      style: reactionStyle('#29b6f6'),
    },
  },
  highest: {
    matches: ({ score, highestScore }) => score > 0 && score === highestScore,
    highlight: { description: 'Highest round score this game', style: { borderTop: '2px solid #ffd85d' } },
  },
  lowest: {
    matches: ({ score, highestScore, lowestScore }) => score === lowestScore && lowestScore < highestScore,
    highlight: {
      description: 'Lowest round score this game, not counting busts',
      style: { borderBottom: '2px solid #ff8a65' },
    },
  },
};

export interface RoundHighlight {
  id: string;
  description: string;
  style: CSSProperties;
}

const buildRoundTurns = ({ config, rounds, dartRounds }: IGameData): RoundTurn[] => {
  const validScores = rounds.flatMap((round) => Object.values(round).filter((score) => score !== BUST));
  const highestScore = Math.max(...validScores);
  const lowestScore = Math.min(...validScores);
  const scoresByPlayer: Record<string, number[]> = {};

  return rounds.flatMap((roundScores, round) =>
    config.players
      .filter((player) => roundScores[player] !== undefined)
      .map((player) => {
        const score = roundScores[player];
        const scores = [...(scoresByPlayer[player] ?? []), score];
        scoresByPlayer[player] = scores;
        const total = scores.reduce((acc, value) => acc + Math.max(value, 0), 0);
        return {
          player,
          round,
          score,
          total,
          remaining: config.goal - total,
          scores,
          darts: dartRounds?.[round]?.[player] ?? [],
          highestScore,
          lowestScore,
        };
      }),
  );
};

const getMatches = (turn: RoundTurn) => {
  const matches = Object.entries(ROUND_EVENTS)
    .map(([id, config]) => ({ id, ...config }))
    .filter((event) => event.matches(turn));
  const firstReaction = matches.find((event) => event.reaction);
  return matches.filter((event) => !event.reaction || event === firstReaction);
};

/** Event strip entries for every turn of a game. */
export const buildRoundEvents = (data: IGameData, playerDisplayNames?: Record<string, string>): GameEvent[] =>
  buildRoundTurns(data).flatMap((turn) => {
    const matches = getMatches(turn);
    const banner = matches.find((event) => event.banner)?.banner;
    if (!banner) {
      return [];
    }
    const reaction = matches.find((event) => event.reaction)?.reaction;
    const name = playerDisplayNames?.[turn.player] ?? playerUtils.displayName(turn.player);
    return [
      {
        roundInfo: { player: turn.player, round: turn.round, dart: null },
        eventName: banner.name,
        eventDescription: `${banner.describe(name, turn)}${reaction?.label ? ` — ${reaction.label}` : ''}`,
        sticky: true,
        reaction,
      },
    ];
  });

/** Highlights for every turn of a game, by round index and then player. */
export const buildRoundHighlights = (data: IGameData): Record<string, RoundHighlight[]>[] => {
  const highlights: Record<string, RoundHighlight[]>[] = data.rounds.map(() => ({}));
  buildRoundTurns(data).forEach((turn) => {
    highlights[turn.round][turn.player] = getMatches(turn).flatMap(({ id, highlight }) =>
      highlight ? [{ id, ...highlight }] : [],
    );
  });
  return highlights;
};

export const combineHighlightStyles = (highlights: RoundHighlight[]): CSSProperties =>
  Object.assign({}, ...highlights.map(({ style }) => style));
