import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box, makeStyles, Typography } from '@material-ui/core';
import { GameEvent } from '../../../store/games/types';

const ENTER_MS = 300;
const EXIT_MS = 300;
const SHORT_HOLD_MS = 2200;
const SCROLL_START_DELAY_MS = 600;
const SCROLL_END_HOLD_MS = 600;
const SCROLL_PX_PER_SEC = 90;
const MIN_SCROLL_MS = 1200;

const useStyles = makeStyles((theme) => ({
  banner: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 2,
    display: 'flex',
    alignItems: 'center',
    background: `linear-gradient(90deg, ${theme.palette.secondary.dark} 0%, #1f1f1f 35%, #171717 100%)`,
    color: theme.palette.primary.contrastText,
    borderRadius: theme.shape.borderRadius,
    overflow: 'hidden',
    pointerEvents: 'none',
    transition: `transform ${ENTER_MS}ms ease-out, opacity ${ENTER_MS}ms ease-out`,
  },
  bannerHidden: {
    transform: 'translateY(100%)',
    opacity: 0,
  },
  bannerVisible: {
    transform: 'translateY(0)',
    opacity: 1,
  },
  badge: {
    flexShrink: 0,
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0, 1.5),
    backgroundColor: theme.palette.secondary.main,
    color: theme.palette.secondary.contrastText,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    fontSize: '0.75rem',
  },
  textViewport: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    padding: theme.spacing(0, 2),
  },
  textTrack: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    willChange: 'transform',
  },
}));

export interface TickerGameEventsComponentProps {
  events: GameEvent[];
}

const getEventId = (event: GameEvent) => {
  return `${event.roundInfo.round}_${event.roundInfo.player}_${event.roundInfo.dart ?? 'none'}_${event.eventName}`;
};

type BannerPhase = 'entering' | 'showing' | 'exiting';

export const TickerGameEvents = ({ events }: TickerGameEventsComponentProps) => {
  const classes = useStyles();
  const shownEventIdsRef = useRef<Set<string>>(new Set());
  const [queue, setQueue] = useState<GameEvent[]>([]);
  const [phase, setPhase] = useState<BannerPhase>('entering');
  const [scrollState, setScrollState] = useState<{ offset: number; durationMs: number }>({
    offset: 0,
    durationMs: 0,
  });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const newEvents: GameEvent[] = [];
    events.forEach((event) => {
      const eventId = getEventId(event);
      if (!shownEventIdsRef.current.has(eventId)) {
        shownEventIdsRef.current.add(eventId);
        newEvents.push(event);
      }
    });
    if (newEvents.length > 0) {
      setQueue((prev) => [...prev, ...newEvents]);
    }
  }, [events]);

  const activeEvent = queue[0];
  const activeEventId = activeEvent ? getEventId(activeEvent) : null;

  useLayoutEffect(() => {
    if (!activeEventId) {
      return;
    }

    setPhase('entering');
    setScrollState({ offset: 0, durationMs: 0 });

    const timers: number[] = [];
    const rafId = window.requestAnimationFrame(() => {
      setPhase('showing');

      const viewportWidth = viewportRef.current?.clientWidth ?? 0;
      const textWidth = textRef.current?.scrollWidth ?? 0;
      const overflow = Math.max(0, textWidth - viewportWidth);

      if (overflow > 0) {
        const scrollDurationMs = Math.max(MIN_SCROLL_MS, Math.round((overflow / SCROLL_PX_PER_SEC) * 1000));
        timers.push(
          window.setTimeout(() => {
            setScrollState({ offset: overflow, durationMs: scrollDurationMs });
          }, ENTER_MS + SCROLL_START_DELAY_MS),
        );
        timers.push(
          window.setTimeout(() => {
            setPhase('exiting');
          }, ENTER_MS + SCROLL_START_DELAY_MS + scrollDurationMs + SCROLL_END_HOLD_MS),
        );
        timers.push(
          window.setTimeout(() => {
            setQueue((prev) => prev.slice(1));
          }, ENTER_MS + SCROLL_START_DELAY_MS + scrollDurationMs + SCROLL_END_HOLD_MS + EXIT_MS),
        );
      } else {
        timers.push(
          window.setTimeout(() => {
            setPhase('exiting');
          }, ENTER_MS + SHORT_HOLD_MS),
        );
        timers.push(
          window.setTimeout(() => {
            setQueue((prev) => prev.slice(1));
          }, ENTER_MS + SHORT_HOLD_MS + EXIT_MS),
        );
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [activeEventId]);

  if (!activeEvent) {
    return null;
  }

  return (
    <Box
      role="status"
      aria-live="polite"
      className={`${classes.banner} ${phase === 'showing' ? classes.bannerVisible : classes.bannerHidden}`}
    >
      <Box className={classes.badge}>{activeEvent.eventName}</Box>
      <div ref={viewportRef} className={classes.textViewport}>
        <span
          ref={textRef}
          className={classes.textTrack}
          style={{
            transform: `translateX(-${scrollState.offset}px)`,
            transition: scrollState.durationMs > 0 ? `transform ${scrollState.durationMs}ms linear` : 'none',
          }}
        >
          <Typography component="span" variant="body1">
            {activeEvent.eventDescription}
          </Typography>
        </span>
      </div>
    </Box>
  );
};

export const TickerGameEventsProps = TickerGameEvents;
