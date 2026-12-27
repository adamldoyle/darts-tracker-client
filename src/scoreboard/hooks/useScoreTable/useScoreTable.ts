import { CSSProperties } from 'react';
import { fade, makeStyles, useTheme } from '@material-ui/core';

const COMPACT_TABLE_PLAYERS = 5;
const DEFAULT_PLAYER_COLOR = '#808080';
// Low enough that white text stays readable on the dark background, even if the player's color is white
const ACTIVE_TINT_OPACITY = 0.3;

const useStyles = makeStyles((theme) => ({
  table: {
    width: '100%',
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
    '$table tr &': {
      paddingLeft: theme.spacing(3),
      paddingRight: theme.spacing(3),
    },
    // Lighter than the other columns' icons to stand out from the player color tint
    '$table & .MuiSvgIcon-colorDisabled': {
      color: 'rgba(255, 255, 255, 0.5)',
    },
    '$table & .MuiSvgIcon-colorPrimary': {
      color: '#c5cae9',
    },
    '$table & .MuiSvgIcon-colorSecondary': {
      color: '#ff80ab',
    },
  },
  // Fits more players in the sidebar before it has to scroll sideways
  compactTable: {
    '&$table tr td': {
      paddingLeft: theme.spacing(0.5),
      paddingRight: theme.spacing(0.5),
    },
    '&$table tr $activePlayerColumn': {
      paddingLeft: theme.spacing(2),
      paddingRight: theme.spacing(2),
    },
  },
}));

interface ColumnProps {
  className?: string;
  style: CSSProperties;
}

/** Styling for a sidebar score table with a column per player, highlighting the active player's column. */
export const useScoreTable = (players: string[], playerColors: Record<string, string>) => {
  const classes = useStyles();
  const theme = useTheme();

  const isCompact = players.length >= COMPACT_TABLE_PLAYERS;
  const tableClassName = `${classes.table} ${isCompact ? classes.compactTable : ''}`;

  const getColumnProps = (player: string, isActive: boolean, isHeader = false): ColumnProps => {
    const color = playerColors[player] ?? DEFAULT_PLAYER_COLOR;
    const headerStyle: CSSProperties = isHeader ? { borderTop: `4px solid ${color}`, fontSize: '1.25em' } : {};
    if (!isActive) {
      return { style: headerStyle };
    }
    return {
      className: classes.activePlayerColumn,
      style: {
        ...headerStyle,
        backgroundColor: isHeader ? color : fade(color, ACTIVE_TINT_OPACITY),
        color: isHeader ? theme.palette.getContrastText(color) : undefined,
        boxShadow: `inset 3px 0 0 ${color}, inset -3px 0 0 ${color}, -10px 0 14px -6px ${color}, 10px 0 14px -6px ${color}`,
      },
    };
  };

  return { tableClassName, isCompact, getColumnProps };
};
