export type DiscordChannelCategory = 'info' | 'studio' | 'premium';

export type DiscordChannelKey =
  | 'announces'
  | 'latestUpdates'
  | 'changelog'
  | 'gameInfo'
  | 'officialLinks'
  | 'rules'
  | 'features'
  | 'upcomingFeatures'
  | 'gameStatus'
  | 'developmentRoadmap'
  | 'premiumAnnouncements'
  | 'premiumBenefits'
  | 'premiumPlans'
  | 'premiumSupport'
  | 'premiumMembers';

export type DiscordPanelKey =
  | 'gameInfo'
  | 'officialLinks'
  | 'rules'
  | 'features'
  | 'upcomingFeatures'
  | 'developmentRoadmap'
  | 'premiumBenefits'
  | 'premiumPlans'
  | 'premiumSupport';

export type DiscordAnnouncementChannelKey =
  | 'announces'
  | 'latestUpdates'
  | 'changelog'
  | 'premiumAnnouncements';

export interface DiscordChannelMeta {
  key: DiscordChannelKey;
  category: DiscordChannelCategory;
  categoryLabel: string;
  discordName: string;
  slugHints: string[];
  purpose: string;
  isPanel?: boolean;
  isAnnouncement?: boolean;
}

export const DISCORD_CATEGORY_LABELS: Record<DiscordChannelCategory, string> = {
  info: 'Crownfall Info',
  studio: 'Crownfall Studio',
  premium: 'Crownfall Premium',
};

export const DISCORD_OFFICIAL_CHANNELS: DiscordChannelMeta[] = [
  // Crownfall Info
  {
    key: 'announces',
    category: 'info',
    categoryLabel: 'Crownfall Info',
    discordName: 'announces',
    slugHints: ['announces', 'announcements', 'announce'],
    purpose: 'Server-wide events and official notices',
    isAnnouncement: true,
  },
  {
    key: 'latestUpdates',
    category: 'info',
    categoryLabel: 'Crownfall Info',
    discordName: 'latest-updates',
    slugHints: ['latest-updates', 'latestupdates', 'updates'],
    purpose: 'New releases and feature highlights',
    isAnnouncement: true,
  },
  {
    key: 'changelog',
    category: 'info',
    categoryLabel: 'Crownfall Info',
    discordName: 'changelog',
    slugHints: ['changelog', 'patch-notes', 'changes'],
    purpose: 'Versioned balance and bug-fix notes',
    isAnnouncement: true,
  },
  {
    key: 'gameInfo',
    category: 'info',
    categoryLabel: 'Crownfall Info',
    discordName: 'game-info',
    slugHints: ['game-info', 'gameinfo', 'about'],
    purpose: 'Permanent Crownfall overview panel',
    isPanel: true,
  },
  {
    key: 'officialLinks',
    category: 'info',
    categoryLabel: 'Crownfall Info',
    discordName: 'official-links',
    slugHints: ['official-links', 'officiallinks', 'links'],
    purpose: 'Verified links, Privacy Policy, and Terms',
    isPanel: true,
  },
  {
    key: 'rules',
    category: 'info',
    categoryLabel: 'Crownfall Info',
    discordName: 'rules',
    slugHints: ['rules', 'server-rules'],
    purpose: 'Official community rules panel',
    isPanel: true,
  },

  // Crownfall Studio
  {
    key: 'features',
    category: 'studio',
    categoryLabel: 'Crownfall Studio',
    discordName: 'features',
    slugHints: ['features'],
    purpose: 'Core gameplay features showcase',
    isPanel: true,
  },
  {
    key: 'upcomingFeatures',
    category: 'studio',
    categoryLabel: 'Crownfall Studio',
    discordName: 'upcoming-features',
    slugHints: ['upcoming-features', 'upcomingfeatures', 'upcoming'],
    purpose: 'Preview of features currently in work',
    isPanel: true,
  },
  {
    key: 'gameStatus',
    category: 'studio',
    categoryLabel: 'Crownfall Studio',
    discordName: 'game-status',
    slugHints: ['game-status', 'gamestatus', 'status'],
    purpose: 'Single auto-edited live status card',
  },
  {
    key: 'developmentRoadmap',
    category: 'studio',
    categoryLabel: 'Crownfall Studio',
    discordName: 'development-roadmap',
    slugHints: ['development-roadmap', 'roadmap'],
    purpose: 'Long-term development roadmap',
    isPanel: true,
  },

  // Crownfall Premium
  {
    key: 'premiumAnnouncements',
    category: 'premium',
    categoryLabel: 'Crownfall Premium',
    discordName: 'premium-announcements',
    slugHints: ['premium-announcements', 'premiumannouncements'],
    purpose: 'News for Crownfall Premium members',
    isAnnouncement: true,
  },
  {
    key: 'premiumBenefits',
    category: 'premium',
    categoryLabel: 'Crownfall Premium',
    discordName: 'premium-benefits',
    slugHints: ['premium-benefits', 'premiumbenefits', 'benefits'],
    purpose: 'Perks, cosmetics, and benefits panel',
    isPanel: true,
  },
  {
    key: 'premiumPlans',
    category: 'premium',
    categoryLabel: 'Crownfall Premium',
    discordName: 'premium-plans',
    slugHints: ['premium-plans', 'premiumplans', 'plans'],
    purpose: 'Plans and how to request Premium',
    isPanel: true,
  },
  {
    key: 'premiumSupport',
    category: 'premium',
    categoryLabel: 'Crownfall Premium',
    discordName: 'premium-support',
    slugHints: ['premium-support', 'premiumsupport'],
    purpose: 'How to get Premium help safely',
    isPanel: true,
  },
  {
    key: 'premiumMembers',
    category: 'premium',
    categoryLabel: 'Crownfall Premium',
    discordName: 'premium-members',
    slugHints: ['premium-members', 'premiummembers', 'members'],
    purpose: 'Automatic new Premium member shoutouts',
  },
];

export const DISCORD_CHANNEL_BY_KEY: Record<DiscordChannelKey, DiscordChannelMeta> =
  Object.fromEntries(DISCORD_OFFICIAL_CHANNELS.map((c) => [c.key, c])) as Record<
    DiscordChannelKey,
    DiscordChannelMeta
  >;

export const DISCORD_PANEL_KEYS: DiscordPanelKey[] = [
  'gameInfo',
  'officialLinks',
  'rules',
  'features',
  'upcomingFeatures',
  'developmentRoadmap',
  'premiumBenefits',
  'premiumPlans',
  'premiumSupport',
];

export const DISCORD_ANNOUNCEMENT_KEYS: DiscordAnnouncementChannelKey[] = [
  'announces',
  'latestUpdates',
  'changelog',
  'premiumAnnouncements',
];

export interface DiscordBotLogEntry {
  id: string;
  atMs: number;
  action: string;
  channelKey?: DiscordChannelKey;
  ok: boolean;
  summary: string;
}

export interface DiscordOfficialConfig {
  autoUpdateStatus: boolean;
  autoPostPremium: boolean;
  mirrorBroadcasts: boolean;
  channels: Partial<Record<DiscordChannelKey, string>>;
  statusMessageId: string | null;
  panelMessageIds: Partial<Record<DiscordPanelKey, string>>;
  lastStatusUpdateMs: number | null;
  lastAutoDetectMs: number | null;
  recentLogs: DiscordBotLogEntry[];
}

export interface DiscordOfficialStatusResponse {
  botTokenConfigured: boolean;
  officialGuildIdConfigured: boolean;
  officialGuildIdMasked: string;
  ready: boolean;
  config: DiscordOfficialConfig;
  liveStats: {
    maintenanceMode: boolean;
    activePlayers: number;
    activeRooms: number;
    activeGuildWars: number;
  };
}

export interface DiscordPanelTemplate {
  key: DiscordPanelKey;
  title: string;
  description: string;
  color: number;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
}

export const DISCORD_OFFICIAL_LINKS = {
  privacyPolicy: 'https://lisahere0110-max.github.io/Crownfalloffical/docs/privacy.html',
  termsOfService: 'https://lisahere0110-max.github.io/Crownfalloffical/docs/terms.html',
  githubRepo: 'https://github.com/lisahere0110-max/Crownfalloffical',
};

export const DISCORD_PANEL_TEMPLATES: Record<DiscordPanelKey, DiscordPanelTemplate> = {
  gameInfo: {
    key: 'gameInfo',
    title: 'Welcome to Crownfall',
    description:
      'Crownfall is a collectible 3-lane tactical card battler built for Discord Activities and mobile touch play. Collect cards, evolve units mid-battle, open elemental booster packs, join Guild Wars, and duel friends live.',
    color: 0xf59e0b,
    fields: [
      { name: 'Core Gameplay', value: '3 lanes, Energy growth (2 to 6), Stage 1 & EX evolutions, 20-element advantages.', inline: false },
      { name: 'Modes', value: 'Solo AI Bots, Live PvP Room Codes, and 24-hour Guild vs Guild Wars.', inline: true },
      { name: 'Progression', value: 'Booster packs, card upgrades (Lv. 1–5), daily quests, and Guild Treasuries.', inline: true },
    ],
  },
  officialLinks: {
    key: 'officialLinks',
    title: 'Crownfall Official Links',
    description: 'Use only the verified links below for Crownfall documentation and legal pages.',
    color: 0x38bdf8,
    fields: [
      { name: 'Privacy Policy', value: `[Read Privacy Policy](${DISCORD_OFFICIAL_LINKS.privacyPolicy})`, inline: true },
      { name: 'Terms of Service', value: `[Read Terms of Service](${DISCORD_OFFICIAL_LINKS.termsOfService})`, inline: true },
      { name: 'GitHub Repository', value: `[View Official Repo](${DISCORD_OFFICIAL_LINKS.githubRepo})`, inline: false },
    ],
  },
  rules: {
    key: 'rules',
    title: 'Crownfall Support Server Rules',
    description: 'Please follow these rules to keep our community friendly, fair, and safe for everyone.',
    color: 0x10b981,
    fields: [
      { name: '1. Be Respectful', value: 'No harassment, hate speech, personal attacks, or spamming.', inline: false },
      { name: '2. Keep It Safe', value: 'Never share passwords, tokens, payment details, or private info in public channels.', inline: false },
      { name: '3. Fair Play', value: 'Exploits, cheating, win-trading, or impersonating staff will lead to moderation action.', inline: false },
      { name: '4. Discord Terms', value: 'Follow Discord’s Terms of Service and Community Guidelines at all times.', inline: false },
    ],
  },
  features: {
    key: 'features',
    title: 'Crownfall Features',
    description: 'Everything playable right now inside Crownfall.',
    color: 0xf59e0b,
    fields: [
      { name: 'Battle & PvP', value: 'Fast 3-lane battles with Solo AI challengers and live PvP room codes.', inline: true },
      { name: 'Pack Opening', value: '8 elemental booster series with pity protection and holographic foil tilt.', inline: true },
      { name: 'Guilds & Wars', value: 'Create or join Guilds, donate to the Treasury, and wager Treasury Coins in Guild Wars.', inline: false },
      { name: 'Playable Guide', value: 'Interactive starter setup with name selection, starter ace picker, and guided tasks.', inline: false },
    ],
  },
  upcomingFeatures: {
    key: 'upcomingFeatures',
    title: 'Upcoming Features',
    description: 'Features currently being designed and tested by the Crownfall team.',
    color: 0xa78bfa,
    fields: [
      { name: 'Seasonal Card Drops', value: 'New themed card series and limited-time collection events.', inline: false },
      { name: 'Deeper Guild Tools', value: 'Expanded Guild rankings, war history highlights, and team milestones.', inline: false },
      { name: 'Balance & Polish', value: 'Ongoing card balance tuning and UI improvements based on player feedback.', inline: false },
    ],
  },
  developmentRoadmap: {
    key: 'developmentRoadmap',
    title: 'Crownfall Development Roadmap',
    description: 'Our phased plan for growing Crownfall with community feedback.',
    color: 0x38bdf8,
    fields: [
      { name: 'Phase 1 · Live', value: 'Core 3-lane battler, booster packs, deck binder, live PvP, and legal documentation.', inline: false },
      { name: 'Phase 2 · Active', value: 'Guild War Treasury wagers, handcrafted typography, playable new-player guide, and official server automation.', inline: false },
      { name: 'Phase 3 · Planned', value: 'Ranked seasonal ladders, new elemental expansions, and community tournaments.', inline: false },
    ],
  },
  premiumBenefits: {
    key: 'premiumBenefits',
    title: 'Crownfall Premium Benefits',
    description: 'Supporters with Crownfall Premium unlock exclusive cosmetic identity upgrades across the app.',
    color: 0xe879f9,
    fields: [
      { name: 'Profile Cosmetics', value: 'Custom profile titles, exclusive banners, animated frames, and companion pets.', inline: false },
      { name: 'Pinned Showcase Card', value: 'Highlight your favorite card right on your Home Hub and PvP profile.', inline: false },
      { name: 'Official Recognition', value: 'Instant shoutout inside #premium-members when your Premium access is activated.', inline: false },
    ],
  },
  premiumPlans: {
    key: 'premiumPlans',
    title: 'Crownfall Premium Plans',
    description: 'Premium is activated directly by the Crownfall team via your permanent Player UID.',
    color: 0xfbbf24,
    fields: [
      { name: 'How to Request', value: 'Open the in-app **Support → Buy Premium** tab with your permanent Crownfall UID.', inline: false },
      { name: 'Important Note', value: 'Official staff will never ask for your password or Discord login token.', inline: false },
    ],
  },
  premiumSupport: {
    key: 'premiumSupport',
    title: 'Premium Support',
    description: 'Need help with your Premium status, UID lookup, or cosmetic perks?',
    color: 0x38bdf8,
    fields: [
      { name: 'In-App Ticket', value: 'Open **Support** inside Crownfall and include your Player UID.', inline: true },
      { name: 'Response Check', value: 'Staff review tickets directly from the Crownfall Moderation Console.', inline: true },
    ],
  },
};

export function createDefaultDiscordOfficialConfig(): DiscordOfficialConfig {
  return {
    autoUpdateStatus: true,
    autoPostPremium: true,
    mirrorBroadcasts: false,
    channels: {},
    statusMessageId: null,
    panelMessageIds: {},
    lastStatusUpdateMs: null,
    lastAutoDetectMs: null,
    recentLogs: [],
  };
}

/**
 * Strips decorative Discord prefixes like `◈・`, emojis, and extra punctuation
 * so channel names like `◈・game-status` normalize cleanly to `game-status`.
 */
const DISCORD_SMALL_CAPS_MAP: Record<string, string> = {
  'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ꜰ': 'f', 'ғ': 'f', 'ɢ': 'g',
  'ʜ': 'h', 'ɪ': 'i', 'ı': 'i', 'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n',
  'ᴏ': 'o', 'ᴘ': 'p', 'ǫ': 'q', 'ꞯ': 'q', 'ʀ': 'r', 'ꜱ': 's', 'ᴛ': 't', 'ᴜ': 'u',
  'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z', 'ℓ': 'l', 'ƒ': 'f',
  'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'n', 'ο': 'o', 'ρ': 'p', 'τ': 't',
  'υ': 'u', 'χ': 'x',
  'а': 'a', 'е': 'e', 'і': 'i', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x',
};

export function normalizeDiscordChannelName(raw: string): string {
  const folded = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let mapped = '';
  for (const ch of folded) {
    mapped += DISCORD_SMALL_CAPS_MAP[ch] ?? ch;
  }
  return mapped
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function isValidDiscordSnowflake(value: string): boolean {
  return /^\d{17,20}$/.test(value.trim());
}
