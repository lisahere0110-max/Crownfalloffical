import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ShieldAlert,
  X,
  Lock,
  Unlock,
  RefreshCw,
  Ban,
  Megaphone,
  Sliders,
  Gift,
  ScrollText,
  LogOut,
  Users,
  AlertTriangle,
  CheckCircle2,
  Search,
  RotateCcw,
  Coins,
  Gem,
  UserPlus,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Crown,
  Inbox,
  Bug,
  Flag,
  Scale,
  Shield,
  Swords,
  Radio,
} from 'lucide-react';
import { BOOSTER_PACKS, CARD_BY_ID, CARD_CATALOG } from '../shared/cards';
import {
  AdminUserRecord,
  AuditLogEntry,
  BanRecord,
  CardOverride,
  DEFAULT_GAME_CONFIG,
  LiveGameConfig,
  LiveRoomSummary,
  ModerationTicketRecord,
  OnlinePlayerSummary,
  PackOverride,
  PlayerGrantRecord,
  TicketCategory,
  TicketStatus,
  getEffectiveCardStats,
  normalizeGrantTargetKey,
  normalizeTargetKey,
} from '../shared/moderation';
import {
  GUILD_CREST_BY_ID,
  GuildApplicationRecord,
  GuildRecord,
  GuildSummary,
  GuildWarRecord,
  formatWarCountdown,
} from '../shared/guilds';
import {
  BOOTSTRAP_OWNER_EMAIL,
  addCloudAdminInFirestore,
  appendAuditLogToFirestore,
  checkIsCloudAdmin,
  deleteCardOverrideFromFirestore,
  deleteGrantFromFirestore,
  deleteGuildFromFirestore,
  deleteModerationTicketFromFirestore,
  deletePackOverrideFromFirestore,
  fetchAdminDashboardLists,
  fetchCloudAdminsList,
  fetchModerationTicketsFromFirestore,
  removeBanFromFirestore,
  removeCloudAdminFromFirestore,
  saveBanToFirestore,
  saveCardOverrideToFirestore,
  saveGlobalConfigToFirestore,
  saveGrantToFirestore,
  savePackOverrideToFirestore,
  signInAdminWithGoogle,
  signOutAdmin,
  syncGuildApplicationDecisionToFirestore,
  updateModerationTicketStatusInFirestore,
} from '../lib/firebase';
import { GuildCrest } from './GuildCrest';
import { DiscordOfficialTab } from './DiscordOfficialTab';

type AdminTab = 'rooms' | 'broadcasts' | 'balance' | 'grants' | 'inbox' | 'guilds' | 'discord';

function isRunningInDiscordFrame(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    /\.discordsays\.com$/i.test(window.location.hostname) ||
    new URLSearchParams(window.location.search).has('frame_id')
  );
}

function formatFirebaseAuthError(err: unknown, inDiscord: boolean): string {
  const rawCode =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  const rawMessage = err instanceof Error ? err.message : '';
  const matchedCode = rawCode || (rawMessage.match(/auth\/[a-z0-9-]+/i)?.[0] ?? '');
  const code = matchedCode.toLowerCase();
  const host =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : 'your Render domain';

  if (
    code === 'auth/internal-error' ||
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    if (inDiscord) {
      return 'Google sign-in popups are blocked inside Discord. To unlock inside Discord, add ADMIN_PASSCODE under Render → Environment Variables and redeploy. You can also open your Crownfall site directly in a normal browser tab to sign in with Google.';
    }
    return `Google sign-in could not complete in this browser (${code}). Allow popups, confirm "${host}" is added under Firebase Console → Authentication → Settings → Authorized domains, or unlock using ADMIN_PASSCODE.`;
  }

  if (code === 'auth/unauthorized-domain') {
    return inDiscord
      ? 'Discord’s iframe domain is not authorized for Google sign-in. Add ADMIN_PASSCODE in Render → Environment Variables to unlock inside Discord, or open your Crownfall URL directly in a browser.'
      : `Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, then try Google sign-in again.`;
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before completing.';
  }

  return rawMessage || 'Google sign-in was canceled or blocked.';
}

interface AdminConsoleModalProps {
  open: boolean;
  onClose: () => void;
  discordUserId: string | null;
  firebaseUser: User | null;
  adminToken: string | null;
  adminActor: string | null;
  onAuthenticated: (token: string, actor: string) => void;
  onSignOutServer: () => void;
  gameConfig: LiveGameConfig;
  cardOverrides: Record<string, CardOverride>;
  packOverrides: Record<string, PackOverride>;
  onApplyLocalModeration: (next: {
    gameConfig?: LiveGameConfig;
    cardOverrides?: Record<string, CardOverride>;
    packOverrides?: Record<string, PackOverride>;
  }) => void;
}

export const AdminConsoleModal: React.FC<AdminConsoleModalProps> = ({
  open,
  onClose,
  discordUserId,
  firebaseUser,
  adminToken,
  adminActor,
  onAuthenticated,
  onSignOutServer,
  gameConfig,
  cardOverrides,
  packOverrides,
  onApplyLocalModeration,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('rooms');

  // Auth Gate State
  const [passcodeEnabled, setPasscodeEnabled] = useState(false);
  const [hasEnvPasscode, setHasEnvPasscode] = useState(false);
  const [googleOwnerUnlockAvailable, setGoogleOwnerUnlockAvailable] = useState(true);
  const [requiresDiscordId, setRequiresDiscordId] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [discordIdInput, setDiscordIdInput] = useState(discordUserId ?? '');
  const [authBusy, setAuthBusy] = useState(false);
  const [googleUnlockBusy, setGoogleUnlockBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [newPasscode, setNewPasscode] = useState('');
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [passcodeSaving, setPasscodeSaving] = useState(false);

  // Feedback Banner
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Rooms & Bans
  const [rooms, setRooms] = useState<LiveRoomSummary[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerSummary[]>([]);
  const [activeConnections, setActiveConnections] = useState(0);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [banTarget, setBanTarget] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banDuration, setBanDuration] = useState<'1h' | '24h' | '7d' | 'perm'>('24h');
  const [bansList, setBansList] = useState<BanRecord[]>([]);

  // Broadcasts & Maintenance
  const [draftAnnouncement, setDraftAnnouncement] = useState(gameConfig.announcementText);
  const [draftLevel, setDraftLevel] = useState(gameConfig.announcementLevel);
  const [draftMaintMode, setDraftMaintMode] = useState(gameConfig.maintenanceMode);
  const [draftMaintMsg, setDraftMaintMsg] = useState(gameConfig.maintenanceMessage);

  // Balance & Pack Odds
  const [draftDropMult, setDraftDropMult] = useState(gameConfig.dropRateMultiplier);
  const [draftPity, setDraftPity] = useState(gameConfig.pityThresholdOverride);
  const [cardSearch, setCardSearch] = useState('');
  const [cardDrafts, setCardDrafts] = useState<Record<string, CardOverride>>({});
  const [packDrafts, setPackDrafts] = useState<Record<string, PackOverride>>({});

  // Grants & Audit Log
  const [grantTarget, setGrantTarget] = useState('');
  const [grantGold, setGrantGold] = useState('250');
  const [grantShards, setGrantShards] = useState('50');
  const [grantSpecialTokens, setGrantSpecialTokens] = useState('0');
  const [grantPremium, setGrantPremium] = useState(false);
  const [grantCardId, setGrantCardId] = useState('');
  const [grantCardQty, setGrantCardQty] = useState('1');
  const [grantCardSearch, setGrantCardSearch] = useState('');
  const [grantNote, setGrantNote] = useState('Arena Moderator Gift');
  const [grantSending, setGrantSending] = useState(false);
  const [grantsList, setGrantsList] = useState<PlayerGrantRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Moderation Inbox (Bug Reports, Player Reports, Ban Appeals, Buy Premium Console)
  const [ticketsList, setTicketsList] = useState<ModerationTicketRecord[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketCategoryFilter, setTicketCategoryFilter] = useState<'all' | TicketCategory>('all');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | TicketStatus>('all');
  const [ticketNoteDrafts, setTicketNoteDrafts] = useState<Record<string, string>>({});

  // Guild Applications, Active Guilds & 24h Wars
  const [guildApps, setGuildApps] = useState<GuildApplicationRecord[]>([]);
  const [guildsList, setGuildsList] = useState<GuildSummary[]>([]);
  const [guildWarsList, setGuildWarsList] = useState<GuildWarRecord[]>([]);
  const [guildsLoading, setGuildsLoading] = useState(false);
  const [guildNoteDrafts, setGuildNoteDrafts] = useState<Record<string, string>>({});
  const [guildBusyId, setGuildBusyId] = useState<string | null>(null);

  const grantCardMatches = useMemo(() => {
    const q = grantCardSearch.trim().toLowerCase();
    const list = q
      ? CARD_CATALOG.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.element.toLowerCase().includes(q) ||
            c.rarity.toLowerCase().includes(q)
        )
      : CARD_CATALOG;
    return list.slice(0, 8);
  }, [grantCardSearch]);

  // Cloud Admin Verification & Moderator Access List
  const [cloudAdmin, setCloudAdmin] = useState<{
    uid: string | null;
    checking: boolean;
    isAdmin: boolean;
    isOwner: boolean;
  }>({ uid: null, checking: false, isAdmin: false, isOwner: false });
  const [cloudAdmins, setCloudAdmins] = useState<AdminUserRecord[]>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  const isCloudAdminVerified = Boolean(
    firebaseUser &&
      cloudAdmin.uid === firebaseUser.uid &&
      !cloudAdmin.checking &&
      cloudAdmin.isAdmin
  );
  const isCloudOwnerVerified = Boolean(isCloudAdminVerified && cloudAdmin.isOwner);

  useEffect(() => {
    if (discordUserId && !discordIdInput) {
      setDiscordIdInput(discordUserId);
    }
  }, [discordUserId, discordIdInput]);

  useEffect(() => {
    if (!open) return;
    setDraftAnnouncement(gameConfig.announcementText);
    setDraftLevel(gameConfig.announcementLevel);
    setDraftMaintMode(gameConfig.maintenanceMode);
    setDraftMaintMsg(gameConfig.maintenanceMessage);
    setDraftDropMult(gameConfig.dropRateMultiplier);
    setDraftPity(gameConfig.pityThresholdOverride);
  }, [open, gameConfig]);

  useEffect(() => {
    if (!open) return;
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data) => {
        const envSet = Boolean(data.hasEnvPasscode);
        setHasEnvPasscode(envSet);
        setPasscodeEnabled(
          typeof data.passcodeEnabled === 'boolean'
            ? data.passcodeEnabled
            : envSet || Boolean(data.hasClaimedPasscode)
        );
        if (typeof data.googleOwnerUnlockAvailable === 'boolean') {
          setGoogleOwnerUnlockAvailable(data.googleOwnerUnlockAvailable);
        }
        setRequiresDiscordId(Boolean(data.requiresDiscordId));
      })
      .catch(() => {});
  }, [open]);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
    setTimeout(() => {
      setStatusMsg((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const syncWithServer = useCallback(
    async (payload: {
      gameConfig?: LiveGameConfig;
      cardOverrides?: Record<string, CardOverride>;
      packOverrides?: Record<string, PackOverride>;
      bans?: BanRecord[];
      grant?: PlayerGrantRecord;
    }): Promise<{ grantDeliveredCount: number }> => {
      if (!adminToken) return { grantDeliveredCount: 0 };
      const res = await fetch('/api/admin/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onSignOutServer();
        throw new Error('Admin session expired. Please unlock again.');
      }
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(d.error || 'Failed to sync with game server.');
      }
      return { grantDeliveredCount: Number(d.grantDeliveredCount || 0) };
    },
    [adminToken, onSignOutServer]
  );

  const loadRooms = useCallback(async () => {
    if (!adminToken) return;
    setRoomsLoading(true);
    try {
      const res = await fetch('/api/admin/rooms', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onSignOutServer();
        return;
      }
      const data = await res.json();
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      setOnlinePlayers(Array.isArray(data.onlinePlayers) ? data.onlinePlayers : []);
      setActiveConnections(Number(data.activeConnections || 0));
    } catch {
      showToast('err', 'Could not fetch live PvP rooms.');
    } finally {
      setRoomsLoading(false);
    }
  }, [adminToken, onSignOutServer]);

  const loadCloudLists = useCallback(async () => {
    if (!isCloudAdminVerified) return;
    try {
      const data = await fetchAdminDashboardLists();
      setBansList(data.bans);
      setGrantsList(data.grants);
      setAuditLogs(data.auditLogs);
      if (isCloudOwnerVerified) {
        const admins = await fetchCloudAdminsList();
        setCloudAdmins(admins);
      }
      if (adminToken) {
        await syncWithServer({
          gameConfig,
          cardOverrides,
          packOverrides,
          bans: data.bans,
        });
      }
    } catch (err) {
      showToast(
        'err',
        err instanceof Error
          ? err.message
          : 'Could not read Firestore moderation lists. Check admin permissions.'
      );
    }
  }, [
    isCloudAdminVerified,
    isCloudOwnerVerified,
    adminToken,
    syncWithServer,
    gameConfig,
    cardOverrides,
    packOverrides,
  ]);

  useEffect(() => {
    let active = true;
    if (!firebaseUser) {
      setCloudAdmin({ uid: null, checking: false, isAdmin: false, isOwner: false });
      setCloudAdmins([]);
      return;
    }
    const targetUid = firebaseUser.uid;
    setCloudAdmin({ uid: targetUid, checking: true, isAdmin: false, isOwner: false });
    void checkIsCloudAdmin(
      targetUid,
      firebaseUser.email,
      firebaseUser.emailVerified
    ).then((res) => {
      if (active) {
        setCloudAdmin({
          uid: targetUid,
          checking: false,
          isAdmin: res.isAdmin,
          isOwner: res.isOwner,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const loadTickets = useCallback(async () => {
    if (!adminToken && !isCloudAdminVerified) return;
    setTicketsLoading(true);
    try {
      const merged = new Map<string, ModerationTicketRecord>();
      if (isCloudAdminVerified) {
        try {
          const fsTickets = await fetchModerationTicketsFromFirestore();
          for (const t of fsTickets) {
            merged.set(t.ticketId, t);
          }
        } catch (err) {
          console.warn('Firestore ticket fetch notice:', err);
        }
      }
      if (adminToken) {
        try {
          const res = await fetch('/api/admin/tickets', {
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          if (res.status === 401) {
            onSignOutServer();
          } else if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.tickets)) {
              for (const t of data.tickets as ModerationTicketRecord[]) {
                if (t?.ticketId && !merged.has(t.ticketId)) {
                  merged.set(t.ticketId, t);
                }
              }
            }
          }
        } catch {
          // Ignore server hiccup if Firestore succeeded
        }
      }
      setTicketsList(
        Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs)
      );
    } finally {
      setTicketsLoading(false);
    }
  }, [adminToken, isCloudAdminVerified, onSignOutServer]);

  const handleUpdateTicketStatus = async (ticket: ModerationTicketRecord, nextStatus: TicketStatus) => {
    const note = (ticketNoteDrafts[ticket.ticketId] ?? ticket.adminNote ?? '').trim().slice(0, 240);
    let updatedCloud = false;
    try {
      if (isCloudAdminVerified) {
        await updateModerationTicketStatusInFirestore(ticket.ticketId, nextStatus, note);
        updatedCloud = true;
        await appendAuditLogToFirestore(
          'TICKET_STATUS',
          ticket.ticketId,
          `${ticket.category} -> ${nextStatus}${note ? ` (${note})` : ''}`
        ).catch(() => {});
      }
      if (adminToken) {
        await fetch(`/api/admin/tickets/${encodeURIComponent(ticket.ticketId)}/status`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ status: nextStatus, adminNote: note }),
        });
      }
      setTicketsList((prev) =>
        prev.map((t) =>
          t.ticketId === ticket.ticketId
            ? { ...t, status: nextStatus, adminNote: note, updatedAtMs: Date.now() }
            : t
        )
      );
      showToast(
        'ok',
        `Ticket marked ${nextStatus.replace('_', ' ')}${updatedCloud ? ' (saved to cloud).' : '.'}`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update ticket status.');
    }
  };

  const handleDeleteTicket = async (ticket: ModerationTicketRecord) => {
    try {
      if (isCloudAdminVerified) {
        await deleteModerationTicketFromFirestore(ticket.ticketId);
        await appendAuditLogToFirestore(
          'TICKET_DELETE',
          ticket.ticketId,
          `Deleted ${ticket.category} from ${ticket.senderName}`
        ).catch(() => {});
      }
      if (adminToken) {
        await fetch(`/api/admin/tickets/${encodeURIComponent(ticket.ticketId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
      setTicketsList((prev) => prev.filter((t) => t.ticketId !== ticket.ticketId));
      showToast('ok', 'Ticket deleted.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to delete ticket.');
    }
  };

  const loadAdminGuilds = useCallback(async () => {
    if (!adminToken) return;
    setGuildsLoading(true);
    try {
      const res = await fetch('/api/admin/guilds', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onSignOutServer();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setGuildApps(Array.isArray(data.applications) ? data.applications : []);
      setGuildsList(Array.isArray(data.guilds) ? data.guilds : []);
      setGuildWarsList(Array.isArray(data.wars) ? data.wars : []);
    } catch {
      showToast('err', 'Could not fetch Guild applications and directory.');
    } finally {
      setGuildsLoading(false);
    }
  }, [adminToken, onSignOutServer]);

  const handleReviewGuildApp = async (
    appRecord: GuildApplicationRecord,
    decision: 'approve' | 'reject'
  ) => {
    if (!adminToken || guildBusyId) return;
    const note = (guildNoteDrafts[appRecord.applicationId] ?? '').trim().slice(0, 240);
    setGuildBusyId(appRecord.applicationId);
    try {
      const res = await fetch(
        `/api/admin/guilds/applications/${encodeURIComponent(appRecord.applicationId)}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ decision, adminNote: note }),
        }
      );
      if (res.status === 401) {
        onSignOutServer();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to review Guild application.');
      }

      const updatedApp = data.application as GuildApplicationRecord | undefined;
      const createdGuild = (data.guild as GuildRecord | null | undefined) ?? null;

      if (isCloudAdminVerified && updatedApp) {
        void syncGuildApplicationDecisionToFirestore(updatedApp, createdGuild).catch(() => {});
        void appendAuditLogToFirestore(
          decision === 'approve' ? 'APPROVE_GUILD' : 'REJECT_GUILD',
          `[${appRecord.guildTag}] ${appRecord.guildName}`,
          `Applicant: ${appRecord.applicantName} (${appRecord.applicantUid})${note ? ` · Note: ${note}` : ''}`
        ).catch(() => {});
      }

      await loadAdminGuilds();
      showToast(
        'ok',
        decision === 'approve'
          ? `Approved [${appRecord.guildTag}] ${appRecord.guildName}! ${appRecord.applicantName} is now Leader.`
          : `Declined Guild application [${appRecord.guildTag}] ${appRecord.guildName}.`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Guild review failed.');
    } finally {
      setGuildBusyId(null);
    }
  };

  const handleDisbandGuild = async (guild: GuildSummary) => {
    if (!adminToken || guildBusyId) return;
    setGuildBusyId(guild.guildId);
    try {
      const res = await fetch(`/api/admin/guilds/${encodeURIComponent(guild.guildId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onSignOutServer();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to disband Guild.');
      }
      if (isCloudAdminVerified) {
        void deleteGuildFromFirestore(guild.guildId).catch(() => {});
        void appendAuditLogToFirestore(
          'DISBAND_GUILD',
          `[${guild.tag}] ${guild.name}`,
          `Removed Guild (${guild.guildId})`
        ).catch(() => {});
      }
      await loadAdminGuilds();
      showToast('ok', `Disbanded Guild [${guild.tag}] ${guild.name}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to disband Guild.');
    } finally {
      setGuildBusyId(null);
    }
  };

  const openTicketCount = useMemo(
    () => ticketsList.filter((t) => t.status === 'open').length,
    [ticketsList]
  );

  const pendingGuildAppsCount = useMemo(
    () => guildApps.filter((a) => a.status === 'pending').length,
    [guildApps]
  );

  const filteredTickets = useMemo(() => {
    return ticketsList.filter((t) => {
      if (ticketCategoryFilter !== 'all' && t.category !== ticketCategoryFilter) return false;
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      return true;
    });
  }, [ticketsList, ticketCategoryFilter, ticketStatusFilter]);

  useEffect(() => {
    if (open && adminToken) {
      void loadRooms();
      void loadAdminGuilds();
    }
  }, [open, adminToken, loadRooms, loadAdminGuilds]);

  useEffect(() => {
    if (open && (adminToken || isCloudAdminVerified)) {
      void loadTickets();
    }
  }, [open, activeTab, adminToken, isCloudAdminVerified, loadTickets]);

  useEffect(() => {
    if (open && adminToken && isCloudAdminVerified) {
      void loadCloudLists();
    }
  }, [open, adminToken, isCloudAdminVerified, loadCloudLists]);

  const handleServerUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: passcodeInput.trim(),
          discordUserId: discordIdInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (typeof data.passcodeEnabled === 'boolean') {
          setPasscodeEnabled(data.passcodeEnabled);
        }
        if (typeof data.hasEnvPasscode === 'boolean') {
          setHasEnvPasscode(data.hasEnvPasscode);
        }
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPasscodeInput('');
      setPasscodeEnabled(true);
      if (typeof data.hasEnvPasscode === 'boolean') {
        setHasEnvPasscode(data.hasEnvPasscode);
      }
      onAuthenticated(data.token, data.actor || 'Moderator');
    } catch {
      setAuthError('Network error reaching Admin server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleOwnerUnlock = async (forceSwitch = false) => {
    setAuthError(null);
    setGoogleUnlockBusy(true);
    try {
      const user = !forceSwitch && firebaseUser ? firebaseUser : await signInAdminWithGoogle();
      const idToken = await user.getIdToken(true);
      const res = await fetch('/api/admin/google-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          discordUserId: discordIdInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Google owner verification failed.');
        return;
      }
      if (typeof data.hasEnvPasscode === 'boolean') {
        setHasEnvPasscode(data.hasEnvPasscode);
      }
      if (typeof data.passcodeEnabled === 'boolean') {
        setPasscodeEnabled(data.passcodeEnabled);
      }
      onAuthenticated(data.token, data.actor || `Owner:${user.email}`);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, isRunningInDiscordFrame()));
    } finally {
      setGoogleUnlockBusy(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || newPasscode.trim().length < 6) {
      showToast('err', 'New passcode must be at least 6 characters.');
      return;
    }
    setPasscodeSaving(true);
    try {
      const res = await fetch('/api/admin/change-passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ newPasscode: newPasscode.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onSignOutServer();
        showToast('err', 'Session expired. Please unlock again.');
        return;
      }
      if (!res.ok) {
        showToast('err', data.error || 'Could not update passcode.');
        return;
      }
      setNewPasscode('');
      setPasscodeEnabled(true);
      showToast('ok', 'Temporary session Admin Passcode saved (until server restart).');
    } catch {
      showToast('err', 'Network error updating passcode.');
    } finally {
      setPasscodeSaving(false);
    }
  };

  const handleFirebaseSignIn = async () => {
    try {
      setCloudAdmin({ uid: null, checking: true, isAdmin: false, isOwner: false });
      const user = await signInAdminWithGoogle();
      const check = await checkIsCloudAdmin(user.uid, user.email, user.emailVerified);
      setCloudAdmin({
        uid: user.uid,
        checking: false,
        isAdmin: check.isAdmin,
        isOwner: check.isOwner,
      });
      if (check.isAdmin) {
        showToast('ok', `Cloud Admin verified (${user.email}).`);
      } else {
        showToast(
          'err',
          `${user.email} is not yet authorized for Firestore Cloud Admin. Switch to ${BOOTSTRAP_OWNER_EMAIL} or ask the owner to add UID ${user.uid}.`
        );
      }
    } catch (err) {
      setCloudAdmin({ uid: null, checking: false, isAdmin: false, isOwner: false });
      showToast('err', formatFirebaseAuthError(err, isRunningInDiscordFrame()));
    }
  };

  const persistAudit = async (action: string, target: string, details: string) => {
    if (!isCloudAdminVerified) return;
    try {
      await appendAuditLogToFirestore(action, target, details);
    } catch {
      // Handled via main error feedback
    }
  };

  // === ROOM & BAN ACTIONS ===
  const handleKickPlayer = async (roomCode: string, playerId: string, playerName: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/rooms/${encodeURIComponent(roomCode)}/kick`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ playerId, reason: 'Removed from match by Moderator.' }),
      });
      if (!res.ok) throw new Error('Failed to kick player.');
      await persistAudit('KICK_PLAYER', playerName, `Kicked from room ${roomCode}`);
      showToast('ok', `Kicked ${playerName} from room ${roomCode}.`);
      void loadRooms();
      if (isCloudAdminVerified) void loadCloudLists();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Kick failed.');
    }
  };

  const handleCloseRoom = async (roomCode: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/rooms/${encodeURIComponent(roomCode)}/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reason: 'Match closed by Arena Moderator.' }),
      });
      if (!res.ok) throw new Error('Failed to close room.');
      await persistAudit('CLOSE_ROOM', roomCode, 'Closed live PvP room');
      showToast('ok', `Closed PvP room ${roomCode}.`);
      void loadRooms();
      if (isCloudAdminVerified) void loadCloudLists();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Close room failed.');
    }
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !banTarget.trim()) return;
    const now = Date.now();
    const expiresAt =
      banDuration === '1h'
        ? now + 3600_000
        : banDuration === '24h'
          ? now + 86400_000
          : banDuration === '7d'
            ? now + 7 * 86400_000
            : 0;
    const targetKey = normalizeTargetKey(banTarget);
    const reason = banReason.trim() || 'Suspended by Arena Moderator.';

    try {
      const res = await fetch('/api/admin/ban', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          targetKey,
          displayName: banTarget.trim(),
          reason,
          expiresAt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to ban player.');

      if (isCloudAdminVerified) {
        await saveBanToFirestore({
          targetKey,
          displayName: banTarget.trim(),
          reason,
          active: true,
          expiresAt,
        });
        await persistAudit(
          'BAN_PLAYER',
          banTarget.trim(),
          `Duration: ${banDuration} · Reason: ${reason}`
        );
        await loadCloudLists();
      } else {
        setBansList((prev) => [
          {
            targetKey,
            displayName: banTarget.trim(),
            reason,
            active: true,
            expiresAt,
            issuedBy: adminActor || 'Admin',
          },
          ...prev.filter((b) => b.targetKey !== targetKey),
        ]);
      }

      setBanTarget('');
      setBanReason('');
      showToast(
        'ok',
        `Suspended ${banTarget.trim()} (${data.kickedCount || 0} active session disconnected).`
      );
      void loadRooms();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Ban failed.');
    }
  };

  const handleUnban = async (targetKey: string, displayName: string) => {
    if (!adminToken) return;
    try {
      await fetch('/api/admin/unban', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ targetKey }),
      });
      if (isCloudAdminVerified) {
        await removeBanFromFirestore(targetKey);
        await persistAudit('UNBAN_PLAYER', displayName, `Lifted ban for ${targetKey}`);
        await loadCloudLists();
      } else {
        setBansList((prev) => prev.filter((b) => b.targetKey !== targetKey));
      }
      showToast('ok', `Lifted suspension for ${displayName}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unban failed.');
    }
  };

  // === BROADCAST & MAINTENANCE ACTIONS ===
  const handleSaveGlobalConfig = async (nextCfg: LiveGameConfig, actionLabel: string) => {
    try {
      if (isCloudAdminVerified) {
        await saveGlobalConfigToFirestore(nextCfg);
        await persistAudit(actionLabel, 'game_config/global', JSON.stringify(nextCfg));
        void loadCloudLists();
      }
      await syncWithServer({ gameConfig: nextCfg });
      onApplyLocalModeration({ gameConfig: nextCfg });
      showToast('ok', 'Live game rules updated across all players.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update game rules.');
    }
  };

  // === CARD & PACK BALANCE ===
  const matchingCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    const list = q
      ? CARD_CATALOG.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.element.toLowerCase().includes(q) ||
            c.id.toLowerCase().includes(q)
        )
      : CARD_CATALOG;
    return list.slice(0, 24);
  }, [cardSearch]);

  const handleSaveCardOverride = async (cardId: string) => {
    const card = CARD_CATALOG.find((c) => c.id === cardId);
    if (!card) return;
    const draft = cardDrafts[cardId] ??
      cardOverrides[cardId] ?? {
        cardId,
        hpOverride: card.hp,
        atkOverride: getEffectiveCardStats(card, 1).atk,
        disabled: false,
      };

    const nextMap = { ...cardOverrides, [cardId]: draft };
    try {
      if (isCloudAdminVerified) {
        await saveCardOverrideToFirestore(draft);
        await persistAudit(
          'TUNE_CARD',
          card.name,
          `HP=${draft.hpOverride}, ATK=${draft.atkOverride}, disabled=${draft.disabled}`
        );
        void loadCloudLists();
      }
      await syncWithServer({ cardOverrides: nextMap });
      onApplyLocalModeration({ cardOverrides: nextMap });
      showToast('ok', `Saved live stats for ${card.name}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save card tuning.');
    }
  };

  const handleResetCardOverride = async (cardId: string) => {
    const nextMap = { ...cardOverrides };
    delete nextMap[cardId];
    setCardDrafts((prev) => {
      const copy = { ...prev };
      delete copy[cardId];
      return copy;
    });
    try {
      if (isCloudAdminVerified) {
        await deleteCardOverrideFromFirestore(cardId);
        await persistAudit('RESET_CARD', cardId, 'Restored default card stats');
        void loadCloudLists();
      }
      await syncWithServer({ cardOverrides: nextMap });
      onApplyLocalModeration({ cardOverrides: nextMap });
      showToast('ok', `Restored default stats for ${cardId}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  const handleSavePackOverride = async (packId: string) => {
    const pack = BOOSTER_PACKS.find((p) => p.id === packId);
    if (!pack) return;
    const draft = packDrafts[packId] ??
      packOverrides[packId] ?? {
        packId,
        costOverride: pack.cost,
        dropRateBoost: 0,
        disabled: false,
      };
    const nextMap = { ...packOverrides, [packId]: draft };
    try {
      if (isCloudAdminVerified) {
        await savePackOverrideToFirestore(draft);
        await persistAudit(
          'TUNE_PACK',
          pack.name,
          `Cost=${draft.costOverride}G, Boost=+${Math.round(draft.dropRateBoost * 100)}%, Disabled=${draft.disabled}`
        );
        void loadCloudLists();
      }
      await syncWithServer({ packOverrides: nextMap });
      onApplyLocalModeration({ packOverrides: nextMap });
      showToast('ok', `Updated ${pack.name} pricing & odds.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update pack.');
    }
  };

  const handleResetPackOverride = async (packId: string) => {
    const nextMap = { ...packOverrides };
    delete nextMap[packId];
    setPackDrafts((prev) => {
      const copy = { ...prev };
      delete copy[packId];
      return copy;
    });
    try {
      if (isCloudAdminVerified) {
        await deletePackOverrideFromFirestore(packId);
        await persistAudit('RESET_PACK', packId, 'Restored default pack settings');
        void loadCloudLists();
      }
      await syncWithServer({ packOverrides: nextMap });
      onApplyLocalModeration({ packOverrides: nextMap });
      showToast('ok', `Restored default settings for ${packId}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  // === GRANTS ===
  const handleSendGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (grantSending) return;
    if (!adminToken) {
      showToast('err', 'Unlock the Admin Console with your passcode first.');
      return;
    }
    if (!grantTarget.trim()) {
      showToast('err', 'Enter a Player UID (e.g. CF-8K4M9Q), Discord ID, Name, or click ALL.');
      return;
    }
    const goldVal = Math.max(0, Math.min(50000, Math.round(Number(grantGold) || 0)));
    const shardsVal = Math.max(0, Math.min(50000, Math.round(Number(grantShards) || 0)));
    const specialTokensVal = Math.max(0, Math.min(50, Math.round(Number(grantSpecialTokens) || 0)));
    const selectedCard = grantCardId && CARD_BY_ID[grantCardId] ? CARD_BY_ID[grantCardId] : undefined;
    const cardQtyVal = selectedCard
      ? Math.max(1, Math.min(10, Math.round(Number(grantCardQty) || 1)))
      : 0;
    if (
      goldVal === 0 &&
      shardsVal === 0 &&
      specialTokensVal === 0 &&
      !grantPremium &&
      !selectedCard
    ) {
      showToast(
        'err',
        'Enter Gold, Shards, Special Tokens, toggle Premium Profile, or select a Card to gift.'
      );
      return;
    }

    const targetKey = normalizeGrantTargetKey(grantTarget);
    const displayTarget = targetKey === 'all' ? 'ALL Players' : grantTarget.trim();
    const localRecord: PlayerGrantRecord = {
      grantId: `grant_${targetKey}`,
      targetKey,
      targetName: displayTarget,
      gold: goldVal,
      shards: shardsVal,
      ...(specialTokensVal > 0 ? { specialTokens: specialTokensVal } : {}),
      ...(grantPremium ? { grantPremium: true } : {}),
      ...(selectedCard ? { cardId: selectedCard.id, cardQty: cardQtyVal } : {}),
      note: grantNote.trim() || 'Arena Moderator Gift',
      active: true,
      issuedBy: firebaseUser?.email || adminActor || 'Admin',
      createdAtMs: Date.now(),
    };

    setGrantSending(true);
    try {
      let savedToCloud = false;

      // 1. Push immediately over WebSocket to online players (instant ~100ms delivery)
      //    and save to Firestore in parallel when Cloud Admin is linked.
      const wsPromise = syncWithServer({ grant: localRecord });
      const cloudPromise = isCloudAdminVerified
        ? saveGrantToFirestore(
            displayTarget,
            goldVal,
            shardsVal,
            grantNote,
            selectedCard?.id || '',
            cardQtyVal,
            specialTokensVal,
            grantPremium
          )
        : null;

      const [wsResult, cloudRecord] = await Promise.all([
        wsPromise,
        cloudPromise ?? Promise.resolve(null),
      ]);

      const finalRecord = cloudRecord ?? localRecord;
      const grantDeliveredCount = wsResult.grantDeliveredCount;

      if (cloudRecord) {
        savedToCloud = true;
        // Persist audit log & refresh dashboard list in background so UI responds immediately
        const cardDesc = selectedCard ? `, ${cardQtyVal}× ${selectedCard.name}` : '';
        const tokenDesc = specialTokensVal > 0 ? `, +${specialTokensVal} Special Tokens` : '';
        const premDesc = grantPremium ? ', Premium Profile Unlocked' : '';
        void persistAudit(
          grantPremium
            ? 'GRANT_PREMIUM_PACK'
            : selectedCard
              ? 'GRANT_GIFT_CARD'
              : specialTokensVal > 0
                ? 'GRANT_SPECIAL_TOKENS'
                : 'GRANT_CURRENCY',
          displayTarget,
          `+${goldVal} Gold, +${shardsVal} Shards${tokenDesc}${premDesc}${cardDesc} (${grantNote})`
        );
        void loadCloudLists();
      } else {
        setGrantsList((prev) => [
          finalRecord,
          ...prev.filter((g) => g.grantId !== finalRecord.grantId),
        ]);
      }

      setGrantTarget('');
      setGrantSpecialTokens('0');
      setGrantPremium(false);
      setGrantCardId('');
      setGrantCardQty('1');
      setGrantCardSearch('');
      const whereText = savedToCloud ? 'Instant Live + Cloud' : 'Instant Live (session only)';
      const summaryParts: string[] = [];
      if (grantPremium) summaryParts.push('Premium Profile');
      if (goldVal > 0) summaryParts.push(`+${goldVal}G`);
      if (shardsVal > 0) summaryParts.push(`+${shardsVal}S`);
      if (specialTokensVal > 0) {
        summaryParts.push(`+${specialTokensVal} Special Token${specialTokensVal === 1 ? '' : 's'}`);
      }
      if (selectedCard) summaryParts.push(`${cardQtyVal}× ${selectedCard.name}`);
      showToast(
        'ok',
        `Sent ${summaryParts.join(' · ')} to ${finalRecord.targetName} Mailbox (${whereText} · ${grantDeliveredCount} online match${grantDeliveredCount === 1 ? '' : 'es'}).`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to send grant.');
    } finally {
      setGrantSending(false);
    }
  };

  const handleDeleteGrant = async (grant: PlayerGrantRecord) => {
    if (!adminToken) return;
    try {
      if (isCloudAdminVerified) {
        await deleteGrantFromFirestore(grant.grantId);
        await persistAudit('DELETE_GRANT', grant.targetName, `Removed ${grant.grantId}`);
      }
      await fetch('/api/admin/grants/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ grantId: grant.grantId }),
      });
      setGrantsList((prev) => prev.filter((g) => g.grantId !== grant.grantId));
      showToast('ok', `Removed active gift for ${grant.targetName}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to remove gift.');
    }
  };

  const handleAddCloudAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCloudOwnerVerified || !newAdminUid.trim() || !newAdminEmail.trim()) return;
    try {
      await addCloudAdminInFirestore(newAdminUid.trim(), newAdminEmail.trim());
      await persistAudit('ADD_CLOUD_ADMIN', newAdminEmail.trim(), `UID: ${newAdminUid.trim()}`);
      setNewAdminUid('');
      setNewAdminEmail('');
      await loadCloudLists();
      showToast('ok', 'Added Cloud Moderator account.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to add moderator.');
    }
  };

  const handleRemoveCloudAdmin = async (uid: string, email: string) => {
    if (!isCloudOwnerVerified) return;
    try {
      await removeCloudAdminFromFirestore(uid);
      await persistAudit('REMOVE_CLOUD_ADMIN', email, `Removed UID: ${uid}`);
      await loadCloudLists();
      showToast('ok', `Removed Cloud Moderator (${email}).`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to remove moderator.');
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crownfall Moderation and Game Control Console"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-2xl bg-[#111723] border border-amber-400/35 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Console Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0C111B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-base sm:text-lg font-bold text-white truncate"
              >
                Crownfall Moderation &amp; Live Ops
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {adminToken
                  ? `Unlocked (${adminActor}) · Cloud: ${
                      firebaseUser ? firebaseUser.email : 'Local Session Only'
                    }`
                  : 'Restricted Game Control Console'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminToken && (
              <>
                {isCloudAdminVerified ? (
                  <button
                    type="button"
                    onClick={() => void signOutAdmin()}
                    className="min-h-[38px] px-3 rounded-xl bg-[#182133] border border-emerald-400/35 text-emerald-200 text-xs font-semibold hover:bg-[#1E2A40] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    title="Sign out of Firebase Cloud Admin"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="hidden sm:inline">Cloud Linked</span>
                  </button>
                ) : firebaseUser ? (
                  <button
                    type="button"
                    onClick={() => void handleFirebaseSignIn()}
                    className="min-h-[38px] px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 whitespace-nowrap cursor-pointer"
                  >
                    Switch Google Account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleFirebaseSignIn()}
                    className="min-h-[38px] px-3 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400 whitespace-nowrap cursor-pointer"
                  >
                    Link Google Cloud
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSignOutServer}
                  aria-label="Lock Admin Console"
                  className="min-h-[38px] px-3 rounded-xl bg-[#182133] border border-white/10 text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Console"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#182133] text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Auth Gate OR Console Tabs */}
        {!adminToken ? (
          <div className="p-6 sm:p-8 max-w-md mx-auto w-full space-y-5 overflow-y-auto">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 mx-auto">
                <Lock className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-xl font-bold text-white"
              >
                Unlock Moderator Console
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Restricted to the verified owner Google account or the server{' '}
                <code className="text-sky-300">ADMIN_PASSCODE</code> secret. Open password creation is permanently disabled.
              </p>
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-discord-input"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Discord User ID {requiresDiscordId ? '(Required by Allowlist)' : '(Optional)'}
              </label>
              <input
                id="admin-discord-input"
                type="text"
                required={requiresDiscordId}
                value={discordIdInput}
                onChange={(e) => setDiscordIdInput(e.target.value)}
                placeholder="e.g. 123456789012345678"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1019] border border-white/15 tabular-nums text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            {passcodeEnabled ? (
              <form onSubmit={handleServerUnlock} className="space-y-3">
                <div>
                  <label
                    htmlFor="admin-passcode-input"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Admin Passcode
                  </label>
                  <div className="relative">
                    <input
                      id="admin-passcode-input"
                      type={showPasscode ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Enter secret passcode..."
                      className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-[#0B1019] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((v) => !v)}
                      aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      {showPasscode ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {hasEnvPasscode
                      ? 'Protected by permanent server ADMIN_PASSCODE secret.'
                      : 'Temporary session passcode active (clears on server restart).'}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[48px] w-full rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                  <span>{authBusy ? 'Verifying...' : 'Unlock with Passcode'}</span>
                </button>
              </form>
            ) : (
              <div className="rounded-xl bg-[#0B1019] border border-amber-400/30 p-3.5 text-xs text-amber-100/90 leading-relaxed space-y-1.5">
                <p className="font-semibold text-amber-300">Password box is hidden because ADMIN_PASSCODE is not set on the server</p>
                <p className="text-[11px] text-slate-300">
                  1. Open Render → your Crownfall service → <strong>Environment</strong>.
                  <br />
                  2. Add key <code className="text-sky-300">ADMIN_PASSCODE</code> with your secret password.
                  <br />
                  3. Click <strong>Save &amp; Deploy</strong> (redeploy) — the password box will appear here automatically.
                </p>
              </div>
            )}

            {googleOwnerUnlockAvailable && (
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                {isRunningInDiscordFrame() && (
                  <div className="rounded-xl bg-amber-950/50 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-100 leading-relaxed">
                    <strong>Discord note:</strong> Discord blocks Google sign-in popups inside Activities. Use <code className="text-sky-300">ADMIN_PASSCODE</code> inside Discord, or open your Render URL directly in Chrome/Safari to unlock with Google.
                  </div>
                )}
                <p className="text-[11px] text-center text-slate-400">
                  Owner shortcut: verify with <span className="text-slate-200">{BOOTSTRAP_OWNER_EMAIL}</span> to unlock both Server &amp; Cloud controls.
                </p>
                <button
                  type="button"
                  disabled={googleUnlockBusy}
                  onClick={() => void handleGoogleOwnerUnlock(false)}
                  className="min-h-[46px] w-full px-4 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {googleUnlockBusy
                      ? 'Verifying Owner Account...'
                      : firebaseUser
                        ? `Unlock as ${firebaseUser.email}`
                        : 'Unlock with Owner Google Account'}
                  </span>
                </button>
                {firebaseUser && (
                  <button
                    type="button"
                    disabled={googleUnlockBusy}
                    onClick={() => void handleGoogleOwnerUnlock(true)}
                    className="w-full text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Switch Google account
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Cloud Sign-In / Authorization Reminder */}
            {!firebaseUser ? (
              <div className="px-4 sm:px-6 py-2.5 bg-sky-950/50 border-b border-sky-400/25 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-200">
                <span>
                  Live WebSocket controls are active. Link your verified Admin Google account ({BOOTSTRAP_OWNER_EMAIL}) to persist changes to Firebase Cloud &amp; view Audit Logs.
                </span>
                <button
                  type="button"
                  onClick={() => void handleFirebaseSignIn()}
                  className="min-h-[34px] px-3 rounded-lg bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Link Google Account
                </button>
              </div>
            ) : !cloudAdmin.checking && !isCloudAdminVerified ? (
              <div className="px-4 sm:px-6 py-3 bg-amber-950/60 border-b border-amber-400/35 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">
                    Signed in as {firebaseUser.email}, which is not yet authorized for Firebase Cloud Admin.
                  </p>
                  <p className="text-[11px] text-amber-200/85 tabular-nums truncate">
                    Your UID: {firebaseUser.uid} · Switch to {BOOTSTRAP_OWNER_EMAIL} or ask the owner to authorize this UID.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(firebaseUser.uid).catch(() => {});
                      showToast('ok', 'Copied your Google UID.');
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1A2438] border border-white/15 text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy UID</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFirebaseSignIn()}
                    className="min-h-[34px] px-3 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 whitespace-nowrap cursor-pointer"
                  >
                    Switch Account
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutAdmin()}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1A2438] text-slate-300 hover:text-white cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : null}

            {/* Status Toast */}
            {statusMsg && (
              <div
                className={`px-4 sm:px-6 py-2 text-xs font-semibold border-b ${
                  statusMsg.kind === 'ok'
                    ? 'bg-emerald-950/70 border-emerald-400/30 text-emerald-200'
                    : 'bg-rose-950/70 border-rose-400/30 text-rose-200'
                }`}
              >
                {statusMsg.text}
              </div>
            )}

            {/* Console Tabs (Fixed Wrapping Bar — no horizontal scroll) */}
            <div className="px-3 sm:px-6 py-2 border-b border-white/10 bg-[#0E1420] flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'rooms', label: 'Rooms & Bans', icon: Users },
                  { id: 'broadcasts', label: 'Broadcasts', icon: Megaphone },
                  { id: 'balance', label: 'Card & Pack Tuning', icon: Sliders },
                  { id: 'grants', label: 'Grants & Audit Log', icon: Gift },
                  {
                    id: 'guilds',
                    label: pendingGuildAppsCount > 0 ? `Guilds (${pendingGuildAppsCount})` : 'Guilds',
                    icon: Shield,
                  },
                  {
                    id: 'inbox',
                    label: openTicketCount > 0 ? `Inbox (${openTicketCount})` : 'Inbox',
                    icon: Inbox,
                  },
                  {
                    id: 'discord',
                    label: 'Discord Server',
                    icon: Radio,
                  },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#161F31] text-amber-300 border-amber-400/60'
                        : 'text-slate-400 border-transparent hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content Body */}
            <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden flex-1 space-y-6">
              {/* === TAB 1: ROOMS & BANS === */}
              {activeTab === 'rooms' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Live PvP Monitor */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Live PvP Rooms ({rooms.length})
                        </h3>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          Connected Arena Sockets: {activeConnections}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadRooms()}
                        disabled={roomsLoading}
                        className="min-h-[38px] px-3 rounded-xl bg-[#1A2438] border border-white/10 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {rooms.length === 0 ? (
                      <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-xs text-slate-400">
                        No active PvP rooms running right now.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {rooms.map((r) => (
                          <div
                            key={r.code}
                            className="rounded-xl bg-[#0C111B] border border-white/10 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-xs">
                                <span className="tabular-nums font-bold text-amber-300 text-sm">
                                  {r.code}
                                </span>{' '}
                                <span className="text-slate-400">
                                  · {r.status} · Turn {r.turnNumber} · {r.weather}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCloseRoom(r.code)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-semibold hover:bg-rose-500/30 cursor-pointer"
                              >
                                Close Room
                              </button>
                            </div>

                            <div className="space-y-1.5">
                              {r.players.map((p) => (
                                <div
                                  key={p.playerId}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-[#151D2E] px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-semibold text-white">{p.name}</span>{' '}
                                    <span className="tabular-nums text-[11px] text-emerald-300">
                                      ({p.leaderHp} HP)
                                    </span>
                                    {p.playerUid && (
                                      <span className="ml-2 tabular-nums text-[10px] text-amber-300">
                                        {p.playerUid}
                                      </span>
                                    )}
                                    {p.discordUserId && (
                                      <span className="ml-2 tabular-nums text-[10px] text-slate-400">
                                        DC: {p.discordUserId}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setGrantTarget(p.playerUid || p.discordUserId || p.name);
                                        setActiveTab('grants');
                                      }}
                                      className="min-h-[32px] px-2.5 rounded-lg bg-amber-500/20 text-amber-200 hover:bg-amber-500 hover:text-slate-950 text-[11px] font-semibold cursor-pointer"
                                    >
                                      Gift
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleKickPlayer(r.code, p.playerId, p.name)
                                      }
                                      className="min-h-[32px] px-2.5 rounded-lg bg-[#232E45] text-rose-300 hover:bg-rose-500 hover:text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Kick
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Ban Form + Active Bans */}
                  <div className="lg:col-span-5 space-y-4">
                    <form
                      onSubmit={handleBanSubmit}
                      className="rounded-xl bg-[#0C111B] border border-rose-400/30 p-4 space-y-3"
                    >
                      <h3 className="text-sm font-bold text-white inline-flex items-center gap-1.5">
                        <Ban className="w-4 h-4 text-rose-400" aria-hidden="true" />
                        <span>Suspend or Ban Player</span>
                      </h3>

                      <input
                        type="text"
                        required
                        value={banTarget}
                        onChange={(e) => setBanTarget(e.target.value)}
                        placeholder="Player UID (CF-XXXXXX), Discord ID, or Name..."
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                      />

                      <input
                        type="text"
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="Reason (e.g. Match disruption)..."
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                      />

                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: '1h', label: '1 Hour' },
                            { id: '24h', label: '24 Hrs' },
                            { id: '7d', label: '7 Days' },
                            { id: 'perm', label: 'Perm' },
                          ] as const
                        ).map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setBanDuration(d.id)}
                            className={`min-h-[36px] rounded-lg text-[11px] font-semibold cursor-pointer ${
                              banDuration === d.id
                                ? 'bg-rose-500 text-white'
                                : 'bg-[#151D2E] text-slate-300 border border-white/10'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="submit"
                        className="min-h-[44px] w-full rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
                      >
                        Apply Suspension &amp; Disconnect
                      </button>
                    </form>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-300">
                        Active Suspensions ({bansList.length})
                      </h4>
                      {bansList.length === 0 ? (
                        <p className="text-xs text-slate-500">No suspended players.</p>
                      ) : (
                        <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                          {bansList.map((b) => (
                            <div
                              key={b.targetKey}
                              className="rounded-xl bg-[#0C111B] border border-white/10 p-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{b.displayName}</p>
                                <p className="text-[11px] text-rose-300 truncate">{b.reason}</p>
                                <p className="text-[10px] text-slate-400 tabular-nums">
                                  {b.expiresAt === 0
                                    ? 'Permanent'
                                    : `Until ${new Date(b.expiresAt).toLocaleString()}`}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleUnban(b.targetKey, b.displayName)}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold hover:bg-emerald-500/30 shrink-0 cursor-pointer"
                              >
                                Unban
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* === TAB 2: BROADCASTS & MAINTENANCE === */}
              {activeTab === 'broadcasts' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="rounded-xl bg-[#0C111B] border border-white/10 p-4 sm:p-5 space-y-4">
                    <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-amber-400" aria-hidden="true" />
                      <span>Global Announcement Banner</span>
                    </h3>

                    <textarea
                      rows={3}
                      maxLength={240}
                      value={draftAnnouncement}
                      onChange={(e) => setDraftAnnouncement(e.target.value)}
                      placeholder="Broadcast live tournament news, double EX events, or patch notes..."
                      className="w-full p-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />

                    <div className="grid grid-cols-3 gap-2">
                      {(['info', 'event', 'warning'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setDraftLevel(lvl)}
                          className={`min-h-[38px] rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                            draftLevel === lvl
                              ? lvl === 'warning'
                                ? 'bg-rose-500 text-white'
                                : lvl === 'event'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-sky-500 text-slate-950'
                              : 'bg-[#151D2E] text-slate-300 border border-white/10'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleSaveGlobalConfig(
                            {
                              ...gameConfig,
                              announcementText: draftAnnouncement.trim(),
                              announcementLevel: draftLevel,
                            },
                            'PUBLISH_ANNOUNCEMENT'
                          )
                        }
                        className="flex-1 min-h-[44px] rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                      >
                        Publish Banner
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftAnnouncement('');
                          void handleSaveGlobalConfig(
                            { ...gameConfig, announcementText: '' },
                            'CLEAR_ANNOUNCEMENT'
                          );
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1A2438] text-slate-300 text-xs font-semibold hover:text-white cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#0C111B] border border-amber-400/25 p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-400" aria-hidden="true" />
                        <span>Maintenance Mode Lock</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setDraftMaintMode((m) => !m)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                          draftMaintMode
                            ? 'bg-rose-500 text-white'
                            : 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                        }`}
                      >
                        {draftMaintMode ? 'LOCKED (MAINTENANCE ON)' : 'LIVE (OPEN)'}
                      </button>
                    </div>

                    <p className="text-xs text-slate-400">
                      When locked, players see the maintenance screen and PvP creation/duels are paused while Admin Console access stays open.
                    </p>

                    <textarea
                      rows={3}
                      maxLength={200}
                      value={draftMaintMsg}
                      onChange={(e) => setDraftMaintMsg(e.target.value)}
                      placeholder={DEFAULT_GAME_CONFIG.maintenanceMessage}
                      className="w-full p-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        void handleSaveGlobalConfig(
                          {
                            ...gameConfig,
                            maintenanceMode: draftMaintMode,
                            maintenanceMessage:
                              draftMaintMsg.trim() || DEFAULT_GAME_CONFIG.maintenanceMessage,
                          },
                          draftMaintMode ? 'ENABLE_MAINTENANCE' : 'DISABLE_MAINTENANCE'
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl bg-[#1D283E] border border-amber-400/40 text-amber-200 text-xs font-bold hover:bg-[#263450] cursor-pointer"
                    >
                      Save Maintenance Lock State
                    </button>
                  </div>
                </div>
              )}

              {/* === TAB 3: LIVE CARD & PACK TUNING === */}
              {activeTab === 'balance' && (
                <div className="space-y-6">
                  {/* Global Odds & Pity */}
                  <div className="rounded-xl bg-[#0C111B] border border-white/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">
                        Global Booster Drop Multiplier &amp; Pity Threshold
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          void handleSaveGlobalConfig(
                            {
                              ...gameConfig,
                              dropRateMultiplier: draftDropMult,
                              pityThresholdOverride: draftPity,
                            },
                            'TUNE_GLOBAL_ODDS'
                          )
                        }
                        className="min-h-[38px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                      >
                        Apply Global Odds
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <label className="space-y-1.5">
                        <div className="flex justify-between text-slate-300">
                          <span>EX / Chase Drop Multiplier</span>
                          <span className="tabular-nums font-bold text-amber-300">
                            {draftDropMult.toFixed(1)}×
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={5}
                          step={0.5}
                          value={draftDropMult}
                          onChange={(e) => setDraftDropMult(Number(e.target.value))}
                          className="w-full accent-amber-400"
                        />
                      </label>

                      <label className="space-y-1.5">
                        <div className="flex justify-between text-slate-300">
                          <span>Pity Guarantee Packs</span>
                          <span className="tabular-nums font-bold text-sky-300">
                            {draftPity} packs
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          step={1}
                          value={draftPity}
                          onChange={(e) => setDraftPity(Number(e.target.value))}
                          className="w-full accent-sky-400"
                        />
                      </label>
                    </div>
                  </div>

                  {/* 8 Packs Cost & Boost Editor */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-white">8 Booster Packs Pricing &amp; Boost</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {BOOSTER_PACKS.map((pack) => {
                        const ov = packDrafts[pack.id] ??
                          packOverrides[pack.id] ?? {
                            packId: pack.id,
                            costOverride: pack.cost,
                            dropRateBoost: 0,
                            disabled: false,
                          };
                        const hasSaved = Boolean(packOverrides[pack.id]);
                        return (
                          <div
                            key={pack.id}
                            className="rounded-xl bg-[#0C111B] border border-white/10 p-3 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-white truncate">{pack.name}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPackDrafts((p) => ({
                                    ...p,
                                    [pack.id]: { ...ov, disabled: !ov.disabled },
                                  }))
                                }
                                className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                                  ov.disabled
                                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                                    : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                                }`}
                              >
                                {ov.disabled ? 'DISABLED' : 'ENABLED'}
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <label className="space-y-1">
                                <span className="text-[10px] text-slate-400">Gold Cost</span>
                                <input
                                  type="number"
                                  min={10}
                                  max={5000}
                                  value={ov.costOverride}
                                  onChange={(e) =>
                                    setPackDrafts((p) => ({
                                      ...p,
                                      [pack.id]: {
                                        ...ov,
                                        costOverride: Number(e.target.value) || pack.cost,
                                      },
                                    }))
                                  }
                                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#151D2E] border border-white/15 tabular-nums text-white"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-[10px] text-slate-400">Extra Chase %</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={Math.round(ov.dropRateBoost * 100)}
                                  onChange={(e) =>
                                    setPackDrafts((p) => ({
                                      ...p,
                                      [pack.id]: {
                                        ...ov,
                                        dropRateBoost: Math.max(
                                          0,
                                          Math.min(1, (Number(e.target.value) || 0) / 100)
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#151D2E] border border-white/15 tabular-nums text-white"
                                />
                              </label>
                            </div>

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSavePackOverride(pack.id)}
                                className="flex-1 min-h-[34px] rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 cursor-pointer"
                              >
                                Save
                              </button>
                              {hasSaved && (
                                <button
                                  type="button"
                                  onClick={() => void handleResetPackOverride(pack.id)}
                                  aria-label={`Reset ${pack.name}`}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-[#1B2538] text-slate-300 hover:text-white inline-flex items-center cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Card Balance Editor */}
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">
                        Live Card Balance &amp; Ban List ({Object.keys(cardOverrides).length} tuned)
                      </h3>
                      <div className="relative sm:w-72">
                        <Search
                          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={cardSearch}
                          onChange={(e) => setCardSearch(e.target.value)}
                          placeholder={`Search ${CARD_CATALOG.length} cards...`}
                          className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#0C111B] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {matchingCards.map((card) => {
                        const baseStats = getEffectiveCardStats(card, 1);
                        const ov = cardDrafts[card.id] ??
                          cardOverrides[card.id] ?? {
                            cardId: card.id,
                            hpOverride: baseStats.hp,
                            atkOverride: baseStats.atk,
                            disabled: false,
                          };
                        const hasSaved = Boolean(cardOverrides[card.id]);
                        return (
                          <div
                            key={card.id}
                            className="rounded-xl bg-[#0C111B] border border-white/10 p-3 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{card.name}</p>
                                <p className="text-[10px] text-slate-400">
                                  {card.element} · {card.rarity}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setCardDrafts((p) => ({
                                    ...p,
                                    [card.id]: { ...ov, disabled: !ov.disabled },
                                  }))
                                }
                                className={`px-2 py-1 rounded text-[10px] font-bold shrink-0 cursor-pointer ${
                                  ov.disabled
                                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                                    : 'bg-[#172133] text-slate-300 border border-white/10'
                                }`}
                              >
                                {ov.disabled ? 'BANNED' : 'ACTIVE'}
                              </button>
                            </div>

                            {card.kind === 'Creature' && (
                              <div className="grid grid-cols-2 gap-2">
                                <label className="space-y-0.5">
                                  <span className="text-[10px] text-slate-400">Lv.1 HP</span>
                                  <input
                                    type="number"
                                    min={10}
                                    max={9999}
                                    value={ov.hpOverride}
                                    onChange={(e) =>
                                      setCardDrafts((p) => ({
                                        ...p,
                                        [card.id]: {
                                          ...ov,
                                          hpOverride: Number(e.target.value) || baseStats.hp,
                                        },
                                      }))
                                    }
                                    className="w-full min-h-[34px] px-2 rounded-lg bg-[#151D2E] border border-white/15 tabular-nums text-white"
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="text-[10px] text-slate-400">Lv.1 ATK</span>
                                  <input
                                    type="number"
                                    min={5}
                                    max={9999}
                                    value={ov.atkOverride}
                                    onChange={(e) =>
                                      setCardDrafts((p) => ({
                                        ...p,
                                        [card.id]: {
                                          ...ov,
                                          atkOverride: Number(e.target.value) || baseStats.atk,
                                        },
                                      }))
                                    }
                                    className="w-full min-h-[34px] px-2 rounded-lg bg-[#151D2E] border border-white/15 tabular-nums text-white"
                                  />
                                </label>
                              </div>
                            )}

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSaveCardOverride(card.id)}
                                className="flex-1 min-h-[32px] rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 cursor-pointer"
                              >
                                Save
                              </button>
                              {hasSaved && (
                                <button
                                  type="button"
                                  onClick={() => void handleResetCardOverride(card.id)}
                                  aria-label={`Reset ${card.name}`}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1B2538] text-slate-300 hover:text-white inline-flex items-center cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* === TAB 4: GRANTS & AUDIT LOG === */}
              {activeTab === 'grants' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 space-y-4">
                    <form
                      onSubmit={handleSendGrant}
                      className="rounded-xl bg-[#0C111B] border border-amber-400/30 p-4 space-y-3"
                    >
                      <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-400" aria-hidden="true" />
                        <span>Grant Gold &amp; Crown Shards</span>
                      </h3>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-300">
                            Recipient
                          </span>
                          <button
                            type="button"
                            onClick={() => setGrantTarget('ALL')}
                            className="min-h-[26px] px-2.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                          >
                            Everyone (ALL)
                          </button>
                        </div>
                        <input
                          type="text"
                          required
                          value={grantTarget}
                          onChange={(e) => setGrantTarget(e.target.value)}
                          placeholder="Player UID (CF-XXXXXX), Discord ID, Name, or ALL..."
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#151D2E] border border-white/15 tabular-nums text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                        {onlinePlayers.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {onlinePlayers.slice(0, 8).map((op) => {
                              const targetVal = op.playerUid || op.discordUserId || op.name;
                              const label = op.playerUid
                                ? `${op.name} · ${op.playerUid}`
                                : op.discordUserId
                                  ? `${op.name} (${op.discordUserId.slice(-4)})`
                                  : op.name;
                              return (
                                <button
                                  key={`${op.playerUid || op.name}-${op.discordUserId || 'web'}`}
                                  type="button"
                                  onClick={() => setGrantTarget(targetVal)}
                                  className="min-h-[26px] px-2 rounded-lg bg-[#1A2438] border border-white/10 text-[10px] tabular-nums text-emerald-300 hover:border-emerald-400/50 cursor-pointer"
                                  title={`Tap to gift ${targetVal}`}
                                >
                                  ● {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1 text-xs">
                          <span className="text-amber-300 font-semibold inline-flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                            Gold
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={50000}
                            value={grantGold}
                            onChange={(e) => setGrantGold(e.target.value)}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-white/15 tabular-nums text-white"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                            <Gem className="w-3.5 h-3.5" aria-hidden="true" />
                            Shards
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={50000}
                            value={grantShards}
                            onChange={(e) => setGrantShards(e.target.value)}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-white/15 tabular-nums text-white"
                          />
                        </label>
                      </div>

                      {/* Admin-Only Special Token Grant */}
                      <label className="block space-y-1 text-xs pt-1">
                        <span className="text-fuchsia-300 font-semibold inline-flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-fuchsia-400" aria-hidden="true" />
                          Special Tokens (Admin Only · Opens Special Pack)
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={grantSpecialTokens}
                          onChange={(e) => setGrantSpecialTokens(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-fuchsia-400/35 tabular-nums text-white"
                        />
                        <p className="text-[10px] text-slate-400">
                          Only admins can grant Special Tokens (0–50). Each token opens 1 Special Pack containing 1 Special Card.
                        </p>
                      </label>

                      {/* Premium Profile Membership Unlock + Quick Pack 1/2/3 Presets */}
                      <div className="rounded-xl bg-[#151D2E] border border-amber-400/35 p-3 space-y-2.5">
                        <label className="flex items-center justify-between gap-2 cursor-pointer">
                          <span className="text-xs font-bold text-amber-200 inline-flex items-center gap-1.5">
                            <Crown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                            <span>Unlock Premium Profile &amp; Pets</span>
                          </span>
                          <input
                            type="checkbox"
                            checked={grantPremium}
                            onChange={(e) => setGrantPremium(e.target.checked)}
                            className="w-4 h-4 accent-amber-400 cursor-pointer"
                          />
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setGrantPremium(true);
                              setGrantSpecialTokens('0');
                              setGrantGold('0');
                              setGrantShards('0');
                              setGrantNote('Pack 1 · Starlight Companion (Profile + Astral Kitsune)');
                            }}
                            className="min-h-[28px] px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 cursor-pointer"
                          >
                            Pack 1 (₹29)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setGrantPremium(true);
                              setGrantSpecialTokens('5');
                              setGrantGold('0');
                              setGrantShards('0');
                              setGrantNote('Pack 2 · Royal Token Pack (Profile + Pet + 5 Tokens)');
                            }}
                            className="min-h-[28px] px-2.5 rounded-lg bg-fuchsia-500/15 border border-fuchsia-400/40 text-[10px] font-bold text-fuchsia-200 hover:bg-fuchsia-400 hover:text-slate-950 cursor-pointer"
                          >
                            Pack 2 (₹69 · +5T)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setGrantPremium(true);
                              setGrantSpecialTokens('5');
                              setGrantGold('0');
                              setGrantShards('0');
                              setGrantNote('Pack 3 · Crownfall Legend Pack (Profile + Pet + 5T)');
                            }}
                            className="min-h-[28px] px-2.5 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-[10px] font-bold text-indigo-200 hover:bg-indigo-400 hover:text-slate-950 cursor-pointer"
                          >
                            Pack 3 (₹149 · +5T)
                          </button>
                        </div>
                      </div>

                      {/* Optional Card Gift Picker */}
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-300">
                            Gift Card (Optional)
                          </span>
                          {grantCardId && CARD_BY_ID[grantCardId] && (
                            <button
                              type="button"
                              onClick={() => {
                                setGrantCardId('');
                                setGrantCardQty('1');
                              }}
                              className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                            >
                              Clear Card
                            </button>
                          )}
                        </div>

                        {grantCardId && CARD_BY_ID[grantCardId] ? (
                          <div className="rounded-xl bg-[#151D2E] border border-amber-400/40 px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">
                                {CARD_BY_ID[grantCardId].name}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {CARD_BY_ID[grantCardId].element} ·{' '}
                                {CARD_BY_ID[grantCardId].rarity}
                              </p>
                            </div>
                            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 shrink-0">
                              <span>Qty</span>
                              <input
                                type="number"
                                min={1}
                                max={10}
                                value={grantCardQty}
                                onChange={(e) => setGrantCardQty(e.target.value)}
                                className="w-14 min-h-[32px] px-2 rounded-lg bg-[#0C111B] border border-white/15 tabular-nums text-xs text-white text-center"
                              />
                            </label>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="relative">
                              <Search
                                className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                aria-hidden="true"
                              />
                              <input
                                type="text"
                                value={grantCardSearch}
                                onChange={(e) => setGrantCardSearch(e.target.value)}
                                placeholder="Search card name, element, or rarity..."
                                className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                              />
                            </div>
                            <div className="max-h-[140px] overflow-y-auto space-y-1 pr-0.5">
                              {grantCardMatches.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => {
                                    setGrantCardId(c.id);
                                    setGrantCardSearch('');
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#151D2E] hover:bg-[#1E2A42] border border-white/10 text-left flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                                >
                                  <span className="font-semibold text-white truncate">
                                    {c.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    {c.element} · {c.rarity}
                                  </span>
                                </button>
                              ))}
                              {grantCardMatches.length === 0 && (
                                <p className="text-[11px] text-slate-500 py-1.5 px-1">
                                  No cards match &ldquo;{grantCardSearch}&rdquo;.
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <input
                        type="text"
                        value={grantNote}
                        onChange={(e) => setGrantNote(e.target.value)}
                        placeholder="Gift note shown in player Mailbox..."
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500"
                      />

                      <button
                        type="submit"
                        disabled={grantSending}
                        className="min-h-[44px] w-full rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {grantSending ? 'Sending Gift...' : 'Send to Player Mailbox'}
                      </button>
                      {!isCloudAdminVerified && (
                        <p className="text-[10px] text-amber-200/80">
                          Sending in Live Server mode (online players receive immediately). Link Cloud Admin Google account to also save gifts in Firestore for offline players.
                        </p>
                      )}
                    </form>

                    {/* Passcode Management Card */}
                    <div className="rounded-xl bg-[#0C111B] border border-white/10 p-4 space-y-2.5">
                      <h4 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        <span>Moderator Passcode</span>
                      </h4>
                      {hasEnvPasscode ? (
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Locked to your host&apos;s <code className="text-sky-300">ADMIN_PASSCODE</code> environment variable. Change it inside Render / AI Studio settings to rotate it permanently.
                        </p>
                      ) : (
                        <form onSubmit={handleChangePasscode} className="space-y-2">
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            Sets a temporary passcode until the server restarts. For a permanent password, add{' '}
                            <code className="text-sky-300">ADMIN_PASSCODE</code> in Render Environment Variables.
                          </p>
                          <div className="relative">
                            <input
                              type={showNewPasscode ? 'text' : 'password'}
                              minLength={6}
                              required
                              value={newPasscode}
                              onChange={(e) => setNewPasscode(e.target.value)}
                              placeholder="New passcode (min 6 chars)..."
                              className="w-full min-h-[38px] pl-3 pr-10 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPasscode((v) => !v)}
                              aria-label={showNewPasscode ? 'Hide new passcode' : 'Show new passcode'}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[30px] min-w-[30px] rounded-lg text-slate-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
                            >
                              {showNewPasscode ? (
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          <button
                            type="submit"
                            disabled={passcodeSaving}
                            className="min-h-[36px] w-full rounded-xl bg-[#1B263B] border border-white/15 text-xs font-semibold text-white hover:bg-[#24324D] disabled:opacity-50 cursor-pointer"
                          >
                            {passcodeSaving ? 'Updating...' : 'Save Temporary Session Passcode'}
                          </button>
                        </form>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-300">
                        Active Rewards ({grantsList.length})
                      </h4>
                      {grantsList.length === 0 ? (
                        <p className="text-xs text-slate-500">No active gifts sent yet.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                          {grantsList.slice(0, 20).map((g) => {
                            const giftedCard = g.cardId ? CARD_BY_ID[g.cardId] : undefined;
                            return (
                              <div
                                key={g.grantId}
                                className="rounded-xl bg-[#0C111B] border border-white/10 px-3 py-2 text-xs flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-white truncate">{g.targetName}</p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    {g.note || 'Moderator Gift'}
                                    {giftedCard
                                      ? ` · ${g.cardQty || 1}× ${giftedCard.name}`
                                      : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="tabular-nums text-amber-300 font-bold">
                                    {[
                                      g.grantPremium ? 'PREMIUM' : '',
                                      g.gold > 0 ? `+${g.gold}G` : '',
                                      g.shards > 0 ? `+${g.shards}S` : '',
                                      (g.specialTokens ?? 0) > 0 ? `+${g.specialTokens}T` : '',
                                      giftedCard ? `${g.cardQty || 1}C` : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteGrant(g)}
                                    aria-label={`Delete gift for ${g.targetName}`}
                                    className="min-h-[28px] min-w-[28px] rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500 hover:text-white inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Audit Log & Cloud Moderators */}
                  <div className="lg:col-span-7 space-y-5">
                    {isCloudOwnerVerified && (
                      <div className="rounded-xl bg-[#0C111B] border border-sky-400/30 p-4 space-y-3">
                        <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                          <UserPlus className="w-4 h-4 text-sky-400" aria-hidden="true" />
                          <span>Authorized Cloud Moderators</span>
                        </h3>
                        <form
                          onSubmit={handleAddCloudAdmin}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                        >
                          <input
                            type="text"
                            required
                            value={newAdminUid}
                            onChange={(e) => setNewAdminUid(e.target.value)}
                            placeholder="Google UID (e.g. RDxNOu...)"
                            className="sm:col-span-5 min-h-[38px] px-3 rounded-xl bg-[#151D2E] border border-white/15 tabular-nums text-xs text-white placeholder:text-slate-500"
                          />
                          <input
                            type="email"
                            required
                            value={newAdminEmail}
                            onChange={(e) => setNewAdminEmail(e.target.value)}
                            placeholder="Moderator Gmail..."
                            className="sm:col-span-4 min-h-[38px] px-3 rounded-xl bg-[#151D2E] border border-white/15 text-xs text-white placeholder:text-slate-500"
                          />
                          <button
                            type="submit"
                            className="sm:col-span-3 min-h-[38px] rounded-xl bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400 cursor-pointer"
                          >
                            Add Admin
                          </button>
                        </form>
                        {cloudAdmins.length > 0 && (
                          <div className="space-y-1.5">
                            {cloudAdmins.map((adm) => (
                              <div
                                key={adm.uid}
                                className="flex items-center justify-between gap-2 rounded-lg bg-[#151D2E] px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-white truncate">{adm.email}</p>
                                  <p className="tabular-nums text-[10px] text-slate-400 truncate">
                                    {adm.uid}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveCloudAdmin(adm.uid, adm.email)}
                                  aria-label={`Remove ${adm.email}`}
                                  className="min-h-[32px] min-w-[32px] rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500 hover:text-white inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                        <ScrollText className="w-4 h-4 text-sky-400" aria-hidden="true" />
                        <span>Moderation Audit Log</span>
                      </h3>
                      {isCloudAdminVerified && (
                        <button
                          type="button"
                          onClick={() => void loadCloudLists()}
                          className="min-h-[34px] px-3 rounded-lg bg-[#1A2438] text-xs text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Refresh</span>
                        </button>
                      )}
                    </div>

                    {!isCloudAdminVerified ? (
                      <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-xs text-slate-400">
                        Sign in with an authorized Cloud Admin Google account ({BOOTSTRAP_OWNER_EMAIL}) to view persistent cloud Audit Logs.
                      </div>
                    ) : auditLogs.length === 0 ? (
                      <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-xs text-slate-400">
                        No audit log entries recorded yet.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                        {auditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="rounded-xl bg-[#0C111B] border border-white/10 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-amber-300">{log.action}</span>
                              <span className="tabular-nums text-[10px] text-slate-400">
                                {new Date(log.createdAtMs).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-slate-200">
                              <span className="text-slate-400">Target:</span> {log.target}
                            </p>
                            <p className="text-[11px] text-slate-400 break-words">{log.details}</p>
                            <p className="text-[10px] text-sky-300">By {log.actorEmail}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* === TAB 5: INBOX (BUG REPORTS, PLAYER REPORTS, BAN APPEALS, BUY PREMIUM) === */}
              {activeTab === 'inbox' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                        <Inbox className="w-4 h-4 text-amber-400" aria-hidden="true" />
                        <span>Moderation Inbox ({ticketsList.length})</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Bug Reports, Player Reports, Ban Appeals, and Buy Premium Console requests appear here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadTickets()}
                      className="min-h-[36px] px-3 rounded-xl bg-[#1A2438] text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${ticketsLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Refresh Inbox</span>
                    </button>
                  </div>

                  {/* Category & Status Filters */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'bug_report', label: 'Bug Reports' },
                          { id: 'player_report', label: 'Player Reports' },
                          { id: 'ban_appeal', label: 'Ban Appeals' },
                          { id: 'buy_premium', label: 'Buy Premium' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setTicketCategoryFilter(cat.id)}
                          className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            ticketCategoryFilter === cat.id
                              ? 'bg-amber-400 text-slate-950 border-amber-400'
                              : 'bg-[#0C111B] text-slate-300 border-white/15 hover:border-white/30'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Filter tickets by status"
                      value={ticketStatusFilter}
                      onChange={(e) => setTicketStatusFilter(e.target.value as 'all' | TicketStatus)}
                      className="min-h-[34px] px-3 rounded-lg bg-[#0C111B] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="all">All Statuses</option>
                      <option value="open">Open</option>
                      <option value="in_review">In Review</option>
                      <option value="resolved">Resolved</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </div>

                  {/* Ticket List */}
                  {filteredTickets.length === 0 ? (
                    <div className="rounded-xl bg-[#0C111B] border border-white/10 p-8 text-center text-xs text-slate-400">
                      {ticketsLoading
                        ? 'Loading Moderation Inbox...'
                        : 'No matching reports, appeals, or premium requests yet.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredTickets.map((tkt) => {
                        const catMeta =
                          tkt.category === 'bug_report'
                            ? { label: 'Bug Report', icon: Bug, cls: 'text-sky-300 border-sky-400/40 bg-sky-950/40' }
                            : tkt.category === 'player_report'
                              ? { label: 'Player Report', icon: Flag, cls: 'text-rose-300 border-rose-400/40 bg-rose-950/40' }
                              : tkt.category === 'ban_appeal'
                                ? { label: 'Ban Appeal', icon: Scale, cls: 'text-amber-300 border-amber-400/40 bg-amber-950/40' }
                                : { label: 'Buy Premium Console', icon: Crown, cls: 'text-fuchsia-300 border-fuchsia-400/40 bg-fuchsia-950/40' };
                        const CatIcon = catMeta.icon;
                        const statusCls =
                          tkt.status === 'resolved'
                            ? 'text-emerald-300 border-emerald-400/40 bg-emerald-950/40'
                            : tkt.status === 'in_review'
                              ? 'text-sky-300 border-sky-400/40 bg-sky-950/40'
                              : tkt.status === 'dismissed'
                                ? 'text-slate-400 border-white/15 bg-white/5'
                                : 'text-amber-200 border-amber-400/50 bg-amber-500/15';

                        return (
                          <div
                            key={tkt.ticketId}
                            className="rounded-xl bg-[#0C111B] border border-white/10 p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`text-xs font-semibold inline-flex items-center gap-1.5 ${catMeta.cls.split(' ').filter((c) => c.startsWith('text-')).join(' ') || 'text-slate-200'}`}
                                >
                                  <CatIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                  {catMeta.label}
                                </span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span
                                  className={`text-xs font-semibold capitalize ${statusCls.split(' ').filter((c) => c.startsWith('text-')).join(' ') || 'text-slate-200'}`}
                                >
                                  {tkt.status.replace('_', ' ')}
                                </span>
                                {tkt.subType && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-600">·</span>
                                    <span className="text-xs text-slate-300">
                                      {tkt.subType}
                                    </span>
                                  </>
                                )}
                              </div>
                              <span className="tabular-nums text-[10px] text-slate-400">
                                {new Date(tkt.createdAtMs).toLocaleString()}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <h4 className="text-sm font-bold text-white">{tkt.subject}</h4>
                              <p className="text-xs text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                                {tkt.message}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-2 border-t border-white/10">
                              <span>
                                From: <strong className="text-white">{tkt.senderName}</strong>{' '}
                                <code className="text-amber-300">{tkt.senderUid}</code>
                              </span>
                              {tkt.discordUserId && (
                                <span>
                                  Discord: <code className="text-indigo-300">{tkt.discordUserId}</code>
                                </span>
                              )}
                              {tkt.contact && (
                                <span>
                                  Contact: <strong className="text-sky-300">{tkt.contact}</strong>
                                </span>
                              )}
                              {tkt.targetPlayer && (
                                <span>
                                  Reported: <strong className="text-rose-300">{tkt.targetPlayer}</strong>
                                </span>
                              )}
                              <span className="tabular-nums text-[10px] text-slate-500">
                                {tkt.ticketId}
                              </span>
                            </div>

                            {/* Moderator Note & Actions */}
                            <div className="flex flex-col sm:flex-row gap-2 pt-1">
                              <input
                                type="text"
                                maxLength={240}
                                value={ticketNoteDrafts[tkt.ticketId] ?? tkt.adminNote ?? ''}
                                onChange={(e) =>
                                  setTicketNoteDrafts((prev) => ({
                                    ...prev,
                                    [tkt.ticketId]: e.target.value,
                                  }))
                                }
                                placeholder="Optional internal moderator note..."
                                className="flex-1 min-h-[34px] px-3 rounded-lg bg-[#151D2E] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                              />

                              <div className="flex flex-wrap items-center gap-1.5">
                                {tkt.category === 'player_report' && tkt.targetPlayer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBanTarget(tkt.targetPlayer || '');
                                      setActiveTab('rooms');
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-500/20 border border-rose-400/35 text-[11px] font-semibold text-rose-200 hover:bg-rose-500 hover:text-white cursor-pointer"
                                  >
                                    Review in Bans
                                  </button>
                                )}
                                {tkt.category === 'buy_premium' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const sub = (tkt.subType || tkt.subject || '').toLowerCase();
                                      const isPack2Or3 =
                                        sub.includes('royal') ||
                                        sub.includes('legend') ||
                                        sub.includes('69') ||
                                        sub.includes('149');
                                      setGrantTarget(tkt.senderUid || tkt.senderName);
                                      setGrantPremium(true);
                                      setGrantSpecialTokens(isPack2Or3 ? '5' : '0');
                                      setGrantGold('0');
                                      setGrantShards('0');
                                      setGrantNote(
                                        tkt.subType
                                          ? `Premium Activated · ${tkt.subType}`
                                          : 'Premium Profile Activated'
                                      );
                                      setActiveTab('grants');
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 text-[11px] font-semibold text-fuchsia-200 hover:bg-fuchsia-400 hover:text-slate-950 cursor-pointer"
                                  >
                                    Grant Pack
                                  </button>
                                )}
                                {tkt.category === 'ban_appeal' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBanTarget(tkt.senderUid || tkt.senderName);
                                      setActiveTab('rooms');
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-amber-500/20 border border-amber-400/35 text-[11px] font-semibold text-amber-200 hover:bg-amber-400 hover:text-slate-950 cursor-pointer"
                                  >
                                    Manage Ban
                                  </button>
                                )}
                                {tkt.status !== 'in_review' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateTicketStatus(tkt, 'in_review')}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-sky-500/20 border border-sky-400/35 text-[11px] font-semibold text-sky-200 hover:bg-sky-500 hover:text-slate-950 cursor-pointer"
                                  >
                                    In Review
                                  </button>
                                )}
                                {tkt.status !== 'resolved' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateTicketStatus(tkt, 'resolved')}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500 hover:text-slate-950 cursor-pointer"
                                  >
                                    Resolve
                                  </button>
                                )}
                                {tkt.status !== 'dismissed' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateTicketStatus(tkt, 'dismissed')}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-white/10 border border-white/15 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                                  >
                                    Dismiss
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTicket(tkt)}
                                  aria-label={`Delete ticket ${tkt.ticketId}`}
                                  className="min-h-[34px] min-w-[34px] rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500 hover:text-white inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* === TAB 6: GUILDS APPROVALS & DIRECTORY === */}
              {activeTab === 'guilds' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                        <Shield className="w-4 h-4 text-amber-400" aria-hidden="true" />
                        <span>Guild Charters &amp; Registry</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Approve or reject member Guild creation requests, inspect Treasury vaults, and monitor active 24h Wars.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadAdminGuilds()}
                      className="min-h-[36px] px-3 rounded-xl bg-[#1A2438] text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${guildsLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Refresh Guilds</span>
                    </button>
                  </div>

                  {/* Pending Guild Creation Applications */}
                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-amber-300">
                      Pending Creation Applications ({pendingGuildAppsCount})
                    </h4>

                    {guildApps.filter((a) => a.status === 'pending').length === 0 ? (
                      <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-xs text-slate-400">
                        No pending Guild creation applications right now.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {guildApps
                          .filter((a) => a.status === 'pending')
                          .map((appItem) => (
                            <div
                              key={appItem.applicationId}
                              className="rounded-xl bg-[#0C111B] border border-amber-400/35 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <GuildCrest crestId={appItem.crestId} size="sm" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-white truncate">
                                      <span className="tabular-nums text-amber-300 mr-1.5">
                                        [{appItem.guildTag}]
                                      </span>
                                      {appItem.guildName}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                      {GUILD_CREST_BY_ID[appItem.crestId]?.label ?? appItem.crestId} ·{' '}
                                      {appItem.joinPolicy === 'open' ? 'Open Join' : 'Request Only'}
                                    </p>
                                  </div>
                                </div>

                                <span className="tabular-nums text-[10px] text-slate-400">
                                  {new Date(appItem.createdAtMs).toLocaleString()}
                                </span>
                              </div>

                              <p className="text-xs text-slate-200 bg-[#141C2E] rounded-lg px-3 py-2 border border-white/5">
                                “{appItem.motto}”
                              </p>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                                <span>
                                  Applicant: <strong className="text-white">{appItem.applicantName}</strong>{' '}
                                  <code className="text-amber-300">{appItem.applicantUid}</code>
                                </span>
                                {appItem.discordUserId && (
                                  <span>
                                    Discord: <code className="text-indigo-300">{appItem.discordUserId}</code>
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  maxLength={240}
                                  value={guildNoteDrafts[appItem.applicationId] ?? ''}
                                  onChange={(e) =>
                                    setGuildNoteDrafts((prev) => ({
                                      ...prev,
                                      [appItem.applicationId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional moderator note (shown to applicant)..."
                                  className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#151D2E] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={guildBusyId === appItem.applicationId}
                                    onClick={() => void handleReviewGuildApp(appItem, 'approve')}
                                    className="min-h-[36px] px-3.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                  >
                                    Approve Guild
                                  </button>
                                  <button
                                    type="button"
                                    disabled={guildBusyId === appItem.applicationId}
                                    onClick={() => void handleReviewGuildApp(appItem, 'reject')}
                                    className="min-h-[36px] px-3.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold hover:bg-rose-500 hover:text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Active Guilds Directory */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 space-y-2.5">
                      <h4 className="text-sm font-bold text-white">
                        Active Guilds ({guildsList.length})
                      </h4>
                      {guildsList.length === 0 ? (
                        <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-xs text-slate-400">
                          No Guilds created yet.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {guildsList.map((g) => (
                            <div
                              key={g.guildId}
                              className="rounded-xl bg-[#0C111B] border border-white/10 p-3 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <GuildCrest crestId={g.crestId} size="sm" />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">
                                    <span className="tabular-nums text-amber-300 mr-1.5">[{g.tag}]</span>
                                    {g.name} · Lv.{g.level}
                                  </p>
                                  <p className="text-[11px] text-slate-400 tabular-nums truncate">
                                    Leader: {g.leaderName} · {g.memberCount}/{g.maxMembers} Members · Vault:{' '}
                                    {g.treasuryCoins}G / {g.treasuryShards}S · {g.warsWon}W
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={guildBusyId === g.guildId}
                                onClick={() => void handleDisbandGuild(g)}
                                className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 hover:bg-rose-500 hover:text-white text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                Disband
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-5 space-y-2.5">
                      <h4 className="text-sm font-bold text-white">
                        Recent 24h Guild Wars ({guildWarsList.length})
                      </h4>
                      {guildWarsList.length === 0 ? (
                        <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-xs text-slate-400">
                          No Guild Wars recorded yet.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {guildWarsList.map((w) => (
                            <div
                              key={w.warId}
                              className="rounded-xl bg-[#0C111B] border border-white/10 p-3 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-white truncate flex items-center gap-1.5">
                                  <Swords className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                                  [{w.challenger.guildTag}] vs [{w.opponent.guildTag}]
                                </span>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    w.status === 'active' ? 'text-amber-300' : 'text-emerald-300'
                                  }`}
                                >
                                  {w.status === 'active'
                                    ? formatWarCountdown(w.endsAtMs - Date.now())
                                    : 'Ended'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                Score: {w.challenger.stars}★ ({w.challenger.points} pts) — {w.opponent.stars}★ (
                                {w.opponent.points} pts)
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {guildApps.filter((a) => a.status !== 'pending').length > 0 && (
                        <div className="pt-2 space-y-1.5">
                          <h4 className="text-sm font-bold text-slate-200">
                            Past Decisions
                          </h4>
                          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                            {guildApps
                              .filter((a) => a.status !== 'pending')
                              .slice(0, 12)
                              .map((a) => (
                                <div
                                  key={a.applicationId}
                                  className="rounded-lg bg-[#0C111B] border border-white/10 px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                                >
                                  <span className="text-slate-200 truncate">
                                    [{a.guildTag}] {a.guildName} · {a.applicantName}
                                  </span>
                                  <span
                                    className={`font-semibold capitalize shrink-0 ${
                                      a.status === 'approved' ? 'text-emerald-300' : 'text-rose-300'
                                    }`}
                                  >
                                    {a.status}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* === TAB 7: OFFICIAL DISCORD SERVER === */}
              {activeTab === 'discord' && (
                <DiscordOfficialTab
                  adminToken={adminToken}
                  onStatusNotice={setStatusMsg}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
