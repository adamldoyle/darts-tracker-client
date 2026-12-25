import { FC, ReactNode } from 'react';
import { makeStyles } from '@material-ui/core';
import useMeasure from 'react-use/lib/useMeasure';

// Heights of the app's fixed AppToolbar (including its border) and QuickBar
const TOOLBAR_HEIGHT = 49;
const QUICK_BAR_HEIGHT = 56;

const useStyles = makeStyles((theme) => ({
  layout: {
    position: 'fixed',
    top: TOOLBAR_HEIGHT,
    right: 0,
    bottom: 0,
    left: 0,
    display: 'flex',
    flexDirection: 'column',
    color: theme.palette.primary.contrastText,
    backgroundColor: '#171717',
    [theme.breakpoints.down('sm')]: {
      bottom: QUICK_BAR_HEIGHT,
    },
  },
  main: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    [theme.breakpoints.down('sm')]: {
      flexDirection: 'column',
    },
  },
  sidebar: {
    flexShrink: 0,
    minWidth: 300,
    maxWidth: '40%',
    overflow: 'auto',
    borderRight: `1px solid ${theme.palette.grey[800]}`,
    [theme.breakpoints.down('sm')]: {
      maxWidth: 'none',
      maxHeight: '40%',
      borderRight: 'none',
      borderBottom: `1px solid ${theme.palette.grey[800]}`,
    },
  },
  boardColumn: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  eventStrip: {
    height: 48,
    flexShrink: 0,
    position: 'relative',
    overflow: 'hidden',
    borderBottom: `1px solid ${theme.palette.grey[800]}`,
    backgroundColor: '#141414',
  },
  board: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

export interface GameLayoutProps {
  sidebar: ReactNode;
  ticker: ReactNode;
  /** Optional dedicated strip above the dartboard for game event notifications. */
  eventBanner?: ReactNode;
  /** Renders the board area, given the side length of the largest square that fits in it. */
  children: (boardSize: number) => ReactNode;
}

/** Fills the screen below the toolbar: a sidebar beside the board, above a full width ticker. */
export const GameLayout: FC<GameLayoutProps> = ({ sidebar, ticker, eventBanner, children }) => {
  const classes = useStyles();
  const [boardRef, { width, height }] = useMeasure<HTMLDivElement>();

  return (
    <div className={classes.layout}>
      <div className={classes.main}>
        <aside className={classes.sidebar}>{sidebar}</aside>
        <div className={classes.boardColumn}>
          {eventBanner && <div className={classes.eventStrip}>{eventBanner}</div>}
          <div ref={boardRef} className={classes.board}>
            {children(Math.floor(Math.min(width, height)))}
          </div>
        </div>
      </div>
      {ticker}
    </div>
  );
};
