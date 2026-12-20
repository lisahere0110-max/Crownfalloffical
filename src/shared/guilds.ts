export type GuildRole = 'leader' | 'co_leader' | 'elder' | 'member';
export type GuildJoinPolicy = 'open' | 'request';
export type GuildCrestId =
  | 'crimson_blade'
  | 'azure_shield'
  | 'gold_crown'
  | 'emerald_stag'
  | 'violet_phoenix'
  | 'obsidian_wolf';

export type GuildApplicationStatus = 'pending' | 'approved' | 'rejected';
export type GuildWarBattleType = 'pvp';

export interface GuildCrestDef {
  id: GuildCrestId;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  rimHex: string;
  bgClass: string;
}

export const GUILD_CRESTS: readonly GuildCrestDef[] = [
  {
    id: 'crimson_blade',
    label: 'Crimson Blade',
    primaryHex: '#e11d48',
    secondaryHex: '#fbbf24',
    rimHex: '#fda4af',
    bgClass: 'from-rose-900/70 to-slate-950 border-rose-400/45',
  },
  {
    id: 'azure_shield',
    label: 'Azure Bastion',
    primaryHex: '#0284c7',
    secondaryHex: '#7dd3fc',
    rimHex: '#bae6fd',
    bgClass: 'from-sky-900/70 to-slate-950 border-sky-400/45',
  },
  {
    id: 'gold_crown',
    label: 'Sovereign Gold',
    primaryHex: '#d97706',
    secondaryHex: '#fde68a',
    rimHex: '#fcd34d',
    bgClass: 'from-amber-800/70 to-slate-950 border-amber-400/50',
  },
  {
    id: 'emerald_stag',
    label: 'Emerald Ward',
    primaryHex: '#059669',
    secondaryHex: '#6ee7b7',
    rimHex: '#a7f3d0',
    bgClass: 'from-emerald-900/70 to-slate-950 border-emerald-400/45',
  },
  {
    id: 'violet_phoenix',
    label: 'Astral Phoenix',
    primaryHex: '#7c3aed',
    secondaryHex: '#f472b6',
    rimHex: '#ddd6fe',
    bgClass: 'from-violet-900/70 to-slate-950 border-violet-400/45',
  },
  {
    id: 'obsidian_wolf',
    label: 'Obsidian Fang',
    primaryHex: '#334155',
    secondaryHex: '#fb923c',
    rimHex: '#cbd5e1',
    bgClass: 'from-slate-800/80 to-slate-950 border-slate-400/45',
  },
] as const;

export const GUILD_CREST_BY_ID: Record<GuildCrestId, GuildCrestDef> = Object.fromEntries(
  GUILD_CRESTS.map((c) => [c.id, c])
) as Record<GuildCrestId, GuildCrestDef>;

export interface GuildLevelDef {
  level: number;
  maxMembers: number;
  bonusWinGold: number;
  warRewardMultiplier: number;
  upgradeCostCoins: number;
  upgradeCostShards: number;
}

export const GUILD_LEVELS: readonly GuildLevelDef[] = [
  { level: 1, maxMembers: 15, bonusWinGold: 5, warRewardMultiplier: 1.0, upgradeCostCoins: 300, upgradeCostShards: 100 },
  { level: 2, maxMembers: 18, bonusWinGold: 8, warRewardMultiplier: 1.1, upgradeCostCoins: 600, upgradeCostShards: 220 },
  { level: 3, maxMembers: 21, bonusWinGold: 12, warRewardMultiplier: 1.2, upgradeCostCoins: 1000, upgradeCostShards: 360 },
  { level: 4, maxMembers: 24, bonusWinGold: 16, warRewardMultiplier: 1.3, upgradeCostCoins: 1500, upgradeCostShards: 520 },
  { level: 5, maxMembers: 27, bonusWinGold: 20, warRewardMultiplier: 1.4, upgradeCostCoins: 2200, upgradeCostShards: 750 },
  { level: 6, maxMembers: 30, bonusWinGold: 24, warRewardMultiplier: 1.5, upgradeCostCoins: 3000, upgradeCostShards: 1000 },
  { level: 7, maxMembers: 33, bonusWinGold: 28, warRewardMultiplier: 1.65, upgradeCostCoins: 4000, upgradeCostShards: 1350 },
  { level: 8, maxMembers: 36, bonusWinGold: 33, warRewardMultiplier: 1.8, upgradeCostCoins: 5200, upgradeCostShards: 1750 },
  { level: 9, maxMembers: 38, bonusWinGold: 38, warRewardMultiplier: 1.9, upgradeCostCoins: 6800, upgradeCostShards: 2300 },
  { level: 10, maxMembers: 40, bonusWinGold: 45, warRewardMultiplier: 2.0, upgradeCostCoins: 0, upgradeCostShards: 0 },
] as const;

export const MAX_GUILD_LEVEL = 10;

export function getGuildLevelDef(level: number): GuildLevelDef {
  const clamped = Math.max(1, Math.min(MAX_GUILD_LEVEL, Math.floor(level) || 1));
  return GUILD_LEVELS[clamped - 1];
}

export const GUILD_ROLE_LABELS: Record<GuildRole, string> = {
  leader: 'Leader',
  co_leader: 'Co-Leader',
  elder: 'Elder',
  member: 'Member',
};

export function getRoleRank(role: GuildRole): number {
  if (role === 'leader') return 4;
  if (role === 'co_leader') return 3;
  if (role === 'elder') return 2;
  return 1;
}

export function isOfficerRole(role: GuildRole | null | undefined): boolean {
  return role === 'leader' || role === 'co_leader' || role === 'elder';
}

export function isLeadershipRole(role: GuildRole | null | undefined): boolean {
  return role === 'leader' || role === 'co_leader';
}

export interface GuildMemberRecord {
  playerUid: string;
  name: string;
  discordUserId?: string;
  role: GuildRole;
  donatedCoins: number;
  donatedShards: number;
  warPoints: number;
  warStars: number;
  joinedAtMs: number;
}

export interface GuildJoinRequestRecord {
  playerUid: string;
  name: string;
  discordUserId?: string;
  message: string;
  createdAtMs: number;
}

export interface GuildFeedEntry {
  id: string;
  kind: 'chat' | 'system' | 'treasury' | 'war';
  senderName: string;
  senderRole?: GuildRole;
  text: string;
  createdAtMs: number;
}

export interface GuildTreasury {
  coins: number;
  shards: number;
  totalCoinsDonated: number;
  totalShardsDonated: number;
}

export interface GuildRecord {
  guildId: string;
  name: string;
  tag: string;
  crestId: GuildCrestId;
  motto: string;
  joinPolicy: GuildJoinPolicy;
  level: number;
  trophies: number;
  warsWon: number;
  warsPlayed: number;
  treasury: GuildTreasury;
  members: GuildMemberRecord[];
  joinRequests: GuildJoinRequestRecord[];
  feed: GuildFeedEntry[];
  activeWarId: string | null;
  createdByUid: string;
  createdByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GuildSummary {
  guildId: string;
  name: string;
  tag: string;
  crestId: GuildCrestId;
  motto: string;
  joinPolicy: GuildJoinPolicy;
  level: number;
  maxMembers: number;
  memberCount: number;
  trophies: number;
  warsWon: number;
  warsPlayed: number;
  treasuryCoins: number;
  treasuryShards: number;
  leaderName: string;
  inWar: boolean;
  hasRequestedJoin?: boolean;
}

export interface GuildApplicationRecord {
  applicationId: string;
  applicantUid: string;
  applicantName: string;
  discordUserId?: string;
  guildName: string;
  guildTag: string;
  crestId: GuildCrestId;
  motto: string;
  joinPolicy: GuildJoinPolicy;
  status: GuildApplicationStatus;
  adminNote?: string;
  reviewedBy?: string;
  createdGuildId?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GuildWarContributor {
  playerUid: string;
  name: string;
  points: number;
  stars: number;
  wins: number;
}

export interface GuildWarSide {
  guildId: string;
  guildName: string;
  guildTag: string;
  crestId: GuildCrestId;
  guildLevel: number;
  isNpc: boolean;
  stars: number;
  points: number;
  battlesWon: number;
  contributors: Record<string, GuildWarContributor>;
}

export type GuildWarStakeTier = 'standard' | 'silver' | 'gold';

export interface GuildWarStakeDef {
  id: GuildWarStakeTier;
  label: string;
  treasuryCoinsCost: number;
  treasuryShardsCost: number;
  winCoinsPerMember: number;
  winShardsPerMember: number;
  participationCoins: number;
  participationShards: number;
}

export const GUILD_WAR_STAKES: readonly GuildWarStakeDef[] = [
  {
    id: 'standard',
    label: 'Standard Skirmish (Free)',
    treasuryCoinsCost: 0,
    treasuryShardsCost: 0,
    winCoinsPerMember: 150,
    winShardsPerMember: 60,
    participationCoins: 50,
    participationShards: 20,
  },
  {
    id: 'silver',
    label: 'Silver War Chest',
    treasuryCoinsCost: 250,
    treasuryShardsCost: 100,
    winCoinsPerMember: 280,
    winShardsPerMember: 120,
    participationCoins: 85,
    participationShards: 35,
  },
  {
    id: 'gold',
    label: 'Royal War Chest',
    treasuryCoinsCost: 600,
    treasuryShardsCost: 250,
    winCoinsPerMember: 500,
    winShardsPerMember: 220,
    participationCoins: 140,
    participationShards: 60,
  },
] as const;

export const GUILD_WAR_DURATION_MS = 24 * 60 * 60 * 1000;

export const WAR_BATTLE_SCORES: Record<
  GuildWarBattleType,
  { stars: number; points: number; label: string }
> = {
  pvp: { stars: 3, points: 45, label: 'Guild vs Guild PvP' },
};

export interface GuildWarChallengeRecord {
  challengeId: string;
  fromGuildId: string;
  fromGuildName: string;
  fromGuildTag: string;
  fromCrestId: GuildCrestId;
  fromLeaderName: string;
  toGuildId: string;
  toGuildName: string;
  toGuildTag: string;
  toCrestId: GuildCrestId;
  wagerCoins: number;
  wagerShards: number;
  durationHours: number;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  createdAtMs: number;
  expiresAtMs: number;
}

export interface GuildWarRecord {
  warId: string;
  status: 'active' | 'completed';
  stakeTier: GuildWarStakeTier | 'custom_wager';
  wagerCoins: number;
  wagerShards: number;
  totalPotCoins: number;
  totalPotShards: number;
  startedAtMs: number;
  endsAtMs: number;
  stakeCoins: number;
  stakeShards: number;
  winCoinsPerMember: number;
  winShardsPerMember: number;
  participationCoins: number;
  participationShards: number;
  challenger: GuildWarSide;
  opponent: GuildWarSide;
  winnerGuildId: string | null;
  claimedByUids: string[];
}

export interface GuildClientSnapshot {
  myGuild: GuildRecord | null;
  myApplication: GuildApplicationRecord | null;
  directory: GuildSummary[];
  activeWar: GuildWarRecord | null;
  recentWars: GuildWarRecord[];
  incomingChallenges: GuildWarChallengeRecord[];
  outgoingChallenge: GuildWarChallengeRecord | null;
}

export interface NpcRivalGuildDef {
  guildId: string;
  guildName: string;
  guildTag: string;
  crestId: GuildCrestId;
  basePacePoints: number;
  warriors: string[];
}

export const NPC_RIVAL_GUILDS: readonly NpcRivalGuildDef[] = [
  {
    guildId: 'npc_crimson_vanguard',
    guildName: 'Crimson Vanguard',
    guildTag: 'CRVN',
    crestId: 'crimson_blade',
    basePacePoints: 140,
    warriors: ['Pyre Commander', 'Ember Striker', 'Ashen Duelist'],
  },
  {
    guildId: 'npc_frost_bastion',
    guildName: 'Frostheart Bastion',
    guildTag: 'FRST',
    crestId: 'azure_shield',
    basePacePoints: 175,
    warriors: ['Glacier Warden', 'Tide Sentinel', 'Storm Weaver'],
  },
  {
    guildId: 'npc_obsidian_order',
    guildName: 'Obsidian Order',
    guildTag: 'OBSD',
    crestId: 'obsidian_wolf',
    basePacePoints: 215,
    warriors: ['Void Fang', 'Eclipse Hunter', 'Umbral Knight'],
  },
  {
    guildId: 'npc_astral_crown',
    guildName: 'Astral Crown',
    guildTag: 'ASTR',
    crestId: 'violet_phoenix',
    basePacePoints: 260,
    warriors: ['Celestial Ace', 'Nova Tactician', 'Starlight Sage'],
  },
];

export function normalizeGuildTag(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

export function normalizeGuildNameKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function formatWarCountdown(msRemaining: number): string {
  const safe = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
