import { Fragment, useEffect, useMemo, useRef } from 'react';
import { toast, ToastContainer, cssTransition } from 'react-toastify';
import { Box, fade, makeStyles, Typography, useTheme } from '@material-ui/core';
import { playerUtils } from 'shared/utils';
import { GameEvent } from '../../../store/games/types';
import './TickerGameEvents.css';

export const GAME_EVENTS_CONTAINER_ID = 'game-events';

const SlideAcross = cssTransition({
  enter: 'game-event-slide-in',
  exit: 'game-event-slide-out',
  collapse: false,
});

const useStyles = makeStyles((theme) => ({
  content: {
    display: 'flex',
    alignItems: 'center',
    height: 36,
    overflow: 'hidden',
    borderRadius: theme.shape.borderRadius,
  },
  badge: {
    flexShrink: 0,
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0, 1.25),
    backgroundColor: theme.palette.secondary.main,
    color: theme.palette.secondary.contrastText,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    fontSize: '0.7rem',
  },
  description: {
    padding: theme.spacing(0, 1.5),
    whiteSpace: 'nowrap',
    color: theme.palette.primary.contrastText,
  },
  reactionThumb: {
    height: 36,
    width: 'auto',
    flexShrink: 0,
  },
}));

export interface TickerGameEventsComponentProps {
  events: GameEvent[];
  playerColors?: Record<string, string>;
  playerDisplayNames?: Record<string, string>;
}

const getEventId = (event: GameEvent) => {
  return `${event.roundInfo.round}_${event.roundInfo.player}_${event.roundInfo.dart ?? 'none'}_${event.eventName}`;
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const renderHighlightedDescription = (
  description: string,
  playerColors?: Record<string, string>,
  playerDisplayNames?: Record<string, string>,
) => {
  if (!playerColors) {
    return description;
  }

  const nameToColor = Object.entries(playerColors).reduce<Record<string, string>>((acc, [playerKey, color]) => {
    const name = playerDisplayNames?.[playerKey] ?? playerUtils.displayName(playerKey);
    if (name) {
      acc[name] = color;
    }
    return acc;
  }, {});

  const names = Object.keys(nameToColor).sort((a, b) => b.length - a.length);
  if (names.length === 0) {
    return description;
  }

  const pattern = new RegExp(`\\b(${names.map(escapeRegExp).join('|')})\\b`, 'g');
  const parts = description.split(pattern);

  return parts.map((part, idx) => {
    const color = nameToColor[part];
    if (color) {
      return (
        <span key={idx} style={{ color, fontWeight: 700 }}>
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
};

const GameEventToastContent = ({
  event,
  playerColors,
  playerDisplayNames,
}: {
  event: GameEvent;
  playerColors?: Record<string, string>;
  playerDisplayNames?: Record<string, string>;
}) => {
  const classes = useStyles();
  const theme = useTheme();
  const actorColor = playerColors?.[event.roundInfo.player];

  const descriptionContent = useMemo(
    () => renderHighlightedDescription(event.eventDescription, playerColors, playerDisplayNames),
    [event.eventDescription, playerColors, playerDisplayNames],
  );

  return (
    <Box
      className={classes.content}
      style={actorColor ? { boxShadow: `inset 0 0 0 1px ${fade(actorColor, 0.55)}` } : undefined}
    >
      <Box
        className={classes.badge}
        style={
          actorColor
            ? { backgroundColor: actorColor, color: theme.palette.getContrastText(actorColor) }
            : undefined
        }
      >
        {event.eventName}
      </Box>
      <Typography variant="body2" className={classes.description}>
        {descriptionContent}
      </Typography>
      {event.reaction && (
        <img
          src={event.reaction.image}
          alt={event.reaction.label}
          className={classes.reactionThumb}
        />
      )}
    </Box>
  );
};

export const TickerGameEvents = ({ events, playerColors, playerDisplayNames }: TickerGameEventsComponentProps) => {
  const shownEventIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let queuedCount = 0;
    events.forEach((event) => {
      const eventId = getEventId(event);
      if (!shownEventIdsRef.current.has(eventId)) {
        shownEventIdsRef.current.add(eventId);
        toast(
          <GameEventToastContent
            event={event}
            playerColors={playerColors}
            playerDisplayNames={playerDisplayNames}
          />,
          {
          toastId: eventId,
          containerId: GAME_EVENTS_CONTAINER_ID,
          transition: SlideAcross,
          autoClose: event?.sticky ? false : 3500,
          hideProgressBar: true,
          closeButton: false,
          delay: queuedCount * 350,
          },
        );
        queuedCount++;
      }
    });
  }, [events, playerColors, playerDisplayNames]);

  return (
    <ToastContainer
      enableMultiContainer
      containerId={GAME_EVENTS_CONTAINER_ID}
      position="top-right"
      autoClose={3500}
      hideProgressBar
      closeButton={false}
      draggable={false}
      newestOnTop
      className="game-events-toast-container"
      toastClassName="game-events-toast"
      bodyClassName="game-events-toast-body"
    />
  );
};

export const TickerGameEventsProps = TickerGameEvents;
