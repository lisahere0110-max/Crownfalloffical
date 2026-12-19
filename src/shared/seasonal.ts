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

/**
 * Christmas Event 2026:
 * Active through December 31, 2026 (23:59:59) local time.
 * Automatically ends at January 1, 2027 (00:00:00) local time.
 */
export const CHRISTMAS_EVENT_ID = 'christmas_event_2026';
export const CHRISTMAS_EVENT_CARD_ID = 'santa-claus-2026';
export const CHRISTMAS_EVENT_REWARD_GOLD = 250;
export const CHRISTMAS_EVENT_REWARD_SHARDS = 150;
export const CHRISTMAS_EVENT_REWARD_XP = 100;

export const CHRISTMAS_EVENT_START_MS = new Date(2026, 11, 1, 0, 0, 0).getTime();
export const CHRISTMAS_EVENT_END_MS = new Date(2027, 0, 1, 0, 0, 0).getTime();

export type ChristmasEventStatKey = 'wins' | 'packsOpened' | 'weaknessHits';

export interface ChristmasEventTaskDef {
  id: string;
  statKey: ChristmasEventStatKey;
  title: string;
  description: string;
  goal: number;
}

export const CHRISTMAS_EVENT_TASKS: readonly ChristmasEventTaskDef[] = [
  {
    id: 'xmas-wins-3',
    statKey: 'wins',
    title: 'Win 3 Battles',
    description: 'Defeat any AI challenger or live PvP friend.',
    goal: 3,
  },
  {
    id: 'xmas-packs-2',
    statKey: 'packsOpened',
    title: 'Open 2 Packs',
    description: 'Unwrap any booster pack in the Pack Shop.',
    goal: 2,
  },
  {
    id: 'xmas-weak-3',
    statKey: 'weaknessHits',
    title: 'Land 3 Weakness Hits',
    description: 'Strike enemies for ×2 elemental weakness damage.',
    goal: 3,
  },
];

export interface ChristmasEventProgressState {
  wins: number;
  packsOpened: number;
  weaknessHits: number;
  claimed: boolean;
}

export function isChristmasEventActive(now: Date = new Date()): boolean {
  const t = now.getTime();
  return t >= CHRISTMAS_EVENT_START_MS && t < CHRISTMAS_EVENT_END_MS;
}

export function isChristmasEventComplete(progress: ChristmasEventProgressState): boolean {
  return CHRISTMAS_EVENT_TASKS.every((task) => (progress[task.statKey] ?? 0) >= task.goal);
}

export function getChristmasEventCountdown(now: Date = new Date()): {
  active: boolean;
  days: number;
  hours: number;
  minutes: number;
  label: string;
} {
  const diff = CHRISTMAS_EVENT_END_MS - now.getTime();
  if (diff <= 0) {
    return { active: false, days: 0, hours: 0, minutes: 0, label: 'Event Ended' };
  }
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const label =
    days > 0
      ? `${days}d ${hours}h left`
      : hours > 0
        ? `${hours}h ${minutes}m left`
        : `${Math.max(1, minutes)}m left`;
  return { active: true, days, hours, minutes, label };
}

