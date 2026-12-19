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
        }
      }
    }

    broadcastGlobalModeration();
    res.json({ ok: true, grantDeliveredCount });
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

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crownfall server listening on http://0.0.0.0:${PORT}`);
    checkAndBroadcastSeasonalWish();
  });
}

startServer();
