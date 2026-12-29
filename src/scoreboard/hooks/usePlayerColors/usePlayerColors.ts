import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { selectors as leagueSelectors } from 'store/leagues/slice';
import { getPlayerColor } from 'shared/utils/player';

export const usePlayerColors = (players: string[]): Record<string, string> => {
  const leaguePlayerMembers = useSelector(leagueSelectors.selectLeaguePlayerEmails);
  const leaguePlayerColors = useSelector(leagueSelectors.selectPlayerColorMap);

  return useMemo(() => {
    const newPlayers: string[] = [];
    return players.reduce<Record<string, string>>((acc, playerKey) => {
      if (leaguePlayerColors?.[playerKey]) {
        const color = leaguePlayerColors[playerKey];
        acc[playerKey] = color.startsWith('#') ? color : `#${color}`;
        return acc;
      }
      let leagueIndex = leaguePlayerMembers.indexOf(playerKey);
      if (leagueIndex === -1) {
        leagueIndex = leaguePlayerMembers.length + newPlayers.length;
        newPlayers.push(playerKey);
      }
      acc[playerKey] = getPlayerColor(playerKey, leagueIndex);
      return acc;
    }, {});
  }, [leaguePlayerColors, leaguePlayerMembers, players]);
};
