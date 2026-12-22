import { useState } from 'react';
import { DartThrow } from 'store/games/types';

type Darts = [DartThrow, DartThrow, DartThrow];

const NO_DARTS: Darts = [null, null, null];

/**
 * Tracks the three darts of the turn being entered. A throw fills the first empty dart, or replaces the selected one.
 */
export const useDartThrows = () => {
  const [darts, setDarts] = useState<Darts>(NO_DARTS);
  const [selectedDart, setSelectedDart] = useState<number | null>(null);

  const throwDart = (dart: DartThrow) => {
    const index = darts.findIndex((existing, i) => !existing || i === selectedDart);
    if (index !== -1) {
      const newDarts: Darts = [...darts];
      newDarts[index] = dart;
      setDarts(newDarts);
    }
    setSelectedDart(null);
  };

  const toggleSelectedDart = (index: number) => {
    setSelectedDart(selectedDart === index ? null : index);
  };

  const clearSelectedDart = () => setSelectedDart(null);

  const clearDarts = () => {
    setDarts(NO_DARTS);
    setSelectedDart(null);
  };

  return { darts, selectedDart, throwDart, toggleSelectedDart, clearSelectedDart, clearDarts };
};
