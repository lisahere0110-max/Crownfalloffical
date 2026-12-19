import {
  CARD_BY_ID,
  DECK_SIZE,
  MAX_CARD_LEVEL,
  STARTER_COLLECTION,
  STARTER_DECK,
} from '../shared/cards';
import {
  generatePlayerUid,
  isValidPlayerUid,
  type PlayerGrantRecord,
} from '../shared/moderation';

const STORAGE_KEY = 'crownfall_save_v3';

export interface PlayerSave {
  playerUid: string;
  playerName: string;
  gold: number;
  shards: number;
  specialTokens: number;
  xp: number;
  pityCounter: number;
  wins: number;
  losses: number;
  packsOpened: number;
  evolutions: number;
  weaknessHits: number;
  claimedQuests: string[];
  redeemedCodes: string[];
  claimedGrants: string[];
  mailbox: PlayerGrantRecord[];
  defeatedBosses: string[];
  soundOn: boolean;
  hasCompletedWelcome: boolean;
  hasCompletedTutorial: boolean;
  collection: Record<string, number>;
  cardLevels: Record<string, number>;
  decks: [string[], string[]];
  activeDeckIdx: 0 | 1;
}

export function loadPlayerSave(): PlayerSave {
  const defaults: PlayerSave = {
    playerUid: generatePlayerUid(),
    playerName: 'Duelist',
    gold: 400,
    shards: 100,
    specialTokens: 0,
    xp: 0,
    pityCounter: 0,
    wins: 0,
    losses: 0,
    packsOpened: 0,
    evolutions: 0,
    weaknessHits: 0,
    claimedQuests: [],
    redeemedCodes: [],
    claimedGrants: [],
    mailbox: [],
    defeatedBosses: [],
    soundOn: true,
    hasCompletedWelcome: false,
    hasCompletedTutorial: false,
    collection: { ...STARTER_COLLECTION },
    cardLevels: {},
    decks: [[...STARTER_DECK], [...STARTER_DECK]],
    activeDeckIdx: 0,
  };

  if (typeof window === 'undefined') return defaults;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('crownfall_save_v2') ||
      window.localStorage.getItem('crownfall_save_v1');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PlayerSave> & { deck?: string[] };

    const hasExistingProgress =
      (typeof parsed.xp === 'number' && parsed.xp > 0) ||
      (typeof parsed.wins === 'number' && parsed.wins > 0) ||
      (typeof parsed.losses === 'number' && parsed.losses > 0) ||
      (typeof parsed.packsOpened === 'number' && parsed.packsOpened > 0) ||
      (typeof parsed.playerName === 'string' &&
        parsed.playerName.trim().length > 0 &&
        parsed.playerName.trim() !== 'Duelist');

    const collection: Record<string, number> = { ...STARTER_COLLECTION };
    if (parsed.collection && typeof parsed.collection === 'object') {
      for (const [id, count] of Object.entries(parsed.collection)) {
        if (CARD_BY_ID[id] && typeof count === 'number' && count > 0) {
          collection[id] = Math.max(collection[id] ?? 0, Math.floor(count));
        }
      }
    }

    const cardLevels: Record<string, number> = {};
    if (parsed.cardLevels && typeof parsed.cardLevels === 'object') {
      for (const [id, lvl] of Object.entries(parsed.cardLevels)) {
        if (CARD_BY_ID[id] && typeof lvl === 'number' && lvl >= 1) {
          cardLevels[id] = Math.min(MAX_CARD_LEVEL, Math.floor(lvl));
        }
      }
    }

    const sanitizeOneDeck = (arr: unknown): string[] => {
      if (!Array.isArray(arr)) return [...STARTER_DECK];
      const valid = arr.filter((id): id is string => typeof id === 'string' && Boolean(CARD_BY_ID[id]));
      return valid.length === DECK_SIZE ? valid : [...STARTER_DECK];
    };

    const decks: [string[], string[]] = Array.isArray(parsed.decks)
      ? [sanitizeOneDeck(parsed.decks[0]), sanitizeOneDeck(parsed.decks[1])]
      : [sanitizeOneDeck(parsed.deck), [...STARTER_DECK]];

    const mailbox: PlayerGrantRecord[] = Array.isArray(parsed.mailbox)
      ? parsed.mailbox
          .filter(
            (m): m is PlayerGrantRecord =>
              Boolean(m) &&
              typeof m === 'object' &&
              typeof m.grantId === 'string' &&
              m.grantId.length > 0
          )
          .slice(0, 50)
      : [];

    return {
      playerUid: isValidPlayerUid(parsed.playerUid)
        ? parsed.playerUid!.trim().toUpperCase()
        : defaults.playerUid,
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 18)
          : defaults.playerName,
      gold: typeof parsed.gold === 'number' && parsed.gold >= 0 ? Math.floor(parsed.gold) : defaults.gold,
      shards: typeof parsed.shards === 'number' && parsed.shards >= 0 ? Math.floor(parsed.shards) : defaults.shards,
      specialTokens:
        typeof parsed.specialTokens === 'number' && parsed.specialTokens >= 0
          ? Math.floor(parsed.specialTokens)
          : 0,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? Math.floor(parsed.xp) : 0,
      pityCounter:
        typeof parsed.pityCounter === 'number' && parsed.pityCounter >= 0
          ? Math.floor(parsed.pityCounter)
          : 0,
      wins: typeof parsed.wins === 'number' && parsed.wins >= 0 ? Math.floor(parsed.wins) : 0,
      losses: typeof parsed.losses === 'number' && parsed.losses >= 0 ? Math.floor(parsed.losses) : 0,
      packsOpened:
        typeof parsed.packsOpened === 'number' && parsed.packsOpened >= 0
          ? Math.floor(parsed.packsOpened)
          : 0,
      evolutions:
        typeof parsed.evolutions === 'number' && parsed.evolutions >= 0
          ? Math.floor(parsed.evolutions)
          : 0,
      weaknessHits:
        typeof parsed.weaknessHits === 'number' && parsed.weaknessHits >= 0
          ? Math.floor(parsed.weaknessHits)
          : 0,
      claimedQuests: Array.isArray(parsed.claimedQuests) ? parsed.claimedQuests : [],
      redeemedCodes: Array.isArray(parsed.redeemedCodes)
        ? parsed.redeemedCodes.filter((c): c is string => typeof c === 'string')
        : [],
      claimedGrants: Array.isArray(parsed.claimedGrants) ? parsed.claimedGrants : [],
      mailbox,
      defeatedBosses: Array.isArray(parsed.defeatedBosses) ? parsed.defeatedBosses : [],
      soundOn: typeof parsed.soundOn === 'boolean' ? parsed.soundOn : true,
      hasCompletedWelcome:
        typeof parsed.hasCompletedWelcome === 'boolean'
          ? parsed.hasCompletedWelcome
          : hasExistingProgress,
      hasCompletedTutorial:
        typeof parsed.hasCompletedTutorial === 'boolean'
          ? parsed.hasCompletedTutorial
          : hasExistingProgress,
      collection,
      cardLevels,
      decks,
      activeDeckIdx: parsed.activeDeckIdx === 1 ? 1 : 0,
    };
  } catch {
    return defaults;
  }
}

export function savePlayerData(save: PlayerSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}
