import { type PlayerGrantRecord } from './moderation.ts';

/**
 * Active Christmas visual theme window:
 * December 1 (00:00) through December 26 (23:59:59) local time.
 * Starting December 27, the game automatically returns to the default theme.
 */
export function isChristmasThemeActive(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  return month === 11 && day >= 1 && day <= 26;
}

/**
 * Christmas Day greeting mail window:
 * Starts on December 25 (00:00) and stays claimable through December 26
 * so players who open the game late on Christmas or the next day still receive it.
 */
export function isChristmasWishWindow(now: Date = new Date()): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  return month === 11 && (day === 25 || day === 26);
}

/**
 * Returns the deterministic Christmas Day greeting mail for all players
 * when inside the Christmas Day window (Dec 25–26), or null otherwise.
 */
export function getChristmasWishMail(now: Date = new Date()): PlayerGrantRecord | null {
  if (!isChristmasWishWindow(now)) return null;
  const year = now.getFullYear();
  return {
    grantId: `christmas_wish_${year}`,
    targetKey: 'all',
    targetName: 'All Players',
    gold: 0,
    shards: 0,
    note: `Merry Christmas ${year} from Crownfall!`,
    message:
      'Wishing you and your friends a cozy, joyful Christmas filled with great pulls, fun duels, and warm memories together. Thank you for playing Crownfall — Merry Christmas!',
    kind: 'wish',
    active: true,
    issuedBy: 'Crownfall Team',
    createdAtMs: Date.UTC(year, 11, 25, 0, 0, 0),
  };
}
