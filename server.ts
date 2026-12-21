import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ARENA_WEATHERS,
  CARD_BY_ID,
  MAX_CARD_LEVEL,
  STARTER_DECK,
  getElementMultiplier,
  isSpecialCardId,
  isEventCardId,
  type ArenaWeather,
  type GameCard,
} from './src/shared/cards.ts';
import {
  DEFAULT_GAME_CONFIG,
  getEffectiveCardStats,
  isBanCurrentlyActive,
  isValidPlayerUid,
  normalizeGrantTargetKey,
  normalizeTargetKey,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  generateTicketId,
  type BanRecord,
  type CardOverride,
  type LiveGameConfig,
  type LiveRoomSummary,
  type ModerationTicketRecord,
  type OnlinePlayerSummary,
  type PackOverride,
  type PlayerGrantRecord,
  type TicketCategory,
  type TicketStatus,
} from './src/shared/moderation.ts';
import { getChristmasWishMail } from './src/shared/seasonal.ts';
import {
  GUILD_CREST_BY_ID,
  GUILD_WAR_DURATION_MS,
  GUILD_WAR_STAKES,
  MAX_GUILD_LEVEL,
  NPC_RIVAL_GUILDS,
  WAR_BATTLE_SCORES,
  getGuildLevelDef,
  getRoleRank,
  isLeadershipRole,
  isOfficerRole,
  normalizeGuildNameKey,
  normalizeGuildTag,
  type GuildApplicationRecord,
  type GuildClientSnapshot,
  type GuildCrestId,
  type GuildFeedEntry,
  type GuildJoinPolicy,
  type GuildMemberRecord,
  type GuildRecord,
  type GuildRole,
  type GuildSummary,
  type GuildWarBattleType,
  type GuildWarChallengeRecord,
  type GuildWarRecord,
  type GuildWarStakeTier,
} from './src/shared/guilds.ts';
import { renderLegalDocumentHtml } from './src/shared/legal.ts';
import {
  DISCORD_ANNOUNCEMENT_KEYS,
  DISCORD_CHANNEL_BY_KEY,
  DISCORD_OFFICIAL_CHANNELS,
  DISCORD_PANEL_KEYS,
  DISCORD_PANEL_TEMPLATES,
  createDefaultDiscordOfficialConfig,
  isValidDiscordSnowflake,
  normalizeDiscordChannelName,
  type DiscordAnnouncementChannelKey,
  type DiscordBotLogEntry,
  type DiscordChannelKey,
  type DiscordOfficialConfig,
  type DiscordOfficialStatusResponse,
  type DiscordPanelKey,
} from './src/shared/discordOfficial.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';
const MAX_LEADER_HP = 300;
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface LaneUnit {
  instanceId: string;
  cardId: string;
  level: number;
  hp: number;
  maxHp: number;
  atk: number;
  shield: number;
  burned: boolean;
}

interface PlayerBattleState {
  playerId: string;
  name: string;
  playerUid?: string;
  discordUserId?: string;
  connected: boolean;
  leaderHp: number;
  maxLeaderHp: number;
  mana: number;
  maxMana: number;
  deck: string[];
  hand: string[];
  cardLevels: Record<string, number>;
  lanes: [LaneUnit | null, LaneUnit | null, LaneUnit | null];
  turn2BonusEnergyPending?: boolean;
  pendingOpeningBurns?: number[];
}

interface RoomState {
  code: string;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  phase: 'OPENING_DEPLOY' | 'ALTERNATING';
  weather: ArenaWeather;
  roundNumber: number;
  turnNumber: number;
  activeTurnPlayerId: string;
  firstPlayerId: string | null;
  secondPlayerId: string | null;
  openingLockedIds: string[];
  winnerId: string | null;
  lastEvent: string;
  players: [PlayerBattleState, PlayerBattleState | null];
}

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  playerName: string;
  playerUid: string | null;
  discordUserId: string | null;
  roomCode: string | null;
}

interface AdminRequest extends Request {
  adminActor?: string;
}

const BOOTSTRAP_OWNER_EMAIL = 'lisahere0110@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseRuntimeConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function loadFirebaseRuntimeConfig(): FirebaseRuntimeConfig {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      return {
        projectId:
          typeof parsed.projectId === 'string' && parsed.projectId.trim()
            ? parsed.projectId.trim()
            : (process.env.FIREBASE_PROJECT_ID || '').trim(),
        firestoreDatabaseId:
          typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
            ? parsed.firestoreDatabaseId.trim()
            : '(default)',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      };
    }
  } catch {
    // Fallback to env var below
  }
  return {
    projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
    firestoreDatabaseId: '(default)',
    apiKey: '',
  };
}

const FIREBASE_CFG = loadFirebaseRuntimeConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CFG.projectId;
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function mirrorTicketToFirestoreRest(record: ModerationTicketRecord): Promise<boolean> {
  if (!FIREBASE_CFG.projectId || !FIREBASE_CFG.apiKey) return false;
  const dbId = FIREBASE_CFG.firestoreDatabaseId || '(default)';
  const docName = `projects/${FIREBASE_CFG.projectId}/databases/${dbId}/documents/moderation_tickets/${record.ticketId}`;
  const fields: Record<string, { stringValue: string }> = {
    ticketId: { stringValue: record.ticketId },
    category: { stringValue: record.category },
    status: { stringValue: 'open' },
    subject: { stringValue: record.subject },
    message: { stringValue: record.message },
    senderName: { stringValue: record.senderName },
    senderUid: { stringValue: record.senderUid },
  };
  if (record.discordUserId) fields.discordUserId = { stringValue: record.discordUserId };
  if (record.contact) fields.contact = { stringValue: record.contact };
  if (record.targetPlayer) fields.targetPlayer = { stringValue: record.targetPlayer };
  if (record.subType) fields.subType = { stringValue: record.subType };

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_CFG.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:commit?key=${encodeURIComponent(
    FIREBASE_CFG.apiKey
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        writes: [
          {
            update: { name: docName, fields },
            currentDocument: { exists: false },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
      }),
    });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const rooms = new Map<string, RoomState>();
const sessions = new Map<WebSocket, ClientSession>();

// === AUTHORITATIVE SERVER LIVE MODERATION STATE ===
let serverGameConfig: LiveGameConfig = { ...DEFAULT_GAME_CONFIG };
let serverCardOverrides: Record<string, CardOverride> = {};
let serverPackOverrides: Record<string, PackOverride> = {};
const serverBans = new Map<string, BanRecord>();
const serverGrants = new Map<string, PlayerGrantRecord>();
const serverTickets = new Map<string, ModerationTicketRecord>();
const ticketSubmitAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_SERVER_TICKETS = 500;
let claimedPasscodeHash: { salt: string; hash: string } | null = null;
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

// === AUTHORITATIVE SERVER GUILD, TREASURY & 24H GUILD WAR STORE ===
const GUILD_DB_PATH = path.resolve(process.cwd(), '.crownfall-guilds-db.json');
const serverGuilds = new Map<string, GuildRecord>();
const serverGuildApplications = new Map<string, GuildApplicationRecord>();
const serverGuildWars = new Map<string, GuildWarRecord>();
const serverGuildChallenges = new Map<string, GuildWarChallengeRecord>();
const recordedWarMatchKeys = new Set<string>();

function loadGuildStateFromDisk(): void {
  try {
    if (!fs.existsSync(GUILD_DB_PATH)) return;
    const raw = fs.readFileSync(GUILD_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as {
      guilds?: GuildRecord[];
      applications?: GuildApplicationRecord[];
      wars?: GuildWarRecord[];
      challenges?: GuildWarChallengeRecord[];
    };
    if (Array.isArray(parsed.guilds)) {
      for (const g of parsed.guilds) {
        if (g && g.guildId) serverGuilds.set(g.guildId, g);
      }
    }
    if (Array.isArray(parsed.applications)) {
      for (const a of parsed.applications) {
        if (a && a.applicationId) serverGuildApplications.set(a.applicationId, a);
      }
    }
    if (Array.isArray(parsed.wars)) {
      for (const w of parsed.wars) {
        if (w && w.warId) serverGuildWars.set(w.warId, w);
      }
    }
    if (Array.isArray(parsed.challenges)) {
      for (const c of parsed.challenges) {
        if (c && c.challengeId) serverGuildChallenges.set(c.challengeId, c);
      }
    }
  } catch {
    // Start cleanly if no snapshot or invalid JSON
  }
}

function saveGuildStateToDisk(): void {
  try {
    const payload = JSON.stringify({
      guilds: Array.from(serverGuilds.values()),
      applications: Array.from(serverGuildApplications.values()).slice(-200),
      wars: Array.from(serverGuildWars.values()).slice(-100),
      challenges: Array.from(serverGuildChallenges.values()).slice(-100),
    });
    fs.writeFileSync(GUILD_DB_PATH, payload, 'utf8');
  } catch {
    // Ignore read-only filesystem or disk quota errors
  }
}

loadGuildStateFromDisk();

// === OFFICIAL CROWNFALL SUPPORT DISCORD BOT CONTROLLER ===
const DISCORD_OFFICIAL_DB_PATH = path.resolve(process.cwd(), '.crownfall-discord-official.json');
const DISCORD_API_BASE = 'https://discord.com/api/v10';
let discordOfficialConfig: DiscordOfficialConfig = createDefaultDiscordOfficialConfig();

function loadDiscordOfficialConfig(): void {
  try {
    if (!fs.existsSync(DISCORD_OFFICIAL_DB_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(DISCORD_OFFICIAL_DB_PATH, 'utf8')) as Partial<DiscordOfficialConfig>;
    const defaults = createDefaultDiscordOfficialConfig();
    const safeChannels: Partial<Record<DiscordChannelKey, string>> = {};
    if (raw.channels && typeof raw.channels === 'object') {
      for (const meta of DISCORD_OFFICIAL_CHANNELS) {
        const val = (raw.channels as Record<string, unknown>)[meta.key];
        if (typeof val === 'string' && isValidDiscordSnowflake(val)) {
          safeChannels[meta.key] = val.trim();
        }
      }
    }
    const safePanels: Partial<Record<DiscordPanelKey, string>> = {};
    if (raw.panelMessageIds && typeof raw.panelMessageIds === 'object') {
      for (const key of DISCORD_PANEL_KEYS) {
        const val = (raw.panelMessageIds as Record<string, unknown>)[key];
        if (typeof val === 'string' && isValidDiscordSnowflake(val)) {
          safePanels[key] = val.trim();
        }
      }
    }
    discordOfficialConfig = {
      autoUpdateStatus: raw.autoUpdateStatus !== false,
      autoPostPremium: raw.autoPostPremium !== false,
      mirrorBroadcasts: Boolean(raw.mirrorBroadcasts),
      channels: safeChannels,
      statusMessageId:
        typeof raw.statusMessageId === 'string' && isValidDiscordSnowflake(raw.statusMessageId)
          ? raw.statusMessageId.trim()
          : null,
      panelMessageIds: safePanels,
      lastStatusUpdateMs:
        typeof raw.lastStatusUpdateMs === 'number' && raw.lastStatusUpdateMs > 0
          ? raw.lastStatusUpdateMs
          : null,
      lastAutoDetectMs:
        typeof raw.lastAutoDetectMs === 'number' && raw.lastAutoDetectMs > 0
          ? raw.lastAutoDetectMs
          : null,
      recentLogs: Array.isArray(raw.recentLogs) ? raw.recentLogs.slice(0, 30) : defaults.recentLogs,
    };
  } catch {
    discordOfficialConfig = createDefaultDiscordOfficialConfig();
  }
}

function saveDiscordOfficialConfig(): void {
  try {
    fs.writeFileSync(DISCORD_OFFICIAL_DB_PATH, JSON.stringify(discordOfficialConfig), 'utf8');
  } catch {
    // Ignore read-only filesystem errors
  }
}

loadDiscordOfficialConfig();

function appendDiscordBotLog(
  action: string,
  ok: boolean,
  summary: string,
  channelKey?: DiscordChannelKey
): void {
  const entry: DiscordBotLogEntry = {
    id: crypto.randomUUID(),
    atMs: Date.now(),
    action: action.slice(0, 60),
    ...(channelKey ? { channelKey } : {}),
    ok,
    summary: summary.slice(0, 220),
  };
  discordOfficialConfig.recentLogs = [entry, ...discordOfficialConfig.recentLogs].slice(0, 30);
  saveDiscordOfficialConfig();
}

function getOfficialDiscordCreds(): { token: string; guildId: string; ready: boolean } {
  const token = stripWrappingQuotes(process.env.DISCORD_BOT_TOKEN ?? '');
  const guildId = stripWrappingQuotes(process.env.OFFICIAL_DISCORD_GUILD_ID ?? '');
  return {
    token,
    guildId,
    ready: Boolean(token && isValidDiscordSnowflake(guildId)),
  };
}

function maskGuildId(guildId: string): string {
  if (!guildId) return '';
  if (guildId.length <= 8) return '••••';
  return `${guildId.slice(0, 4)}••••${guildId.slice(-4)}`;
}

async function discordApiRequest<T>(
  endpoint: string,
  options: { method?: string; body?: unknown } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const { token, ready } = getOfficialDiscordCreds();
  if (!ready) {
    return {
      ok: false,
      status: 503,
      error: 'DISCORD_BOT_TOKEN or OFFICIAL_DISCORD_GUILD_ID is not configured on the server.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${DISCORD_API_BASE}${endpoint}`, {
      method: options.method ?? 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bot ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    let parsed: unknown = undefined;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = undefined;
    }
    if (!res.ok) {
      const msg =
        parsed && typeof parsed === 'object' && typeof (parsed as { message?: unknown }).message === 'string'
          ? (parsed as { message: string }).message
          : `Discord API returned HTTP ${res.status}`;
      return { ok: false, status: res.status, error: msg };
    }
    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : 'Unable to reach Discord API.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function verifyChannelBelongsToOfficialGuild(
  channelId: string
): Promise<{ ok: boolean; name?: string; error?: string }> {
  const cleanId = channelId.trim();
  if (!isValidDiscordSnowflake(cleanId)) {
    return { ok: false, error: 'Channel ID must be a 17–20 digit numeric Discord ID.' };
  }
  const { guildId, ready } = getOfficialDiscordCreds();
  if (!ready) {
    return { ok: false, error: 'Server bot credentials are not configured yet.' };
  }
  const check = await discordApiRequest<{ id: string; guild_id?: string; name?: string }>(
    `/channels/${cleanId}`
  );
  if (!check.ok || !check.data) {
    return { ok: false, error: check.error || 'Could not inspect that Discord channel.' };
  }
  if (check.data.guild_id !== guildId) {
    return {
      ok: false,
      error:
        'Blocked: that channel does not belong to your configured OFFICIAL_DISCORD_GUILD_ID server.',
    };
  }
  return { ok: true, name: check.data.name };
}

function getLiveDiscordStats() {
  let activeWars = 0;
  for (const w of serverGuildWars.values()) {
    if (w.status === 'active') activeWars += 1;
  }
  return {
    maintenanceMode: serverGameConfig.maintenanceMode,
    activePlayers: sessions.size,
    activeRooms: rooms.size,
    activeGuildWars: activeWars,
  };
}

function buildOfficialStatusResponse(): DiscordOfficialStatusResponse {
  const { token, guildId, ready } = getOfficialDiscordCreds();
  return {
    botTokenConfigured: Boolean(token),
    officialGuildIdConfigured: isValidDiscordSnowflake(guildId),
    officialGuildIdMasked: maskGuildId(guildId),
    ready,
    config: discordOfficialConfig,
    liveStats: getLiveDiscordStats(),
  };
}

async function upsertOfficialDiscordMessage(
  channelId: string,
  existingMessageId: string | null,
  embed: Record<string, unknown>
): Promise<{ ok: boolean; messageId?: string; edited?: boolean; error?: string }> {
  const verified = await verifyChannelBelongsToOfficialGuild(channelId);
  if (!verified.ok) return { ok: false, error: verified.error };

  if (existingMessageId && isValidDiscordSnowflake(existingMessageId)) {
    const edited = await discordApiRequest<{ id: string }>(
      `/channels/${channelId}/messages/${existingMessageId}`,
      { method: 'PATCH', body: { embeds: [embed] } }
    );
    if (edited.ok && edited.data?.id) {
      return { ok: true, messageId: edited.data.id, edited: true };
    }
    // If deleted (404), fall through to posting a fresh message
    if (edited.status !== 404) {
      return { ok: false, error: edited.error };
    }
  }

  const created = await discordApiRequest<{ id: string }>(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: { embeds: [embed] },
  });
  if (!created.ok || !created.data?.id) {
    return { ok: false, error: created.error };
  }
  return { ok: true, messageId: created.data.id, edited: false };
}

function buildLiveGameStatusEmbed(): Record<string, unknown> {
  const stats = getLiveDiscordStats();
  const statusLabel = stats.maintenanceMode ? 'Maintenance Mode' : 'Online & Operational';
  const description = stats.maintenanceMode
    ? serverGameConfig.maintenanceMessage || 'Crownfall is undergoing scheduled maintenance.'
    : 'All Crownfall game systems, PvP lobbies, and Guild Wars are running normally.';
  return {
    title: `Crownfall Live Status — ${statusLabel}`,
    description: description.slice(0, 400),
    color: stats.maintenanceMode ? 0xf43f5e : 0x10b981,
    fields: [
      { name: 'Active Players', value: String(stats.activePlayers), inline: true },
      { name: 'Live PvP Rooms', value: String(stats.activeRooms), inline: true },
      { name: 'Active Guild Wars', value: String(stats.activeGuildWars), inline: true },
    ],
    footer: { text: 'Crownfall Official Server · Auto-updated status' },
    timestamp: new Date().toISOString(),
  };
}

async function refreshOfficialLiveStatus(
  manual = false
): Promise<{ ok: boolean; edited?: boolean; error?: string }> {
  const { ready } = getOfficialDiscordCreds();
  if (!ready) {
    return { ok: false, error: 'Bot credentials are not configured.' };
  }
  const channelId = discordOfficialConfig.channels.gameStatus;
  if (!channelId) {
    return { ok: false, error: 'Map the #game-status channel ID first.' };
  }
  const res = await upsertOfficialDiscordMessage(
    channelId,
    discordOfficialConfig.statusMessageId,
    buildLiveGameStatusEmbed()
  );
  if (!res.ok || !res.messageId) {
    appendDiscordBotLog(
      manual ? 'Status Refresh' : 'Auto Status',
      false,
      res.error || 'Status update failed.',
      'gameStatus'
    );
    return { ok: false, error: res.error };
  }
  discordOfficialConfig.statusMessageId = res.messageId;
  discordOfficialConfig.lastStatusUpdateMs = Date.now();
  saveDiscordOfficialConfig();
  if (manual) {
    appendDiscordBotLog(
      'Status Refresh',
      true,
      res.edited ? 'Updated live status message in place.' : 'Posted new live status message.',
      'gameStatus'
    );
  }
  return { ok: true, edited: res.edited };
}

async function postPremiumMemberShoutout(
  displayName: string,
  playerUid: string,
  isTest = false
): Promise<{ ok: boolean; error?: string }> {
  const channelId = discordOfficialConfig.channels.premiumMembers;
  if (!channelId) {
    return { ok: false, error: 'Map the #premium-members channel ID first.' };
  }
  const verified = await verifyChannelBelongsToOfficialGuild(channelId);
  if (!verified.ok) return { ok: false, error: verified.error };

  const safeName = displayName.trim().slice(0, 60) || 'Duelist';
  const safeUid = playerUid.trim().slice(0, 32) || 'Official Member';
  const embed = {
    title: isTest ? 'Preview: New Crownfall Premium Member' : 'New Crownfall Premium Member',
    description: `Welcome **${safeName}** to **Crownfall Premium**. Thank you for supporting Crownfall.`,
    color: 0xe879f9,
    fields: [
      { name: 'Player Name', value: safeName, inline: true },
      { name: 'Crownfall UID', value: safeUid, inline: true },
    ],
    footer: { text: isTest ? 'Test preview · Crownfall Support' : 'Crownfall Official Server' },
    timestamp: new Date().toISOString(),
  };

  const sent = await discordApiRequest<{ id: string }>(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: { embeds: [embed] },
  });
  appendDiscordBotLog(
    isTest ? 'Test Premium Post' : 'Premium Shoutout',
    sent.ok,
    sent.ok
      ? `Announced ${safeName} (${safeUid}) in #premium-members.`
      : sent.error || 'Could not post Premium shoutout.',
    'premiumMembers'
  );
  return { ok: sent.ok, error: sent.error };
}

async function mirrorBroadcastAnnouncementToDiscord(text: string, level: string): Promise<void> {
  if (!discordOfficialConfig.mirrorBroadcasts) return;
  const { ready } = getOfficialDiscordCreds();
  const channelId = discordOfficialConfig.channels.announces;
  if (!ready || !channelId || !text.trim()) return;
  const verified = await verifyChannelBelongsToOfficialGuild(channelId);
  if (!verified.ok) return;
  const color = level === 'warning' ? 0xf43f5e : level === 'event' ? 0xfbbf24 : 0x38bdf8;
  const title =
    level === 'warning'
      ? 'Important Server Notice'
      : level === 'event'
        ? 'Crownfall Event Announcement'
        : 'Crownfall Announcement';
  const sent = await discordApiRequest<{ id: string }>(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: {
      embeds: [
        {
          title,
          description: text.trim().slice(0, 1500),
          color,
          footer: { text: 'Mirrored from Crownfall Admin Console' },
          timestamp: new Date().toISOString(),
        },
      ],
    },
  });
  appendDiscordBotLog(
    'Broadcast Mirror',
    sent.ok,
    sent.ok ? 'Mirrored announcement to #announces.' : sent.error || 'Mirror failed.',
    'announces'
  );
}

async function mirrorGuildApplicationToFirestoreRest(appRec: GuildApplicationRecord): Promise<boolean> {
  if (!FIREBASE_CFG.projectId || !FIREBASE_CFG.apiKey) return false;
  const dbId = FIREBASE_CFG.firestoreDatabaseId || '(default)';
  const docName = `projects/${FIREBASE_CFG.projectId}/databases/${dbId}/documents/guild_applications/${appRec.applicationId}`;
  const fields: Record<string, { stringValue: string }> = {
    applicationId: { stringValue: appRec.applicationId },
    applicantUid: { stringValue: appRec.applicantUid },
    applicantName: { stringValue: appRec.applicantName },
    guildName: { stringValue: appRec.guildName },
    guildTag: { stringValue: appRec.guildTag },
    crestId: { stringValue: appRec.crestId },
    motto: { stringValue: appRec.motto },
    joinPolicy: { stringValue: appRec.joinPolicy },
    status: { stringValue: 'pending' },
  };
  if (appRec.discordUserId) fields.discordUserId = { stringValue: appRec.discordUserId };

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_CFG.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:commit?key=${encodeURIComponent(
    FIREBASE_CFG.apiKey
  )}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        writes: [
          {
            update: { name: docName, fields },
            currentDocument: { exists: false },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
      }),
    });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function appendGuildFeed(
  guild: GuildRecord,
  entry: Omit<GuildFeedEntry, 'id' | 'createdAtMs'>
): void {
  const item: GuildFeedEntry = {
    ...entry,
    id: `gf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAtMs: Date.now(),
  };
  guild.feed = [item, ...guild.feed].slice(0, 40);
  guild.updatedAtMs = Date.now();
}

function findPlayerGuild(playerUid: string): GuildRecord | null {
  const clean = playerUid.trim().toUpperCase();
  if (!clean) return null;
  for (const g of serverGuilds.values()) {
    if (g.members.some((m) => m.playerUid.toUpperCase() === clean)) {
      return g;
    }
  }
  return null;
}

function toGuildSummary(g: GuildRecord, viewerUid?: string): GuildSummary {
  const lvDef = getGuildLevelDef(g.level);
  const leader = g.members.find((m) => m.role === 'leader') ?? g.members[0];
  return {
    guildId: g.guildId,
    name: g.name,
    tag: g.tag,
    crestId: g.crestId,
    motto: g.motto,
    joinPolicy: g.joinPolicy,
    level: g.level,
    maxMembers: lvDef.maxMembers,
    memberCount: g.members.length,
    trophies: g.trophies,
    warsWon: g.warsWon,
    warsPlayed: g.warsPlayed,
    treasuryCoins: g.treasury.coins,
    treasuryShards: g.treasury.shards,
    leaderName: leader?.name || g.createdByName,
    inWar: Boolean(g.activeWarId),
    hasRequestedJoin: viewerUid
      ? g.joinRequests.some((r) => r.playerUid.toUpperCase() === viewerUid.toUpperCase())
      : false,
  };
}

function syncWarProgressAndSettlement(war: GuildWarRecord, now = Date.now()): boolean {
  let changed = false;

  if (war.status === 'active' && now >= war.endsAtMs) {
    war.status = 'completed';
    if (
      war.challenger.stars > war.opponent.stars ||
      (war.challenger.stars === war.opponent.stars &&
        war.challenger.points > war.opponent.points)
    ) {
      war.winnerGuildId = war.challenger.guildId;
    } else if (
      war.opponent.stars > war.challenger.stars ||
      (war.opponent.stars === war.challenger.stars &&
        war.opponent.points > war.challenger.points)
    ) {
      war.winnerGuildId = war.opponent.guildId;
    } else {
      war.winnerGuildId = null;
    }

    // Award full Treasury Wager Pot to winning Guild (or refund both on draw)
    if (war.totalPotCoins > 0 || war.totalPotShards > 0) {
      if (war.winnerGuildId) {
        const winningGuild = serverGuilds.get(war.winnerGuildId);
        if (winningGuild) {
          winningGuild.treasury.coins += war.totalPotCoins;
          winningGuild.treasury.shards += war.totalPotShards;
          appendGuildFeed(winningGuild, {
            kind: 'treasury',
            senderName: 'War Herald',
            text: `🏆 WAR POT CLAIMED! Received 💰${war.totalPotCoins.toLocaleString()} Coins & 🔷${war.totalPotShards} Shards into Guild Treasury!`,
          });
        }
      } else {
        // Draw: refund each guild's wager
        const challengerGuild = serverGuilds.get(war.challenger.guildId);
        if (challengerGuild) {
          challengerGuild.treasury.coins += war.wagerCoins;
          challengerGuild.treasury.shards += war.wagerShards;
          appendGuildFeed(challengerGuild, {
            kind: 'treasury',
            senderName: 'War Herald',
            text: `🤝 War ended in a Draw. 💰${war.wagerCoins.toLocaleString()} Coins Treasury Wager refunded.`,
          });
        }
        const opponentGuild = serverGuilds.get(war.opponent.guildId);
        if (opponentGuild && !war.opponent.isNpc) {
          opponentGuild.treasury.coins += war.wagerCoins;
          opponentGuild.treasury.shards += war.wagerShards;
          appendGuildFeed(opponentGuild, {
            kind: 'treasury',
            senderName: 'War Herald',
            text: `🤝 War ended in a Draw. 💰${war.wagerCoins.toLocaleString()} Coins Treasury Wager refunded.`,
          });
        }
      }
    }

    const updateGuildOutcome = (guildId: string, rivalName: string) => {
      const g = serverGuilds.get(guildId);
      if (!g) return;
      g.warsPlayed += 1;
      if (g.activeWarId === war.warId) g.activeWarId = null;
      if (war.winnerGuildId === guildId) {
        g.warsWon += 1;
        g.trophies += 35;
        appendGuildFeed(g, {
          kind: 'war',
          senderName: 'War Herald',
          text: `VICTORY! Defeated ${rivalName} in the 24h Guild War (+35 Trophies). Claim War rewards in the War tab!`,
        });
      } else if (war.winnerGuildId === null) {
        g.trophies += 12;
        appendGuildFeed(g, {
          kind: 'war',
          senderName: 'War Herald',
          text: `DRAW vs ${rivalName} in the 24h Guild War (+12 Trophies). Claim participation rewards!`,
        });
      } else {
        g.trophies = Math.max(0, g.trophies - 10);
        appendGuildFeed(g, {
          kind: 'war',
          senderName: 'War Herald',
          text: `24h Guild War ended vs ${rivalName}. Claim participation rewards and prepare for the next clash!`,
        });
      }
    };

    updateGuildOutcome(war.challenger.guildId, war.opponent.guildName);
    if (!war.opponent.isNpc) {
      updateGuildOutcome(war.opponent.guildId, war.challenger.guildName);
    }
    changed = true;
  }

  return changed;
}

function tickChallenges(now = Date.now()): boolean {
  let changed = false;
  for (const challenge of serverGuildChallenges.values()) {
    if (challenge.status === 'pending' && now >= challenge.expiresAtMs) {
      challenge.status = 'expired';
      changed = true;
      const fromGuild = serverGuilds.get(challenge.fromGuildId);
      if (fromGuild) {
        fromGuild.treasury.coins += challenge.wagerCoins;
        fromGuild.treasury.shards += challenge.wagerShards;
        appendGuildFeed(fromGuild, {
          kind: 'war',
          senderName: 'War Herald',
          text: `War challenge to [${challenge.toGuildTag}] ${challenge.toGuildName} expired without response. 💰${challenge.wagerCoins.toLocaleString()} Coins refunded to Treasury.`,
        });
      }
    }
  }
  return changed;
}

function tickAllGuildWars(): boolean {
  let anyChanged = false;
  const now = Date.now();
  if (tickChallenges(now)) {
    anyChanged = true;
  }
  for (const war of serverGuildWars.values()) {
    if (syncWarProgressAndSettlement(war, now)) {
      anyChanged = true;
    }
  }
  if (anyChanged) saveGuildStateToDisk();
  return anyChanged;
}

function broadcastGuildSync(guildIds: string[], targetPlayerUid?: string, notice?: string): void {
  const packet = JSON.stringify({
    type: 'guild:sync',
    payload: { guildIds, targetPlayerUid, notice },
  });
  for (const [ws, sess] of sessions.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    if (targetPlayerUid && sess.playerUid && sess.playerUid.toUpperCase() === targetPlayerUid.toUpperCase()) {
      ws.send(packet);
      continue;
    }
    if (guildIds.length > 0 && sess.playerUid) {
      const g = findPlayerGuild(sess.playerUid);
      if (g && guildIds.includes(g.guildId)) {
        ws.send(packet);
      }
    }
  }
}

function buildGuildClientSnapshot(playerUid?: string): GuildClientSnapshot {
  tickAllGuildWars();
  const cleanUid = (playerUid || '').trim().toUpperCase();
  const myGuild = cleanUid ? findPlayerGuild(cleanUid) : null;

  let myApplication: GuildApplicationRecord | null = null;
  if (cleanUid) {
    const apps = Array.from(serverGuildApplications.values())
      .filter((a) => a.applicantUid.toUpperCase() === cleanUid)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    myApplication = apps[0] ?? null;
  }

  const directory = Array.from(serverGuilds.values())
    .map((g) => toGuildSummary(g, cleanUid))
    .sort((a, b) => b.trophies - a.trophies || b.level - a.level || b.memberCount - a.memberCount);

  let activeWar: GuildWarRecord | null = null;
  let recentWars: GuildWarRecord[] = [];
  let incomingChallenges: GuildWarChallengeRecord[] = [];
  let outgoingChallenge: GuildWarChallengeRecord | null = null;

  if (myGuild) {
    if (myGuild.activeWarId) {
      activeWar = serverGuildWars.get(myGuild.activeWarId) ?? null;
    }
    recentWars = Array.from(serverGuildWars.values())
      .filter(
        (w) =>
          (w.challenger.guildId === myGuild.guildId || w.opponent.guildId === myGuild.guildId) &&
          w.warId !== activeWar?.warId
      )
      .sort((a, b) => b.endsAtMs - a.endsAtMs)
      .slice(0, 6);

    incomingChallenges = Array.from(serverGuildChallenges.values())
      .filter(
        (c) =>
          c.toGuildId === myGuild.guildId &&
          c.status === 'pending' &&
          Date.now() < c.expiresAtMs
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const outgoing = Array.from(serverGuildChallenges.values())
      .filter(
        (c) =>
          c.fromGuildId === myGuild.guildId &&
          c.status === 'pending' &&
          Date.now() < c.expiresAtMs
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    outgoingChallenge = outgoing[0] ?? null;
  }

  return {
    myGuild,
    myApplication,
    directory,
    activeWar,
    recentWars,
    incomingChallenges,
    outgoingChallenge,
  };
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeDiscordId(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = stripWrappingQuotes(raw);
  const mentionMatch = cleaned.match(/^<@!?(\d+)>$/);
  return mentionMatch ? mentionMatch[1] : cleaned;
}

function getConfiguredEnvPasscode(): string {
  return stripWrappingQuotes(process.env.ADMIN_PASSCODE ?? '');
}

function getAllowlistedDiscordIds(): string[] {
  const raw = stripWrappingQuotes(process.env.DISCORD_ADMIN_IDS ?? '');
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((s) => normalizeDiscordId(s))
    .filter(Boolean);
}

function isDiscordIdAllowed(discordUserId: string | undefined | null): boolean {
  const allowlist = getAllowlistedDiscordIds();
  if (allowlist.length === 0) return true;
  const normalized = normalizeDiscordId(discordUserId);
  if (!normalized) return false;
  return allowlist.includes(normalized);
}

function getAllowlistedAdminEmails(): string[] {
  const extras = stripWrappingQuotes(process.env.ADMIN_EMAILS ?? '')
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([BOOTSTRAP_OWNER_EMAIL.toLowerCase(), ...extras]));
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google signing certificates (HTTP ${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const rawMaxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const ttlSec = Math.max(60, Math.min(86400, Number.isFinite(rawMaxAgeSec) ? rawMaxAgeSec : 3600));
  cachedGoogleCerts = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    email?: unknown;
    email_verified?: unknown;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  let sigValid = false;
  try {
    sigValid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  } catch {
    return null;
  }
  if (!sigValid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== expectedIssuer) return null;
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    return null;
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    return null;
  }
  if (
    typeof payload.iat !== 'number' ||
    !Number.isFinite(payload.iat) ||
    payload.iat > nowSec + 60
  ) {
    return null;
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    return null;
  }
  const email = payload.email.trim().toLowerCase();
  if (!email) return null;
  return { uid: payload.sub, email };
}

function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = failedLoginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= 10) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = failedLoginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    failedLoginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return;
  }
  entry.count += 1;
}

function clearFailedLogin(ip: string): void {
  failedLoginAttempts.delete(ip);
}

function scryptPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyAdminPasscode(passcode: string): boolean {
  const trimmed = passcode.trim();
  if (!trimmed) return false;

  const envPass = getConfiguredEnvPasscode();
  if (envPass) {
    const a = crypto.createHash('sha256').update(trimmed).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }

  if (claimedPasscodeHash) {
    const candidate = Buffer.from(scryptPasscode(trimmed, claimedPasscodeHash.salt), 'hex');
    const expected = Buffer.from(claimedPasscodeHash.hash, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  }

  return false;
}

function signAdminToken(actor: string): string {
  const payload = Buffer.from(
    JSON.stringify({ actor, exp: Date.now() + 8 * 60 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { actor: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      actor?: string;
      exp?: number;
    };
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    return { actor: decoded.actor || 'Admin' };
  } catch {
    return null;
  }
}

function requireAdminAuth(req: AdminRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = token ? verifyAdminToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'Unauthorized: valid Admin session token required.' });
    return;
  }
  req.adminActor = verified.actor;
  next();
}

function findActiveBan(
  name?: string | null,
  discordUserId?: string | null,
  playerUid?: string | null
): BanRecord | null {
  const keys: string[] = [];
  if (playerUid && playerUid.trim()) keys.push(normalizeTargetKey(playerUid));
  if (discordUserId && discordUserId.trim()) keys.push(normalizeTargetKey(discordUserId));
  if (name && name.trim()) keys.push(normalizeTargetKey(name));

  for (const key of keys) {
    const rec = serverBans.get(key);
    if (!rec) continue;
    if (isBanCurrentlyActive(rec)) return rec;
    serverBans.delete(key);
  }
  return null;
}

function findMatchingGrants(
  name?: string | null,
  discordUserId?: string | null,
  playerUid?: string | null
): PlayerGrantRecord[] {
  const keys = new Set<string>(['all']);
  if (playerUid && playerUid.trim()) keys.add(normalizeTargetKey(playerUid));
  if (discordUserId && discordUserId.trim()) keys.add(normalizeTargetKey(discordUserId));
  if (name && name.trim()) keys.add(normalizeTargetKey(name));

  const out: PlayerGrantRecord[] = [];
  for (const grant of serverGrants.values()) {
    if (grant.active && keys.has(grant.targetKey)) {
      out.push(grant);
    }
  }
  const wish = getChristmasWishMail();
  if (wish && !out.some((g) => g.grantId === wish.grantId)) {
    out.push(wish);
  }
  return out;
}

function broadcastGlobalModeration(): void {
  const packet = JSON.stringify({
    type: 'admin:live_update',
    payload: {
      gameConfig: serverGameConfig,
      cardOverrides: serverCardOverrides,
      packOverrides: serverPackOverrides,
    },
  });
  for (const [ws] of sessions.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(packet);
    }
  }
}

function pushGrantToMatchingSessions(grant: PlayerGrantRecord): number {
  let delivered = 0;
  const packet = JSON.stringify({ type: 'admin:grant', payload: grant });
  const targetKey = normalizeGrantTargetKey(grant.targetKey || grant.targetName);
  for (const [ws, sess] of sessions.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    const matchesAll = targetKey === 'all';
    const matchesUid =
      Boolean(sess.playerUid) && normalizeTargetKey(sess.playerUid!) === targetKey;
    const matchesName = normalizeTargetKey(sess.playerName) === targetKey;
    const matchesDiscord =
      Boolean(sess.discordUserId) && normalizeTargetKey(sess.discordUserId!) === targetKey;
    if (matchesAll || matchesUid || matchesName || matchesDiscord) {
      ws.send(packet);
      delivered += 1;
    }
  }
  return delivered;
}

function removePlayerFromRoom(room: RoomState, targetPlayerId: string, reason: string): void {
  const p0 = room.players[0];
  const p1 = room.players[1];

  if (p0.playerId === targetPlayerId) {
    if (p1) {
      room.status = 'FINISHED';
      room.winnerId = p1.playerId;
      p0.connected = false;
      room.lastEvent = reason;
      broadcastRoom(room);
    }
    rooms.delete(room.code);
    return;
  }

  if (p1 && p1.playerId === targetPlayerId) {
    p1.connected = false;
    if (room.status === 'PLAYING') {
      room.status = 'FINISHED';
      room.winnerId = p0.playerId;
    }
    room.lastEvent = reason;
    broadcastRoom(room);
  }
}

function kickMatchingSessions(targetKey: string, reason: string, banRecord?: BanRecord): number {
  let kicked = 0;
  for (const [ws, sess] of sessions.entries()) {
    const matchesUid =
      Boolean(sess.playerUid) && normalizeTargetKey(sess.playerUid!) === targetKey;
    const matchesName = normalizeTargetKey(sess.playerName) === targetKey;
    const matchesDiscord =
      Boolean(sess.discordUserId) && normalizeTargetKey(sess.discordUserId!) === targetKey;
    const matchesId = sess.playerId === targetKey;

    if (!matchesUid && !matchesName && !matchesDiscord && !matchesId) continue;
    kicked += 1;

    if (sess.roomCode) {
      const room = rooms.get(sess.roomCode);
      sess.roomCode = null;
      if (room) {
        removePlayerFromRoom(
          room,
          sess.playerId,
          `${sess.playerName} was removed by a moderator.`
        );
      }
    }

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: banRecord ? 'admin:ban' : 'admin:kicked',
          payload: banRecord ?? { reason },
        })
      );
    }
  }
  return kicked;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? makeRoomCode() : code;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getCardPlayCost(card: GameCard): number {
  if (card.kind === 'Trainer') return 1;
  if (card.stage === 'Basic') return 1;
  if (card.stage === 'Stage 1') return card.isEX ? 3 : 2;
  return 4;
}

function getUnlockedAbilities(card: GameCard, level: number) {
  return card.abilities.filter((ab) => level >= ab.unlockLevel);
}

function createLaneUnit(card: GameCard, level = 1): LaneUnit {
  const clampedLevel = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  const stats = getEffectiveCardStats(card, clampedLevel, serverCardOverrides);
  let startShield = 0;
  for (const ab of getUnlockedAbilities(card, clampedLevel)) {
    if (ab.effect === 'iron_shell') startShield += ab.value;
  }
  return {
    instanceId: makeId('u'),
    cardId: card.id,
    level: clampedLevel,
    hp: stats.hp,
    maxHp: stats.hp,
    atk: stats.atk,
    shield: startShield,
    burned: false,
  };
}

function sanitizeDeck(deckIds: unknown): string[] {
  if (!Array.isArray(deckIds)) return [...STARTER_DECK];
  const valid = deckIds.filter(
    (id): id is string =>
      typeof id === 'string' &&
      Boolean(CARD_BY_ID[id]) &&
      !serverCardOverrides[id]?.disabled
  );
  if (valid.length < 4) return [...STARTER_DECK];
  return valid.slice(0, 8);
}

function sanitizeLevels(rawLevels: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!rawLevels || typeof rawLevels !== 'object') return out;
  for (const [k, v] of Object.entries(rawLevels as Record<string, unknown>)) {
    if (CARD_BY_ID[k] && typeof v === 'number' && v >= 1) {
      out[k] = Math.min(MAX_CARD_LEVEL, Math.floor(v));
    }
  }
  return out;
}

function setupInitialPlayer(
  playerId: string,
  name: string,
  rawDeck: unknown,
  rawLevels: unknown,
  discordUserId?: string | null,
  playerUid?: string | null
): PlayerBattleState {
  const deck = shuffle(sanitizeDeck(rawDeck));
  const hand = deck.splice(0, 4);
  return {
    playerId,
    name: name.slice(0, 20) || 'Duelist',
    playerUid: isValidPlayerUid(playerUid) ? playerUid!.trim().toUpperCase() : undefined,
    discordUserId: discordUserId || undefined,
    connected: true,
    leaderHp: MAX_LEADER_HP,
    maxLeaderHp: MAX_LEADER_HP,
    mana: 2,
    maxMana: 2,
    deck,
    hand,
    cardLevels: sanitizeLevels(rawLevels),
    lanes: [null, null, null],
  };
}

function drawCard(player: PlayerBattleState): void {
  if (player.hand.length >= 6) return;
  if (player.deck.length === 0) {
    player.deck = shuffle([...STARTER_DECK]);
  }
  const next = player.deck.shift();
  if (next) player.hand.push(next);
}

function weatherBonus(weather: ArenaWeather, element: string): number {
  if (weather === 'Solar Flare' && (element === 'Fire' || element === 'Plasma' || element === 'Light')) return 15;
  if (weather === 'Monsoon Surge' && (element === 'Water' || element === 'Ice' || element === 'Lightning')) return 15;
  if (weather === 'Eclipse Veil' && (element === 'Shadow' || element === 'Void' || element === 'Cosmic')) return 15;
  return 0;
}

function startTurn(room: RoomState, playerId: string): void {
  room.activeTurnPlayerId = playerId;
  const current =
    room.players[0].playerId === playerId ? room.players[0] : room.players[1];
  if (!current) return;

  const baseMax = Math.min(6, Math.max(2, room.roundNumber + 1));
  let bonusEnergy = 0;
  if (room.roundNumber === 2 && current.turn2BonusEnergyPending) {
    bonusEnergy = 1;
    current.turn2BonusEnergyPending = false;
  }

  current.maxMana = baseMax + bonusEnergy;
  current.mana = current.maxMana;
  drawCard(current);

  if (bonusEnergy > 0) {
    room.lastEvent = `${room.lastEvent} (+1⚡ 2nd-Player Comeback Energy!)`;
  }

  for (let i = 0; i < 3; i += 1) {
    const unit = current.lanes[i];
    if (!unit) continue;
    const card = CARD_BY_ID[unit.cardId];
    if (card) {
      for (const ab of getUnlockedAbilities(card, unit.level)) {
        if (ab.effect === 'swift_regen') {
          unit.hp = Math.min(unit.maxHp, unit.hp + ab.value);
        }
      }
    }
    if (unit.burned) {
      unit.hp = Math.max(10, unit.hp - 20);
      unit.burned = false;
    }
  }
}

function startPvpMatch(room: RoomState): void {
  const p0 = room.players[0];
  const p1 = room.players[1];
  if (!p1) return;

  const firstIdx = Math.random() < 0.5 ? 0 : 1;
  const firstPlayer = firstIdx === 0 ? p0 : p1;
  const secondPlayer = firstIdx === 0 ? p1 : p0;

  room.status = 'PLAYING';
  room.phase = 'OPENING_DEPLOY';
  room.roundNumber = 1;
  room.turnNumber = 1;
  room.firstPlayerId = firstPlayer.playerId;
  room.secondPlayerId = secondPlayer.playerId;
  room.openingLockedIds = [];
  room.activeTurnPlayerId = '';

  firstPlayer.maxMana = 2;
  firstPlayer.mana = 2;
  firstPlayer.turn2BonusEnergyPending = false;
  firstPlayer.pendingOpeningBurns = [];

  secondPlayer.maxMana = 2;
  secondPlayer.mana = 2;
  secondPlayer.turn2BonusEnergyPending = true;
  secondPlayer.pendingOpeningBurns = [];
  drawCard(secondPlayer);

  room.lastEvent = `Coin Flip: ${firstPlayer.name} goes 1st in Round 2 · ${secondPlayer.name} gets +1 Card & +1⚡ Turn 2! Deploy & Lock In!`;
}

function broadcastRoom(room: RoomState): void {
  for (const [ws, sess] of sessions.entries()) {
    if (sess.roomCode !== room.code || ws.readyState !== WebSocket.OPEN) continue;

    const p0 = room.players[0];
    const p1 = room.players[1];
    const isP0 = sess.playerId === p0.playerId;
    const self = isP0 ? p0 : p1;
    const opponent = isP0 ? p1 : p0;
    if (!self) continue;
    const hideOppLanes = room.phase === 'OPENING_DEPLOY' && room.status === 'PLAYING';

    ws.send(
      JSON.stringify({
        type: 'room:state',
        payload: {
          code: room.code,
          status: room.status,
          phase: room.phase,
          weather: room.weather,
          roundNumber: room.roundNumber,
          turnNumber: room.turnNumber,
          activeTurnPlayerId: room.activeTurnPlayerId,
          firstPlayerId: room.firstPlayerId,
          secondPlayerId: room.secondPlayerId,
          selfOpeningLocked: room.openingLockedIds.includes(self.playerId),
          opponentOpeningLocked: opponent ? room.openingLockedIds.includes(opponent.playerId) : false,
          opponentOpeningDeployedCount: opponent ? opponent.lanes.filter(Boolean).length : 0,
          selfBonusPending: Boolean(self.turn2BonusEnergyPending),
          opponentBonusPending: Boolean(opponent?.turn2BonusEnergyPending),
          winnerId: room.winnerId,
          lastEvent: room.lastEvent,
          self,
          opponent: opponent
            ? {
                playerId: opponent.playerId,
                name: opponent.name,
                connected: opponent.connected,
                leaderHp: opponent.leaderHp,
                maxLeaderHp: opponent.maxLeaderHp,
                mana: opponent.mana,
                maxMana: opponent.maxMana,
                handCount: opponent.hand.length,
                lanes: hideOppLanes ? [null, null, null] : opponent.lanes,
              }
            : null,
        },
      })
    );
  }
}

function resolveOpeningSideAttack(
  room: RoomState,
  attackerSide: PlayerBattleState,
  attackerSnapshot: (LaneUnit | null)[],
  defenderSide: PlayerBattleState
): { leaderDmg: number; kos: number } {
  let totalLeaderDmg = 0;
  for (let i = 0; i < 3; i += 1) {
    const snapAtk = attackerSnapshot[i];
    if (!snapAtk) continue;
    const liveAtk = attackerSide.lanes[i];
    const atkCard = CARD_BY_ID[snapAtk.cardId];
    if (!atkCard) continue;

    const unlockedAtk = getUnlockedAbilities(atkCard, snapAtk.level);
    let dmg = snapAtk.atk + weatherBonus(room.weather, atkCard.element);
    let pierce = false;

    for (const ab of unlockedAtk) {
      if (ab.effect === 'power_strike') dmg += ab.value;
      if (ab.effect === 'berserk_fury' && snapAtk.hp <= snapAtk.maxHp / 2) dmg += ab.value;
      if (ab.effect === 'pierce_armor') pierce = true;
    }

    const defender = defenderSide.lanes[i];
    if (defender) {
      const defCard = CARD_BY_ID[defender.cardId];
      if (defCard) {
        const mult = getElementMultiplier(atkCard.element, defCard.element);
        dmg = Math.round(dmg * mult);

        if (!pierce && defender.shield > 0) {
          const absorbed = Math.min(defender.shield, dmg);
          dmg -= absorbed;
          defender.shield -= absorbed;
        }

        defender.hp = Math.max(0, defender.hp - dmg);

        for (const ab of unlockedAtk) {
          if (ab.effect === 'ember_burn' && defender.hp > 0) defender.burned = true;
          if (ab.effect === 'vampiric_drain' && liveAtk) {
            liveAtk.hp = Math.min(liveAtk.maxHp, liveAtk.hp + ab.value);
          }
          if (ab.effect === 'shield_pulse' && liveAtk) liveAtk.shield += ab.value;
        }

        for (const dab of getUnlockedAbilities(defCard, defender.level)) {
          if (dab.effect === 'thorns_reflect' && defender.hp > 0 && liveAtk) {
            liveAtk.hp = Math.max(10, liveAtk.hp - dab.value);
          }
        }
      }
    } else {
      defenderSide.leaderHp = Math.max(0, defenderSide.leaderHp - dmg);
      totalLeaderDmg += dmg;
    }
  }

  return { leaderDmg: totalLeaderDmg, kos: 0 };
}

function resolveSimultaneousOpeningClash(room: RoomState): void {
  const p0 = room.players[0];
  const p1 = room.players[1];
  if (!p1) return;

  // Apply queued opening Burn Trainers against revealed lanes before Clash
  const applyBurns = (caster: PlayerBattleState, enemy: PlayerBattleState) => {
    for (const laneIdx of caster.pendingOpeningBurns ?? []) {
      const targetUnit = enemy.lanes[laneIdx];
      if (targetUnit) {
        targetUnit.hp = Math.max(0, targetUnit.hp - 30);
        targetUnit.burned = true;
        if (targetUnit.hp <= 0) enemy.lanes[laneIdx] = null;
      } else {
        enemy.leaderHp = Math.max(0, enemy.leaderHp - 30);
      }
    }
    caster.pendingOpeningBurns = [];
  };
  applyBurns(p0, p1);
  applyBurns(p1, p0);

  // Snapshot both boards so mutual Turn-1 KOs resolve simultaneously
  const snapP0 = p0.lanes.map((u) => (u ? { ...u } : null));
  const snapP1 = p1.lanes.map((u) => (u ? { ...u } : null));

  const res0 = resolveOpeningSideAttack(room, p0, snapP0, p1);
  const res1 = resolveOpeningSideAttack(room, p1, snapP1, p0);

  let kosByP0 = 0;
  let kosByP1 = 0;
  for (let i = 0; i < 3; i += 1) {
    if (p1.lanes[i] && p1.lanes[i]!.hp <= 0) {
      p1.lanes[i] = null;
      kosByP0 += 1;
    }
    if (p0.lanes[i] && p0.lanes[i]!.hp <= 0) {
      p0.lanes[i] = null;
      kosByP1 += 1;
    }
  }

  if (p0.leaderHp <= 0 || p1.leaderHp <= 0) {
    room.status = 'FINISHED';
    if (p0.leaderHp <= 0 && p1.leaderHp <= 0) {
      room.winnerId =
        p0.leaderHp !== p1.leaderHp
          ? p0.leaderHp > p1.leaderHp
            ? p0.playerId
            : p1.playerId
          : room.firstPlayerId ?? p0.playerId;
    } else {
      room.winnerId = p1.leaderHp <= 0 ? p0.playerId : p1.playerId;
    }
    const winnerName = room.winnerId === p0.playerId ? p0.name : p1.name;
    room.lastEvent = `Simultaneous Turn-1 Clash decided the match — ${winnerName} wins!`;
    broadcastRoom(room);
    return;
  }

  room.phase = 'ALTERNATING';
  room.roundNumber = 2;
  room.turnNumber = 2;
  room.openingLockedIds = [];

  const nextFirst = room.firstPlayerId === p1.playerId ? p1 : p0;
  const totalKos = kosByP0 + kosByP1;
  room.lastEvent = `Turn-1 Clash! (${totalKos} KO, ${res0.leaderDmg}/${res1.leaderDmg} Leader DMG) · Round 2: ${nextFirst.name}'s turn`;
  startTurn(room, nextFirst.playerId);
  broadcastRoom(room);
}

function handleBattleAction(room: RoomState, playerId: string, action: Record<string, unknown>): void {
  if (room.status !== 'PLAYING') return;
  const p0 = room.players[0];
  const p1 = room.players[1];
  if (!p1) return;

  const isOpening = room.phase === 'OPENING_DEPLOY';
  if (isOpening) {
    if (room.openingLockedIds.includes(playerId)) return;
  } else if (room.activeTurnPlayerId !== playerId) {
    return;
  }

  const isP0 = p0.playerId === playerId;
  const actor = isP0 ? p0 : p1;
  const target = isP0 ? p1 : p0;

  if (isOpening && action.kind === 'LOCK_OPENING') {
    room.openingLockedIds.push(playerId);
    if (room.openingLockedIds.length < 2) {
      room.lastEvent = `${actor.name} locked in! Waiting for ${target.name} to Lock In & Clash.`;
      broadcastRoom(room);
      return;
    }
    resolveSimultaneousOpeningClash(room);
    return;
  }

  if (action.kind === 'PLAY_TO_LANE') {
    const handIdx = Number(action.handIndex);
    const laneIdx = Number(action.laneIndex);
    if (!Number.isInteger(handIdx) || handIdx < 0 || handIdx >= actor.hand.length) return;
    if (!Number.isInteger(laneIdx) || laneIdx < 0 || laneIdx > 2) return;

    const card = CARD_BY_ID[actor.hand[handIdx]];
    if (!card) return;
    if (serverCardOverrides[card.id]?.disabled) {
      if (!isOpening) room.lastEvent = `${card.name} is disabled by live Arena Rules.`;
      broadcastRoom(room);
      return;
    }

    const cost = getCardPlayCost(card);
    if (actor.mana < cost) return;

    if (card.kind === 'Trainer') {
      actor.mana -= cost;
      actor.hand.splice(handIdx, 1);
      const friendly = actor.lanes[laneIdx];
      const enemy = target.lanes[laneIdx];

      if (card.trainerEffect === 'heal_60' && friendly) {
        friendly.hp = Math.min(friendly.maxHp, friendly.hp + 60);
        friendly.burned = false;
        if (!isOpening) {
          room.lastEvent = `${actor.name} healed ${CARD_BY_ID[friendly.cardId]?.name} (+60 HP)!`;
        }
      } else if (card.trainerEffect === 'shield_40' && friendly) {
        friendly.shield += 40;
        if (!isOpening) {
          room.lastEvent = `${actor.name} shielded ${CARD_BY_ID[friendly.cardId]?.name} (+40 Shield)!`;
        }
      } else if (card.trainerEffect === 'energy_surge') {
        actor.mana += 2;
        if (!isOpening) room.lastEvent = `${actor.name} used Energy Surge (+2⚡)!`;
      } else if (card.trainerEffect === 'draw_2') {
        drawCard(actor);
        drawCard(actor);
        if (!isOpening) room.lastEvent = `${actor.name} drew 2 cards!`;
      } else if (card.trainerEffect === 'revive_basic' && !friendly) {
        const summon = CARD_BY_ID[Math.random() < 0.5 ? 'cinderlynx' : 'tidefin'];
        actor.lanes[laneIdx] = createLaneUnit(summon, actor.cardLevels[summon.id] ?? 1);
        if (!isOpening) room.lastEvent = `${actor.name} summoned ${summon.name} in Lane ${laneIdx + 1}!`;
      } else if (card.trainerEffect === 'burn_30') {
        if (isOpening) {
          actor.pendingOpeningBurns = actor.pendingOpeningBurns ?? [];
          actor.pendingOpeningBurns.push(laneIdx);
        } else {
          if (enemy) {
            enemy.hp = Math.max(0, enemy.hp - 30);
            enemy.burned = true;
            if (enemy.hp <= 0) target.lanes[laneIdx] = null;
          } else {
            target.leaderHp = Math.max(0, target.leaderHp - 30);
          }
          room.lastEvent = `${actor.name} blasted Lane ${laneIdx + 1} with ${card.name}!`;
        }
      } else {
        actor.leaderHp = Math.min(actor.maxLeaderHp, actor.leaderHp + 25);
        if (!isOpening) room.lastEvent = `${actor.name} used ${card.name} (+25 Leader HP).`;
      }
      broadcastRoom(room);
      return;
    }

    const lvl = actor.cardLevels[card.id] ?? 1;
    const existing = actor.lanes[laneIdx];
    if (!existing) {
      actor.mana -= cost;
      actor.hand.splice(handIdx, 1);
      actor.lanes[laneIdx] = createLaneUnit(card, lvl);
      if (!isOpening) {
        room.lastEvent = `${actor.name} deployed Lv.${lvl} ${card.name} in Lane ${laneIdx + 1}!`;
      }
      broadcastRoom(room);
      return;
    }

    if (card.evolvesFrom && existing.cardId === card.evolvesFrom) {
      actor.mana -= Math.max(1, cost - 1);
      actor.hand.splice(handIdx, 1);
      const evolved = createLaneUnit(card, lvl);
      evolved.atk += 20;
      evolved.shield = existing.shield + 20;
      actor.lanes[laneIdx] = evolved;
      if (!isOpening) room.lastEvent = `${actor.name} EVOLVED into Lv.${lvl} ${card.name}!`;
      broadcastRoom(room);
    }
    return;
  }

  if (!isOpening && action.kind === 'CLASH') {
    let totalLeaderDmg = 0;
    let kos = 0;

    for (let i = 0; i < 3; i += 1) {
      const attacker = actor.lanes[i];
      if (!attacker) continue;
      const atkCard = CARD_BY_ID[attacker.cardId];
      if (!atkCard) continue;

      const unlockedAtk = getUnlockedAbilities(atkCard, attacker.level);
      let dmg = attacker.atk + weatherBonus(room.weather, atkCard.element);
      let pierce = false;

      for (const ab of unlockedAtk) {
        if (ab.effect === 'power_strike') dmg += ab.value;
        if (ab.effect === 'berserk_fury' && attacker.hp <= attacker.maxHp / 2) dmg += ab.value;
        if (ab.effect === 'pierce_armor') pierce = true;
      }

      const defender = target.lanes[i];

      if (defender) {
        const defCard = CARD_BY_ID[defender.cardId];
        if (defCard) {
          const mult = getElementMultiplier(atkCard.element, defCard.element);
          dmg = Math.round(dmg * mult);

          if (!pierce && defender.shield > 0) {
            const absorbed = Math.min(defender.shield, dmg);
            dmg -= absorbed;
            defender.shield -= absorbed;
          }

          defender.hp = Math.max(0, defender.hp - dmg);

          for (const ab of unlockedAtk) {
            if (ab.effect === 'ember_burn' && defender.hp > 0) defender.burned = true;
            if (ab.effect === 'vampiric_drain') {
              attacker.hp = Math.min(attacker.maxHp, attacker.hp + ab.value);
            }
            if (ab.effect === 'shield_pulse') attacker.shield += ab.value;
          }

          for (const dab of getUnlockedAbilities(defCard, defender.level)) {
            if (dab.effect === 'thorns_reflect' && defender.hp > 0) {
              attacker.hp = Math.max(10, attacker.hp - dab.value);
            }
          }

          if (defender.hp <= 0) {
            target.lanes[i] = null;
            kos += 1;
          }
        }
      } else {
        target.leaderHp = Math.max(0, target.leaderHp - dmg);
        totalLeaderDmg += dmg;
      }
    }

    if (target.leaderHp <= 0) {
      room.status = 'FINISHED';
      room.winnerId = actor.playerId;
      room.lastEvent = `${actor.name} shattered the enemy Leader and won!`;
      broadcastRoom(room);
      return;
    }

    room.lastEvent = `${actor.name} Clashed! (${kos} KO, ${totalLeaderDmg} Leader DMG)`;
    room.turnNumber += 1;
    if (target.playerId === room.firstPlayerId) {
      room.roundNumber += 1;
    }
    startTurn(room, target.playerId);
    broadcastRoom(room);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (req.url === '/.proxy') {
      req.url = '/';
    } else if (req.url.startsWith('/.proxy/')) {
      req.url = req.url.slice('/.proxy'.length);
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // Public read-only live state snapshot for initial client hydration / fallback
  app.get('/api/live-state', (req, res) => {
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    const discordId = typeof req.query.discordId === 'string' ? req.query.discordId : '';
    const uid = typeof req.query.uid === 'string' ? req.query.uid : '';
    res.json({
      gameConfig: serverGameConfig,
      cardOverrides: serverCardOverrides,
      packOverrides: serverPackOverrides,
      activeBan: findActiveBan(name, discordId, uid),
      grants: findMatchingGrants(name, discordId, uid),
    });
  });

  // === ADMIN AUTHENTICATION ROUTES ===
  app.get('/api/admin/status', (_req, res) => {
    const hasEnvPasscode = Boolean(getConfiguredEnvPasscode());
    const hasClaimedPasscode = Boolean(claimedPasscodeHash);
    res.json({
      needsClaim: false,
      hasEnvPasscode,
      hasClaimedPasscode,
      passcodeEnabled: hasEnvPasscode || hasClaimedPasscode,
      googleOwnerUnlockAvailable: Boolean(FIREBASE_PROJECT_ID),
      requiresDiscordId: getAllowlistedDiscordIds().length > 0,
    });
  });

  // Permanently disabled: prevents any unauthenticated visitor from setting a new admin passcode after restarts.
  app.post('/api/admin/claim', (_req, res) => {
    res.status(403).json({
      error:
        'Open passcode setup is disabled for security. Set ADMIN_PASSCODE in your server Environment Variables or unlock with the verified owner Google account.',
      needsClaim: false,
      hasEnvPasscode: Boolean(getConfiguredEnvPasscode()),
      passcodeEnabled: Boolean(getConfiguredEnvPasscode()) || Boolean(claimedPasscodeHash),
    });
  });

  app.post('/api/admin/google-login', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limitCheck = checkLoginRateLimit(clientIp);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Wait ${limitCheck.retryAfterSec}s before trying again.`,
      });
      return;
    }

    if (!FIREBASE_PROJECT_ID) {
      res.status(503).json({
        error: 'Google owner verification is not configured on this server.',
      });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const discordUserId = normalizeDiscordId(
      typeof req.body?.discordUserId === 'string' ? req.body.discordUserId : ''
    );
    if (!idToken) {
      res.status(400).json({ error: 'Missing Google ID token.' });
      return;
    }

    let verified: { uid: string; email: string } | null = null;
    try {
      verified = await verifyFirebaseIdToken(idToken);
    } catch {
      res.status(502).json({
        error: 'Unable to verify Google signature right now. Please try again in a moment.',
      });
      return;
    }

    if (!verified) {
      recordFailedLogin(clientIp);
      res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
      return;
    }

    if (!getAllowlistedAdminEmails().includes(verified.email)) {
      recordFailedLogin(clientIp);
      res.status(403).json({
        error: `Google account ${verified.email} is not authorized to unlock this server console.`,
      });
      return;
    }

    if (!isDiscordIdAllowed(discordUserId)) {
      recordFailedLogin(clientIp);
      res.status(403).json({
        error: 'Your Discord ID is not on the DISCORD_ADMIN_IDS moderator allowlist.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    const actor = discordUserId
      ? `Owner:${verified.email} (Discord:${discordUserId})`
      : `Owner:${verified.email}`;
    const hasEnvPasscode = Boolean(getConfiguredEnvPasscode());
    res.json({
      token: signAdminToken(actor),
      actor,
      hasEnvPasscode,
      passcodeEnabled: hasEnvPasscode || Boolean(claimedPasscodeHash),
      viaGoogle: true,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const hasEnvPasscode = Boolean(getConfiguredEnvPasscode());
    const hasClaimedPasscode = Boolean(claimedPasscodeHash);
    if (!hasEnvPasscode && !hasClaimedPasscode) {
      res.status(400).json({
        error:
          'No Admin Passcode is currently configured on this server. Unlock with the verified owner Google account below, or set ADMIN_PASSCODE in your host Environment Variables.',
        needsClaim: false,
        hasEnvPasscode: false,
        passcodeEnabled: false,
      });
      return;
    }

    const limitCheck = checkLoginRateLimit(clientIp);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Wait ${limitCheck.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const discordUserId = normalizeDiscordId(
      typeof req.body?.discordUserId === 'string' ? req.body.discordUserId : ''
    );

    if (!verifyAdminPasscode(passcode)) {
      recordFailedLogin(clientIp);
      res.status(401).json({
        error: hasEnvPasscode
          ? 'Incorrect passcode (checked against server ADMIN_PASSCODE secret).'
          : 'Incorrect session passcode. Unlock with the owner Google account if the server restarted.',
      });
      return;
    }
    if (!isDiscordIdAllowed(discordUserId)) {
      recordFailedLogin(clientIp);
      res.status(403).json({
        error: 'Your Discord ID is not on the DISCORD_ADMIN_IDS moderator allowlist.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    const actor = discordUserId ? `Discord:${discordUserId}` : 'Moderator';
    res.json({
      token: signAdminToken(actor),
      actor,
      hasEnvPasscode,
      passcodeEnabled: true,
    });
  });

  app.post('/api/admin/change-passcode', requireAdminAuth, (req, res) => {
    if (getConfiguredEnvPasscode()) {
      res.status(400).json({
        error:
          'Passcode is managed by the ADMIN_PASSCODE environment variable on your host (Render/AI Studio). Update it there and redeploy.',
      });
      return;
    }
    const newPasscode =
      typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
    if (newPasscode.length < 6) {
      res.status(400).json({ error: 'New passcode must be at least 6 characters long.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    claimedPasscodeHash = { salt, hash: scryptPasscode(newPasscode, salt) };
    res.json({ ok: true, passcodeEnabled: true });
  });

  // === PROTECTED MODERATION CONTROL ROUTES ===
  app.get('/api/admin/rooms', requireAdminAuth, (_req, res) => {
    const list: LiveRoomSummary[] = [];
    for (const room of rooms.values()) {
      const players = [room.players[0], room.players[1]]
        .filter((p): p is PlayerBattleState => Boolean(p))
        .map((p) => ({
          playerId: p.playerId,
          name: p.name,
          playerUid: p.playerUid,
          discordUserId: p.discordUserId,
          leaderHp: p.leaderHp,
          connected: p.connected,
        }));
      list.push({
        code: room.code,
        status: room.status,
        weather: room.weather,
        turnNumber: room.turnNumber,
        players,
        lastEvent: room.lastEvent,
      });
    }

    const onlineMap = new Map<string, OnlinePlayerSummary>();
    for (const [, sess] of sessions.entries()) {
      const key =
        sess.playerUid || `${normalizeTargetKey(sess.playerName)}::${sess.discordUserId || ''}`;
      const existing = onlineMap.get(key);
      if (existing) {
        existing.sessions += 1;
        if (sess.playerName && sess.playerName !== 'Duelist') {
          existing.name = sess.playerName;
        }
        if (sess.discordUserId && !existing.discordUserId) {
          existing.discordUserId = sess.discordUserId;
        }
      } else {
        onlineMap.set(key, {
          name: sess.playerName,
          playerUid: sess.playerUid || undefined,
          discordUserId: sess.discordUserId || undefined,
          sessions: 1,
        });
      }
    }

    res.json({
      rooms: list,
      activeConnections: sessions.size,
      onlinePlayers: Array.from(onlineMap.values()),
    });
  });

  app.post('/api/admin/rooms/:code/kick', requireAdminAuth, (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 160)
        : 'Kicked from PvP room by moderator.';

    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    kickMatchingSessions(playerId, reason);
    res.json({ ok: true });
  });

  app.post('/api/admin/rooms/:code/close', requireAdminAuth, (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 160)
        : 'Match room closed by moderator.';

    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    const targets = [room.players[0].playerId, room.players[1]?.playerId].filter(
      (id): id is string => Boolean(id)
    );
    rooms.delete(code);

    for (const [ws, sess] of sessions.entries()) {
      if (sess.roomCode === code || targets.includes(sess.playerId)) {
        sess.roomCode = null;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'admin:kicked', payload: { reason } }));
        }
      }
    }

    res.json({ ok: true });
  });

  app.post('/api/admin/ban', requireAdminAuth, (req: AdminRequest, res) => {
    const rawTarget = typeof req.body?.targetKey === 'string' ? req.body.targetKey : '';
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 40)
        : rawTarget.trim().slice(0, 40) || 'Player';
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 200)
        : 'Suspended by Arena Moderator.';
    const expiresAt = Number(req.body?.expiresAt) > 0 ? Number(req.body.expiresAt) : 0;

    if (!rawTarget.trim()) {
      res.status(400).json({ error: 'Target player name or Discord ID is required.' });
      return;
    }

    const targetKey = normalizeTargetKey(rawTarget);
    const ban: BanRecord = {
      targetKey,
      displayName,
      reason,
      active: true,
      expiresAt,
      issuedBy: req.adminActor || 'Admin',
    };
    serverBans.set(targetKey, ban);
    const kickedCount = kickMatchingSessions(targetKey, reason, ban);
    res.json({ ok: true, ban, kickedCount });
  });

  app.post('/api/admin/unban', requireAdminAuth, (req, res) => {
    const rawTarget = typeof req.body?.targetKey === 'string' ? req.body.targetKey : '';
    const targetKey = normalizeTargetKey(rawTarget);
    serverBans.delete(targetKey);
    res.json({ ok: true });
  });

  app.post('/api/admin/grants/delete', requireAdminAuth, (req, res) => {
    const grantId = typeof req.body?.grantId === 'string' ? req.body.grantId.trim() : '';
    if (!grantId) {
      res.status(400).json({ error: 'grantId is required.' });
      return;
    }
    serverGrants.delete(grantId);
    res.json({ ok: true });
  });

  // === PUBLIC SUPPORT / REPORTS / APPEALS / PREMIUM CONSOLE INQUIRIES ===
  app.post('/api/tickets/submit', async (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = ticketSubmitAttempts.get(ip);
    if (!bucket || now > bucket.resetAt) {
      ticketSubmitAttempts.set(ip, { count: 1, resetAt: now + 10 * 60_000 });
    } else if (bucket.count >= 8) {
      res.status(429).json({
        error: 'Too many submissions. Please wait a few minutes before sending another message.',
      });
      return;
    } else {
      bucket.count += 1;
    }

    const body = req.body ?? {};
    const category =
      typeof body.category === 'string' &&
      (TICKET_CATEGORIES as readonly string[]).includes(body.category)
        ? (body.category as TicketCategory)
        : null;
    if (!category) {
      res.status(400).json({ error: 'Invalid report category.' });
      return;
    }

    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 100) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
    if (subject.length < 3 || message.length < 5) {
      res.status(400).json({
        error: 'Please enter a short subject (3+ chars) and message (5+ chars).',
      });
      return;
    }

    const senderName =
      typeof body.senderName === 'string' && body.senderName.trim()
        ? body.senderName.trim().slice(0, 40)
        : 'Duelist';
    const senderUid =
      typeof body.senderUid === 'string' && body.senderUid.trim()
        ? body.senderUid.trim().slice(0, 40)
        : 'UNKNOWN';
    const discordUserId =
      typeof body.discordUserId === 'string' ? body.discordUserId.trim().slice(0, 40) : '';
    const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 100) : '';
    const targetPlayer =
      typeof body.targetPlayer === 'string' ? body.targetPlayer.trim().slice(0, 60) : '';
    const subType = typeof body.subType === 'string' ? body.subType.trim().slice(0, 60) : '';

    const rawTicketId = typeof body.ticketId === 'string' ? body.ticketId.trim() : '';
    const ticketId =
      rawTicketId && /^tkt_[a-zA-Z0-9_\-]{6,60}$/.test(rawTicketId)
        ? rawTicketId
        : generateTicketId();

    if (serverTickets.size >= MAX_SERVER_TICKETS) {
      const oldestKey = serverTickets.keys().next().value;
      if (oldestKey) serverTickets.delete(oldestKey);
    }

    const record: ModerationTicketRecord = {
      ticketId,
      category,
      status: 'open',
      subject,
      message,
      senderName,
      senderUid,
      ...(discordUserId ? { discordUserId } : {}),
      ...(contact ? { contact } : {}),
      ...(targetPlayer ? { targetPlayer } : {}),
      ...(subType ? { subType } : {}),
      createdAtMs: now,
      updatedAtMs: now,
    };
    serverTickets.set(ticketId, record);

    const cloudMirrored = await mirrorTicketToFirestoreRest(record);
    res.json({ ok: true, ticketId, createdAtMs: now, cloudMirrored });
  });

  app.get('/api/admin/tickets', requireAdminAuth, (_req, res) => {
    const tickets = Array.from(serverTickets.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
    res.json({ tickets });
  });

  app.post('/api/admin/tickets/:id/status', requireAdminAuth, (req: AdminRequest, res) => {
    const ticketId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!ticketId || !/^[a-zA-Z0-9_\-]{4,80}$/.test(ticketId)) {
      res.status(400).json({ error: 'Invalid ticket ID.' });
      return;
    }
    const status =
      typeof req.body?.status === 'string' &&
      (TICKET_STATUSES as readonly string[]).includes(req.body.status)
        ? (req.body.status as TicketStatus)
        : null;
    if (!status) {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    const adminNote =
      typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 240) : '';
    const existing = serverTickets.get(ticketId);
    if (!existing) {
      res.json({ ok: true, updated: false });
      return;
    }
    const updated: ModerationTicketRecord = {
      ...existing,
      status,
      adminNote: adminNote || existing.adminNote,
      handledBy: req.adminActor || 'Admin',
      updatedAtMs: Date.now(),
    };
    serverTickets.set(ticketId, updated);
    res.json({ ok: true, updated: true, ticket: updated });
  });

  app.delete('/api/admin/tickets/:id', requireAdminAuth, (req, res) => {
    const ticketId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!ticketId || !/^[a-zA-Z0-9_\-]{4,80}$/.test(ticketId)) {
      res.status(400).json({ error: 'Invalid ticket ID.' });
      return;
    }
    serverTickets.delete(ticketId);
    res.json({ ok: true });
  });

  app.post('/api/admin/sync', requireAdminAuth, (req, res) => {
    const body = req.body ?? {};
    let grantDeliveredCount = 0;

    const prevMaint = serverGameConfig.maintenanceMode;
    const prevAnnouncement = serverGameConfig.announcementText;

    if (body.gameConfig && typeof body.gameConfig === 'object') {
      const cfg = body.gameConfig as Partial<LiveGameConfig>;
      serverGameConfig = {
        maintenanceMode: Boolean(cfg.maintenanceMode),
        maintenanceMessage:
          typeof cfg.maintenanceMessage === 'string' && cfg.maintenanceMessage.trim()
            ? cfg.maintenanceMessage.slice(0, 200)
            : DEFAULT_GAME_CONFIG.maintenanceMessage,
        announcementText:
          typeof cfg.announcementText === 'string' ? cfg.announcementText.slice(0, 240) : '',
        announcementLevel:
          cfg.announcementLevel === 'event' || cfg.announcementLevel === 'warning'
            ? cfg.announcementLevel
            : 'info',
        dropRateMultiplier: Math.max(0.5, Math.min(5, Number(cfg.dropRateMultiplier) || 1)),
        pityThresholdOverride: Math.max(
          1,
          Math.min(10, Math.round(Number(cfg.pityThresholdOverride) || 4))
        ),
      };
      if (serverGameConfig.maintenanceMode !== prevMaint && discordOfficialConfig.autoUpdateStatus) {
        void refreshOfficialLiveStatus(false);
      }
      if (
        serverGameConfig.announcementText &&
        serverGameConfig.announcementText !== prevAnnouncement &&
        discordOfficialConfig.mirrorBroadcasts
      ) {
        void mirrorBroadcastAnnouncementToDiscord(
          serverGameConfig.announcementText,
          serverGameConfig.announcementLevel
        );
      }
    }

    if (body.cardOverrides && typeof body.cardOverrides === 'object') {
      serverCardOverrides = body.cardOverrides as Record<string, CardOverride>;
    }

    if (body.packOverrides && typeof body.packOverrides === 'object') {
      serverPackOverrides = body.packOverrides as Record<string, PackOverride>;
    }

    if (Array.isArray(body.bans)) {
      serverBans.clear();
      for (const b of body.bans as BanRecord[]) {
        if (b && b.targetKey && isBanCurrentlyActive(b)) {
          serverBans.set(normalizeTargetKey(b.targetKey), b);
        }
      }
    }

    if (body.grant && typeof body.grant === 'object') {
      const raw = body.grant as Partial<PlayerGrantRecord>;
      const targetKey = normalizeGrantTargetKey(String(raw.targetKey || raw.targetName || ''));
      const gold = Math.max(0, Math.min(50000, Math.round(Number(raw.gold) || 0)));
      const shards = Math.max(0, Math.min(50000, Math.round(Number(raw.shards) || 0)));
      const specialTokens = Math.max(0, Math.min(50, Math.round(Number(raw.specialTokens) || 0)));
      const requestedCardId = typeof raw.cardId === 'string' ? raw.cardId.trim() : '';
      const validCardId = requestedCardId && CARD_BY_ID[requestedCardId] ? requestedCardId : '';
      const cardQty = validCardId
        ? Math.max(1, Math.min(10, Math.round(Number(raw.cardQty) || 1)))
        : 0;
      const grantPremium = Boolean(raw.grantPremium);
      if (
        targetKey &&
        (gold > 0 || shards > 0 || specialTokens > 0 || grantPremium || (validCardId && cardQty > 0))
      ) {
        const sanitized: PlayerGrantRecord = {
          grantId:
            typeof raw.grantId === 'string' && raw.grantId.trim()
              ? raw.grantId.trim().slice(0, 80)
              : `grant_${targetKey}`,
          targetKey,
          targetName:
            typeof raw.targetName === 'string' && raw.targetName.trim()
              ? raw.targetName.trim().slice(0, 40)
              : targetKey === 'all'
                ? 'ALL Players'
                : targetKey,
          gold,
          shards,
          ...(specialTokens > 0 ? { specialTokens } : {}),
          ...(grantPremium ? { grantPremium: true } : {}),
          ...(validCardId ? { cardId: validCardId, cardQty } : {}),
          note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 160) : '',
          active: raw.active !== false,
          issuedBy: typeof raw.issuedBy === 'string' ? raw.issuedBy.slice(0, 128) : 'Admin',
          createdAtMs:
            typeof raw.createdAtMs === 'number' && raw.createdAtMs > 0
              ? Math.floor(raw.createdAtMs)
              : Date.now(),
        };
        serverGrants.set(sanitized.grantId, sanitized);
        if (sanitized.active) {
          grantDeliveredCount = pushGrantToMatchingSessions(sanitized);
          if (
            sanitized.grantPremium &&
            sanitized.targetKey !== 'all' &&
            discordOfficialConfig.autoPostPremium &&
            getOfficialDiscordCreds().ready
          ) {
            void postPremiumMemberShoutout(sanitized.targetName, sanitized.targetKey, false);
          }
        }
      }
    }

    broadcastGlobalModeration();
    res.json({ ok: true, grantDeliveredCount });
  });

  // === OFFICIAL CROWNFALL SUPPORT DISCORD ADMIN ROUTES ===
  app.get('/api/admin/discord-official', requireAdminAuth, (_req, res) => {
    res.json(buildOfficialStatusResponse());
  });

  app.post('/api/admin/discord-official/verify', requireAdminAuth, async (_req, res) => {
    const { guildId, ready } = getOfficialDiscordCreds();
    if (!ready) {
      res.status(400).json({
        error: 'Set DISCORD_BOT_TOKEN and OFFICIAL_DISCORD_GUILD_ID in Settings → Secrets first.',
      });
      return;
    }
    const guildRes = await discordApiRequest<{
      id: string;
      name: string;
      approximate_member_count?: number;
    }>(`/guilds/${guildId}?with_counts=true`);
    if (!guildRes.ok || !guildRes.data) {
      appendDiscordBotLog('Verify Connection', false, guildRes.error || 'Verification failed.');
      res.status(guildRes.status || 502).json({ error: guildRes.error || 'Could not reach server.' });
      return;
    }
    appendDiscordBotLog(
      'Verify Connection',
      true,
      `Verified official server: ${guildRes.data.name}.`
    );
    res.json({
      ok: true,
      guild: {
        name: guildRes.data.name,
        memberCount: guildRes.data.approximate_member_count ?? null,
      },
      state: buildOfficialStatusResponse(),
    });
  });

  app.post('/api/admin/discord-official/auto-detect', requireAdminAuth, async (_req, res) => {
    const { guildId, ready } = getOfficialDiscordCreds();
    if (!ready) {
      res.status(400).json({
        error: 'Set DISCORD_BOT_TOKEN and OFFICIAL_DISCORD_GUILD_ID in Settings → Secrets first.',
      });
      return;
    }
    const chRes = await discordApiRequest<
      Array<{ id: string; name: string; type: number; guild_id?: string }>
    >(`/guilds/${guildId}/channels`);
    if (!chRes.ok || !Array.isArray(chRes.data)) {
      appendDiscordBotLog('Auto-Detect Channels', false, chRes.error || 'Channel lookup failed.');
      res.status(chRes.status || 502).json({ error: chRes.error || 'Could not fetch channels.' });
      return;
    }
    const textChannels = chRes.data.filter(
      (c) => (c.type === 0 || c.type === 5) && isValidDiscordSnowflake(c.id)
    );
    const matched: Partial<Record<DiscordChannelKey, string>> = {};
    for (const meta of DISCORD_OFFICIAL_CHANNELS) {
      const found = textChannels.find((ch) => {
        const norm = normalizeDiscordChannelName(ch.name);
        return meta.slugHints.some((hint) => norm === hint || norm.endsWith(`-${hint}`) || norm.endsWith(hint));
      });
      if (found) {
        matched[meta.key] = found.id;
      }
    }
    discordOfficialConfig.channels = {
      ...discordOfficialConfig.channels,
      ...matched,
    };
    discordOfficialConfig.lastAutoDetectMs = Date.now();
    const matchedCount = Object.keys(matched).length;
    appendDiscordBotLog(
      'Auto-Detect Channels',
      true,
      `Matched ${matchedCount} of ${DISCORD_OFFICIAL_CHANNELS.length} channels automatically.`
    );
    res.json({ ok: true, matchedCount, matched, state: buildOfficialStatusResponse() });
  });

  app.post('/api/admin/discord-official/config', requireAdminAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      autoUpdateStatus?: boolean;
      autoPostPremium?: boolean;
      mirrorBroadcasts?: boolean;
      channels?: Record<string, unknown>;
    };
    const nextChannels: Partial<Record<DiscordChannelKey, string>> = {};
    const { ready } = getOfficialDiscordCreds();
    const rawChannels = body.channels && typeof body.channels === 'object' ? body.channels : {};

    for (const meta of DISCORD_OFFICIAL_CHANNELS) {
      const rawVal = rawChannels[meta.key];
      const cleaned = typeof rawVal === 'string' ? rawVal.trim() : '';
      if (!cleaned) continue;
      if (!isValidDiscordSnowflake(cleaned)) {
        res.status(400).json({
          error: `Invalid channel ID for #${meta.discordName}. Use a 17–20 digit numeric ID.`,
        });
        return;
      }
      if (ready && cleaned !== discordOfficialConfig.channels[meta.key]) {
        const verified = await verifyChannelBelongsToOfficialGuild(cleaned);
        if (!verified.ok) {
          res.status(403).json({
            error: `#${meta.discordName}: ${verified.error}`,
          });
          return;
        }
      }
      nextChannels[meta.key] = cleaned;
    }

    // Reset stored status/panel message IDs if their channel changed
    if (nextChannels.gameStatus !== discordOfficialConfig.channels.gameStatus) {
      discordOfficialConfig.statusMessageId = null;
    }
    for (const panelKey of DISCORD_PANEL_KEYS) {
      if (nextChannels[panelKey] !== discordOfficialConfig.channels[panelKey]) {
        delete discordOfficialConfig.panelMessageIds[panelKey];
      }
    }

    discordOfficialConfig.channels = nextChannels;
    if (typeof body.autoUpdateStatus === 'boolean') {
      discordOfficialConfig.autoUpdateStatus = body.autoUpdateStatus;
    }
    if (typeof body.autoPostPremium === 'boolean') {
      discordOfficialConfig.autoPostPremium = body.autoPostPremium;
    }
    if (typeof body.mirrorBroadcasts === 'boolean') {
      discordOfficialConfig.mirrorBroadcasts = body.mirrorBroadcasts;
    }
    appendDiscordBotLog(
      'Save Settings',
      true,
      `Saved ${Object.keys(nextChannels).length} official channel mappings.`
    );
    res.json({ ok: true, state: buildOfficialStatusResponse() });
  });

  app.post('/api/admin/discord-official/status/refresh', requireAdminAuth, async (_req, res) => {
    const result = await refreshOfficialLiveStatus(true);
    if (!result.ok) {
      res.status(400).json({ error: result.error, state: buildOfficialStatusResponse() });
      return;
    }
    res.json({ ok: true, edited: result.edited, state: buildOfficialStatusResponse() });
  });

  app.post('/api/admin/discord-official/announcement', requireAdminAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      channelKey?: string;
      title?: string;
      message?: string;
      version?: string;
    };
    const key = body.channelKey as DiscordAnnouncementChannelKey;
    if (!DISCORD_ANNOUNCEMENT_KEYS.includes(key)) {
      res.status(400).json({ error: 'Invalid announcement target channel.' });
      return;
    }
    const channelId = discordOfficialConfig.channels[key];
    if (!channelId) {
      res.status(400).json({
        error: `Map the #${DISCORD_CHANNEL_BY_KEY[key].discordName} channel ID first.`,
      });
      return;
    }
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 3500) : '';
    const version = typeof body.version === 'string' ? body.version.trim().slice(0, 40) : '';
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const verified = await verifyChannelBelongsToOfficialGuild(channelId);
    if (!verified.ok) {
      res.status(403).json({ error: verified.error });
      return;
    }
    const color =
      key === 'changelog'
        ? 0x10b981
        : key === 'premiumAnnouncements'
          ? 0xe879f9
          : key === 'latestUpdates'
            ? 0x38bdf8
            : 0xf59e0b;
    const embed: Record<string, unknown> = {
      title: version ? `${title} · ${version}` : title,
      description: message,
      color,
      footer: { text: `Crownfall Support · #${DISCORD_CHANNEL_BY_KEY[key].discordName}` },
      timestamp: new Date().toISOString(),
    };
    const sent = await discordApiRequest<{ id: string }>(`/channels/${channelId}/messages`, {
      method: 'POST',
      body: { embeds: [embed] },
    });
    appendDiscordBotLog(
      'Post Announcement',
      sent.ok,
      sent.ok
        ? `Posted "${title}" to #${DISCORD_CHANNEL_BY_KEY[key].discordName}.`
        : sent.error || 'Post failed.',
      key
    );
    if (!sent.ok) {
      res.status(502).json({ error: sent.error, state: buildOfficialStatusResponse() });
      return;
    }
    res.json({ ok: true, state: buildOfficialStatusResponse() });
  });

  app.post('/api/admin/discord-official/panel', requireAdminAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      panelKey?: string;
      title?: string;
      description?: string;
    };
    const panelKey = body.panelKey as DiscordPanelKey;
    if (!DISCORD_PANEL_KEYS.includes(panelKey)) {
      res.status(400).json({ error: 'Invalid panel key.' });
      return;
    }
    const channelId = discordOfficialConfig.channels[panelKey];
    if (!channelId) {
      res.status(400).json({
        error: `Map the #${DISCORD_CHANNEL_BY_KEY[panelKey].discordName} channel ID first.`,
      });
      return;
    }
    const tpl = DISCORD_PANEL_TEMPLATES[panelKey];
    const embed = {
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 200)
          : tpl.title,
      description:
        typeof body.description === 'string' && body.description.trim()
          ? body.description.trim().slice(0, 3500)
          : tpl.description,
      color: tpl.color,
      ...(tpl.fields ? { fields: tpl.fields } : {}),
      footer: { text: 'Crownfall Official Server' },
      timestamp: new Date().toISOString(),
    };
    const result = await upsertOfficialDiscordMessage(
      channelId,
      discordOfficialConfig.panelMessageIds[panelKey] ?? null,
      embed
    );
    if (!result.ok || !result.messageId) {
      appendDiscordBotLog(
        'Sync Panel',
        false,
        result.error || `Failed to sync #${DISCORD_CHANNEL_BY_KEY[panelKey].discordName}.`,
        panelKey
      );
      res.status(502).json({ error: result.error, state: buildOfficialStatusResponse() });
      return;
    }
    discordOfficialConfig.panelMessageIds[panelKey] = result.messageId;
    appendDiscordBotLog(
      'Sync Panel',
      true,
      result.edited
        ? `Edited #${DISCORD_CHANNEL_BY_KEY[panelKey].discordName} panel in place.`
        : `Published #${DISCORD_CHANNEL_BY_KEY[panelKey].discordName} panel.`,
      panelKey
    );
    res.json({ ok: true, edited: result.edited, state: buildOfficialStatusResponse() });
  });

  app.post('/api/admin/discord-official/test-premium', requireAdminAuth, async (req, res) => {
    const sampleName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 40)
        : 'Sample Duelist';
    const result = await postPremiumMemberShoutout(sampleName, 'CF-TEST-0001', true);
    if (!result.ok) {
      res.status(400).json({ error: result.error, state: buildOfficialStatusResponse() });
      return;
    }
    res.json({ ok: true, state: buildOfficialStatusResponse() });
  });

  const SECRET_REDEEM_CODES = [
    {
      codeId: 'love-crownfall',
      sha256: '60168d5b4337a9d64b6df9cb6676f6108cc105336f213e073e14c50f604394e9',
      gold: 1000,
      shards: 1000,
    },
  ];
  const redeemAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/codes/redeem', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = redeemAttempts.get(ip);
    if (!bucket || now > bucket.resetAt) {
      redeemAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 15) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
      return;
    } else {
      bucket.count += 1;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const normalized = rawCode.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!normalized || normalized.length > 64) {
      res.status(400).json({ error: 'Please enter a valid secret code.' });
      return;
    }

    const incomingHash = Buffer.from(
      crypto.createHash('sha256').update(normalized).digest('hex'),
      'hex'
    );
    const matched = SECRET_REDEEM_CODES.find((entry) => {
      const expectedHash = Buffer.from(entry.sha256, 'hex');
      return (
        incomingHash.length === expectedHash.length &&
        crypto.timingSafeEqual(incomingHash, expectedHash)
      );
    });

    if (!matched) {
      res.status(400).json({ error: 'Invalid secret code. Check spelling and try again.' });
      return;
    }

    res.json({
      ok: true,
      codeId: matched.codeId,
      gold: matched.gold,
      shards: matched.shards,
    });
  });

  app.post('/api/discord-token', async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const clientId = process.env.VITE_DISCORD_CLIENT_ID;
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;
    if (!code || !clientId || !clientSecret) {
      res.status(400).json({ error: 'Discord OAuth is not configured on this server.' });
      return;
    }
    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code,
        }),
      });
      const data = await tokenRes.json();
      res.json({ access_token: data.access_token });
    } catch {
      res.status(500).json({ error: 'Failed to exchange Discord token.' });
    }
  });

  // === GUILDS, TREASURY, APPLICATIONS & 24-HOUR GUILD WARS ===
  app.get('/api/guilds/state', (req, res) => {
    const playerUid = typeof req.query.playerUid === 'string' ? req.query.playerUid.trim() : '';
    res.json(buildGuildClientSnapshot(playerUid));
  });

  app.post('/api/guilds/apply', async (req, res) => {
    const body = req.body ?? {};
    const applicantUid = typeof body.playerUid === 'string' ? body.playerUid.trim().toUpperCase() : '';
    const applicantName =
      typeof body.playerName === 'string' && body.playerName.trim()
        ? body.playerName.trim().slice(0, 24)
        : 'Duelist';
    const discordUserId =
      typeof body.discordUserId === 'string' ? body.discordUserId.trim().slice(0, 40) : '';

    if (!isValidPlayerUid(applicantUid)) {
      res.status(400).json({ error: 'Valid Player UID is required to apply for a Guild.' });
      return;
    }
    if (findActiveBan(applicantName, discordUserId, applicantUid)) {
      res.status(403).json({ error: 'Suspended players cannot create a Guild.' });
      return;
    }
    if (findPlayerGuild(applicantUid)) {
      res.status(400).json({ error: 'Leave your current Guild before applying to found a new one.' });
      return;
    }

    const existingPending = Array.from(serverGuildApplications.values()).find(
      (a) => a.applicantUid.toUpperCase() === applicantUid && a.status === 'pending'
    );
    if (existingPending) {
      res.status(400).json({
        error: `You already have a pending application for [${existingPending.guildTag}] ${existingPending.guildName}. Wait for Moderator approval.`,
      });
      return;
    }

    const guildName = typeof body.guildName === 'string' ? body.guildName.trim().slice(0, 24) : '';
    const guildTag = normalizeGuildTag(typeof body.guildTag === 'string' ? body.guildTag : '');
    const motto = typeof body.motto === 'string' ? body.motto.trim().slice(0, 140) : '';
    const joinPolicy: GuildJoinPolicy = body.joinPolicy === 'request' ? 'request' : 'open';
    const rawCrest = typeof body.crestId === 'string' ? body.crestId : 'gold_crown';
    const crestId: GuildCrestId =
      rawCrest in GUILD_CREST_BY_ID ? (rawCrest as GuildCrestId) : 'gold_crown';

    if (guildName.length < 3 || guildName.length > 24) {
      res.status(400).json({ error: 'Guild name must be between 3 and 24 characters.' });
      return;
    }
    if (guildTag.length < 3 || guildTag.length > 5) {
      res.status(400).json({ error: 'Guild tag must be 3–5 letters or numbers.' });
      return;
    }

    const nameKey = normalizeGuildNameKey(guildName);
    for (const g of serverGuilds.values()) {
      if (normalizeGuildNameKey(g.name) === nameKey) {
        res.status(400).json({ error: 'A Guild with that name already exists.' });
        return;
      }
      if (g.tag === guildTag) {
        res.status(400).json({ error: `Guild tag [${guildTag}] is already taken.` });
        return;
      }
    }

    const now = Date.now();
    const applicationId = `gapp_${now}_${crypto.randomBytes(3).toString('hex')}`;
    const appRec: GuildApplicationRecord = {
      applicationId,
      applicantUid,
      applicantName,
      ...(discordUserId ? { discordUserId } : {}),
      guildName,
      guildTag,
      crestId,
      motto: motto || 'United for Crownfall Wars!',
      joinPolicy,
      status: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    };

    serverGuildApplications.set(applicationId, appRec);
    saveGuildStateToDisk();
    void mirrorGuildApplicationToFirestoreRest(appRec);

    res.json({ ok: true, application: appRec, snapshot: buildGuildClientSnapshot(applicantUid) });
  });

  app.post('/api/guilds/:id/join', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const playerUid = typeof req.body?.playerUid === 'string' ? req.body.playerUid.trim().toUpperCase() : '';
    const playerName =
      typeof req.body?.playerName === 'string' && req.body.playerName.trim()
        ? req.body.playerName.trim().slice(0, 24)
        : 'Duelist';
    const discordUserId =
      typeof req.body?.discordUserId === 'string' ? req.body.discordUserId.trim().slice(0, 40) : '';
    const message =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 100) : '';

    if (!isValidPlayerUid(playerUid)) {
      res.status(400).json({ error: 'Valid Player UID is required.' });
      return;
    }
    if (findActiveBan(playerName, discordUserId, playerUid)) {
      res.status(403).json({ error: 'Suspended players cannot join Guilds.' });
      return;
    }
    const existingGuild = findPlayerGuild(playerUid);
    if (existingGuild) {
      res.status(400).json({ error: `You are already in [${existingGuild.tag}] ${existingGuild.name}.` });
      return;
    }

    const lvDef = getGuildLevelDef(guild.level);
    if (guild.members.length >= lvDef.maxMembers) {
      res.status(400).json({ error: `Guild is full (${lvDef.maxMembers}/${lvDef.maxMembers} members).` });
      return;
    }

    if (guild.joinPolicy === 'request') {
      if (guild.joinRequests.some((r) => r.playerUid.toUpperCase() === playerUid)) {
        res.status(400).json({ error: 'You already sent a join request to this Guild.' });
        return;
      }
      guild.joinRequests = [
        ...guild.joinRequests.slice(-24),
        {
          playerUid,
          name: playerName,
          ...(discordUserId ? { discordUserId } : {}),
          message: message || 'Ready to battle for the Guild!',
          createdAtMs: Date.now(),
        },
      ];
      guild.updatedAtMs = Date.now();
      saveGuildStateToDisk();
      broadcastGuildSync([guild.guildId]);
      res.json({
        ok: true,
        joined: false,
        requested: true,
        snapshot: buildGuildClientSnapshot(playerUid),
      });
      return;
    }

    guild.members.push({
      playerUid,
      name: playerName,
      ...(discordUserId ? { discordUserId } : {}),
      role: 'member',
      donatedCoins: 0,
      donatedShards: 0,
      warPoints: 0,
      warStars: 0,
      joinedAtMs: Date.now(),
    });
    appendGuildFeed(guild, {
      kind: 'system',
      senderName: 'Guild Herald',
      text: `${playerName} joined the Guild!`,
    });
    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId], playerUid);
    res.json({
      ok: true,
      joined: true,
      requested: false,
      snapshot: buildGuildClientSnapshot(playerUid),
    });
  });

  app.post('/api/guilds/:id/leave', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const playerUid = typeof req.body?.playerUid === 'string' ? req.body.playerUid.trim().toUpperCase() : '';
    const idx = guild.members.findIndex((m) => m.playerUid.toUpperCase() === playerUid);
    if (idx === -1) {
      res.status(400).json({ error: 'You are not a member of this Guild.' });
      return;
    }

    const leaving = guild.members[idx];
    guild.members.splice(idx, 1);

    if (guild.members.length === 0) {
      if (guild.activeWarId) {
        const activeWar = serverGuildWars.get(guild.activeWarId);
        if (activeWar && activeWar.status === 'active') {
          activeWar.status = 'completed';
          activeWar.winnerGuildId =
            activeWar.challenger.guildId === guild.guildId
              ? activeWar.opponent.guildId
              : activeWar.challenger.guildId;
        }
      }
      serverGuilds.delete(guild.guildId);
      saveGuildStateToDisk();
      broadcastGuildSync([guild.guildId], playerUid);
      res.json({ ok: true, disbanded: true, snapshot: buildGuildClientSnapshot(playerUid) });
      return;
    }

    if (leaving.role === 'leader') {
      guild.members.sort((a, b) => getRoleRank(b.role) - getRoleRank(a.role) || a.joinedAtMs - b.joinedAtMs);
      guild.members[0].role = 'leader';
      appendGuildFeed(guild, {
        kind: 'system',
        senderName: 'Guild Herald',
        text: `${leaving.name} left the Guild. ${guild.members[0].name} is now the Guild Leader!`,
      });
    } else {
      appendGuildFeed(guild, {
        kind: 'system',
        senderName: 'Guild Herald',
        text: `${leaving.name} left the Guild.`,
      });
    }

    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId], playerUid);
    res.json({ ok: true, disbanded: false, snapshot: buildGuildClientSnapshot(playerUid) });
  });

  app.post('/api/guilds/:id/requests/resolve', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim().toUpperCase() : '';
    const accept = Boolean(req.body?.accept);

    const actor = guild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    if (!actor || !isOfficerRole(actor.role)) {
      res.status(403).json({ error: 'Only Leader, Co-Leader, or Elder can review join requests.' });
      return;
    }

    const reqIdx = guild.joinRequests.findIndex((r) => r.playerUid.toUpperCase() === targetUid);
    if (reqIdx === -1) {
      res.status(404).json({ error: 'Join request not found.' });
      return;
    }

    const joinReq = guild.joinRequests[reqIdx];
    guild.joinRequests.splice(reqIdx, 1);

    if (accept) {
      const lvDef = getGuildLevelDef(guild.level);
      if (guild.members.length >= lvDef.maxMembers) {
        res.status(400).json({ error: 'Guild member capacity is full. Upgrade Guild Level first.' });
        return;
      }
      if (!findPlayerGuild(joinReq.playerUid)) {
        guild.members.push({
          playerUid: joinReq.playerUid,
          name: joinReq.name,
          ...(joinReq.discordUserId ? { discordUserId: joinReq.discordUserId } : {}),
          role: 'member',
          donatedCoins: 0,
          donatedShards: 0,
          warPoints: 0,
          warStars: 0,
          joinedAtMs: Date.now(),
        });
        appendGuildFeed(guild, {
          kind: 'system',
          senderName: 'Guild Herald',
          text: `${joinReq.name} was accepted into the Guild by ${actor.name}!`,
        });
      }
    }

    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId], joinReq.playerUid);
    res.json({ ok: true, snapshot: buildGuildClientSnapshot(actorUid) });
  });

  app.post('/api/guilds/:id/members/role', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim().toUpperCase() : '';
    const action = typeof req.body?.action === 'string' ? req.body.action : '';

    const actor = guild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    const targetIdx = guild.members.findIndex((m) => m.playerUid.toUpperCase() === targetUid);
    if (!actor || targetIdx === -1) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    const target = guild.members[targetIdx];
    if (actor.playerUid === target.playerUid) {
      res.status(400).json({ error: 'Cannot change your own role here.' });
      return;
    }
    if (getRoleRank(actor.role) <= getRoleRank(target.role) || !isLeadershipRole(actor.role)) {
      res.status(403).json({ error: 'Insufficient Guild rank for this action.' });
      return;
    }

    if (action === 'kick') {
      guild.members.splice(targetIdx, 1);
      appendGuildFeed(guild, {
        kind: 'system',
        senderName: 'Guild Herald',
        text: `${target.name} was removed from the Guild by ${actor.name}.`,
      });
    } else if (action === 'set_role') {
      const nextRole = req.body?.role as GuildRole;
      if (!['co_leader', 'elder', 'member'].includes(nextRole)) {
        res.status(400).json({ error: 'Invalid target role.' });
        return;
      }
      if (nextRole === 'co_leader' && actor.role !== 'leader') {
        res.status(403).json({ error: 'Only the Guild Leader can appoint Co-Leaders.' });
        return;
      }
      target.role = nextRole;
      appendGuildFeed(guild, {
        kind: 'system',
        senderName: 'Guild Herald',
        text: `${target.name} was assigned ${nextRole.replace('_', '-')} by ${actor.name}.`,
      });
    } else {
      res.status(400).json({ error: 'Unsupported member action.' });
      return;
    }

    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId], target.playerUid);
    res.json({ ok: true, snapshot: buildGuildClientSnapshot(actorUid) });
  });

  app.post('/api/guilds/:id/chat', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const playerUid = typeof req.body?.playerUid === 'string' ? req.body.playerUid.trim().toUpperCase() : '';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 180) : '';
    const member = guild.members.find((m) => m.playerUid.toUpperCase() === playerUid);
    if (!member) {
      res.status(403).json({ error: 'Join this Guild to chat.' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    if (typeof req.body?.playerName === 'string' && req.body.playerName.trim()) {
      member.name = req.body.playerName.trim().slice(0, 24);
    }
    appendGuildFeed(guild, {
      kind: 'chat',
      senderName: member.name,
      senderRole: member.role,
      text,
    });
    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId]);
    res.json({ ok: true, snapshot: buildGuildClientSnapshot(playerUid) });
  });

  app.post('/api/guilds/:id/treasury/donate', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const playerUid = typeof req.body?.playerUid === 'string' ? req.body.playerUid.trim().toUpperCase() : '';
    const coins = Math.max(0, Math.min(25000, Math.floor(Number(req.body?.coins) || 0)));
    const shards = Math.max(0, Math.min(25000, Math.floor(Number(req.body?.shards) || 0)));
    const member = guild.members.find((m) => m.playerUid.toUpperCase() === playerUid);
    if (!member) {
      res.status(403).json({ error: 'Only Guild members can donate to the Treasury.' });
      return;
    }
    if (coins <= 0 && shards <= 0) {
      res.status(400).json({ error: 'Enter Coins or Shards to donate.' });
      return;
    }
    if (typeof req.body?.playerName === 'string' && req.body.playerName.trim()) {
      member.name = req.body.playerName.trim().slice(0, 24);
    }

    guild.treasury.coins += coins;
    guild.treasury.shards += shards;
    guild.treasury.totalCoinsDonated += coins;
    guild.treasury.totalShardsDonated += shards;
    member.donatedCoins += coins;
    member.donatedShards += shards;

    const parts: string[] = [];
    if (coins > 0) parts.push(`${coins} Coins`);
    if (shards > 0) parts.push(`${shards} Shards`);
    appendGuildFeed(guild, {
      kind: 'treasury',
      senderName: member.name,
      senderRole: member.role,
      text: `Donated ${parts.join(' & ')} to the Guild Treasury!`,
    });

    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId]);
    res.json({ ok: true, coins, shards, snapshot: buildGuildClientSnapshot(playerUid) });
  });

  app.post('/api/guilds/:id/treasury/upgrade', (req, res) => {
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';
    const actor = guild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    if (!actor || !isLeadershipRole(actor.role)) {
      res.status(403).json({ error: 'Only Guild Leader or Co-Leader can upgrade the Guild.' });
      return;
    }
    if (guild.level >= MAX_GUILD_LEVEL) {
      res.status(400).json({ error: 'Guild is already at Max Level!' });
      return;
    }
    const curDef = getGuildLevelDef(guild.level);
    if (
      guild.treasury.coins < curDef.upgradeCostCoins ||
      guild.treasury.shards < curDef.upgradeCostShards
    ) {
      res.status(400).json({
        error: `Need ${curDef.upgradeCostCoins} Treasury Coins & ${curDef.upgradeCostShards} Shards to reach Level ${guild.level + 1}.`,
      });
      return;
    }

    guild.treasury.coins -= curDef.upgradeCostCoins;
    guild.treasury.shards -= curDef.upgradeCostShards;
    guild.level += 1;
    const nextDef = getGuildLevelDef(guild.level);

    appendGuildFeed(guild, {
      kind: 'treasury',
      senderName: actor.name,
      senderRole: actor.role,
      text: `Upgraded Guild to Level ${guild.level}! Max Capacity: ${nextDef.maxMembers} · Win Bonus: +${nextDef.bonusWinGold} Coins · War Payout ×${nextDef.warRewardMultiplier}.`,
    });

    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId]);
    res.json({ ok: true, snapshot: buildGuildClientSnapshot(actorUid) });
  });

  app.post('/api/guilds/:id/war/challenge', (req, res) => {
    tickAllGuildWars();
    const fromGuildId = String(req.params.id || '').trim();
    const fromGuild = serverGuilds.get(fromGuildId);
    if (!fromGuild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';
    const actor = fromGuild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    if (!actor || !isLeadershipRole(actor.role)) {
      res.status(403).json({ error: 'Only Guild Leader or Co-Leader can challenge rival Guilds to war.' });
      return;
    }
    if (fromGuild.activeWarId) {
      res.status(400).json({ error: 'Your Guild is already fighting an active Guild War!' });
      return;
    }

    // Check if guild already has a pending outgoing challenge
    const existingOutgoing = Array.from(serverGuildChallenges.values()).find(
      (c) => c.fromGuildId === fromGuild.guildId && c.status === 'pending' && Date.now() < c.expiresAtMs
    );
    if (existingOutgoing) {
      res.status(400).json({
        error: `You already have an active challenge sent to [${existingOutgoing.toGuildTag}] ${existingOutgoing.toGuildName}. Cancel it first to challenge a different Guild.`,
      });
      return;
    }

    const targetGuildId = typeof req.body?.targetGuildId === 'string' ? req.body.targetGuildId.trim() : '';
    const targetGuild = serverGuilds.get(targetGuildId);
    if (!targetGuild) {
      res.status(404).json({ error: 'Target rival Guild not found.' });
      return;
    }
    if (targetGuild.guildId === fromGuild.guildId) {
      res.status(400).json({ error: 'You cannot challenge your own Guild.' });
      return;
    }
    if (targetGuild.activeWarId) {
      res.status(400).json({ error: `[${targetGuild.tag}] ${targetGuild.name} is currently fighting another war.` });
      return;
    }

    const rawWagerCoins = Number(req.body?.wagerCoins ?? 0);
    const wagerCoins = Math.max(0, Math.floor(Number.isFinite(rawWagerCoins) ? rawWagerCoins : 0));
    const rawWagerShards = Number(req.body?.wagerShards ?? 0);
    const wagerShards = Math.max(0, Math.floor(Number.isFinite(rawWagerShards) ? rawWagerShards : 0));

    if (wagerCoins > fromGuild.treasury.coins) {
      res.status(400).json({
        error: `Not enough Treasury Coins. Your Treasury has ${fromGuild.treasury.coins.toLocaleString()} Coins (requested ${wagerCoins.toLocaleString()}).`,
      });
      return;
    }
    if (wagerShards > fromGuild.treasury.shards) {
      res.status(400).json({
        error: `Not enough Treasury Shards. Your Treasury has ${fromGuild.treasury.shards.toLocaleString()} Shards (requested ${wagerShards.toLocaleString()}).`,
      });
      return;
    }

    const rawDuration = Number(req.body?.durationHours ?? 24);
    const durationHours = rawDuration === 12 ? 12 : 24;

    // Escrow challenger wager funds from Treasury
    fromGuild.treasury.coins -= wagerCoins;
    fromGuild.treasury.shards -= wagerShards;

    const now = Date.now();
    const challengeId = `gch_${now}_${crypto.randomBytes(3).toString('hex')}`;
    const challenge: GuildWarChallengeRecord = {
      challengeId,
      fromGuildId: fromGuild.guildId,
      fromGuildName: fromGuild.name,
      fromGuildTag: fromGuild.tag,
      fromCrestId: fromGuild.crestId,
      fromLeaderName: actor.name,
      toGuildId: targetGuild.guildId,
      toGuildName: targetGuild.name,
      toGuildTag: targetGuild.tag,
      toCrestId: targetGuild.crestId,
      wagerCoins,
      wagerShards,
      durationHours,
      status: 'pending',
      createdAtMs: now,
      expiresAtMs: now + 48 * 60 * 60 * 1000,
    };

    serverGuildChallenges.set(challengeId, challenge);

    appendGuildFeed(fromGuild, {
      kind: 'war',
      senderName: actor.name,
      senderRole: actor.role,
      text: `Challenged [${targetGuild.tag}] ${targetGuild.name} to a ${durationHours}h Guild War with a 💰${wagerCoins.toLocaleString()} Coins Treasury Wager! Waiting for response.`,
    });

    appendGuildFeed(targetGuild, {
      kind: 'war',
      senderName: 'War Herald',
      text: `⚔️ WAR CHALLENGE RECEIVED! [${fromGuild.tag}] ${fromGuild.name} has challenged your Guild with a 💰${wagerCoins.toLocaleString()} Coins Treasury Wager! Accept or Reject in War Mail tab!`,
    });

    saveGuildStateToDisk();
    broadcastGuildSync([fromGuild.guildId, targetGuild.guildId]);
    res.json({ ok: true, challenge, snapshot: buildGuildClientSnapshot(actorUid) });
  });

  app.post('/api/guilds/:id/war/challenges/:challengeId/respond', (req, res) => {
    tickAllGuildWars();
    const guildId = String(req.params.id || '').trim();
    const challengeId = String(req.params.challengeId || '').trim();
    const action = String(req.body?.action || '').trim().toLowerCase(); // 'accept' | 'decline' | 'cancel'
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';

    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actor = guild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    if (!actor || !isLeadershipRole(actor.role)) {
      res.status(403).json({ error: 'Only Guild Leader or Co-Leader can manage War Challenges.' });
      return;
    }

    const challenge = serverGuildChallenges.get(challengeId);
    if (!challenge || challenge.status !== 'pending') {
      res.status(404).json({ error: 'Challenge is no longer pending or does not exist.' });
      return;
    }

    const fromGuild = serverGuilds.get(challenge.fromGuildId);
    const toGuild = serverGuilds.get(challenge.toGuildId);

    if (action === 'cancel') {
      if (guild.guildId !== challenge.fromGuildId) {
        res.status(403).json({ error: 'Only the challenger Guild can cancel this challenge.' });
        return;
      }
      challenge.status = 'cancelled';
      // Refund escrowed funds
      guild.treasury.coins += challenge.wagerCoins;
      guild.treasury.shards += challenge.wagerShards;

      appendGuildFeed(guild, {
        kind: 'war',
        senderName: actor.name,
        senderRole: actor.role,
        text: `Cancelled war challenge to [${challenge.toGuildTag}] ${challenge.toGuildName}. 💰${challenge.wagerCoins.toLocaleString()} Coins refunded to Treasury.`,
      });

      saveGuildStateToDisk();
      broadcastGuildSync(toGuild ? [guild.guildId, toGuild.guildId] : [guild.guildId]);
      res.json({ ok: true, snapshot: buildGuildClientSnapshot(actorUid) });
      return;
    }

    if (action === 'decline') {
      if (guild.guildId !== challenge.toGuildId) {
        res.status(403).json({ error: 'Only the challenged Guild can decline this challenge.' });
        return;
      }
      challenge.status = 'declined';
      // Refund challenger
      if (fromGuild) {
        fromGuild.treasury.coins += challenge.wagerCoins;
        fromGuild.treasury.shards += challenge.wagerShards;
        appendGuildFeed(fromGuild, {
          kind: 'war',
          senderName: 'War Herald',
          text: `[${guild.tag}] ${guild.name} declined your war challenge. 💰${challenge.wagerCoins.toLocaleString()} Coins refunded to Treasury.`,
        });
      }

      appendGuildFeed(guild, {
        kind: 'war',
        senderName: actor.name,
        senderRole: actor.role,
        text: `Declined war challenge from [${challenge.fromGuildTag}] ${challenge.fromGuildName}.`,
      });

      saveGuildStateToDisk();
      broadcastGuildSync(fromGuild ? [fromGuild.guildId, guild.guildId] : [guild.guildId]);
      res.json({ ok: true, snapshot: buildGuildClientSnapshot(actorUid) });
      return;
    }

    if (action === 'accept') {
      if (guild.guildId !== challenge.toGuildId) {
        res.status(403).json({ error: 'Only the challenged Guild can accept this challenge.' });
        return;
      }
      if (!fromGuild) {
        res.status(400).json({ error: 'Challenger Guild no longer exists.' });
        return;
      }
      if (fromGuild.activeWarId) {
        res.status(400).json({ error: `[${fromGuild.tag}] ${fromGuild.name} is already in another war.` });
        return;
      }
      if (guild.activeWarId) {
        res.status(400).json({ error: 'Your Guild is already in an active war.' });
        return;
      }

      // Check if target guild has enough treasury to match the wager
      if (guild.treasury.coins < challenge.wagerCoins || guild.treasury.shards < challenge.wagerShards) {
        res.status(400).json({
          error: `Insufficient Guild Treasury funds to match stake! Need ${challenge.wagerCoins.toLocaleString()} Coins & ${challenge.wagerShards} Shards. (Your Treasury has ${guild.treasury.coins.toLocaleString()} Coins). Have members donate first!`,
        });
        return;
      }

      // Deduct target guild's matching stake
      guild.treasury.coins -= challenge.wagerCoins;
      guild.treasury.shards -= challenge.wagerShards;

      const now = Date.now();
      const endsAtMs = now + challenge.durationHours * 60 * 60 * 1000;
      const warId = `gwar_${now}_${crypto.randomBytes(3).toString('hex')}`;
      const totalPotCoins = challenge.wagerCoins * 2;
      const totalPotShards = challenge.wagerShards * 2;

      const memberWinCoins = Math.max(150, Math.round(challenge.wagerCoins * 0.05));
      const memberWinShards = Math.max(50, Math.round(challenge.wagerShards * 0.05));

      const war: GuildWarRecord = {
        warId,
        status: 'active',
        stakeTier: 'custom_wager',
        wagerCoins: challenge.wagerCoins,
        wagerShards: challenge.wagerShards,
        totalPotCoins,
        totalPotShards,
        startedAtMs: now,
        endsAtMs,
        stakeCoins: challenge.wagerCoins,
        stakeShards: challenge.wagerShards,
        winCoinsPerMember: memberWinCoins,
        winShardsPerMember: memberWinShards,
        participationCoins: 50,
        participationShards: 20,
        challenger: {
          guildId: fromGuild.guildId,
          guildName: fromGuild.name,
          guildTag: fromGuild.tag,
          crestId: fromGuild.crestId,
          guildLevel: fromGuild.level,
          isNpc: false,
          stars: 0,
          points: 0,
          battlesWon: 0,
          contributors: {},
        },
        opponent: {
          guildId: guild.guildId,
          guildName: guild.name,
          guildTag: guild.tag,
          crestId: guild.crestId,
          guildLevel: guild.level,
          isNpc: false,
          stars: 0,
          points: 0,
          battlesWon: 0,
          contributors: {},
        },
        winnerGuildId: null,
        claimedByUids: [],
      };

      serverGuildWars.set(warId, war);
      fromGuild.activeWarId = warId;
      guild.activeWarId = warId;
      challenge.status = 'accepted';

      appendGuildFeed(fromGuild, {
        kind: 'war',
        senderName: 'War Herald',
        text: `⚔️ WAR STARTED! [${guild.tag}] ${guild.name} ACCEPTED your war challenge! Total Pot: 💰${totalPotCoins.toLocaleString()} Coins on the line! Winner takes all into Treasury!`,
      });

      appendGuildFeed(guild, {
        kind: 'war',
        senderName: actor.name,
        senderRole: actor.role,
        text: `⚔️ WAR ACCEPTED! 24h War LIVE vs [${fromGuild.tag}] ${fromGuild.name}! Matched 💰${challenge.wagerCoins.toLocaleString()} Coins stake. Total Pot: 💰${totalPotCoins.toLocaleString()} Coins!`,
      });

      saveGuildStateToDisk();
      broadcastGuildSync([fromGuild.guildId, guild.guildId]);
      res.json({ ok: true, war, snapshot: buildGuildClientSnapshot(actorUid) });
      return;
    }

    res.status(400).json({ error: `Unknown action: ${action}` });
  });

  app.post('/api/guilds/:id/war/start', (req, res) => {
    tickAllGuildWars();
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';
    const actor = guild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    if (!actor || !isLeadershipRole(actor.role)) {
      res.status(403).json({ error: 'Only Guild Leader or Co-Leader can declare a 24-Hour Guild War.' });
      return;
    }
    if (guild.activeWarId) {
      const active = serverGuildWars.get(guild.activeWarId);
      if (active && active.status === 'active') {
        res.status(400).json({ error: 'Your Guild is already fighting an active 24-hour Guild War!' });
        return;
      }
      guild.activeWarId = null;
    }

    const requestedTier = typeof req.body?.stakeTier === 'string' ? req.body.stakeTier : 'standard';
    const stakeDef =
      GUILD_WAR_STAKES.find((s) => s.id === (requestedTier as GuildWarStakeTier)) ??
      GUILD_WAR_STAKES[0];

    if (
      guild.treasury.coins < stakeDef.treasuryCoinsCost ||
      guild.treasury.shards < stakeDef.treasuryShardsCost
    ) {
      res.status(400).json({
        error: `Need ${stakeDef.treasuryCoinsCost} Treasury Coins & ${stakeDef.treasuryShardsCost} Shards for ${stakeDef.label}.`,
      });
      return;
    }

    guild.treasury.coins -= stakeDef.treasuryCoinsCost;
    guild.treasury.shards -= stakeDef.treasuryShardsCost;

    // Look for an eligible peer player Guild not currently in war
    const peerGuilds = Array.from(serverGuilds.values()).filter(
      (g) => g.guildId !== guild.guildId && !g.activeWarId
    );
    const matchedPeer =
      peerGuilds.length > 0
        ? peerGuilds.sort((a, b) => Math.abs(a.level - guild.level) - Math.abs(b.level - guild.level))[0]
        : null;

    if (!matchedPeer) {
      guild.treasury.coins += stakeDef.treasuryCoinsCost;
      guild.treasury.shards += stakeDef.treasuryShardsCost;
      res.status(400).json({
        error: 'No rival player Guilds available for war right now. Wait for another player Guild to be created to start a Guild vs Guild War!',
      });
      return;
    }

    const now = Date.now();
    const endsAtMs = now + GUILD_WAR_DURATION_MS;
    const warId = `gwar_${now}_${crypto.randomBytes(3).toString('hex')}`;
    const lvDef = getGuildLevelDef(guild.level);

    const war: GuildWarRecord = {
      warId,
      status: 'active',
      stakeTier: stakeDef.id,
      wagerCoins: stakeDef.treasuryCoinsCost,
      wagerShards: stakeDef.treasuryShardsCost,
      totalPotCoins: stakeDef.treasuryCoinsCost * 2,
      totalPotShards: stakeDef.treasuryShardsCost * 2,
      startedAtMs: now,
      endsAtMs,
      stakeCoins: stakeDef.treasuryCoinsCost,
      stakeShards: stakeDef.treasuryShardsCost,
      winCoinsPerMember: Math.round(stakeDef.winCoinsPerMember * lvDef.warRewardMultiplier),
      winShardsPerMember: Math.round(stakeDef.winShardsPerMember * lvDef.warRewardMultiplier),
      participationCoins: stakeDef.participationCoins,
      participationShards: stakeDef.participationShards,
      challenger: {
        guildId: guild.guildId,
        guildName: guild.name,
        guildTag: guild.tag,
        crestId: guild.crestId,
        guildLevel: guild.level,
        isNpc: false,
        stars: 0,
        points: 0,
        battlesWon: 0,
        contributors: {},
      },
      opponent: {
        guildId: matchedPeer.guildId,
        guildName: matchedPeer.name,
        guildTag: matchedPeer.tag,
        crestId: matchedPeer.crestId,
        guildLevel: matchedPeer.level,
        isNpc: false,
        stars: 0,
        points: 0,
        battlesWon: 0,
        contributors: {},
      },
      winnerGuildId: null,
      claimedByUids: [],
    };

    serverGuildWars.set(warId, war);
    guild.activeWarId = warId;
    appendGuildFeed(guild, {
      kind: 'war',
      senderName: actor.name,
      senderRole: actor.role,
      text: `Declared a 24-Hour Guild War vs [${war.opponent.guildTag}] ${war.opponent.guildName} (${stakeDef.label})! Every battle won scores War Points!`,
    });

    const syncedGuildIds = [guild.guildId];
    if (matchedPeer) {
      matchedPeer.activeWarId = warId;
      appendGuildFeed(matchedPeer, {
        kind: 'war',
        senderName: 'War Herald',
        text: `[${guild.tag}] ${guild.name} challenged your Guild to a 24-Hour Guild War! Win battles now to claim victory!`,
      });
      syncedGuildIds.push(matchedPeer.guildId);
    }

    saveGuildStateToDisk();
    broadcastGuildSync(syncedGuildIds);
    res.json({ ok: true, war, snapshot: buildGuildClientSnapshot(actorUid) });
  });

  app.post('/api/guilds/:id/war/stop', (req, res) => {
    tickAllGuildWars();
    const guildId = String(req.params.id || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actorUid = typeof req.body?.actorUid === 'string' ? req.body.actorUid.trim().toUpperCase() : '';
    const actor = guild.members.find((m) => m.playerUid.toUpperCase() === actorUid);
    if (!actor || !isLeadershipRole(actor.role)) {
      res.status(403).json({ error: 'Only Guild Leader or Co-Leader can stop an active Guild War.' });
      return;
    }
    if (!guild.activeWarId) {
      res.status(400).json({ error: 'No active Guild War running.' });
      return;
    }
    const war = serverGuildWars.get(guild.activeWarId);
    if (!war || war.status !== 'active') {
      guild.activeWarId = null;
      res.status(400).json({ error: 'Guild War is not active.' });
      return;
    }

    war.status = 'completed';
    const isChallenger = war.challenger.guildId === guild.guildId;
    war.winnerGuildId = isChallenger ? war.opponent.guildId : war.challenger.guildId;

    const opponentGuildId = isChallenger ? war.opponent.guildId : war.challenger.guildId;
    const opponentGuild = serverGuilds.get(opponentGuildId);

    guild.activeWarId = null;
    if (opponentGuild && opponentGuild.activeWarId === war.warId) {
      opponentGuild.activeWarId = null;
    }

    // Award full pot to opponent on surrender
    if (opponentGuild && (war.totalPotCoins > 0 || war.totalPotShards > 0)) {
      opponentGuild.treasury.coins += war.totalPotCoins;
      opponentGuild.treasury.shards += war.totalPotShards;
      appendGuildFeed(opponentGuild, {
        kind: 'treasury',
        senderName: 'War Herald',
        text: `🏆 Opponent surrendered! 💰${war.totalPotCoins.toLocaleString()} Coins War Pot added to your Guild Treasury!`,
      });
    }

    appendGuildFeed(guild, {
      kind: 'war',
      senderName: actor.name,
      senderRole: actor.role,
      text: `Stopped and surrendered the 24-Hour Guild War early. Opponent declared winner.`,
    });
    if (opponentGuild) {
      appendGuildFeed(opponentGuild, {
        kind: 'war',
        senderName: 'War Herald',
        text: `[${guild.tag}] ${guild.name} surrendered the 24-Hour Guild War! Your Guild wins by default!`,
      });
    }

    saveGuildStateToDisk();
    broadcastGuildSync(opponentGuild ? [guild.guildId, opponentGuild.guildId] : [guild.guildId]);
    res.json({ ok: true, snapshot: buildGuildClientSnapshot(actorUid) });
  });

  app.post('/api/guilds/wars/record-win', (req, res) => {
    tickAllGuildWars();
    const playerUid = typeof req.body?.playerUid === 'string' ? req.body.playerUid.trim().toUpperCase() : '';
    const playerName =
      typeof req.body?.playerName === 'string' && req.body.playerName.trim()
        ? req.body.playerName.trim().slice(0, 24)
        : 'Duelist';
    const rawBattleType = typeof req.body?.battleType === 'string' ? req.body.battleType : 'pvp';
    const battleType: GuildWarBattleType =
      rawBattleType in WAR_BATTLE_SCORES ? (rawBattleType as GuildWarBattleType) : 'pvp';
    const matchKey = typeof req.body?.matchKey === 'string' ? req.body.matchKey.trim().slice(0, 80) : '';

    if (!isValidPlayerUid(playerUid)) {
      res.status(400).json({ error: 'Valid Player UID required.' });
      return;
    }

    const deck = Array.isArray(req.body?.deck) ? req.body.deck : [];
    const hasSpecialCards = deck.some(
      (id: unknown) => typeof id === 'string' && (isSpecialCardId(id) || isEventCardId(id))
    );
    if (hasSpecialCards) {
      res.json({
        ok: true,
        scored: false,
        error: 'Special cards and event cards cannot be used in Guild Wars! Remove them from your deck.',
        snapshot: buildGuildClientSnapshot(playerUid),
      });
      return;
    }

    if (matchKey) {
      if (recordedWarMatchKeys.has(matchKey)) {
        res.json({ ok: true, scored: false, duplicate: true, snapshot: buildGuildClientSnapshot(playerUid) });
        return;
      }
      if (recordedWarMatchKeys.size >= 1000) {
        const first = recordedWarMatchKeys.values().next().value;
        if (first) recordedWarMatchKeys.delete(first);
      }
      recordedWarMatchKeys.add(matchKey);
    }

    const guild = findPlayerGuild(playerUid);
    if (!guild || !guild.activeWarId) {
      res.json({ ok: true, scored: false, snapshot: buildGuildClientSnapshot(playerUid) });
      return;
    }
    const war = serverGuildWars.get(guild.activeWarId);
    if (!war || war.status !== 'active' || Date.now() >= war.endsAtMs) {
      res.json({ ok: true, scored: false, snapshot: buildGuildClientSnapshot(playerUid) });
      return;
    }

    const side =
      war.challenger.guildId === guild.guildId
        ? war.challenger
        : war.opponent.guildId === guild.guildId
          ? war.opponent
          : null;
    if (!side) {
      res.json({ ok: true, scored: false, snapshot: buildGuildClientSnapshot(playerUid) });
      return;
    }

    const scoreDef = WAR_BATTLE_SCORES[battleType];
    const existingContrib = side.contributors[playerUid];
    if (existingContrib && existingContrib.wins >= 30) {
      res.json({ ok: true, scored: false, capped: true, snapshot: buildGuildClientSnapshot(playerUid) });
      return;
    }

    side.stars += scoreDef.stars;
    side.points += scoreDef.points;
    side.battlesWon += 1;

    side.contributors[playerUid] = {
      playerUid,
      name: playerName,
      points: (existingContrib?.points ?? 0) + scoreDef.points,
      stars: (existingContrib?.stars ?? 0) + scoreDef.stars,
      wins: (existingContrib?.wins ?? 0) + 1,
    };

    const member = guild.members.find((m) => m.playerUid.toUpperCase() === playerUid);
    if (member) {
      member.name = playerName;
      member.warPoints += scoreDef.points;
      member.warStars += scoreDef.stars;
    }

    saveGuildStateToDisk();
    broadcastGuildSync(
      war.opponent.isNpc ? [war.challenger.guildId] : [war.challenger.guildId, war.opponent.guildId]
    );
    res.json({
      ok: true,
      scored: true,
      starsAdded: scoreDef.stars,
      pointsAdded: scoreDef.points,
      battleLabel: scoreDef.label,
      snapshot: buildGuildClientSnapshot(playerUid),
    });
  });

  app.post('/api/guilds/wars/:warId/claim', (req, res) => {
    tickAllGuildWars();
    const warId = String(req.params.warId || '').trim();
    const playerUid = typeof req.body?.playerUid === 'string' ? req.body.playerUid.trim().toUpperCase() : '';
    const war = serverGuildWars.get(warId);
    if (!war) {
      res.status(404).json({ error: 'Guild War not found.' });
      return;
    }
    if (war.status !== 'completed') {
      res.status(400).json({ error: 'War is still active. Rewards unlock when the 24h timer completes.' });
      return;
    }
    const guild = findPlayerGuild(playerUid);
    if (
      !guild ||
      (guild.guildId !== war.challenger.guildId && guild.guildId !== war.opponent.guildId)
    ) {
      res.status(403).json({ error: 'You must belong to one of the participating Guilds.' });
      return;
    }
    if (war.claimedByUids.includes(playerUid)) {
      res.status(400).json({ error: 'You already claimed rewards for this Guild War.' });
      return;
    }

    const won = war.winnerGuildId === guild.guildId;
    const isTie = war.winnerGuildId === null;
    const rewardCoins = won
      ? war.winCoinsPerMember
      : isTie
        ? Math.round((war.winCoinsPerMember + war.participationCoins) / 2)
        : war.participationCoins;
    const rewardShards = won
      ? war.winShardsPerMember
      : isTie
        ? Math.round((war.winShardsPerMember + war.participationShards) / 2)
        : war.participationShards;

    war.claimedByUids.push(playerUid);
    saveGuildStateToDisk();
    broadcastGuildSync([guild.guildId], playerUid);
    res.json({
      ok: true,
      warId,
      won,
      isTie,
      rewardCoins,
      rewardShards,
      snapshot: buildGuildClientSnapshot(playerUid),
    });
  });

  // === ADMIN MODERATION HUB: GUILD APPROVALS & DIRECTORY ===
  app.get('/api/admin/guilds', requireAdminAuth, (_req, res) => {
    tickAllGuildWars();
    const applications = Array.from(serverGuildApplications.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
    const guilds = Array.from(serverGuilds.values())
      .map((g) => toGuildSummary(g))
      .sort((a, b) => b.trophies - a.trophies || b.level - a.level);
    const wars = Array.from(serverGuildWars.values())
      .sort((a, b) => b.startedAtMs - a.startedAtMs)
      .slice(0, 20);
    res.json({ applications, guilds, wars });
  });

  app.post('/api/admin/guilds/applications/:appId/review', requireAdminAuth, (req: AdminRequest, res) => {
    const appId = String(req.params.appId || '').trim();
    const application = serverGuildApplications.get(appId);
    if (!application) {
      res.status(404).json({ error: 'Guild application not found.' });
      return;
    }
    if (application.status !== 'pending') {
      res.status(400).json({ error: `Application has already been ${application.status}.` });
      return;
    }
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    if (!decision) {
      res.status(400).json({ error: 'Decision must be "approve" or "reject".' });
      return;
    }
    const adminNote =
      typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 240) : '';
    const reviewer = req.adminActor || 'Moderator';
    const now = Date.now();

    if (decision === 'reject') {
      application.status = 'rejected';
      application.adminNote = adminNote || 'Declined by Moderator.';
      application.reviewedBy = reviewer;
      application.updatedAtMs = now;
      saveGuildStateToDisk();
      broadcastGuildSync(
        [],
        application.applicantUid,
        `Your Guild application [${application.guildTag}] ${application.guildName} was declined.`
      );
      res.json({ ok: true, application, guild: null });
      return;
    }

    if (findPlayerGuild(application.applicantUid)) {
      res.status(400).json({ error: `${application.applicantName} already joined another Guild.` });
      return;
    }
    const nameKey = normalizeGuildNameKey(application.guildName);
    for (const g of serverGuilds.values()) {
      if (normalizeGuildNameKey(g.name) === nameKey || g.tag === application.guildTag) {
        res.status(400).json({
          error: `Name "${application.guildName}" or tag [${application.guildTag}] is already used by an existing Guild.`,
        });
        return;
      }
    }

    const guildId = `guild_${now}_${crypto.randomBytes(3).toString('hex')}`;
    const newGuild: GuildRecord = {
      guildId,
      name: application.guildName,
      tag: application.guildTag,
      crestId: application.crestId,
      motto: application.motto,
      joinPolicy: application.joinPolicy,
      level: 1,
      trophies: 100,
      warsWon: 0,
      warsPlayed: 0,
      treasury: {
        coins: 100,
        shards: 25,
        totalCoinsDonated: 0,
        totalShardsDonated: 0,
      },
      members: [
        {
          playerUid: application.applicantUid,
          name: application.applicantName,
          ...(application.discordUserId ? { discordUserId: application.discordUserId } : {}),
          role: 'leader',
          donatedCoins: 0,
          donatedShards: 0,
          warPoints: 0,
          warStars: 0,
          joinedAtMs: now,
        },
      ],
      joinRequests: [],
      feed: [
        {
          id: `gf_${now}_init`,
          kind: 'system',
          senderName: 'Arena Herald',
          text: `[${application.guildTag}] ${application.guildName} was chartered by ${reviewer}! Starting Vault: 100 Coins & 25 Shards.`,
          createdAtMs: now,
        },
      ],
      activeWarId: null,
      createdByUid: application.applicantUid,
      createdByName: application.applicantName,
      createdAtMs: now,
      updatedAtMs: now,
    };

    serverGuilds.set(guildId, newGuild);
    application.status = 'approved';
    application.adminNote = adminNote || 'Approved by Moderator!';
    application.reviewedBy = reviewer;
    application.createdGuildId = guildId;
    application.updatedAtMs = now;
    saveGuildStateToDisk();

    broadcastGuildSync(
      [guildId],
      application.applicantUid,
      `Your Guild [${newGuild.tag}] ${newGuild.name} was approved! Welcome, Guild Leader.`
    );
    res.json({ ok: true, application, guild: newGuild });
  });

  app.delete('/api/admin/guilds/:guildId', requireAdminAuth, (req, res) => {
    const guildId = String(req.params.guildId || '').trim();
    const guild = serverGuilds.get(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    if (guild.activeWarId) {
      const war = serverGuildWars.get(guild.activeWarId);
      if (war && war.status === 'active') {
        war.status = 'completed';
        war.winnerGuildId =
          war.challenger.guildId === guildId ? war.opponent.guildId : war.challenger.guildId;
      }
    }
    const memberUids = guild.members.map((m) => m.playerUid);
    serverGuilds.delete(guildId);
    saveGuildStateToDisk();
    for (const uid of memberUids) {
      broadcastGuildSync([guildId], uid, `Guild [${guild.tag}] ${guild.name} was disbanded by Moderator.`);
    }
    res.json({ ok: true });
  });

  // Public Discord-verification legal documents (full semantic HTML for crawlers & direct links)
  app.get(['/privacy', '/privacy/'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(renderLegalDocumentHtml('privacy'));
  });

  app.get('/privacy-policy', (_req, res) => {
    res.redirect(301, '/privacy');
  });

  app.get(['/terms', '/terms/'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(renderLegalDocumentHtml('terms'));
  });

  app.get('/terms-of-service', (_req, res) => {
    res.redirect(301, '/terms');
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = makeId('p');
    sessions.set(ws, {
      ws,
      playerId,
      playerName: 'Duelist',
      playerUid: null,
      discordUserId: null,
      roomCode: null,
    });
    ws.send(
      JSON.stringify({
        type: 'session:init',
        payload: {
          playerId,
          gameConfig: serverGameConfig,
          cardOverrides: serverCardOverrides,
          packOverrides: serverPackOverrides,
        },
      })
    );

    ws.on('message', (raw) => {
      const sess = sessions.get(ws);
      if (!sess) return;
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = msg.type;
      const payload = msg.payload ?? {};

      if (type === 'session:identify') {
        if (typeof payload.name === 'string' && payload.name.trim()) {
          sess.playerName = payload.name.trim().slice(0, 20);
        }
        if (typeof payload.playerUid === 'string' && isValidPlayerUid(payload.playerUid)) {
          sess.playerUid = payload.playerUid.trim().toUpperCase();
        }
        if (typeof payload.discordUserId === 'string' && payload.discordUserId.trim()) {
          sess.discordUserId = payload.discordUserId.trim();
        }
        const activeBan = findActiveBan(sess.playerName, sess.discordUserId, sess.playerUid);
        if (activeBan) {
          ws.send(JSON.stringify({ type: 'admin:ban', payload: activeBan }));
        }
        const grants = findMatchingGrants(sess.playerName, sess.discordUserId, sess.playerUid);
        for (const g of grants) {
          ws.send(JSON.stringify({ type: 'admin:grant', payload: g }));
        }
        return;
      }

      if (type === 'room:create') {
        const pname = String(payload.name ?? sess.playerName ?? 'Host').slice(0, 20);
        const pUid =
          typeof payload.playerUid === 'string' && isValidPlayerUid(payload.playerUid)
            ? payload.playerUid.trim().toUpperCase()
            : sess.playerUid;
        const pdId =
          typeof payload.discordUserId === 'string' ? payload.discordUserId : sess.discordUserId;
        sess.playerName = pname;
        if (pUid) sess.playerUid = pUid;
        if (pdId) sess.discordUserId = pdId;

        if (serverGameConfig.maintenanceMode) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              payload: { message: serverGameConfig.maintenanceMessage },
            })
          );
          return;
        }
        const activeBan = findActiveBan(pname, pdId, pUid);
        if (activeBan) {
          ws.send(JSON.stringify({ type: 'admin:ban', payload: activeBan }));
          ws.send(
            JSON.stringify({
              type: 'room:error',
              payload: { message: `Suspended: ${activeBan.reason}` },
            })
          );
          return;
        }

        const code =
          typeof payload.requestedCode === 'string' && payload.requestedCode.trim().length >= 3
            ? payload.requestedCode.trim().toUpperCase().slice(0, 12)
            : makeRoomCode();

        if (rooms.has(code)) {
          const existing = rooms.get(code)!;
          if (existing.status === 'WAITING' && !existing.players[1]) {
            existing.players[1] = setupInitialPlayer(
              sess.playerId,
              pname,
              payload.deck,
              payload.cardLevels,
              pdId,
              pUid
            );
            startPvpMatch(existing);
            sess.roomCode = code;
            broadcastRoom(existing);
            return;
          }
        }

        const p0 = setupInitialPlayer(
          sess.playerId,
          pname,
          payload.deck,
          payload.cardLevels,
          pdId,
          pUid
        );
        const weather =
          ARENA_WEATHERS[Math.floor(Math.random() * ARENA_WEATHERS.length)].id;
        const room: RoomState = {
          code,
          status: 'WAITING',
          phase: 'OPENING_DEPLOY',
          weather,
          roundNumber: 0,
          turnNumber: 0,
          activeTurnPlayerId: p0.playerId,
          firstPlayerId: null,
          secondPlayerId: null,
          openingLockedIds: [],
          winnerId: null,
          lastEvent: 'Waiting for opponent to join room...',
          players: [p0, null],
        };
        rooms.set(code, room);
        sess.roomCode = code;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:join') {
        const pname = String(payload.name ?? sess.playerName ?? 'Challenger').slice(0, 20);
        const pUid =
          typeof payload.playerUid === 'string' && isValidPlayerUid(payload.playerUid)
            ? payload.playerUid.trim().toUpperCase()
            : sess.playerUid;
        const pdId =
          typeof payload.discordUserId === 'string' ? payload.discordUserId : sess.discordUserId;
        sess.playerName = pname;
        if (pUid) sess.playerUid = pUid;
        if (pdId) sess.discordUserId = pdId;

        if (serverGameConfig.maintenanceMode) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              payload: { message: serverGameConfig.maintenanceMessage },
            })
          );
          return;
        }
        const activeBan = findActiveBan(pname, pdId, pUid);
        if (activeBan) {
          ws.send(JSON.stringify({ type: 'admin:ban', payload: activeBan }));
          ws.send(
            JSON.stringify({
              type: 'room:error',
              payload: { message: `Suspended: ${activeBan.reason}` },
            })
          );
          return;
        }

        const code = String(payload.code ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', payload: { message: 'Room not found.' } }));
          return;
        }
        if (room.players[1] && room.players[1].playerId !== sess.playerId) {
          ws.send(JSON.stringify({ type: 'room:error', payload: { message: 'Room is already full.' } }));
          return;
        }
        room.players[1] = setupInitialPlayer(
          sess.playerId,
          pname,
          payload.deck,
          payload.cardLevels,
          pdId,
          pUid
        );
        startPvpMatch(room);
        sess.roomCode = code;
        broadcastRoom(room);
        return;
      }

      if (type === 'battle:action' && sess.roomCode) {
        if (serverGameConfig.maintenanceMode) return;
        const activeBan = findActiveBan(sess.playerName, sess.discordUserId);
        if (activeBan) return;
        const room = rooms.get(sess.roomCode);
        if (room) {
          handleBattleAction(room, sess.playerId, payload);
        }
        return;
      }

      if (type === 'room:leave' && sess.roomCode) {
        const room = rooms.get(sess.roomCode);
        sess.roomCode = null;
        if (room) {
          if (room.players[0].playerId === sess.playerId) {
            rooms.delete(room.code);
          } else if (room.players[1]?.playerId === sess.playerId) {
            room.players[1].connected = false;
            if (room.status === 'PLAYING') {
              room.status = 'FINISHED';
              room.winnerId = room.players[0].playerId;
              room.lastEvent = 'Opponent left the match.';
            }
            broadcastRoom(room);
          }
        }
      }
    });

    ws.on('close', () => {
      const sess = sessions.get(ws);
      sessions.delete(ws);
      if (sess?.roomCode) {
        const room = rooms.get(sess.roomCode);
        if (room) {
          const p0 = room.players[0];
          const p1 = room.players[1];
          if (p0.playerId === sess.playerId) p0.connected = false;
          if (p1?.playerId === sess.playerId) p1.connected = false;
          if (!p0.connected && (!p1 || !p1.connected)) {
            rooms.delete(room.code);
          } else {
            if (room.status === 'PLAYING') {
              room.status = 'FINISHED';
              room.winnerId = p0.connected ? p0.playerId : p1?.playerId ?? null;
              room.lastEvent = 'Opponent disconnected.';
            }
            broadcastRoom(room);
          }
        }
      }
    });
  });

  let lastBroadcastWishGrantId: string | null = null;
  const checkAndBroadcastSeasonalWish = () => {
    const wish = getChristmasWishMail();
    if (!wish || wish.grantId === lastBroadcastWishGrantId) return;
    lastBroadcastWishGrantId = wish.grantId;
    pushGrantToMatchingSessions(wish);
  };
  setInterval(checkAndBroadcastSeasonalWish, 5 * 60 * 1000).unref?.();
  setInterval(() => {
    if (
      discordOfficialConfig.autoUpdateStatus &&
      discordOfficialConfig.channels.gameStatus &&
      getOfficialDiscordCreds().ready
    ) {
      void refreshOfficialLiveStatus(false);
    }
  }, 3 * 60 * 1000).unref?.();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crownfall server listening on http://0.0.0.0:${PORT}`);
    checkAndBroadcastSeasonalWish();
  });
}

startServer();
