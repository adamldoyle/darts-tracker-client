import { FC, useMemo, useState } from 'react';
import { Box, Chip, fade, makeStyles, Typography } from '@material-ui/core';
import { DartRound } from 'store/games/types';
import { playerUtils } from 'shared/utils';
import { DartboardClickDetails, isMissScore } from '../DartboardWrapper';

const DEFAULT_PLAYER_COLOR = '#808080';
const HEAT_COLOR = '#ff5722';
const EMPTY_COLOR = '#262626';
const MIN_HEAT_OPACITY = 0.3;

const BOARD_NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const SEGMENT_ANGLE = 360 / BOARD_NUMBERS.length;

// Radii match the proportions of the dartboard library used by DartboardWrapper, on a board of radius 100
const INNER_BULL_RADIUS = 7;
const OUTER_BULL_RADIUS = 15;
const NUMBER_RADIUS = 95;
const RINGS = [
  { prefix: 'S', suffix: ' inner', inner: 15, outer: 45 },
  { prefix: 'T', suffix: '', inner: 45, outer: 55 },
  { prefix: 'S', suffix: ' outer', inner: 55, outer: 80 },
  { prefix: 'D', suffix: '', inner: 80, outer: 90 },
];

const useStyles = makeStyles((theme) => ({
  filters: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(0.5),
    marginBottom: theme.spacing(2),
  },
  board: {
    display: 'block',
    width: '100%',
    maxWidth: 420,
    margin: '0 auto',
  },
  count: {
    fontSize: 6,
    fontWeight: 700,
    fill: '#ffffff',
    pointerEvents: 'none',
  },
  number: {
    fontSize: 7,
    fill: '#ffffff',
  },
}));

const toPoint = (radius: number, degreesFromTop: number) => {
  const radians = (degreesFromTop * Math.PI) / 180;
  return { x: radius * Math.sin(radians), y: -radius * Math.cos(radians) };
};

const segmentPath = (inner: number, outer: number, centerAngle: number) => {
  const start = centerAngle - SEGMENT_ANGLE / 2;
  const end = centerAngle + SEGMENT_ANGLE / 2;
  const [a, b, c, d] = [toPoint(outer, start), toPoint(outer, end), toPoint(inner, end), toPoint(inner, start)];
  return `M${a.x},${a.y} A${outer},${outer} 0 0 1 ${b.x},${b.y} L${c.x},${c.y} A${inner},${inner} 0 0 0 ${d.x},${d.y} Z`;
};

/** Both single beds of a number share a bed code, so only the ring tells them apart. */
const getSection = ({ bed, ring }: DartboardClickDetails) =>
  /^S\d/.test(bed) ? `${bed} ${ring === 'innerSingle' ? 'inner' : 'outer'}` : bed;

const countThrows = (dartRounds: DartRound[], player: string | null) => {
  const counts: Record<string, number> = {};
  let thrown = 0;
  let misses = 0;
  dartRounds.forEach((round) =>
    Object.entries(round).forEach(([roundPlayer, turn]) => {
      if (player !== null && roundPlayer !== player) {
        return;
      }
      turn.forEach((dart) => {
        if (!dart) {
          return;
        }
        thrown++;
        if (isMissScore(dart.bed)) {
          misses++;
          return;
        }
        const section = getSection(dart);
        counts[section] = (counts[section] ?? 0) + 1;
      });
    }),
  );
  return { counts, thrown, misses, highest: Math.max(0, ...Object.values(counts)) };
};

export interface DartboardHeatmapProps {
  dartRounds: DartRound[];
  players: string[];
  playerColors?: Record<string, string>;
  playerDisplayNames?: Record<string, string>;
}

/** Read-only dartboard shaded by how often each section was hit. */
export const DartboardHeatmap: FC<DartboardHeatmapProps> = ({
  dartRounds,
  players,
  playerColors,
  playerDisplayNames,
}) => {
  const classes = useStyles();
  const [player, setPlayer] = useState<string | null>(null);
  const { counts, thrown, misses, highest } = useMemo(() => countThrows(dartRounds, player), [dartRounds, player]);

  const getFill = (section: string) => {
    const count = counts[section];
    return count ? fade(HEAT_COLOR, MIN_HEAT_OPACITY + (1 - MIN_HEAT_OPACITY) * (count / highest)) : EMPTY_COLOR;
  };

  const renderCount = (section: string, x: number, y: number) =>
    counts[section] ? (
      <text x={x} y={y} dy=".35em" textAnchor="middle" className={classes.count}>
        {counts[section]}
      </text>
    ) : null;

  const renderTitle = (section: string) => <title>{`${section}: ${counts[section] ?? 0}`}</title>;

  const renderFilter = (value: string | null, label: string, color: string) => (
    <Chip
      key={value ?? 'all'}
      label={label}
      size="small"
      variant={player === value ? 'default' : 'outlined'}
      onClick={() => setPlayer(value)}
      aria-pressed={player === value}
      style={{ border: `2px solid ${color}` }}
    />
  );

  return (
    <div>
      <div className={classes.filters}>
        {renderFilter(null, 'All players', DEFAULT_PLAYER_COLOR)}
        {players.map((email) =>
          renderFilter(
            email,
            playerDisplayNames?.[email] ?? playerUtils.displayName(email),
            playerColors?.[email] ?? DEFAULT_PLAYER_COLOR,
          ),
        )}
      </div>
      <svg viewBox="-101 -101 202 202" className={classes.board} role="img" aria-label="Heatmap of darts thrown">
        <circle r={100} fill="#000000" />
        <g stroke="#6b6b6b" strokeWidth={0.5}>
          {BOARD_NUMBERS.map((number, index) =>
            RINGS.map(({ prefix, suffix, inner, outer }) => {
              const section = `${prefix}${number}${suffix}`;
              return (
                <path key={section} d={segmentPath(inner, outer, index * SEGMENT_ANGLE)} fill={getFill(section)}>
                  {renderTitle(section)}
                </path>
              );
            }),
          )}
          {/* Heat fills are translucent, so each bull needs a backing to hide the circle beneath it */}
          <circle r={OUTER_BULL_RADIUS} fill="#000000" />
          <circle r={OUTER_BULL_RADIUS} fill={getFill('B25')}>
            {renderTitle('B25')}
          </circle>
          <circle r={INNER_BULL_RADIUS} fill="#000000" />
          <circle r={INNER_BULL_RADIUS} fill={getFill('DB50')}>
            {renderTitle('DB50')}
          </circle>
        </g>
        {BOARD_NUMBERS.map((number, index) => {
          const angle = index * SEGMENT_ANGLE;
          const label = toPoint(NUMBER_RADIUS, angle);
          return (
            <g key={number}>
              <text x={label.x} y={label.y} dy=".35em" textAnchor="middle" className={classes.number}>
                {number}
              </text>
              {RINGS.map(({ prefix, suffix, inner, outer }) => {
                const { x, y } = toPoint((inner + outer) / 2, angle);
                return <g key={`${prefix}${suffix}`}>{renderCount(`${prefix}${number}${suffix}`, x, y)}</g>;
              })}
            </g>
          );
        })}
        {renderCount('B25', 0, (INNER_BULL_RADIUS + OUTER_BULL_RADIUS) / 2)}
        {renderCount('DB50', 0, 0)}
      </svg>
      <Box marginTop={1} textAlign="center">
        <Typography variant="body2">
          Darts: {thrown} | Misses: {misses}
        </Typography>
      </Box>
    </div>
  );
};
