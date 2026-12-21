import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Home,
  Swords,
  PackageOpen,
  Layers,
  Award,
  Coins,
  Gem,
  Volume2,
  VolumeX,
  Smartphone,
  Lock,
  Megaphone,
  AlertTriangle,
  ShieldBan,
  Wrench,
  Gift,
  Mail,
  X,
  Crown,
  LifeBuoy,
  User as UserIcon,
  Shield,
} from 'lucide-react';
import {
  ARENA_MASTER_BOT,
  CARD_BY_ID,
  CARD_CATALOG,
  GameCard,
  MAX_CARD_LEVEL,
  isSpecialCardId,
  isEventCardId,
} from './shared/cards';
import {
  BanRecord,
  CardOverride,
  DEFAULT_GAME_CONFIG,
  LiveGameConfig,
  PackOverride,
  PlayerGrantRecord,
  PlayerProfileConfig,
  TicketCategory,
  isBanCurrentlyActive,
} from './shared/moderation';
import {
  GuildClientSnapshot,
  GuildWarBattleType,
  getGuildLevelDef,
} from './shared/guilds';
import {
  DAILY_REWARD_GOLD,
  DAILY_REWARD_SHARDS,
  canClaimDailyReward,
  getLocalDateKey,
  loadPlayerSave,
  savePlayerData,
  PlayerSave,
} from './lib/storage';
import { soundFx } from './lib/audio';
import { initDiscordActivity, DiscordEnvironment } from './lib/discord';
import {
  checkPlayerBanInFirestore,
  checkPlayerGrantsInFirestore,
  subscribeFirebaseAuth,
  subscribePlayerGrants,
  subscribePublicModerationState,
} from './lib/firebase';
import { HomeHub } from './components/HomeHub';
import { BattleArena } from './components/BattleArena';
import { PackOpener } from './components/PackOpener';
import { BinderDeckBuilder } from './components/BinderDeckBuilder';
import { QuestsHub } from './components/QuestsHub';
import { GuildsHub } from './components/GuildsHub';
import { DiscordGuideModal } from './components/DiscordGuideModal';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  TUTORIAL_STEPS,
  TutorialOverlay,
  type GuideStepId,
  type TutorialTab,
} from './components/TutorialOverlay';
import { MailboxModal } from './components/MailboxModal';
import { SupportHubModal } from './components/SupportHubModal';
import { ProfileModal } from './components/ProfileModal';
import { LegalPage } from './components/LegalPage';
import type { LegalDocId } from './shared/legal';
import { ChristmasBackdrop, ChristmasStringLights } from './components/ChristmasDecor';
import {
  CHRISTMAS_EVENT_CARD_ID,
  CHRISTMAS_EVENT_REWARD_GOLD,
  CHRISTMAS_EVENT_REWARD_SHARDS,
  CHRISTMAS_EVENT_REWARD_XP,
  getChristmasWishMail,
  isChristmasEventActive,
  isChristmasEventComplete,
  isChristmasThemeActive,
} from './shared/seasonal';

type AppTab = 'home' | 'battle' | 'packs' | 'binder' | 'quests' | 'guilds';

class ConsoleErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { errorMessage: string | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error.message || 'Unexpected error in Moderation Console.' };
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="fixed bottom-20 right-4 z-50 max-w-sm rounded-2xl bg-rose-950 border border-rose-400/50 p-4 text-xs text-rose-100 shadow-2xl space-y-2">
          <p className="font-bold">Moderation Sync Notice</p>
          <p className="break-words opacity-90">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ errorMessage: null })}
            className="min-h-[34px] px-3 rounded-lg bg-rose-500 text-white font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [save, setSave] = useState<PlayerSave>(() => loadPlayerSave());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [discordEnv, setDiscordEnv] = useState<DiscordEnvironment>({
    inDiscord: false,
    instanceId: null,
    channelId: null,
    discordUserId: null,
  });
  const [guideOpen, setGuideOpen] = useState(false);

  // Live Moderation State
  const [gameConfig, setGameConfig] = useState<LiveGameConfig>(DEFAULT_GAME_CONFIG);
  const [cardOverrides, setCardOverrides] = useState<Record<string, CardOverride>>({});
  const [packOverrides, setPackOverrides] = useState<Record<string, PackOverride>>({});
  const [activeBan, setActiveBan] = useState<BanRecord | null>(null);
  const [dismissedBanner, setDismissedBanner] = useState('');
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportTab, setSupportTab] = useState<TicketCategory>('bug_report');
  const [profileOpen, setProfileOpen] = useState(false);
  const [christmasActive, setChristmasActive] = useState<boolean>(() => isChristmasThemeActive());
  const [christmasEventActive, setChristmasEventActive] = useState<boolean>(() =>
    isChristmasEventActive()
  );

  // Onboarding Playable Guide State
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(
    () => save.hasCompletedWelcome && !save.hasCompletedTutorial
  );
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialReplay, setTutorialReplay] = useState(false);
  const [completedGuideSteps, setCompletedGuideSteps] = useState<GuideStepId[]>([]);
  const guideAdvanceTimerRef = useRef<number | null>(null);

  // Admin Console Auth & Modal (token stored strictly in React state/memory)
  const [adminOpen, setAdminOpen] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminActor, setAdminActor] = useState<string | null>(null);

  // Guild & 24h Guild War Live Snapshot
  const [legalRoute, setLegalRoute] = useState<LegalDocId | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (p === '/privacy' || p === '/privacy-policy') return 'privacy';
    if (p === '/terms' || p === '/terms-of-service') return 'terms';
    return null;
  });
  const [guildSnapshot, setGuildSnapshot] = useState<GuildClientSnapshot>({
    myGuild: null,
    myApplication: null,
    directory: [],
    activeWar: null,
    recentWars: [],
    incomingChallenges: [],
    outgoingChallenge: null,
  });
  const [guildsLoading, setGuildsLoading] = useState(false);

  const globalWsRef = useRef<WebSocket | null>(null);
  const titlePressTimerRef = useRef<number | null>(null);
  const claimedKeysRef = useRef<Set<string>>(new Set(save.claimedGrants));
  const playerIdentityRef = useRef<{
    name: string;
    playerUid: string;
    discordUserId: string | null;
  }>({
    name: save.playerName,
    playerUid: save.playerUid,
    discordUserId: discordEnv.discordUserId,
  });

  const mailboxKeysRef = useRef<Set<string>>(
    new Set(
      save.mailbox.map((m) => (m.createdAtMs ? `${m.grantId}:${m.createdAtMs}` : m.grantId))
    )
  );

  const GRANT_DEDUP_WINDOW_MS = 120_000;
  const GRANT_SIGS_STORAGE_KEY = 'crownfall_recent_grant_sigs_v1';

  const getGrantSignature = (g: PlayerGrantRecord): string => {
    const goldVal = Math.max(0, Math.round(Number(g.gold) || 0));
    const shardsVal = Math.max(0, Math.round(Number(g.shards) || 0));
    const tokensVal = Math.max(0, Math.min(50, Math.round(Number(g.specialTokens) || 0)));
    const premVal = g.grantPremium ? 1 : 0;
    const cardId = g.cardId && CARD_BY_ID[g.cardId] ? g.cardId : '';
    const cardQty = cardId ? Math.max(1, Math.min(10, Math.round(Number(g.cardQty) || 1))) : 0;
    const note = (g.note || '').trim().toLowerCase();
    const kind = g.kind || 'gift';
    return `${g.grantId}|${kind}|${goldVal}|${shardsVal}|${tokensVal}|${premVal}|${cardId}|${cardQty}|${note}`;
  };

  const recentGrantSigsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(GRANT_SIGS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, number>;
      const now = Date.now();
      const map = new Map<string, number>();
      for (const [sig, ts] of Object.entries(parsed)) {
        if (typeof ts === 'number' && Math.abs(now - ts) <= GRANT_DEDUP_WINDOW_MS * 2) {
          map.set(sig, ts);
        }
      }
      recentGrantSigsRef.current = map;
    } catch {
      // Ignore storage errors
    }
  }, []);

  const recordGrantSignature = useCallback((grant: PlayerGrantRecord) => {
    const sig = getGrantSignature(grant);
    const ts =
      typeof grant.createdAtMs === 'number' && grant.createdAtMs > 0
        ? grant.createdAtMs
        : Date.now();
    recentGrantSigsRef.current.set(sig, ts);
    try {
      const now = Date.now();
      const obj: Record<string, number> = {};
      for (const [k, v] of recentGrantSigsRef.current.entries()) {
        if (Math.abs(now - v) <= GRANT_DEDUP_WINDOW_MS * 2) {
          obj[k] = v;
        }
      }
      window.localStorage.setItem(GRANT_SIGS_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    soundFx.enabled = save.soundOn;
    savePlayerData(save);
    for (const k of save.claimedGrants) {
      claimedKeysRef.current.add(k);
    }
    const nextBoxKeys = new Set<string>();
    for (const m of save.mailbox) {
      nextBoxKeys.add(m.createdAtMs ? `${m.grantId}:${m.createdAtMs}` : m.grantId);
    }
    mailboxKeysRef.current = nextBoxKeys;
  }, [save]);

  useEffect(() => {
    playerIdentityRef.current = {
      name: save.playerName,
      playerUid: save.playerUid,
      discordUserId: discordEnv.discordUserId,
    };
  }, [save.playerName, save.playerUid, discordEnv.discordUserId]);

  useEffect(() => {
    initDiscordActivity().then(setDiscordEnv);
  }, []);

  const claimGrantsIfNew = useCallback(
    (grants: PlayerGrantRecord[]) => {
      if (!grants || grants.length === 0) return;

      const freshMail: PlayerGrantRecord[] = [];
      for (const g of grants) {
        if (!g.active) continue;
        const claimKey = g.createdAtMs ? `${g.grantId}:${g.createdAtMs}` : g.grantId;
        if (claimedKeysRef.current.has(claimKey) || mailboxKeysRef.current.has(claimKey)) {
          continue;
        }

        const goldVal = Math.max(0, Math.round(Number(g.gold) || 0));
        const shardsVal = Math.max(0, Math.round(Number(g.shards) || 0));
        const specialTokensVal = Math.max(
          0,
          Math.min(50, Math.round(Number(g.specialTokens) || 0))
        );
        const validCardId = g.cardId && CARD_BY_ID[g.cardId] ? g.cardId : undefined;
        const validCardQty = validCardId
          ? Math.max(1, Math.min(10, Math.round(Number(g.cardQty) || 1)))
          : undefined;
        const hasPremium = Boolean(g.grantPremium);
        const isWish = g.kind === 'wish' && Boolean(g.message && g.message.trim());
        if (
          !isWish &&
          goldVal === 0 &&
          shardsVal === 0 &&
          specialTokensVal === 0 &&
          !hasPremium &&
          !validCardId
        ) {
          continue;
        }

        const normalizedGrant: PlayerGrantRecord = {
          ...g,
          gold: goldVal,
          shards: shardsVal,
          specialTokens: specialTokensVal > 0 ? specialTokensVal : undefined,
          grantPremium: hasPremium || undefined,
          cardId: validCardId,
          cardQty: validCardQty,
          kind: isWish ? 'wish' : g.kind,
        };

        // Deduplicate dual WebSocket + Firestore deliveries that carry the same gift payload
        // within a short window even if their timestamps differ by a few milliseconds.
        const sig = getGrantSignature(normalizedGrant);
        const incomingTs =
          typeof normalizedGrant.createdAtMs === 'number' && normalizedGrant.createdAtMs > 0
            ? normalizedGrant.createdAtMs
            : Date.now();
        const lastSeenTs = recentGrantSigsRef.current.get(sig);
        if (
          typeof lastSeenTs === 'number' &&
          Math.abs(incomingTs - lastSeenTs) <= GRANT_DEDUP_WINDOW_MS
        ) {
          // Mark this secondary timestamp as seen too so future polls stay silent
          claimedKeysRef.current.add(claimKey);
          continue;
        }

        mailboxKeysRef.current.add(claimKey);
        recordGrantSignature(normalizedGrant);
        freshMail.push(normalizedGrant);
      }

      if (freshMail.length === 0) return;

      soundFx.playRareReveal();
      const first = freshMail[0];
      setToastNotice(
        freshMail.length === 1
          ? first.kind === 'wish'
            ? `${first.note || 'Seasonal Wish'} Open your Mailbox to read it.`
            : `New Mail (${first.note || 'Moderator Gift'})! Open your Mailbox to claim.`
          : `${freshMail.length} new messages arrived! Open your Mailbox to check.`
      );
      setSave((prev) => {
        const existingKeys = new Set(
          prev.mailbox.map((m) => (m.createdAtMs ? `${m.grantId}:${m.createdAtMs}` : m.grantId))
        );
        const existingSigs = new Set(prev.mailbox.map((m) => getGrantSignature(m)));
        const uniqueAdd = freshMail.filter((m) => {
          const k = m.createdAtMs ? `${m.grantId}:${m.createdAtMs}` : m.grantId;
          const sig = getGrantSignature(m);
          return !existingKeys.has(k) && !existingSigs.has(sig);
        });
        if (uniqueAdd.length === 0) return prev;
        return {
          ...prev,
          mailbox: [...uniqueAdd, ...prev.mailbox].slice(0, 50),
        };
      });
    },
    [recordGrantSignature]
  );

  const handleClaimMailOne = (grant: PlayerGrantRecord) => {
    const claimKey = grant.createdAtMs ? `${grant.grantId}:${grant.createdAtMs}` : grant.grantId;
    claimedKeysRef.current.add(claimKey);
    recordGrantSignature(grant);
    soundFx.playVictory();
    const card = grant.cardId ? CARD_BY_ID[grant.cardId] : undefined;
    const cardQty = card ? Math.max(1, grant.cardQty || 1) : 0;

    const tokenGain = Math.max(0, Math.round(grant.specialTokens || 0));
    const unlocksPremium = Boolean(grant.grantPremium);

    setSave((prev) => {
      const nextCollection = { ...prev.collection };
      if (card) {
        nextCollection[card.id] = (nextCollection[card.id] ?? 0) + cardQty;
      }
      const nextProfile = unlocksPremium
        ? {
            ...prev.profile,
            bannerId:
              prev.profile.bannerId === 'default' ? ('starlight' as const) : prev.profile.bannerId,
            frameId:
              prev.profile.frameId === 'default' ? ('golden_crown' as const) : prev.profile.frameId,
            petId: prev.profile.petId === 'none' ? ('astral_kitsune' as const) : prev.profile.petId,
          }
        : prev.profile;
      return {
        ...prev,
        gold: prev.gold + Math.max(0, Math.round(grant.gold || 0)),
        shards: prev.shards + Math.max(0, Math.round(grant.shards || 0)),
        specialTokens: prev.specialTokens + tokenGain,
        isPremium: prev.isPremium || unlocksPremium,
        profile: nextProfile,
        collection: nextCollection,
        claimedGrants: [...new Set([...prev.claimedGrants, claimKey])],
        mailbox: prev.mailbox.filter((m) => {
          const mk = m.createdAtMs ? `${m.grantId}:${m.createdAtMs}` : m.grantId;
          return mk !== claimKey;
        }),
      };
    });

    const parts: string[] = [];
    if (unlocksPremium) parts.push('Premium Profile & Astral Kitsune Pet');
    if (grant.gold > 0) parts.push(`+${grant.gold} Gold`);
    if (grant.shards > 0) parts.push(`+${grant.shards} Shards`);
    if (tokenGain > 0)
      parts.push(`+${tokenGain} Special Token${tokenGain === 1 ? '' : 's'}`);
    if (card) parts.push(`+${cardQty}× ${card.name}`);
    if (parts.length > 0) {
      setToastNotice(`Claimed ${parts.join(', ')}!`);
    } else {
      setToastNotice(grant.kind === 'wish' ? 'Merry Christmas from Crownfall!' : 'Mail marked as read.');
    }
  };

  const handleClaimMailAll = () => {
    if (save.mailbox.length === 0) return;
    soundFx.playVictory();
    let totalGold = 0;
    let totalShards = 0;
    let totalTokens = 0;
    let totalCards = 0;
    let unlocksPremium = false;
    const addedKeys: string[] = [];

    for (const grant of save.mailbox) {
      const claimKey = grant.createdAtMs ? `${grant.grantId}:${grant.createdAtMs}` : grant.grantId;
      claimedKeysRef.current.add(claimKey);
      recordGrantSignature(grant);
      addedKeys.push(claimKey);
      totalGold += Math.max(0, Math.round(grant.gold || 0));
      totalShards += Math.max(0, Math.round(grant.shards || 0));
      totalTokens += Math.max(0, Math.round(grant.specialTokens || 0));
      if (grant.grantPremium) unlocksPremium = true;
      if (grant.cardId && CARD_BY_ID[grant.cardId]) {
        totalCards += Math.max(1, grant.cardQty || 1);
      }
    }

    setSave((prev) => {
      const nextCollection = { ...prev.collection };
      for (const grant of prev.mailbox) {
        if (grant.cardId && CARD_BY_ID[grant.cardId]) {
          const qty = Math.max(1, grant.cardQty || 1);
          nextCollection[grant.cardId] = (nextCollection[grant.cardId] ?? 0) + qty;
        }
      }
      const nextProfile = unlocksPremium
        ? {
            ...prev.profile,
            bannerId:
              prev.profile.bannerId === 'default' ? ('starlight' as const) : prev.profile.bannerId,
            frameId:
              prev.profile.frameId === 'default' ? ('golden_crown' as const) : prev.profile.frameId,
            petId: prev.profile.petId === 'none' ? ('astral_kitsune' as const) : prev.profile.petId,
          }
        : prev.profile;
      return {
        ...prev,
        gold: prev.gold + totalGold,
        shards: prev.shards + totalShards,
        specialTokens: prev.specialTokens + totalTokens,
        isPremium: prev.isPremium || unlocksPremium,
        profile: nextProfile,
        collection: nextCollection,
        claimedGrants: [...new Set([...prev.claimedGrants, ...addedKeys])],
        mailbox: [],
      };
    });

    const parts: string[] = [];
    if (unlocksPremium) parts.push('Premium Profile & Pets');
    if (totalGold > 0) parts.push(`+${totalGold} Gold`);
    if (totalShards > 0) parts.push(`+${totalShards} Shards`);
    if (totalTokens > 0)
      parts.push(`+${totalTokens} Special Token${totalTokens === 1 ? '' : 's'}`);
    if (totalCards > 0) parts.push(`+${totalCards} card${totalCards === 1 ? '' : 's'}`);
    if (parts.length > 0) {
      setToastNotice(`Claimed all mail: ${parts.join(', ')}!`);
    } else {
      setToastNotice('All messages marked as read.');
    }
  };

  // Keyboard shortcut Ctrl+Shift+M to open Hidden Admin Console
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setAdminOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Firebase Auth & Firestore Public Moderation Subscriptions
  useEffect(() => {
    const unsubAuth = subscribeFirebaseAuth(setFirebaseUser);
    let unsubPublic: (() => void) | null = null;
    try {
      unsubPublic = subscribePublicModerationState({
        onConfig: setGameConfig,
        onCardOverrides: setCardOverrides,
        onPackOverrides: setPackOverrides,
      });
    } catch {
      // Fallback to server /api/live-state & WebSocket updates
    }
    return () => {
      unsubAuth();
      unsubPublic?.();
    };
  }, []);

  // Check targeted bans & grants in Firestore + Server Live Snapshot
  const checkPlayerModerationStatus = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        name: save.playerName,
        uid: save.playerUid,
        discordId: discordEnv.discordUserId || '',
      });
      const res = await fetch(`/api/live-state?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.gameConfig) setGameConfig(data.gameConfig);
        if (data.cardOverrides) setCardOverrides(data.cardOverrides);
        if (data.packOverrides) setPackOverrides(data.packOverrides);
        if (data.activeBan && isBanCurrentlyActive(data.activeBan)) {
          setActiveBan(data.activeBan);
        }
        if (Array.isArray(data.grants)) {
          claimGrantsIfNew(data.grants);
        }
      }
    } catch {
      // Ignore network hiccup
    }

    try {
      const fsBan = await checkPlayerBanInFirestore(
        save.playerName,
        discordEnv.discordUserId,
        save.playerUid
      );
      setActiveBan(fsBan && isBanCurrentlyActive(fsBan) ? fsBan : null);
      const fsGrants = await checkPlayerGrantsInFirestore(
        save.playerName,
        discordEnv.discordUserId,
        save.playerUid
      );
      claimGrantsIfNew(fsGrants);
    } catch {
      // Firestore check may be skipped if offline
    }
  }, [save.playerName, save.playerUid, discordEnv.discordUserId, claimGrantsIfNew]);

  const applyGuildSnapshot = useCallback((next: GuildClientSnapshot) => {
    setGuildSnapshot(next);
    setSave((prev) => {
      const nextGuildId = next.myGuild?.guildId ?? null;
      const nextAppId = next.myApplication?.applicationId ?? null;
      if (prev.guildId === nextGuildId && prev.guildAppId === nextAppId) return prev;
      return {
        ...prev,
        guildId: nextGuildId,
        guildAppId: nextAppId,
      };
    });
  }, []);

  const fetchGuildSnapshot = useCallback(async () => {
    setGuildsLoading(true);
    try {
      const qs = new URLSearchParams({
        playerUid: save.playerUid,
      });
      const res = await fetch(`/api/guilds/state?${qs.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as GuildClientSnapshot;
      applyGuildSnapshot(data);
    } catch {
      // Ignore transient network hiccup
    } finally {
      setGuildsLoading(false);
    }
  }, [save.playerUid, applyGuildSnapshot]);

  useEffect(() => {
    void checkPlayerModerationStatus();
    void fetchGuildSnapshot();
  }, [checkPlayerModerationStatus, fetchGuildSnapshot]);

  // Refresh Guild state when opening Guilds tab
  useEffect(() => {
    if (activeTab === 'guilds') {
      void fetchGuildSnapshot();
    }
  }, [activeTab, fetchGuildSnapshot]);

  // Instant mail refresh whenever player opens Mailbox
  useEffect(() => {
    if (mailboxOpen) {
      void checkPlayerModerationStatus();
    }
  }, [mailboxOpen, checkPlayerModerationStatus]);

  // Sync seasonal Christmas theme class, Christmas Event window (ends Jan 1, 2027), and Day wish (Dec 25–26)
  useEffect(() => {
    const syncSeasonalState = () => {
      const now = new Date();
      const active = isChristmasThemeActive(now);
      setChristmasActive(active);
      setChristmasEventActive(isChristmasEventActive(now));
      document.documentElement.classList.toggle('theme-christmas', active);
      const wish = getChristmasWishMail(now);
      if (wish) {
        claimGrantsIfNew([wish]);
      }
    };
    syncSeasonalState();
    const timer = window.setInterval(syncSeasonalState, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [claimGrantsIfNew]);

  // Lightweight fallback check if WebSocket is temporarily offline (e.g. Discord Activity hiccup)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (globalWsRef.current?.readyState === WebSocket.OPEN) return;
      void checkPlayerModerationStatus();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [checkPlayerModerationStatus]);

  // Real-time Firestore grant listener for instant delivery even if WS blips
  useEffect(() => {
    return subscribePlayerGrants(
      save.playerName,
      discordEnv.discordUserId,
      save.playerUid,
      (grant) => {
        claimGrantsIfNew([grant]);
      }
    );
  }, [save.playerName, save.playerUid, discordEnv.discordUserId, claimGrantsIfNew]);

  // Global WebSocket Listener with Auto-Reconnect for Real-Time Broadcasts, Kicks, Bans, Grants
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      globalWsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        const id = playerIdentityRef.current;
        ws.send(
          JSON.stringify({
            type: 'session:identify',
            payload: {
              name: id.name,
              playerUid: id.playerUid,
              discordUserId: id.discordUserId,
            },
          })
        );
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'session:init' || msg.type === 'admin:live_update') {
            if (msg.payload?.gameConfig) setGameConfig(msg.payload.gameConfig);
            if (msg.payload?.cardOverrides) setCardOverrides(msg.payload.cardOverrides);
            if (msg.payload?.packOverrides) setPackOverrides(msg.payload.packOverrides);
          } else if (msg.type === 'admin:ban') {
            if (msg.payload && isBanCurrentlyActive(msg.payload)) {
              setActiveBan(msg.payload as BanRecord);
            }
          } else if (msg.type === 'admin:kicked') {
            setToastNotice(msg.payload?.reason || 'Removed from live match by Moderator.');
          } else if (msg.type === 'admin:grant' && msg.payload) {
            claimGrantsIfNew([msg.payload as PlayerGrantRecord]);
          } else if (msg.type === 'guild:sync') {
            const targetUid =
              typeof msg.payload?.targetPlayerUid === 'string'
                ? msg.payload.targetPlayerUid.trim().toUpperCase()
                : '';
            const notice = typeof msg.payload?.notice === 'string' ? msg.payload.notice : '';
            if (
              notice &&
              (!targetUid || targetUid === playerIdentityRef.current.playerUid.toUpperCase())
            ) {
              setToastNotice(notice);
            }
            void fetchGuildSnapshot();
          }
        } catch {
          // Ignore malformed packets
        }
      };

      ws.onclose = () => {
        if (globalWsRef.current === ws) globalWsRef.current = null;
        if (disposed) return;
        const delay = Math.min(15000, 1000 * Math.pow(2, attempt));
        attempt = Math.min(attempt + 1, 5);
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!globalWsRef.current || globalWsRef.current.readyState === WebSocket.CLOSED) {
          if (reconnectTimer) window.clearTimeout(reconnectTimer);
          attempt = 0;
          connect();
        }
        void checkPlayerModerationStatus();
        void fetchGuildSnapshot();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      globalWsRef.current?.close();
      globalWsRef.current = null;
    };
  }, [claimGrantsIfNew, checkPlayerModerationStatus, fetchGuildSnapshot]);

  // Re-identify when player renames or Discord ID loads
  useEffect(() => {
    const ws = globalWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'session:identify',
          payload: {
            name: save.playerName,
            playerUid: save.playerUid,
            discordUserId: discordEnv.discordUserId,
          },
        })
      );
    }
  }, [save.playerName, save.playerUid, discordEnv.discordUserId]);

  const handlePackOpened = (
    cards: GameCard[],
    cost: number,
    bonusShards: number,
    pulledChase: boolean
  ) => {
    const eventLive = isChristmasEventActive(new Date());
    setSave((prev) => {
      const nextCollection = { ...prev.collection };
      for (const c of cards) {
        nextCollection[c.id] = (nextCollection[c.id] ?? 0) + 1;
      }
      const nextEvent =
        eventLive && !prev.christmasEvent.claimed
          ? {
              ...prev.christmasEvent,
              packsOpened: prev.christmasEvent.packsOpened + 1,
            }
          : prev.christmasEvent;
      return {
        ...prev,
        gold: Math.max(0, prev.gold - cost),
        shards: prev.shards + bonusShards,
        xp: prev.xp + 20,
        pityCounter: pulledChase ? 0 : prev.pityCounter + 1,
        packsOpened: prev.packsOpened + 1,
        collection: nextCollection,
        christmasEvent: nextEvent,
      };
    });
    markGuideStepDone('open_pack');
  };

  const handleSpecialPackOpened = (card: GameCard, tokenCost: number, bonusShards: number) => {
    const eventLive = isChristmasEventActive(new Date());
    setSave((prev) => {
      if (prev.specialTokens < tokenCost) return prev;
      const nextEvent =
        eventLive && !prev.christmasEvent.claimed
          ? {
              ...prev.christmasEvent,
              packsOpened: prev.christmasEvent.packsOpened + 1,
            }
          : prev.christmasEvent;
      return {
        ...prev,
        specialTokens: prev.specialTokens - tokenCost,
        shards: prev.shards + bonusShards,
        xp: prev.xp + 30,
        packsOpened: prev.packsOpened + 1,
        collection: {
          ...prev.collection,
          [card.id]: (prev.collection[card.id] ?? 0) + 1,
        },
        christmasEvent: nextEvent,
      };
    });
    markGuideStepDone('open_pack');
  };

  const handleMatchFinished = (
    won: boolean,
    rewardGold: number,
    challengerId?: string,
    battleType: GuildWarBattleType = 'pvp'
  ) => {
    const eventLive = isChristmasEventActive(new Date());
    const isArenaMaster = challengerId === ARENA_MASTER_BOT.id;
    const myGuild = guildSnapshot.myGuild;
    const guildWinBonus = won && myGuild ? getGuildLevelDef(myGuild.level).bonusWinGold : 0;

    markGuideStepDone('play_clash');
    setSave((prev) => ({
      ...prev,
      gold: prev.gold + rewardGold + guildWinBonus,
      xp: prev.xp + (won ? 60 : 25),
      wins: prev.wins + (won ? 1 : 0),
      losses: prev.losses + (won ? 0 : 1),
      defeatedBosses:
        won && challengerId && !isArenaMaster && !prev.defeatedBosses.includes(challengerId)
          ? [...prev.defeatedBosses, challengerId]
          : prev.defeatedBosses,
      arenaMasterWins:
        won && isArenaMaster ? prev.arenaMasterWins + 1 : prev.arenaMasterWins,
      christmasEvent:
        won && eventLive && !prev.christmasEvent.claimed
          ? {
              ...prev.christmasEvent,
              wins: prev.christmasEvent.wins + 1,
            }
          : prev.christmasEvent,
    }));

    if (won && myGuild && guildSnapshot.activeWar?.status === 'active') {
      const matchKey = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      void fetch('/api/guilds/wars/record-win', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerUid: save.playerUid,
          playerName: save.playerName,
          battleType,
          matchKey,
          deck: save.decks[save.activeDeckIdx],
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.snapshot) {
            applyGuildSnapshot(data.snapshot as GuildClientSnapshot);
          }
          if (data?.error) {
            setToastNotice(data.error);
          } else if (data?.scored) {
            setToastNotice(
              `War Victory for [${myGuild.tag}]! +${data.starsAdded}★ / +${data.pointsAdded} War Pts${
                guildWinBonus > 0 ? ` (+${guildWinBonus} Guild Bonus Coins)` : ''
              }`
            );
          } else if (guildWinBonus > 0) {
            setToastNotice(`[${myGuild.tag}] Lv.${myGuild.level} Guild Perk: +${guildWinBonus} Bonus Coins!`);
          }
        })
        .catch(() => {});
    } else if (won && guildWinBonus > 0 && myGuild) {
      setToastNotice(`[${myGuild.tag}] Lv.${myGuild.level} Guild Perk: +${guildWinBonus} Bonus Coins!`);
    }
  };

  const handleSpendGuildCurrencies = (coins: number, shards: number) => {
    const c = Math.max(0, Math.floor(coins));
    const s = Math.max(0, Math.floor(shards));
    if (c === 0 && s === 0) return;
    setSave((prev) => ({
      ...prev,
      gold: Math.max(0, prev.gold - c),
      shards: Math.max(0, prev.shards - s),
    }));
  };

  const handleReceiveWarReward = (warId: string, coins: number, shards: number) => {
    const c = Math.max(0, Math.floor(coins));
    const s = Math.max(0, Math.floor(shards));
    setSave((prev) => {
      if (prev.claimedWarIds.includes(warId)) return prev;
      return {
        ...prev,
        gold: prev.gold + c,
        shards: prev.shards + s,
        claimedWarIds: [...prev.claimedWarIds, warId],
      };
    });
    setToastNotice(`Claimed Guild War Reward: +${c} Coins & +${s} Shards!`);
  };

  const handleClaimBonusGold = () => {
    soundFx.playEnergyAttach();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold + 100,
    }));
  };

  const handleClaimDailyReward = () => {
    const todayKey = getLocalDateKey();
    if (!canClaimDailyReward(save.lastDailyRewardDate)) return;
    soundFx.playVictory();
    setSave((prev) => {
      if (prev.lastDailyRewardDate === todayKey) return prev;
      return {
        ...prev,
        gold: prev.gold + DAILY_REWARD_GOLD,
        shards: prev.shards + DAILY_REWARD_SHARDS,
        lastDailyRewardDate: todayKey,
      };
    });
  };

  const handleSpendGold = (amount: number): boolean => {
    const clean = Math.max(0, Math.floor(amount));
    if (clean <= 0 || save.gold < clean) return false;
    setSave((prev) => {
      if (prev.gold < clean) return prev;
      return { ...prev, gold: prev.gold - clean };
    });
    return true;
  };

  const handleChangeDeck = (nextDeck: string[]) => {
    setSave((prev) => {
      const updatedDecks: [string[], string[]] = [
        prev.activeDeckIdx === 0 ? nextDeck : prev.decks[0],
        prev.activeDeckIdx === 1 ? nextDeck : prev.decks[1],
      ];
      return {
        ...prev,
        decks: updatedDecks,
      };
    });
    markGuideStepDone('visit_binder');
  };

  const handleSelectDeckSlot = (idx: 0 | 1) => {
    setSave((prev) => ({
      ...prev,
      activeDeckIdx: idx,
    }));
  };

  const handleCraftCard = (cardId: string, cost: number) => {
    if (isSpecialCardId(cardId) || isEventCardId(cardId)) return;
    setSave((prev) => {
      if (prev.shards < cost) return prev;
      return {
        ...prev,
        shards: prev.shards - cost,
        collection: {
          ...prev.collection,
          [cardId]: (prev.collection[cardId] ?? 0) + 1,
        },
      };
    });
    markGuideStepDone('visit_binder');
  };

  const handleSalvageExtras = (cardId: string, shardsGained: number) => {
    setSave((prev) => {
      const current = prev.collection[cardId] ?? 0;
      if (current <= 2) return prev;
      return {
        ...prev,
        shards: prev.shards + shardsGained,
        collection: {
          ...prev.collection,
          [cardId]: current - 1,
        },
      };
    });
  };

  const handleUpgradeCard = (cardId: string, goldCost: number, shardCost: number) => {
    setSave((prev) => {
      const owned = prev.collection[cardId] ?? 0;
      const curLv = prev.cardLevels[cardId] ?? 1;
      if (owned <= 0 || curLv >= MAX_CARD_LEVEL) return prev;
      if (prev.gold < goldCost || prev.shards < shardCost) return prev;
      return {
        ...prev,
        gold: prev.gold - goldCost,
        shards: prev.shards - shardCost,
        xp: prev.xp + 25,
        cardLevels: {
          ...prev.cardLevels,
          [cardId]: curLv + 1,
        },
      };
    });
    markGuideStepDone('visit_binder');
  };

  const handleClaimQuest = (questId: string, gold: number, shards: number) => {
    setSave((prev) => {
      if (prev.claimedQuests.includes(questId)) return prev;
      return {
        ...prev,
        gold: prev.gold + gold,
        shards: prev.shards + shards,
        xp: prev.xp + 50,
        claimedQuests: [...prev.claimedQuests, questId],
      };
    });
  };

  const handleClaimChristmasEvent = () => {
    if (!isChristmasEventActive(new Date())) {
      setChristmasEventActive(false);
      setToastNotice('The Christmas Gift Event has ended.');
      return;
    }
    if (save.christmasEvent.claimed || !isChristmasEventComplete(save.christmasEvent)) return;
    setSave((prev) => {
      if (prev.christmasEvent.claimed || !isChristmasEventComplete(prev.christmasEvent)) {
        return prev;
      }
      return {
        ...prev,
        gold: prev.gold + CHRISTMAS_EVENT_REWARD_GOLD,
        shards: prev.shards + CHRISTMAS_EVENT_REWARD_SHARDS,
        xp: prev.xp + CHRISTMAS_EVENT_REWARD_XP,
        collection: {
          ...prev.collection,
          [CHRISTMAS_EVENT_CARD_ID]: (prev.collection[CHRISTMAS_EVENT_CARD_ID] ?? 0) + 1,
        },
        christmasEvent: {
          ...prev.christmasEvent,
          claimed: true,
        },
      };
    });
    setToastNotice(
      `Merry Christmas! You claimed Santa Claus + ${CHRISTMAS_EVENT_REWARD_GOLD} Gold + ${CHRISTMAS_EVENT_REWARD_SHARDS} Shards!`
    );
  };

  const handleRedeemCode = (codeId: string, gold: number, shards: number): boolean => {
    if (save.redeemedCodes.includes(codeId)) return false;
    setSave((prev) => {
      if (prev.redeemedCodes.includes(codeId)) return prev;
      return {
        ...prev,
        gold: prev.gold + Math.max(0, Math.round(gold)),
        shards: prev.shards + Math.max(0, Math.round(shards)),
        redeemedCodes: [...prev.redeemedCodes, codeId],
      };
    });
    return true;
  };

  const handleToggleSound = () => {
    setSave((prev) => ({
      ...prev,
      soundOn: !prev.soundOn,
    }));
  };

  const clearGuideTimer = () => {
    if (guideAdvanceTimerRef.current !== null) {
      window.clearTimeout(guideAdvanceTimerRef.current);
      guideAdvanceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearGuideTimer();
  }, []);

  const markGuideStepDone = useCallback(
    (stepId: GuideStepId) => {
      if (!tutorialOpen) return;
      setCompletedGuideSteps((prev) => {
        if (prev.includes(stepId)) return prev;
        soundFx.playEnergyAttach();
        return [...prev, stepId];
      });
      const currentDef = TUTORIAL_STEPS[tutorialStep];
      if (currentDef && currentDef.id === stepId && tutorialStep < TUTORIAL_STEPS.length - 1) {
        clearGuideTimer();
        const nextIdx = tutorialStep + 1;
        guideAdvanceTimerRef.current = window.setTimeout(() => {
          setTutorialStep(nextIdx);
          guideAdvanceTimerRef.current = null;
        }, 750);
      }
    },
    [tutorialOpen, tutorialStep]
  );

  const handleWelcomeComplete = (chosenName: string, starterCardId: string) => {
    setSave((prev) => ({
      ...prev,
      playerName: chosenName,
      hasCompletedWelcome: true,
      hasCompletedTutorial: false,
      collection: {
        ...prev.collection,
        [starterCardId]: Math.max(1, prev.collection[starterCardId] ?? 0),
      },
      profile: {
        ...prev.profile,
        showcaseCardId: starterCardId,
      },
    }));
    clearGuideTimer();
    setCompletedGuideSteps([]);
    setActiveTab('home');
    setTutorialStep(0);
    setTutorialReplay(false);
    setTutorialOpen(true);
  };

  const handleReplayTutorial = () => {
    clearGuideTimer();
    setCompletedGuideSteps([]);
    setActiveTab('home');
    setTutorialStep(0);
    setTutorialReplay(true);
    setTutorialOpen(true);
  };

  const handleTutorialStepChange = (nextIndex: number, targetTab: TutorialTab) => {
    clearGuideTimer();
    setTutorialStep(nextIndex);
    setActiveTab(targetTab);
  };

  const handleTutorialSkip = () => {
    clearGuideTimer();
    setTutorialOpen(false);
    setSave((prev) =>
      prev.hasCompletedTutorial ? prev : { ...prev, hasCompletedTutorial: true }
    );
  };

  const handleTutorialComplete = () => {
    clearGuideTimer();
    const shouldAwardBonus = !tutorialReplay && !save.hasCompletedTutorial;
    setTutorialOpen(false);
    setActiveTab('home');
    if (shouldAwardBonus) {
      setSave((prev) =>
        prev.hasCompletedTutorial
          ? prev
          : {
              ...prev,
              hasCompletedTutorial: true,
              gold: prev.gold + 100,
              shards: prev.shards + 25,
              xp: prev.xp + 30,
            }
      );
      setToastNotice('Starter Guide Complete! Claimed +100 Gold, +25 Shards & +30 XP.');
    }
  };

  const startTitleLongPress = () => {
    if (titlePressTimerRef.current) window.clearTimeout(titlePressTimerRef.current);
    titlePressTimerRef.current = window.setTimeout(() => {
      setAdminOpen(true);
    }, 1500);
  };

  const cancelTitleLongPress = () => {
    if (titlePressTimerRef.current) {
      window.clearTimeout(titlePressTimerRef.current);
      titlePressTimerRef.current = null;
    }
  };

  const activeDeck = save.decks[save.activeDeckIdx];
  const showAnnouncement =
    Boolean(gameConfig.announcementText.trim()) &&
    (gameConfig.announcementLevel === 'warning' ||
      dismissedBanner !== gameConfig.announcementText);

  const navigateToLegal = useCallback((next: LegalDocId | null) => {
    setLegalRoute(next);
    const targetPath = next === 'privacy' ? '/privacy' : next === 'terms' ? '/terms' : '/';
    try {
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {
      // Ignore history API restrictions inside sandboxed iframes
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      if (p === '/privacy' || p === '/privacy-policy') setLegalRoute('privacy');
      else if (p === '/terms' || p === '/terms-of-service') setLegalRoute('terms');
      else setLegalRoute(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (legalRoute === 'privacy') {
      document.title = 'Privacy Policy — Crownfall';
    } else if (legalRoute === 'terms') {
      document.title = 'Terms of Service — Crownfall';
    } else {
      document.title = 'Crownfall — Collectible Card Battler';
    }
  }, [legalRoute]);

  const isBanned = isBanCurrentlyActive(activeBan);
  const isMaintenanceBlocked = gameConfig.maintenanceMode && !adminToken;
  const activeGuideTab: TutorialTab | null =
    tutorialOpen && !isBanned && !isMaintenanceBlocked && !adminOpen && !supportOpen && !profileOpen
      ? TUTORIAL_STEPS[Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, tutorialStep))].tab
      : null;

  if (legalRoute) {
    return (
      <LegalPage
        docId={legalRoute}
        onNavigateDoc={(nextDoc) => navigateToLegal(nextDoc)}
        onBackToApp={() => navigateToLegal(null)}
        onOpenSupport={() => {
          navigateToLegal(null);
          setSupportTab('bug_report');
          setSupportOpen(true);
        }}
      />
    );
  }

  if (!save.hasCompletedWelcome && !isBanned && !isMaintenanceBlocked) {
    return (
      <div className="relative min-h-screen bg-[var(--cf-bg)]">
        {christmasActive && <ChristmasBackdrop />}
        <div className="relative z-10">
          <WelcomeScreen
            initialName={save.playerName}
            playerUid={save.playerUid}
            onComplete={handleWelcomeComplete}
          />
        </div>
        <ConsoleErrorBoundary>
          <AdminConsoleModal
            open={adminOpen}
            onClose={() => setAdminOpen(false)}
            discordUserId={discordEnv.discordUserId}
            firebaseUser={firebaseUser}
            adminToken={adminToken}
            adminActor={adminActor}
            onAuthenticated={(token, actor) => {
              setAdminToken(token);
              setAdminActor(actor);
            }}
            onSignOutServer={() => {
              setAdminToken(null);
              setAdminActor(null);
            }}
            gameConfig={gameConfig}
            cardOverrides={cardOverrides}
            packOverrides={packOverrides}
            onApplyLocalModeration={(next) => {
              if (next.gameConfig) setGameConfig(next.gameConfig);
              if (next.cardOverrides) setCardOverrides(next.cardOverrides);
              if (next.packOverrides) setPackOverrides(next.packOverrides);
            }}
          />
        </ConsoleErrorBoundary>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--cf-bg)] text-slate-100 flex flex-col relative">
      {christmasActive && <ChristmasBackdrop />}
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-[var(--cf-border)] bg-[var(--cf-bg-glass)] backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-6 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            onPointerDown={startTitleLongPress}
            onPointerUp={cancelTitleLongPress}
            onPointerLeave={cancelTitleLongPress}
            onPointerCancel={cancelTitleLongPress}
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer select-none"
          >
            Crownfall
          </button>

          {/* Desktop Center Nav (6 concise single-line links + Support) */}
          <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'battle', label: 'Battle' },
                { id: 'packs', label: 'Packs' },
                { id: 'binder', label: 'Binder' },
                { id: 'guilds', label: 'Guilds' },
                { id: 'quests', label: 'Quests' },
              ] as const
            ).map((item) => {
              const isGuideTarget = activeGuideTab === item.id && activeTab !== item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer px-2 py-1 rounded-lg ${
                    activeTab === item.id
                      ? 'text-amber-300 font-semibold'
                      : isGuideTarget
                        ? 'text-amber-200 ring-1 ring-amber-400/80 bg-amber-500/15 animate-pulse font-semibold'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSupportTab('bug_report');
                setSupportOpen(true);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                supportOpen ? 'text-amber-300 font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              Support
            </button>
          </nav>

          {/* Right Currencies & Quick Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('packs')}
              className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl bg-[var(--cf-surface)] border border-amber-400/35 text-amber-300 tabular-nums text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="Gold Treasury"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{save.gold}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('packs')}
              className={`${
                save.specialTokens > 0 ? 'inline-flex' : 'hidden sm:inline-flex'
              } min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl bg-[#1C162F] border border-fuchsia-400/35 text-fuchsia-300 tabular-nums text-[11px] sm:text-xs font-bold items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer`}
              title="Special Tokens (Admin-granted currency for Special Pack)"
            >
              <Crown className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" aria-hidden="true" />
              <span>{save.specialTokens}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('binder')}
              className="hidden sm:inline-flex min-h-[38px] px-3 rounded-xl bg-[var(--cf-surface)] border border-sky-400/30 text-sky-300 tabular-nums text-xs font-bold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Crown Shards for Crafting"
            >
              <Gem className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>{save.shards}</span>
            </button>

            <button
              type="button"
              onClick={() => setMailboxOpen(true)}
              aria-label={`Open Mailbox${save.mailbox.length > 0 ? ` (${save.mailbox.length} unclaimed)` : ''}`}
              className="relative min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-1.5 sm:px-2 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-slate-300 hover:text-amber-300 hover:border-amber-400/40 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              title="Mailbox"
            >
              <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
              {save.mailbox.length > 0 && (
                <span className="tabular-nums text-[11px] font-bold text-amber-300">
                  {save.mailbox.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label="Open Duelist Profile"
              className={`min-h-[34px] min-w-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                save.isPremium
                  ? 'bg-gradient-to-r from-amber-500/20 to-fuchsia-500/20 border-amber-400/50 text-amber-200 hover:border-amber-300'
                  : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-slate-200 hover:text-amber-300 hover:border-amber-400/40'
              }`}
              title={save.isPremium ? 'Premium Duelist Profile' : 'Duelist Profile'}
            >
              {save.isPremium ? (
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              ) : (
                <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Profile</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={save.soundOn ? 'Mute sound effects' : 'Enable sound effects'}
              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              {save.soundOn ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Discord Launch Guide"
              className={`${
                discordEnv.inDiscord ? 'hidden sm:inline-flex' : 'inline-flex'
              } min-h-[34px] min-w-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-semibold hover:bg-indigo-500/30 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Discord</span>
            </button>
          </div>
        </div>
        {christmasActive && <ChristmasStringLights />}
      </header>

      {/* Global Broadcast Banner */}
      {showAnnouncement && (
        <div
          role="status"
          className={`border-b px-4 sm:px-6 py-2.5 text-xs font-medium ${
            gameConfig.announcementLevel === 'warning'
              ? 'bg-rose-950/90 border-rose-400/40 text-rose-100'
              : gameConfig.announcementLevel === 'event'
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                : 'bg-sky-950/75 border-sky-400/35 text-sky-100'
          }`}
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {gameConfig.announcementLevel === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
              ) : (
                <Megaphone className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate sm:whitespace-normal">{gameConfig.announcementText}</span>
            </div>

            {gameConfig.announcementLevel !== 'warning' && (
              <button
                type="button"
                onClick={() => setDismissedBanner(gameConfig.announcementText)}
                aria-label="Dismiss announcement"
                className="p-1 text-slate-300 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live Gift / Kick Toast */}
      {toastNotice && (
        <div className="fixed top-16 right-4 z-40 max-w-sm rounded-2xl bg-[var(--cf-surface)] border border-amber-400/50 px-4 py-3 shadow-2xl flex items-start gap-2.5 text-xs text-amber-100">
          <Gift className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 space-y-1.5">
            <p>{toastNotice}</p>
            {toastNotice.includes('Mailbox') && (
              <button
                type="button"
                onClick={() => {
                  setToastNotice(null);
                  setMailboxOpen(true);
                }}
                className="text-amber-300 hover:text-amber-200 font-bold underline underline-offset-2 cursor-pointer"
              >
                Open Mailbox
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToastNotice(null)}
            aria-label="Close notification"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Content OR Suspension / Maintenance Lock */}
      <main className="relative z-10 flex-1 w-full min-w-0 pb-20 md:pb-8 flex flex-col">
        {isBanned && !adminToken ? (
          <div className="max-w-lg mx-auto my-auto px-4 py-14 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300">
              <ShieldBan className="w-8 h-8" aria-hidden="true" />
            </div>
            <h1
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-2xl font-bold text-white"
            >
              Account Temporarily Suspended
            </h1>
            <p className="text-sm text-rose-200">{activeBan?.reason}</p>
            <p className="text-xs tabular-nums text-slate-400">
              {activeBan && activeBan.expiresAt > 0
                ? `Suspension expires: ${new Date(activeBan.expiresAt).toLocaleString()}`
                : 'Duration: Permanent'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setSupportTab('ban_appeal');
                  setSupportOpen(true);
                }}
                className="min-h-[44px] px-6 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 cursor-pointer transition-colors"
              >
                Submit Ban Appeal
              </button>
            </div>
          </div>
        ) : isMaintenanceBlocked ? (
          <div className="max-w-lg mx-auto my-auto px-4 py-14 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Wrench className="w-8 h-8" aria-hidden="true" />
            </div>
            <h1
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-2xl font-bold text-white"
            >
              Arena Maintenance in Progress
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {gameConfig.maintenanceMessage}
            </p>
          </div>
        ) : (
          <div className="flex-1 w-full min-w-0">
            {activeTab === 'home' && (
              <HomeHub
                save={save}
                guildSnapshot={guildSnapshot}
                christmasEventActive={christmasEventActive}
                onClaimChristmasEvent={handleClaimChristmasEvent}
                onClaimDailyReward={handleClaimDailyReward}
                onNavigate={(tab) => setActiveTab(tab)}
                onStartTutorial={handleReplayTutorial}
                onOpenProfile={() => setProfileOpen(true)}
                onAceFlip={() => markGuideStepDone('flip_ace')}
              />
            )}

            {activeTab === 'battle' && (
              <BattleArena
                playerName={save.playerName}
                playerUid={save.playerUid}
                playerGold={save.gold}
                isPremium={save.isPremium}
                profile={save.profile}
                deck={activeDeck}
                cardLevels={save.cardLevels}
                cardOverrides={cardOverrides}
                defeatedBosses={save.defeatedBosses}
                arenaMasterWins={save.arenaMasterWins}
                discordInstanceId={discordEnv.instanceId}
                discordUserId={discordEnv.discordUserId}
                onSpendGold={handleSpendGold}
                onMatchFinished={handleMatchFinished}
                onTrackEvolution={() =>
                  setSave((prev) => ({ ...prev, evolutions: prev.evolutions + 1 }))
                }
                onTrackWeaknessHit={() => {
                  const eventLive = isChristmasEventActive(new Date());
                  setSave((prev) => ({
                    ...prev,
                    weaknessHits: prev.weaknessHits + 1,
                    christmasEvent:
                      eventLive && !prev.christmasEvent.claimed
                        ? {
                            ...prev.christmasEvent,
                            weaknessHits: prev.christmasEvent.weaknessHits + 1,
                          }
                        : prev.christmasEvent,
                  }));
                }}
                onGoToPacks={() => setActiveTab('packs')}
                onGuideClash={() => markGuideStepDone('play_clash')}
              />
            )}

            {activeTab === 'packs' && (
              <PackOpener
                gold={save.gold}
                specialTokens={save.specialTokens}
                pityCounter={save.pityCounter}
                collection={save.collection}
                gameConfig={gameConfig}
                cardOverrides={cardOverrides}
                packOverrides={packOverrides}
                onPackOpened={handlePackOpened}
                onSpecialPackOpened={handleSpecialPackOpened}
                onClaimBonusGold={handleClaimBonusGold}
                onGoToBattle={() => setActiveTab('battle')}
              />
            )}

            {activeTab === 'binder' && (
              <BinderDeckBuilder
                gold={save.gold}
                shards={save.shards}
                collection={save.collection}
                cardLevels={save.cardLevels}
                cardOverrides={cardOverrides}
                decks={save.decks}
                activeDeckIdx={save.activeDeckIdx}
                onSelectDeckSlot={handleSelectDeckSlot}
                onChangeDeck={handleChangeDeck}
                onCraftCard={handleCraftCard}
                onSalvageExtras={handleSalvageExtras}
                onUpgradeCard={handleUpgradeCard}
                onInspectCard={() => markGuideStepDone('visit_binder')}
              />
            )}

            {activeTab === 'guilds' && (
              <GuildsHub
                playerUid={save.playerUid}
                playerName={save.playerName}
                playerGold={save.gold}
                playerShards={save.shards}
                discordUserId={discordEnv.discordUserId}
                snapshot={guildSnapshot}
                loading={guildsLoading}
                claimedWarIds={save.claimedWarIds}
                onRefresh={fetchGuildSnapshot}
                onUpdateSnapshot={applyGuildSnapshot}
                onSpendCurrencies={handleSpendGuildCurrencies}
                onReceiveWarReward={handleReceiveWarReward}
                onGoToBattle={() => setActiveTab('battle')}
              />
            )}

            {activeTab === 'quests' && (
              <QuestsHub
                save={save}
                christmasEventActive={christmasEventActive}
                onClaimChristmasEvent={handleClaimChristmasEvent}
                onClaimDailyReward={handleClaimDailyReward}
                onClaimQuest={handleClaimQuest}
                onRedeemCode={handleRedeemCode}
                onRenamePlayer={(nextName) =>
                  setSave((prev) => ({ ...prev, playerName: nextName }))
                }
                onOpenSupport={(tab) => {
                  setSupportTab(tab);
                  setSupportOpen(true);
                }}
                onOpenProfile={() => setProfileOpen(true)}
              />
            )}
          </div>
        )}

        {/* Discreet Footer with Legal Links, Support & Hidden Moderation Lock Entry */}
        <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 pb-2 border-t border-[var(--cf-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Crownfall · 20 Elements · {CARD_CATALOG.length} Cards
              {christmasActive ? ' · Winter Edition' : ''}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateToLegal('privacy');
              }}
              className="text-slate-400 hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap"
            >
              Privacy Policy
            </a>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateToLegal('terms');
              }}
              className="text-slate-400 hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap"
            >
              Terms of Service
            </a>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSupportTab('bug_report');
                setSupportOpen(true);
              }}
              className="min-h-[36px] px-2.5 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-[var(--cf-surface)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LifeBuoy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Support &amp; Premium</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              aria-label="Open Moderation and Game Control Console"
              title="Moderation Console (Ctrl+Shift+M)"
              className="min-h-[36px] px-2.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-[var(--cf-surface)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{adminToken ? 'Admin Active' : 'Console'}</span>
            </button>
          </div>
        </footer>
      </main>

      {/* Mobile Bottom 7-Tab Thumb Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 w-full max-w-full overflow-hidden border-t border-[var(--cf-border)] bg-[var(--cf-bg-nav)] backdrop-blur-md grid grid-cols-7 h-16"
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            activeTab === 'home' && !supportOpen
              ? 'text-amber-300'
              : activeGuideTab === 'home'
                ? 'text-amber-200 bg-amber-500/15 animate-pulse'
                : 'text-slate-400'
          }`}
        >
          <Home className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('battle')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            activeTab === 'battle' && !supportOpen
              ? 'text-amber-300'
              : activeGuideTab === 'battle'
                ? 'text-amber-200 bg-amber-500/15 animate-pulse'
                : 'text-slate-400'
          }`}
        >
          <Swords className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Battle</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('packs')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            activeTab === 'packs' && !supportOpen
              ? 'text-amber-300'
              : activeGuideTab === 'packs'
                ? 'text-amber-200 bg-amber-500/15 animate-pulse'
                : 'text-slate-400'
          }`}
        >
          <PackageOpen className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Packs</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('binder')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            activeTab === 'binder' && !supportOpen
              ? 'text-amber-300'
              : activeGuideTab === 'binder'
                ? 'text-amber-200 bg-amber-500/15 animate-pulse'
                : 'text-slate-400'
          }`}
        >
          <Layers className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Binder</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('guilds')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            activeTab === 'guilds' && !supportOpen ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          <Shield className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Guilds</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('quests')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            activeTab === 'quests' && !supportOpen
              ? 'text-amber-300'
              : activeGuideTab === 'quests'
                ? 'text-amber-200 bg-amber-500/15 animate-pulse'
                : 'text-slate-400'
          }`}
        >
          <Award className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Quests</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSupportTab('bug_report');
            setSupportOpen(true);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold cursor-pointer ${
            supportOpen ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          <LifeBuoy className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Support</span>
        </button>
      </nav>

      <DiscordGuideModal
        open={guideOpen}
        inDiscord={discordEnv.inDiscord}
        onClose={() => setGuideOpen(false)}
      />

      <MailboxModal
        open={mailboxOpen}
        onClose={() => setMailboxOpen(false)}
        mailbox={save.mailbox}
        onClaimOne={handleClaimMailOne}
        onClaimAll={handleClaimMailAll}
      />

      <SupportHubModal
        open={supportOpen}
        initialTab={supportTab}
        playerName={save.playerName}
        playerUid={save.playerUid}
        discordUserId={discordEnv.discordUserId}
        onClose={() => setSupportOpen(false)}
      />

      <ProfileModal
        open={profileOpen}
        save={save}
        onClose={() => setProfileOpen(false)}
        onSaveProfile={(nextName: string, nextProfile: PlayerProfileConfig) => {
          setSave((prev) => ({
            ...prev,
            playerName: nextName,
            profile: nextProfile,
          }));
        }}
        onBuyPremium={() => {
          setProfileOpen(false);
          setSupportTab('buy_premium');
          setSupportOpen(true);
        }}
      />

      <TutorialOverlay
        open={tutorialOpen && !isBanned && !isMaintenanceBlocked && !adminOpen && !supportOpen && !profileOpen}
        playerName={save.playerName}
        playerUid={save.playerUid}
        activeTab={activeTab}
        stepIndex={tutorialStep}
        completedStepIds={completedGuideSteps}
        isReplay={tutorialReplay}
        onStepChange={handleTutorialStepChange}
        onGoToTab={(tab) => setActiveTab(tab)}
        onSkip={handleTutorialSkip}
        onComplete={handleTutorialComplete}
      />

      <ConsoleErrorBoundary>
        <AdminConsoleModal
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          discordUserId={discordEnv.discordUserId}
          firebaseUser={firebaseUser}
          adminToken={adminToken}
          adminActor={adminActor}
          onAuthenticated={(token, actor) => {
            setAdminToken(token);
            setAdminActor(actor);
          }}
          onSignOutServer={() => {
            setAdminToken(null);
            setAdminActor(null);
          }}
          gameConfig={gameConfig}
          cardOverrides={cardOverrides}
          packOverrides={packOverrides}
          onApplyLocalModeration={(next) => {
            if (next.gameConfig) setGameConfig(next.gameConfig);
            if (next.cardOverrides) setCardOverrides(next.cardOverrides);
            if (next.packOverrides) setPackOverrides(next.packOverrides);
          }}
        />
      </ConsoleErrorBoundary>
    </div>
  );
}

