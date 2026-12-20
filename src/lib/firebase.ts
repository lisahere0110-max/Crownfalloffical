import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AdminUserRecord,
  AuditLogEntry,
  BanRecord,
  CardOverride,
  DEFAULT_GAME_CONFIG,
  LiveGameConfig,
  ModerationTicketRecord,
  PackOverride,
  PlayerGrantRecord,
  TicketCategory,
  TicketStatus,
  generateTicketId,
  normalizeGrantTargetKey,
  normalizeTargetKey,
} from '../shared/moderation';
import {
  GuildApplicationRecord,
  GuildRecord,
  GuildWarRecord,
} from '../shared/guilds';

export const BOOTSTRAP_OWNER_EMAIL = 'lisahere0110@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  { experimentalForceLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    message.includes('the client is offline') ||
    message.includes('could not reach cloud firestore backend') ||
    message.includes('network-request-failed')
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'game_config', 'global'));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore backend temporarily unreachable; using server live-state fallback.');
      return;
    }
    if (error instanceof Error) {
      console.warn('Firestore startup check notice:', error.message);
    }
  }
}
void testConnection();

export function subscribeFirebaseAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export async function checkIsCloudAdmin(
  uid: string,
  email: string | null | undefined,
  emailVerified?: boolean
): Promise<{ isAdmin: boolean; isOwner: boolean }> {
  if (!uid || !emailVerified) return { isAdmin: false, isOwner: false };
  if (email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL) {
    return { isAdmin: true, isOwner: true };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return { isAdmin: snap.exists(), isOwner: false };
  } catch {
    return { isAdmin: false, isOwner: false };
  }
}

export function subscribePublicModerationState(handlers: {
  onConfig: (cfg: LiveGameConfig) => void;
  onCardOverrides: (map: Record<string, CardOverride>) => void;
  onPackOverrides: (map: Record<string, PackOverride>) => void;
}): () => void {
  const unsubConfig = onSnapshot(
    doc(db, 'game_config', 'global'),
    (snap) => {
      if (!snap.exists()) {
        handlers.onConfig({ ...DEFAULT_GAME_CONFIG });
        return;
      }
      const d = snap.data();
      handlers.onConfig({
        maintenanceMode: Boolean(d.maintenanceMode),
        maintenanceMessage:
          typeof d.maintenanceMessage === 'string' && d.maintenanceMessage
            ? d.maintenanceMessage
            : DEFAULT_GAME_CONFIG.maintenanceMessage,
        announcementText: typeof d.announcementText === 'string' ? d.announcementText : '',
        announcementLevel:
          d.announcementLevel === 'event' || d.announcementLevel === 'warning'
            ? d.announcementLevel
            : 'info',
        dropRateMultiplier:
          typeof d.dropRateMultiplier === 'number' ? d.dropRateMultiplier : 1,
        pityThresholdOverride:
          typeof d.pityThresholdOverride === 'number'
            ? d.pityThresholdOverride
            : DEFAULT_GAME_CONFIG.pityThresholdOverride,
      });
    },
    (err) => {
      if (isFirestoreOfflineError(err)) {
        console.warn('Firestore game_config offline; using server live-state fallback.');
        return;
      }
      handleFirestoreError(err, OperationType.GET, 'game_config/global');
    }
  );

  const unsubCards = onSnapshot(
    query(collection(db, 'card_overrides'), limit(250)),
    (snap) => {
      const next: Record<string, CardOverride> = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        next[docSnap.id] = {
          cardId: String(d.cardId || docSnap.id),
          hpOverride: Number(d.hpOverride || 0),
          atkOverride: Number(d.atkOverride || 0),
          disabled: Boolean(d.disabled),
        };
      });
      handlers.onCardOverrides(next);
    },
    (err) => {
      if (isFirestoreOfflineError(err)) {
        console.warn('Firestore card_overrides offline; using server live-state fallback.');
        return;
      }
      handleFirestoreError(err, OperationType.LIST, 'card_overrides');
    }
  );

  const unsubPacks = onSnapshot(
    query(collection(db, 'pack_overrides'), limit(50)),
    (snap) => {
      const next: Record<string, PackOverride> = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        next[docSnap.id] = {
          packId: String(d.packId || docSnap.id),
          costOverride: Number(d.costOverride || 0),
          dropRateBoost: Number(d.dropRateBoost || 0),
          disabled: Boolean(d.disabled),
        };
      });
      handlers.onPackOverrides(next);
    },
    (err) => {
      if (isFirestoreOfflineError(err)) {
        console.warn('Firestore pack_overrides offline; using server live-state fallback.');
        return;
      }
      handleFirestoreError(err, OperationType.LIST, 'pack_overrides');
    }
  );

  return () => {
    unsubConfig();
    unsubCards();
    unsubPacks();
  };
}

export async function checkPlayerBanInFirestore(
  playerName: string,
  discordUserId?: string | null,
  playerUid?: string | null
): Promise<BanRecord | null> {
  const keySet = new Set<string>([normalizeTargetKey(playerName)]);
  if (playerUid) keySet.add(normalizeTargetKey(playerUid));
  if (discordUserId) keySet.add(normalizeTargetKey(discordUserId));

  for (const key of keySet) {
    const path = `banned_players/${key}`;
    try {
      const snap = await getDoc(doc(db, 'banned_players', key));
      if (snap.exists()) {
        const d = snap.data();
        const rec: BanRecord = {
          targetKey: String(d.targetKey || key),
          displayName: String(d.displayName || playerName),
          reason: String(d.reason || 'Suspended by moderator'),
          active: Boolean(d.active),
          expiresAt: Number(d.expiresAt || 0),
          issuedBy: String(d.issuedBy || ''),
        };
        if (rec.active && (rec.expiresAt === 0 || Date.now() < rec.expiresAt)) {
          return rec;
        }
      }
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        console.warn(`Firestore ban check skipped offline (${path}).`);
        return null;
      }
      handleFirestoreError(err, OperationType.GET, path);
    }
  }
  return null;
}

export async function checkPlayerGrantsInFirestore(
  playerName: string,
  discordUserId?: string | null,
  playerUid?: string | null
): Promise<PlayerGrantRecord[]> {
  const keySet = new Set<string>(['grant_all', `grant_${normalizeGrantTargetKey(playerName)}`]);
  if (playerUid) keySet.add(`grant_${normalizeTargetKey(playerUid)}`);
  if (discordUserId) keySet.add(`grant_${normalizeTargetKey(discordUserId)}`);

  const found: PlayerGrantRecord[] = [];
  for (const grantId of keySet) {
    const path = `player_grants/${grantId}`;
    try {
      const snap = await getDoc(doc(db, 'player_grants', grantId));
      if (snap.exists()) {
        const d = snap.data();
        if (d.active) {
          const ts =
            d.createdAt && typeof d.createdAt.toMillis === 'function'
              ? d.createdAt.toMillis()
              : undefined;
          found.push({
            grantId: String(d.grantId || grantId),
            targetKey: String(d.targetKey || ''),
            targetName: String(d.targetName || ''),
            gold: Number(d.gold || 0),
            shards: Number(d.shards || 0),
            specialTokens:
              typeof d.specialTokens === 'number' && d.specialTokens > 0
                ? Math.floor(d.specialTokens)
                : undefined,
            grantPremium: Boolean(d.grantPremium) || undefined,
            cardId: typeof d.cardId === 'string' && d.cardId ? d.cardId : undefined,
            cardQty: typeof d.cardQty === 'number' && d.cardQty > 0 ? Math.floor(d.cardQty) : undefined,
            note: String(d.note || ''),
            active: Boolean(d.active),
            issuedBy: String(d.issuedBy || ''),
            createdAtMs: ts,
          });
        }
      }
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        console.warn(`Firestore grant check skipped offline (${path}).`);
        return found;
      }
      handleFirestoreError(err, OperationType.GET, path);
    }
  }
  return found;
}

export function subscribePlayerGrants(
  playerName: string,
  discordUserId: string | null | undefined,
  playerUid: string | null | undefined,
  onGrant: (grant: PlayerGrantRecord) => void
): () => void {
  const keySet = new Set<string>(['grant_all', `grant_${normalizeGrantTargetKey(playerName)}`]);
  if (playerUid) keySet.add(`grant_${normalizeTargetKey(playerUid)}`);
  if (discordUserId) keySet.add(`grant_${normalizeTargetKey(discordUserId)}`);

  const unsubs: (() => void)[] = [];
  for (const grantId of keySet) {
    const path = `player_grants/${grantId}`;
    const unsub = onSnapshot(
      doc(db, 'player_grants', grantId),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        if (!d.active) return;
        const ts =
          d.createdAt && typeof d.createdAt.toMillis === 'function'
            ? d.createdAt.toMillis()
            : undefined;
        // Skip local pending writes that don't have the authoritative server timestamp yet
        if (!ts) return;
        onGrant({
          grantId: String(d.grantId || grantId),
          targetKey: String(d.targetKey || ''),
          targetName: String(d.targetName || ''),
          gold: Number(d.gold || 0),
          shards: Number(d.shards || 0),
          specialTokens:
            typeof d.specialTokens === 'number' && d.specialTokens > 0
              ? Math.floor(d.specialTokens)
              : undefined,
          grantPremium: Boolean(d.grantPremium) || undefined,
          cardId: typeof d.cardId === 'string' && d.cardId ? d.cardId : undefined,
          cardQty: typeof d.cardQty === 'number' && d.cardQty > 0 ? Math.floor(d.cardQty) : undefined,
          note: String(d.note || ''),
          active: Boolean(d.active),
          issuedBy: String(d.issuedBy || ''),
          createdAtMs: ts,
        });
      },
      (err) => {
        // Log non-fatal listener error without crashing player session
        console.warn(`Grant listener notice (${path}):`, err instanceof Error ? err.message : err);
      }
    );
    unsubs.push(unsub);
  }

  return () => {
    for (const u of unsubs) u();
  };
}

// === ADMIN FIRESTORE MUTATIONS ===
async function requireCloudAdmin(): Promise<{
  uid: string;
  email: string;
  isOwner: boolean;
}> {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) {
    throw new Error('Sign in with a verified Admin Google account to persist changes to cloud.');
  }
  const status = await checkIsCloudAdmin(u.uid, u.email, u.emailVerified);
  if (!status.isAdmin) {
    throw new Error(
      `Google account (${u.email ?? u.uid}) is not authorized for Cloud Admin access.`
    );
  }
  return { uid: u.uid, email: u.email ?? 'admin', isOwner: status.isOwner };
}

export async function saveGlobalConfigToFirestore(cfg: LiveGameConfig): Promise<void> {
  const { uid } = await requireCloudAdmin();
  const path = 'game_config/global';
  try {
    await setDoc(doc(db, 'game_config', 'global'), {
      maintenanceMode: Boolean(cfg.maintenanceMode),
      maintenanceMessage: cfg.maintenanceMessage.slice(0, 200),
      announcementText: cfg.announcementText.slice(0, 240),
      announcementLevel: cfg.announcementLevel,
      dropRateMultiplier: Math.max(0.5, Math.min(5, Number(cfg.dropRateMultiplier) || 1)),
      pityThresholdOverride: Math.max(1, Math.min(10, Math.round(cfg.pityThresholdOverride || 4))),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCardOverrideToFirestore(ov: CardOverride): Promise<void> {
  const { uid } = await requireCloudAdmin();
  const path = `card_overrides/${ov.cardId}`;
  try {
    await setDoc(doc(db, 'card_overrides', ov.cardId), {
      cardId: ov.cardId,
      hpOverride: Math.max(0, Math.min(9999, Math.round(ov.hpOverride))),
      atkOverride: Math.max(0, Math.min(9999, Math.round(ov.atkOverride))),
      disabled: Boolean(ov.disabled),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCardOverrideFromFirestore(cardId: string): Promise<void> {
  await requireCloudAdmin();
  const path = `card_overrides/${cardId}`;
  try {
    await deleteDoc(doc(db, 'card_overrides', cardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function savePackOverrideToFirestore(ov: PackOverride): Promise<void> {
  const { uid } = await requireCloudAdmin();
  const path = `pack_overrides/${ov.packId}`;
  try {
    await setDoc(doc(db, 'pack_overrides', ov.packId), {
      packId: ov.packId,
      costOverride: Math.max(10, Math.min(5000, Math.round(ov.costOverride))),
      dropRateBoost: Math.max(0, Math.min(1, Number(ov.dropRateBoost) || 0)),
      disabled: Boolean(ov.disabled),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePackOverrideFromFirestore(packId: string): Promise<void> {
  await requireCloudAdmin();
  const path = `pack_overrides/${packId}`;
  try {
    await deleteDoc(doc(db, 'pack_overrides', packId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveBanToFirestore(ban: Omit<BanRecord, 'issuedBy'>): Promise<void> {
  const { uid } = await requireCloudAdmin();
  const key = normalizeTargetKey(ban.targetKey);
  const path = `banned_players/${key}`;
  const ref = doc(db, 'banned_players', key);
  try {
    const existingSnap = await getDoc(ref);
    const createdAtVal = existingSnap.exists()
      ? existingSnap.data()?.createdAt ?? serverTimestamp()
      : serverTimestamp();
    await setDoc(ref, {
      targetKey: key,
      displayName: ban.displayName.slice(0, 40) || key,
      reason: ban.reason.slice(0, 200) || 'Suspended by moderator',
      active: Boolean(ban.active),
      expiresAt: Math.max(0, Number(ban.expiresAt) || 0),
      issuedBy: uid,
      createdAt: createdAtVal,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeBanFromFirestore(targetKey: string): Promise<void> {
  await requireCloudAdmin();
  const key = normalizeTargetKey(targetKey);
  const path = `banned_players/${key}`;
  try {
    await deleteDoc(doc(db, 'banned_players', key));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveGrantToFirestore(
  targetName: string,
  gold: number,
  shards: number,
  note: string,
  cardId = '',
  cardQty = 0,
  specialTokens = 0,
  grantPremium = false
): Promise<PlayerGrantRecord> {
  const { uid } = await requireCloudAdmin();
  const targetKey = normalizeGrantTargetKey(targetName);
  const grantId = `grant_${targetKey}`;
  const path = `player_grants/${grantId}`;
  const ref = doc(db, 'player_grants', grantId);
  const cleanCardId = cardId.trim().slice(0, 80);
  const cleanCardQty = cleanCardId ? Math.max(1, Math.min(10, Math.round(cardQty || 1))) : 0;
  const cleanSpecialTokens = Math.max(0, Math.min(50, Math.round(specialTokens || 0)));
  const cleanGrantPremium = Boolean(grantPremium);
  const record: PlayerGrantRecord = {
    grantId,
    targetKey,
    targetName:
      targetKey === 'all' ? 'ALL Players' : targetName.trim().slice(0, 40) || 'Player',
    gold: Math.max(0, Math.min(50000, Math.round(gold))),
    shards: Math.max(0, Math.min(50000, Math.round(shards))),
    ...(cleanSpecialTokens > 0 ? { specialTokens: cleanSpecialTokens } : {}),
    ...(cleanGrantPremium ? { grantPremium: true } : {}),
    cardId: cleanCardId || undefined,
    cardQty: cleanCardQty || undefined,
    note: note.trim().slice(0, 160),
    active: true,
    issuedBy: uid,
  };
  try {
    await setDoc(ref, {
      grantId: record.grantId,
      targetKey: record.targetKey,
      targetName: record.targetName,
      gold: record.gold,
      shards: record.shards,
      specialTokens: cleanSpecialTokens,
      grantPremium: cleanGrantPremium,
      cardId: cleanCardId,
      cardQty: cleanCardQty,
      note: record.note,
      active: record.active,
      issuedBy: record.issuedBy,
      createdAt: serverTimestamp(),
    });
    return { ...record, createdAtMs: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteGrantFromFirestore(grantId: string): Promise<void> {
  await requireCloudAdmin();
  const cleanId = grantId.trim();
  const path = `player_grants/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'player_grants', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function appendAuditLogToFirestore(
  action: string,
  target: string,
  details: string
): Promise<void> {
  const { uid, email } = await requireCloudAdmin();
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      action: action.slice(0, 60),
      actorEmail: email.slice(0, 120),
      actorUid: uid,
      target: target.slice(0, 100),
      details: details.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchAdminDashboardLists(): Promise<{
  bans: BanRecord[];
  grants: PlayerGrantRecord[];
  auditLogs: AuditLogEntry[];
}> {
  await requireCloudAdmin();

  const bans: BanRecord[] = [];
  const grants: PlayerGrantRecord[] = [];
  const auditLogs: AuditLogEntry[] = [];

  try {
    const bansSnap = await getDocs(query(collection(db, 'banned_players'), limit(100)));
    bansSnap.forEach((s) => {
      const d = s.data();
      bans.push({
        targetKey: String(d.targetKey || s.id),
        displayName: String(d.displayName || s.id),
        reason: String(d.reason || ''),
        active: Boolean(d.active),
        expiresAt: Number(d.expiresAt || 0),
        issuedBy: String(d.issuedBy || ''),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'banned_players');
  }

  try {
    const grantsSnap = await getDocs(query(collection(db, 'player_grants'), limit(100)));
    grantsSnap.forEach((s) => {
      const d = s.data();
      grants.push({
        grantId: String(d.grantId || s.id),
        targetKey: String(d.targetKey || ''),
        targetName: String(d.targetName || ''),
        gold: Number(d.gold || 0),
        shards: Number(d.shards || 0),
        specialTokens:
          typeof d.specialTokens === 'number' && d.specialTokens > 0
            ? Math.floor(d.specialTokens)
            : undefined,
        grantPremium: Boolean(d.grantPremium) || undefined,
        cardId: typeof d.cardId === 'string' && d.cardId ? d.cardId : undefined,
        cardQty: typeof d.cardQty === 'number' && d.cardQty > 0 ? Math.floor(d.cardQty) : undefined,
        note: String(d.note || ''),
        active: Boolean(d.active),
        issuedBy: String(d.issuedBy || ''),
        createdAtMs:
          d.createdAt && typeof d.createdAt.toMillis === 'function'
            ? d.createdAt.toMillis()
            : undefined,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'player_grants');
  }

  try {
    const logsSnap = await getDocs(
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(60))
    );
    logsSnap.forEach((s) => {
      const d = s.data();
      const ts = d.createdAt && typeof d.createdAt.toMillis === 'function'
        ? d.createdAt.toMillis()
        : Date.now();
      auditLogs.push({
        id: s.id,
        action: String(d.action || ''),
        actorEmail: String(d.actorEmail || ''),
        target: String(d.target || ''),
        details: String(d.details || ''),
        createdAtMs: ts,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }

  return { bans, grants, auditLogs };
}

export async function fetchCloudAdminsList(): Promise<AdminUserRecord[]> {
  await requireCloudAdmin();
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    const list: AdminUserRecord[] = [];
    snap.forEach((s) => {
      const d = s.data();
      list.push({
        uid: String(d.uid || s.id),
        email: String(d.email || ''),
        addedBy: String(d.addedBy || ''),
      });
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addCloudAdminInFirestore(
  targetUid: string,
  targetEmail: string
): Promise<void> {
  const { uid, isOwner } = await requireCloudAdmin();
  if (!isOwner) {
    throw new Error('Only the primary owner can add Cloud Moderators.');
  }
  const cleanUid = targetUid.trim().slice(0, 128);
  const cleanEmail = targetEmail.trim().slice(0, 120);
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      addedBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeCloudAdminFromFirestore(targetUid: string): Promise<void> {
  const { isOwner } = await requireCloudAdmin();
  if (!isOwner) {
    throw new Error('Only the primary owner can remove Cloud Moderators.');
  }
  const cleanUid = targetUid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitModerationTicketToFirestore(input: {
  ticketId?: string;
  category: TicketCategory;
  subject: string;
  message: string;
  senderName: string;
  senderUid: string;
  discordUserId?: string | null;
  contact?: string;
  targetPlayer?: string;
  subType?: string;
}): Promise<ModerationTicketRecord> {
  const cleanId =
    input.ticketId && /^[a-zA-Z0-9_\-]{6,80}$/.test(input.ticketId.trim())
      ? input.ticketId.trim()
      : generateTicketId();
  const subject = input.subject.trim().slice(0, 100);
  const message = input.message.trim().slice(0, 1000);
  const senderName = (input.senderName.trim() || 'Duelist').slice(0, 40);
  const senderUid = (input.senderUid.trim() || 'UNKNOWN').slice(0, 40);
  const discordUserId = input.discordUserId ? input.discordUserId.trim().slice(0, 40) : '';
  const contact = (input.contact || '').trim().slice(0, 100);
  const targetPlayer = (input.targetPlayer || '').trim().slice(0, 60);
  const subType = (input.subType || '').trim().slice(0, 60);

  const payload: Record<string, unknown> = {
    ticketId: cleanId,
    category: input.category,
    status: 'open',
    subject,
    message,
    senderName,
    senderUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (discordUserId) payload.discordUserId = discordUserId;
  if (contact) payload.contact = contact;
  if (targetPlayer) payload.targetPlayer = targetPlayer;
  if (subType) payload.subType = subType;

  const path = `moderation_tickets/${cleanId}`;
  try {
    await setDoc(doc(db, 'moderation_tickets', cleanId), payload);
    const now = Date.now();
    return {
      ticketId: cleanId,
      category: input.category,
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
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchModerationTicketsFromFirestore(): Promise<ModerationTicketRecord[]> {
  await requireCloudAdmin();
  const path = 'moderation_tickets';
  try {
    const snap = await getDocs(
      query(collection(db, 'moderation_tickets'), orderBy('createdAt', 'desc'), limit(100))
    );
    const list: ModerationTicketRecord[] = [];
    snap.forEach((s) => {
      const d = s.data();
      const createdAtMs =
        d.createdAt && typeof d.createdAt.toMillis === 'function'
          ? d.createdAt.toMillis()
          : Date.now();
      const updatedAtMs =
        d.updatedAt && typeof d.updatedAt.toMillis === 'function'
          ? d.updatedAt.toMillis()
          : createdAtMs;
      const category: TicketCategory =
        d.category === 'player_report' ||
        d.category === 'ban_appeal' ||
        d.category === 'buy_premium'
          ? d.category
          : 'bug_report';
      const status: TicketStatus =
        d.status === 'in_review' || d.status === 'resolved' || d.status === 'dismissed'
          ? d.status
          : 'open';
      list.push({
        ticketId: String(d.ticketId || s.id),
        category,
        status,
        subject: String(d.subject || ''),
        message: String(d.message || ''),
        senderName: String(d.senderName || 'Duelist'),
        senderUid: String(d.senderUid || ''),
        discordUserId: typeof d.discordUserId === 'string' && d.discordUserId ? d.discordUserId : undefined,
        contact: typeof d.contact === 'string' && d.contact ? d.contact : undefined,
        targetPlayer: typeof d.targetPlayer === 'string' && d.targetPlayer ? d.targetPlayer : undefined,
        subType: typeof d.subType === 'string' && d.subType ? d.subType : undefined,
        createdAtMs,
        updatedAtMs,
        handledBy: typeof d.handledBy === 'string' && d.handledBy ? d.handledBy : undefined,
        adminNote: typeof d.adminNote === 'string' && d.adminNote ? d.adminNote : undefined,
      });
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateModerationTicketStatusInFirestore(
  ticketId: string,
  status: TicketStatus,
  adminNote = ''
): Promise<void> {
  const { uid } = await requireCloudAdmin();
  const cleanId = ticketId.trim();
  const path = `moderation_tickets/${cleanId}`;
  try {
    await updateDoc(doc(db, 'moderation_tickets', cleanId), {
      status,
      adminNote: adminNote.trim().slice(0, 240),
      handledBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteModerationTicketFromFirestore(ticketId: string): Promise<void> {
  await requireCloudAdmin();
  const cleanId = ticketId.trim();
  const path = `moderation_tickets/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'moderation_tickets', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncGuildApplicationDecisionToFirestore(
  appRecord: GuildApplicationRecord,
  guildRecord?: GuildRecord | null
): Promise<void> {
  const { uid } = await requireCloudAdmin();
  const appPath = `guild_applications/${appRecord.applicationId}`;
  try {
    await setDoc(
      doc(db, 'guild_applications', appRecord.applicationId),
      {
        applicationId: appRecord.applicationId,
        applicantUid: appRecord.applicantUid.slice(0, 40),
        applicantName: appRecord.applicantName.slice(0, 40),
        ...(appRecord.discordUserId ? { discordUserId: appRecord.discordUserId.slice(0, 40) } : {}),
        guildName: appRecord.guildName.slice(0, 24),
        guildTag: appRecord.guildTag.slice(0, 5),
        crestId: appRecord.crestId,
        motto: appRecord.motto.slice(0, 140),
        joinPolicy: appRecord.joinPolicy,
        status: appRecord.status,
        adminNote: (appRecord.adminNote || '').slice(0, 240),
        reviewedBy: uid,
        ...(appRecord.createdGuildId ? { createdGuildId: appRecord.createdGuildId.slice(0, 80) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    ).catch(async () => {
      await updateDoc(doc(db, 'guild_applications', appRecord.applicationId), {
        status: appRecord.status,
        adminNote: (appRecord.adminNote || '').slice(0, 240),
        reviewedBy: uid,
        ...(appRecord.createdGuildId ? { createdGuildId: appRecord.createdGuildId.slice(0, 80) } : {}),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, appPath);
  }

  if (guildRecord) {
    const guildPath = `guilds/${guildRecord.guildId}`;
    try {
      await setDoc(doc(db, 'guilds', guildRecord.guildId), {
        guildId: guildRecord.guildId,
        name: guildRecord.name.slice(0, 24),
        tag: guildRecord.tag.slice(0, 5),
        crestId: guildRecord.crestId,
        motto: guildRecord.motto.slice(0, 140),
        joinPolicy: guildRecord.joinPolicy,
        level: Math.max(1, Math.min(10, guildRecord.level)),
        trophies: Math.max(0, guildRecord.trophies),
        treasuryCoins: Math.max(0, guildRecord.treasury.coins),
        treasuryShards: Math.max(0, guildRecord.treasury.shards),
        memberCount: Math.max(1, Math.min(40, guildRecord.members.length)),
        createdByUid: guildRecord.createdByUid.slice(0, 40),
        createdByName: guildRecord.createdByName.slice(0, 40),
        approvedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, guildPath);
    }
  }
}

export async function deleteGuildFromFirestore(guildId: string): Promise<void> {
  await requireCloudAdmin();
  const cleanId = guildId.trim();
  const path = `guilds/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'guilds', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncGuildWarSummaryToFirestore(war: GuildWarRecord): Promise<void> {
  await requireCloudAdmin();
  const path = `guild_wars/${war.warId}`;
  try {
    await setDoc(doc(db, 'guild_wars', war.warId), {
      warId: war.warId,
      status: war.status,
      challengerGuildId: war.challenger.guildId.slice(0, 80),
      opponentGuildId: war.opponent.guildId.slice(0, 80),
      challengerStars: Math.max(0, war.challenger.stars),
      opponentStars: Math.max(0, war.opponent.stars),
      challengerPoints: Math.max(0, war.challenger.points),
      opponentPoints: Math.max(0, war.opponent.points),
      ...(war.winnerGuildId ? { winnerGuildId: war.winnerGuildId.slice(0, 80) } : {}),
      endsAtMs: war.endsAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

