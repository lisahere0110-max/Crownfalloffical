import {
  type BoosterPackDef,
  type GameCard,
  MAX_CARD_LEVEL,
  PITY_THRESHOLD,
  getCardAttackPower,
  getCardMaxHp,
} from './cards.ts';

export type AnnouncementLevel = 'info' | 'event' | 'warning';

export interface LiveGameConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementText: string;
  announcementLevel: AnnouncementLevel;
  dropRateMultiplier: number;
  pityThresholdOverride: number;
}

export const DEFAULT_GAME_CONFIG: LiveGameConfig = {
  maintenanceMode: false,
  maintenanceMessage: 'Crownfall Arena is undergoing quick maintenance. Back soon!',
  announcementText: '',
  announcementLevel: 'info',
  dropRateMultiplier: 1,
  pityThresholdOverride: PITY_THRESHOLD,
};

export interface CardOverride {
  cardId: string;
  hpOverride: number;
  atkOverride: number;
  disabled: boolean;
}

export interface PackOverride {
  packId: string;
  costOverride: number;
  dropRateBoost: number;
  disabled: boolean;
}

export interface BanRecord {
  targetKey: string;
  displayName: string;
  reason: string;
  active: boolean;
  expiresAt: number; // 0 = permanent, otherwise epoch ms
  issuedBy: string;
}

export interface PlayerGrantRecord {
  grantId: string;
  targetKey: string;
  targetName: string;
  gold: number;
  shards: number;
  specialTokens?: number;
  cardId?: string;
  cardQty?: number;
  note: string;
  message?: string;
  kind?: 'gift' | 'wish';
  active: boolean;
  issuedBy: string;
  createdAtMs?: number;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  addedBy: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorEmail: string;
  target: string;
  details: string;
  createdAtMs: number;
}

export interface LiveRoomPlayerSummary {
  playerId: string;
  name: string;
  playerUid?: string;
  discordUserId?: string;
  leaderHp: number;
  connected: boolean;
}

export interface LiveRoomSummary {
  code: string;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  weather: string;
  turnNumber: number;
  players: LiveRoomPlayerSummary[];
  lastEvent: string;
}

export interface OnlinePlayerSummary {
  name: string;
  playerUid?: string;
  discordUserId?: string;
  sessions: number;
}

const UID_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generatePlayerUid(): string {
  const bytes = new Uint8Array(6);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < bytes.length; i += 1) {
    code += UID_CHARS[bytes[i] % UID_CHARS.length];
  }
  return `CF-${code}`;
}

export function isValidPlayerUid(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^CF-[A-Z0-9]{6}$/i.test(raw.trim());
}

export function normalizeTargetKey(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 72) || 'player';
}

export function normalizeGrantTargetKey(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (
    trimmed === 'all' ||
    trimmed === '@all' ||
    trimmed === 'everyone' ||
    trimmed === '@everyone' ||
    trimmed === 'all players' ||
    trimmed === 'all_players' ||
    trimmed === '*'
  ) {
    return 'all';
  }
  return normalizeTargetKey(raw);
}

export function isBanCurrentlyActive(ban: BanRecord | null | undefined, nowMs = Date.now()): boolean {
  if (!ban || !ban.active) return false;
  if (ban.expiresAt > 0 && nowMs >= ban.expiresAt) return false;
  return true;
}

export function getEffectiveCardStats(
  card: GameCard,
  level = 1,
  overrides?: Record<string, CardOverride>
): { hp: number; atk: number; disabled: boolean } {
  const clamped = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  const ov = overrides?.[card.id];
  const baseHp = getCardMaxHp(card, clamped);
  const baseAtk = getCardAttackPower(card, clamped);
  if (!ov) {
    return { hp: baseHp, atk: baseAtk, disabled: false };
  }
  const hp =
    ov.hpOverride > 0 && card.kind === 'Creature'
      ? Math.round(ov.hpOverride * (1 + (clamped - 1) * 0.16))
      : baseHp;
  const atk =
    ov.atkOverride > 0 && card.kind === 'Creature'
      ? Math.round(ov.atkOverride * (1 + (clamped - 1) * 0.16))
      : baseAtk;
  return { hp, atk, disabled: Boolean(ov.disabled) };
}

export function getEffectivePackConfig(
  pack: BoosterPackDef,
  globalConfig: LiveGameConfig,
  packOverrides?: Record<string, PackOverride>
): { cost: number; chaseChance: number; pityThreshold: number; disabled: boolean } {
  const ov = packOverrides?.[pack.id];
  const baseCost = ov && ov.costOverride > 0 ? ov.costOverride : pack.cost;
  const boost = ov ? ov.dropRateBoost : 0;
  const chaseChance = Math.min(1, 0.48 * (globalConfig.dropRateMultiplier || 1) + boost);
  const pityThreshold = Math.max(1, Math.min(10, globalConfig.pityThresholdOverride || PITY_THRESHOLD));
  return {
    cost: baseCost,
    chaseChance,
    pityThreshold,
    disabled: Boolean(ov?.disabled),
  };
}
