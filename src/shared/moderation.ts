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
  grantPremium?: boolean;
  cardId?: string;
  cardQty?: number;
  note: string;
  message?: string;
  kind?: 'gift' | 'wish';
  active: boolean;
  issuedBy: string;
  createdAtMs?: number;
}

export type ProfileBannerId =
  | 'default'
  | 'starlight'
  | 'crimson'
  | 'aurum'
  | 'aurora'
  | 'blossom';

export type ProfileFrameId =
  | 'default'
  | 'golden_crown'
  | 'astral_ring'
  | 'crimson_edge'
  | 'frost_halo';

export type CompanionPetId =
  | 'none'
  | 'astral_kitsune'
  | 'ember_phoenix'
  | 'frost_owl'
  | 'void_spirit';

export interface PlayerProfileConfig {
  bannerId: ProfileBannerId;
  frameId: ProfileFrameId;
  title: string;
  bio: string;
  petId: CompanionPetId;
  showcaseCardId: string;
}

export const DEFAULT_PLAYER_PROFILE: PlayerProfileConfig = {
  bannerId: 'default',
  frameId: 'default',
  title: 'Duelist',
  bio: '',
  petId: 'none',
  showcaseCardId: '',
};

export interface ProfileBannerDef {
  id: ProfileBannerId;
  name: string;
  premiumOnly: boolean;
  gradientClass: string;
  borderClass: string;
  accentTextClass: string;
}

export const PROFILE_BANNERS: readonly ProfileBannerDef[] = [
  {
    id: 'default',
    name: 'Arena Slate',
    premiumOnly: false,
    gradientClass: 'from-slate-800/90 via-slate-900 to-slate-950',
    borderClass: 'border-white/15',
    accentTextClass: 'text-slate-300',
  },
  {
    id: 'starlight',
    name: 'Starlight Indigo',
    premiumOnly: true,
    gradientClass: 'from-indigo-900/90 via-violet-950 to-slate-950',
    borderClass: 'border-indigo-400/50',
    accentTextClass: 'text-indigo-200',
  },
  {
    id: 'crimson',
    name: 'Crimson Sovereign',
    premiumOnly: true,
    gradientClass: 'from-rose-900/90 via-red-950 to-slate-950',
    borderClass: 'border-rose-400/50',
    accentTextClass: 'text-rose-200',
  },
  {
    id: 'aurum',
    name: 'Golden Aurum',
    premiumOnly: true,
    gradientClass: 'from-amber-700/80 via-yellow-950 to-slate-950',
    borderClass: 'border-amber-400/60',
    accentTextClass: 'text-amber-200',
  },
  {
    id: 'aurora',
    name: 'Frost Aurora',
    premiumOnly: true,
    gradientClass: 'from-cyan-800/85 via-teal-950 to-slate-950',
    borderClass: 'border-cyan-300/50',
    accentTextClass: 'text-cyan-200',
  },
  {
    id: 'blossom',
    name: 'Sakura Twilight',
    premiumOnly: true,
    gradientClass: 'from-pink-800/85 via-fuchsia-950 to-slate-950',
    borderClass: 'border-pink-400/50',
    accentTextClass: 'text-pink-200',
  },
] as const;

export interface ProfileFrameDef {
  id: ProfileFrameId;
  name: string;
  premiumOnly: boolean;
  ringClass: string;
  glowClass: string;
}

export const PROFILE_FRAMES: readonly ProfileFrameDef[] = [
  {
    id: 'default',
    name: 'Standard Rim',
    premiumOnly: false,
    ringClass: 'border-2 border-white/20 bg-slate-900',
    glowClass: '',
  },
  {
    id: 'golden_crown',
    name: 'Royal Gold Halo',
    premiumOnly: true,
    ringClass: 'border-2 border-amber-300 bg-gradient-to-br from-amber-500/30 to-slate-950',
    glowClass: 'shadow-[0_0_22px_rgba(251,191,36,0.45)]',
  },
  {
    id: 'astral_ring',
    name: 'Astral Cosmos',
    premiumOnly: true,
    ringClass: 'border-2 border-fuchsia-400 bg-gradient-to-br from-indigo-500/35 to-slate-950',
    glowClass: 'shadow-[0_0_22px_rgba(192,132,252,0.45)]',
  },
  {
    id: 'crimson_edge',
    name: 'Crimson Crest',
    premiumOnly: true,
    ringClass: 'border-2 border-rose-400 bg-gradient-to-br from-rose-500/30 to-slate-950',
    glowClass: 'shadow-[0_0_22px_rgba(251,113,133,0.45)]',
  },
  {
    id: 'frost_halo',
    name: 'Frost Crystal',
    premiumOnly: true,
    ringClass: 'border-2 border-cyan-300 bg-gradient-to-br from-cyan-500/30 to-slate-950',
    glowClass: 'shadow-[0_0_22px_rgba(103,232,249,0.45)]',
  },
] as const;

export const PROFILE_TITLES = [
  { label: 'Duelist', premiumOnly: false },
  { label: 'Starlight Sovereign', premiumOnly: true },
  { label: 'Astral Tactician', premiumOnly: true },
  { label: 'Royal Collector', premiumOnly: true },
  { label: 'Crimson Ace', premiumOnly: true },
  { label: 'Frost Guardian', premiumOnly: true },
  { label: 'Crownfall VIP', premiumOnly: true },
] as const;

export interface CompanionPetDef {
  id: CompanionPetId;
  name: string;
  tagline: string;
  premiumOnly: boolean;
  accentHex: string;
  badgeClass: string;
}

export const COMPANION_PETS: readonly CompanionPetDef[] = [
  {
    id: 'none',
    name: 'No Companion',
    tagline: 'Solo duelist stance',
    premiumOnly: false,
    accentHex: '#94a3b8',
    badgeClass: 'border-white/15 text-slate-300 bg-slate-900/70',
  },
  {
    id: 'astral_kitsune',
    name: 'Astral Kitsune',
    tagline: 'Pack 1 Celestial Fox Companion',
    premiumOnly: true,
    accentHex: '#c084fc',
    badgeClass: 'border-fuchsia-400/50 text-fuchsia-200 bg-fuchsia-950/50',
  },
  {
    id: 'ember_phoenix',
    name: 'Ember Phoenix',
    tagline: 'Radiant Golden Flame Chick',
    premiumOnly: true,
    accentHex: '#fb923c',
    badgeClass: 'border-amber-400/50 text-amber-200 bg-amber-950/50',
  },
  {
    id: 'frost_owl',
    name: 'Frostling Owl',
    tagline: 'Winter Starlight Watcher',
    premiumOnly: true,
    accentHex: '#38bdf8',
    badgeClass: 'border-sky-400/50 text-sky-200 bg-sky-950/50',
  },
  {
    id: 'void_spirit',
    name: 'Shadow Wisp',
    tagline: 'Mystic Eclipse Familiar',
    premiumOnly: true,
    accentHex: '#34d399',
    badgeClass: 'border-emerald-400/50 text-emerald-200 bg-emerald-950/50',
  },
] as const;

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

export type TicketCategory = 'bug_report' | 'player_report' | 'ban_appeal' | 'buy_premium';
export type TicketStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';

export interface ModerationTicketRecord {
  ticketId: string;
  category: TicketCategory;
  status: TicketStatus;
  subject: string;
  message: string;
  senderName: string;
  senderUid: string;
  discordUserId?: string;
  contact?: string;
  targetPlayer?: string;
  subType?: string;
  createdAtMs: number;
  updatedAtMs?: number;
  handledBy?: string;
  adminNote?: string;
}

export const TICKET_CATEGORIES: readonly TicketCategory[] = [
  'bug_report',
  'player_report',
  'ban_appeal',
  'buy_premium',
];

export const TICKET_STATUSES: readonly TicketStatus[] = [
  'open',
  'in_review',
  'resolved',
  'dismissed',
];

export const PREMIUM_CONSOLE_PLANS = [
  {
    id: 'pack_1_companion',
    packNumber: 'Pack 1',
    name: 'Starlight Companion Pack',
    priceLabel: '₹29',
    highlights: 'Custom Profile customization + exclusive Astral Kitsune Pet.',
  },
  {
    id: 'pack_2_tokens',
    packNumber: 'Pack 2',
    name: 'Royal Token Pack',
    priceLabel: '₹69',
    highlights: 'Includes Pack 1 (Custom Profile + Astral Kitsune Pet) + 5 Premium Tokens.',
  },
  {
    id: 'pack_3_legend',
    packNumber: 'Pack 3',
    name: 'Crownfall Legend Pack',
    priceLabel: '₹149',
    highlights:
      'Includes Pack 1 & Pack 2 (Custom Profile + Astral Kitsune Pet + 5 Premium Tokens) + 1 Custom Card.',
  },
] as const;

export function generateTicketId(): string {
  const bytes = new Uint8Array(4);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `tkt_${Date.now()}_${suffix}`;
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
