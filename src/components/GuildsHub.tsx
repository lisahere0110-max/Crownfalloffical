import React, { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Users,
  Coins,
  Gem,
  Swords,
  Search,
  Crown,
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  ArrowUpCircle,
  LogOut,
  UserCheck,
  UserX,
  Trophy,
  Star,
  AlertCircle,
  RefreshCw,
  Gift,
  PlusCircle,
  Mail,
  Check,
  X,
} from 'lucide-react';
import {
  GUILD_CRESTS,
  GUILD_ROLE_LABELS,
  GUILD_WAR_STAKES,
  MAX_GUILD_LEVEL,
  WAR_BATTLE_SCORES,
  formatWarCountdown,
  getGuildLevelDef,
  getRoleRank,
  isLeadershipRole,
  isOfficerRole,
  normalizeGuildTag,
  type GuildClientSnapshot,
  type GuildCrestId,
  type GuildJoinPolicy,
  type GuildRole,
  type GuildWarRecord,
  type GuildWarStakeTier,
  type GuildWarChallengeRecord,
} from '../shared/guilds';
import { GuildCrest } from './GuildCrest';
import { soundFx } from '../lib/audio';

interface GuildsHubProps {
  playerUid: string;
  playerName: string;
  playerGold: number;
  playerShards: number;
  discordUserId: string | null;
  snapshot: GuildClientSnapshot;
  loading: boolean;
  claimedWarIds: string[];
  onRefresh: () => Promise<void>;
  onUpdateSnapshot: (next: GuildClientSnapshot) => void;
  onSpendCurrencies: (coins: number, shards: number) => void;
  onReceiveWarReward: (warId: string, coins: number, shards: number) => void;
  onGoToBattle: () => void;
}

type ZeroGuildTab = 'browse' | 'apply';
type HallTab = 'hall' | 'treasury' | 'war';

export const GuildsHub: React.FC<GuildsHubProps> = ({
  playerUid,
  playerName,
  playerGold,
  playerShards,
  discordUserId,
  snapshot,
  loading,
  claimedWarIds,
  onRefresh,
  onUpdateSnapshot,
  onSpendCurrencies,
  onReceiveWarReward,
  onGoToBattle,
}) => {
  const [zeroTab, setZeroTab] = useState<ZeroGuildTab>('browse');
  const [hallTab, setHallTab] = useState<HallTab>('hall');
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Create Guild Application form
  const [appName, setAppName] = useState('');
  const [appTag, setAppTag] = useState('');
  const [appCrest, setAppCrest] = useState<GuildCrestId>('gold_crown');
  const [appPolicy, setAppPolicy] = useState<GuildJoinPolicy>('open');
  const [appMotto, setAppMotto] = useState('');

  // Join Request message
  const [requestMsg, setRequestMsg] = useState('');

  // Guild Chat
  const [chatText, setChatText] = useState('');

  // Treasury Donations
  const [donateCoinsInput, setDonateCoinsInput] = useState('100');
  const [donateShardsInput, setDonateShardsInput] = useState('25');

  // Guild War Start Stake Tier
  const [warStakeTier, setWarStakeTier] = useState<GuildWarStakeTier>('standard');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Guild War Direct Challenge & Treasury Wager
  const [challengeTargetGuildId, setChallengeTargetGuildId] = useState('');
  const [challengeWagerCoins, setChallengeWagerCoins] = useState('500');
  const [challengeWagerShards, setChallengeWagerShards] = useState('0');
  const [challengeDurationHours, setChallengeDurationHours] = useState<12 | 24>(24);

  const myGuild = snapshot.myGuild;
  const myApplication = snapshot.myApplication;
  const activeWar = snapshot.activeWar;

  const eligibleRivalGuilds = useMemo(() => {
    if (!myGuild) return [];
    return snapshot.directory.filter((g) => g.guildId !== myGuild.guildId);
  }, [snapshot.directory, myGuild]);

  // Auto-select first available rival guild if none selected
  useEffect(() => {
    if (!challengeTargetGuildId && eligibleRivalGuilds.length > 0) {
      const firstAvailable = eligibleRivalGuilds.find((g) => !g.inWar) || eligibleRivalGuilds[0];
      if (firstAvailable) setChallengeTargetGuildId(firstAvailable.guildId);
    }
  }, [challengeTargetGuildId, eligibleRivalGuilds]);

  const myMember = useMemo(
    () =>
      myGuild?.members.find((m) => m.playerUid.toUpperCase() === playerUid.toUpperCase()) ?? null,
    [myGuild, playerUid]
  );

  // Live 1-second clock for active 24h Guild War countdown
  useEffect(() => {
    if (!activeWar || activeWar.status !== 'active') return;
    const t = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= activeWar.endsAtMs + 1000) {
        void onRefresh();
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeWar, onRefresh]);

  const showMsg = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return snapshot.directory;
    return snapshot.directory.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.tag.toLowerCase().includes(q) ||
        g.motto.toLowerCase().includes(q)
    );
  }, [snapshot.directory, searchQuery]);

  const unclaimedCompletedWar: GuildWarRecord | null = useMemo(() => {
    if (!myGuild) return null;
    const completed = snapshot.recentWars.find(
      (w) =>
        w.status === 'completed' &&
        !w.claimedByUids.includes(playerUid) &&
        !claimedWarIds.includes(w.warId)
    );
    return completed ?? null;
  }, [myGuild, snapshot.recentWars, playerUid, claimedWarIds]);

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/guilds/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerUid,
          playerName,
          discordUserId,
          guildName: appName.trim(),
          guildTag: normalizeGuildTag(appTag),
          crestId: appCrest,
          motto: appMotto.trim(),
          joinPolicy: appPolicy,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not submit Guild application.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      soundFx.playEnergyAttach();
      setAppName('');
      setAppTag('');
      setAppMotto('');
      showMsg(
        'ok',
        'Guild Creation Application sent! An Admin can now approve it in the Moderation Hub.'
      );
      setZeroTab('browse');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to submit application.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinGuild = async (guildId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(guildId)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerUid,
          playerName,
          discordUserId,
          message: requestMsg.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not join Guild.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      if (data.joined) {
        soundFx.playVictory();
        showMsg('ok', 'Welcome to your new Guild!');
      } else {
        soundFx.playEnergyAttach();
        setRequestMsg('');
        showMsg('ok', 'Join request sent to the Guild officers!');
      }
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Join failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveGuild = async () => {
    if (!myGuild || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerUid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not leave Guild.');
      setConfirmLeave(false);
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      showMsg('ok', data.disbanded ? 'Guild disbanded.' : 'You left the Guild.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Leave failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveJoinRequest = async (targetUid: string, accept: boolean) => {
    if (!myGuild || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/requests/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorUid: playerUid, targetUid, accept }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not review join request.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      showMsg('ok', accept ? 'Recruit accepted into Guild!' : 'Join request declined.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleMemberRoleAction = async (
    targetUid: string,
    action: 'set_role' | 'kick',
    role?: GuildRole
  ) => {
    if (!myGuild || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/members/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorUid: playerUid, targetUid, action, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not update member.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      showMsg('ok', action === 'kick' ? 'Member removed.' : 'Member rank updated.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myGuild || busy || !chatText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerUid, playerName, text: chatText.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send message.');
      setChatText('');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to post message.');
    } finally {
      setBusy(false);
    }
  };

  const handleDonateTreasury = async (coinsAmt: number, shardsAmt: number) => {
    if (!myGuild || busy) return;
    const coins = Math.max(0, Math.floor(coinsAmt));
    const shards = Math.max(0, Math.floor(shardsAmt));
    if (coins <= 0 && shards <= 0) {
      showMsg('err', 'Enter Coins or Shards to donate.');
      return;
    }
    if (playerGold < coins) {
      showMsg('err', `Need ${coins} Gold (you have ${playerGold}).`);
      return;
    }
    if (playerShards < shards) {
      showMsg('err', `Need ${shards} Shards (you have ${playerShards}).`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/treasury/donate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerUid, playerName, coins, shards }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Donation failed.');
      onSpendCurrencies(coins, shards);
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      soundFx.playEnergyAttach();
      const parts: string[] = [];
      if (coins > 0) parts.push(`${coins} Coins`);
      if (shards > 0) parts.push(`${shards} Shards`);
      showMsg('ok', `Donated ${parts.join(' & ')} to the Guild Treasury!`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Donation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeGuild = async () => {
    if (!myGuild || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/treasury/upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorUid: playerUid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Upgrade failed.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      soundFx.playVictory();
      showMsg('ok', `Guild upgraded to Level ${data.snapshot?.myGuild?.level ?? myGuild.level + 1}!`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Upgrade failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChallenge = async () => {
    if (!myGuild || !isLeadershipRole(myMember?.role) || busy) return;
    if (!challengeTargetGuildId) {
      showMsg('err', 'Please select a rival Guild to challenge.');
      return;
    }
    const wagerCoins = Math.max(0, parseInt(challengeWagerCoins, 10) || 0);
    const wagerShards = Math.max(0, parseInt(challengeWagerShards, 10) || 0);
    if (wagerCoins > myGuild.treasury.coins) {
      showMsg('err', `Your Treasury only has ${myGuild.treasury.coins.toLocaleString()} Coins.`);
      return;
    }
    if (wagerShards > myGuild.treasury.shards) {
      showMsg('err', `Your Treasury only has ${myGuild.treasury.shards.toLocaleString()} Shards.`);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/war/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorUid: playerUid,
          targetGuildId: challengeTargetGuildId,
          wagerCoins,
          wagerShards,
          durationHours: challengeDurationHours,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send War Challenge.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      soundFx.playVictory();
      showMsg('ok', `War challenge sent! Wager of 💰${wagerCoins.toLocaleString()} Coins escrowed.`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Could not send War Challenge.');
    } finally {
      setBusy(false);
    }
  };

  const handleRespondChallenge = async (
    challengeId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => {
    if (!myGuild || !isLeadershipRole(myMember?.role) || busy) return;
    if (action === 'cancel' && !window.confirm('Cancel this war challenge and refund the escrowed Treasury wager?')) {
      return;
    }
    if (action === 'decline' && !window.confirm('Decline this war challenge?')) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/guilds/${encodeURIComponent(myGuild.guildId)}/war/challenges/${encodeURIComponent(challengeId)}/respond`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: playerUid, action }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not respond to challenge.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      if (action === 'accept') {
        soundFx.playVictory();
        showMsg('ok', 'War challenge accepted! 24-Hour Guild War has begun!');
      } else if (action === 'cancel') {
        soundFx.playEnergyAttach();
        showMsg('ok', 'War challenge cancelled. Wager refunded to Guild Treasury.');
      } else {
        soundFx.playEnergyAttach();
        showMsg('ok', 'War challenge declined.');
      }
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Could not respond to challenge.');
    } finally {
      setBusy(false);
    }
  };

  const handleStopGuildWar = async () => {
    if (!myGuild || !isLeadershipRole(myMember?.role) || busy) return;
    if (!window.confirm('Are you sure you want to stop and surrender this Guild War? Your Guild will forfeit.')) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(myGuild.guildId)}/war/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorUid: playerUid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not stop Guild War.');
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      soundFx.playEnergyAttach();
      showMsg('ok', 'Guild War stopped and surrendered.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Could not stop Guild War.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimWarReward = async (war: GuildWarRecord) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/guilds/wars/${encodeURIComponent(war.warId)}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerUid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not claim War rewards.');
      const coins = Number(data.rewardCoins) || 0;
      const shards = Number(data.rewardShards) || 0;
      onReceiveWarReward(war.warId, coins, shards);
      if (data.snapshot) onUpdateSnapshot(data.snapshot);
      soundFx.playVictory();
      showMsg('ok', `War Reward Claimed! +${coins} Coins & +${shards} Shards!`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Claim failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5"
          >
            <Shield className="w-7 h-7 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Crownfall Guilds</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
            Rally with allies, donate Coins &amp; Shards to your Guild Treasury, and battle in 24-Hour Guild Wars.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading}
          className="min-h-[40px] px-3.5 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-xs font-semibold text-slate-200 hover:border-amber-400/50 hover:text-amber-200 inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Sync Guilds</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2 ${
            notice.kind === 'ok'
              ? 'bg-emerald-950/75 border-emerald-400/45 text-emerald-100'
              : 'bg-rose-950/75 border-rose-400/45 text-rose-100'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* === STATE A: NOT IN A GUILD (BROWSE OR APPLY WITH ADMIN PERMISSION) === */}
      {!myGuild ? (
        <div className="space-y-5">
          {/* Application Status Banner */}
          {myApplication && (
            <div
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                myApplication.status === 'pending'
                  ? 'bg-amber-950/35 border-amber-400/45'
                  : myApplication.status === 'approved'
                    ? 'bg-emerald-950/40 border-emerald-400/45'
                    : 'bg-rose-950/40 border-rose-400/45'
              }`}
            >
              <div className="flex items-start gap-3">
                <GuildCrest crestId={myApplication.crestId} size="sm" />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300">
                      [{myApplication.guildTag}]
                    </span>
                    <span className="text-sm font-bold text-white">{myApplication.guildName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        myApplication.status === 'pending'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                          : myApplication.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                      }`}
                    >
                      {myApplication.status === 'pending'
                        ? 'Awaiting Admin Approval'
                        : myApplication.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    {myApplication.status === 'pending'
                      ? 'Your Guild Creation Application is queued in the Moderation Hub for Admin review.'
                      : myApplication.adminNote || 'Reviewed by Moderator.'}
                  </p>
                </div>
              </div>
              {myApplication.status === 'rejected' && (
                <button
                  type="button"
                  onClick={() => setZeroTab('apply')}
                  className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 shrink-0 cursor-pointer"
                >
                  Apply Again
                </button>
              )}
            </div>
          )}

          {/* Switch between Browse Guilds & Create Guild (Apply) */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setZeroTab('browse')}
              className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 border cursor-pointer transition-colors ${
                zeroTab === 'browse'
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-[var(--cf-surface)] text-slate-200 border-[var(--cf-border)] hover:border-amber-400/40'
              }`}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Browse Guilds ({snapshot.directory.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setZeroTab('apply')}
              className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 border cursor-pointer transition-colors ${
                zeroTab === 'apply'
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-[var(--cf-surface)] text-slate-200 border-[var(--cf-border)] hover:border-amber-400/40'
              }`}
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>Create Guild (Admin Approval)</span>
            </button>
          </div>

          {zeroTab === 'browse' ? (
            <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Guilds by name, tag, or motto..."
                    className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <input
                  type="text"
                  maxLength={100}
                  value={requestMsg}
                  onChange={(e) => setRequestMsg(e.target.value)}
                  placeholder="Optional intro note for Request-only Guilds"
                  className="sm:w-72 min-h-[42px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {filteredDirectory.length === 0 ? (
                <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-8 text-center space-y-3">
                  <Shield className="w-10 h-10 text-amber-400/70 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-semibold text-white">
                    {snapshot.directory.length === 0
                      ? 'No Guilds Founded Yet'
                      : 'No Guilds Match Your Search'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Be the first Leader in Crownfall—apply to create a new Guild and ask an Admin to approve it in the Moderation Hub!
                  </p>
                  <button
                    type="button"
                    onClick={() => setZeroTab('apply')}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 cursor-pointer"
                  >
                    Apply to Create Guild
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredDirectory.map((g) => {
                    const full = g.memberCount >= g.maxMembers;
                    return (
                      <div
                        key={g.guildId}
                        className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <GuildCrest crestId={g.crestId} size="md" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-amber-300">
                                [{g.tag}]
                              </span>
                              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                                {g.name}
                              </h3>
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 font-mono text-[10px] font-bold text-amber-200">
                                Lv.{g.level}
                              </span>
                              {g.inWar && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold text-rose-200">
                                  In 24h War
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-300 line-clamp-2">{g.motto}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums pt-1">
                              <span>
                                Members {g.memberCount}/{g.maxMembers}
                              </span>
                              <span className="text-amber-300">{g.trophies} Trophies</span>
                              <span className="text-emerald-300">{g.warsWon} War Wins</span>
                              <span>Leader: {g.leaderName}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                          <span className="text-[11px] text-slate-400">
                            {g.joinPolicy === 'open' ? 'Open Membership' : 'Request Approval'}
                          </span>
                          <button
                            type="button"
                            disabled={busy || full || g.hasRequestedJoin}
                            onClick={() => void handleJoinGuild(g.guildId)}
                            className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                              g.hasRequestedJoin
                                ? 'bg-slate-800 text-slate-300 border border-white/15'
                                : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            }`}
                          >
                            {full
                              ? 'Guild Full'
                              : g.hasRequestedJoin
                                ? 'Requested'
                                : g.joinPolicy === 'open'
                                  ? 'Join Guild'
                                  : 'Request Join'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSubmitApplication}
              className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    Apply to Found a Guild
                  </h2>
                  <p className="text-xs text-slate-300">
                    New Guilds require Admin permission. Once approved in the Moderation Hub, you become Guild Leader with 100 starting Treasury Coins &amp; 25 Shards.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2.5 shrink-0">
                  <GuildCrest crestId={appCrest} size="sm" />
                  <div className="text-xs">
                    <div className="font-mono font-bold text-amber-300">
                      [{normalizeGuildTag(appTag) || 'TAG'}]
                    </div>
                    <div className="font-bold text-white truncate max-w-[140px]">
                      {appName.trim() || 'Guild Name'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Guild Name (3–24 chars)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="e.g. Starlight Vanguard"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Guild Tag (3–5 Letters/Numbers)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={5}
                    value={appTag}
                    onChange={(e) => setAppTag(normalizeGuildTag(e.target.value))}
                    placeholder="e.g. STAR"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] font-mono uppercase text-sm text-amber-300 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  Choose Guild Crest
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                  {GUILD_CRESTS.map((c) => {
                    const selected = appCrest === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setAppCrest(c.id)}
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 text-center transition-all cursor-pointer ${
                          selected
                            ? 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400'
                            : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                        }`}
                      >
                        <GuildCrest crestId={c.id} size="sm" />
                        <span className="text-[11px] font-semibold text-slate-200">
                          {c.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Join Policy
                  </label>
                  <select
                    value={appPolicy}
                    onChange={(e) => setAppPolicy(e.target.value as GuildJoinPolicy)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="open">Open (Any player can join)</option>
                    <option value="request">Request Only (Officers approve recruits)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Guild Motto
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={appMotto}
                    onChange={(e) => setAppMotto(e.target.value)}
                    placeholder="United for Crownfall Wars!"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || myApplication?.status === 'pending'}
                className="min-h-[46px] px-6 rounded-xl bg-amber-400 text-slate-950 text-sm font-bold hover:bg-amber-300 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {myApplication?.status === 'pending'
                    ? 'Application Pending Admin Review'
                    : busy
                      ? 'Submitting...'
                      : 'Submit Guild Application'}
                </span>
              </button>
            </form>
          )}
        </div>
      ) : (
        /* === STATE B: INSIDE A GUILD === */
        <div className="space-y-5">
          {/* Unclaimed War Reward Callout */}
          {unclaimedCompletedWar && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-950/60 to-amber-500/15 border border-amber-400/55 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Gift className="w-6 h-6 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {unclaimedCompletedWar.winnerGuildId === myGuild.guildId
                      ? '24-Hour Guild War Victory Rewards Ready!'
                      : unclaimedCompletedWar.winnerGuildId === null
                        ? '24-Hour Guild War Draw Rewards Ready!'
                        : '24-Hour Guild War Participation Rewards Ready!'}
                  </h3>
                  <p className="text-xs text-amber-100/90 mt-0.5">
                    vs [{unclaimedCompletedWar.opponent.guildTag}] {unclaimedCompletedWar.opponent.guildName} · Final Score{' '}
                    {unclaimedCompletedWar.challenger.stars}★ vs {unclaimedCompletedWar.opponent.stars}★
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClaimWarReward(unclaimedCompletedWar)}
                className="min-h-[42px] px-5 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-300 shrink-0 cursor-pointer"
              >
                Claim War Reward
              </button>
            </div>
          )}

          {/* Guild Banner Card */}
          {(() => {
            const lvDef = getGuildLevelDef(myGuild.level);
            return (
              <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <GuildCrest crestId={myGuild.crestId} size="lg" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs sm:text-sm font-bold text-amber-300">
                          [{myGuild.tag}]
                        </span>
                        <h2
                          style={{ fontFamily: 'var(--font-display)' }}
                          className="text-xl sm:text-2xl font-bold text-white truncate"
                        >
                          {myGuild.name}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/45 font-mono text-xs font-bold text-amber-200">
                          Level {myGuild.level}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300">{myGuild.motto}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-1">
                        <span className="font-mono tabular-nums">
                          Members: <strong className="text-white">{myGuild.members.length}/{lvDef.maxMembers}</strong>
                        </span>
                        <span className="font-mono tabular-nums text-amber-300">
                          +{lvDef.bonusWinGold} Win Gold Bonus
                        </span>
                        <span className="font-mono tabular-nums text-sky-300">
                          War Payout ×{lvDef.warRewardMultiplier}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Stats + Leave */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3 py-2 text-center min-w-[76px]">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Trophies</div>
                      <div className="font-mono tabular-nums text-sm font-bold text-amber-300">
                        {myGuild.trophies}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3 py-2 text-center min-w-[76px]">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">War Wins</div>
                      <div className="font-mono tabular-nums text-sm font-bold text-emerald-300">
                        {myGuild.warsWon}/{myGuild.warsPlayed}
                      </div>
                    </div>

                    {!confirmLeave ? (
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(true)}
                        className="min-h-[40px] px-3 rounded-xl bg-rose-950/50 border border-rose-400/35 text-xs font-semibold text-rose-200 hover:bg-rose-900/70 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Leave</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleLeaveGuild()}
                          className="min-h-[38px] px-3 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400 cursor-pointer"
                        >
                          Confirm Leave
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLeave(false)}
                          className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Guild Sub-Navigation */}
                <div className="flex flex-wrap gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setHallTab('hall')}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                      hallTab === 'hall'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-[var(--cf-surface-deep)] text-slate-200 border-[var(--cf-border)] hover:border-amber-400/40'
                    }`}
                  >
                    <Users className="w-4 h-4" aria-hidden="true" />
                    <span>
                      Hall &amp; Roster
                      {isOfficerRole(myMember?.role) && myGuild.joinRequests.length > 0
                        ? ` (${myGuild.joinRequests.length})`
                        : ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHallTab('treasury')}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                      hallTab === 'treasury'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-[var(--cf-surface-deep)] text-slate-200 border-[var(--cf-border)] hover:border-amber-400/40'
                    }`}
                  >
                    <Coins className="w-4 h-4" aria-hidden="true" />
                    <span>Guild Treasury</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHallTab('war')}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                      hallTab === 'war'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : activeWar
                          ? 'bg-rose-950/60 text-rose-200 border-rose-400/45 hover:border-rose-300'
                          : snapshot.incomingChallenges.length > 0
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/60 hover:border-amber-300'
                            : 'bg-[var(--cf-surface-deep)] text-slate-200 border-[var(--cf-border)] hover:border-amber-400/40'
                    }`}
                  >
                    <Swords className="w-4 h-4" aria-hidden="true" />
                    <span>{activeWar ? '24h War Live!' : 'Guild Wars (24h)'}</span>
                    {snapshot.incomingChallenges.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse flex items-center gap-0.5">
                        <Mail className="w-2.5 h-2.5" />
                        <span>{snapshot.incomingChallenges.length}</span>
                      </span>
                    )}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* === TAB 1: HALL, CHAT, JOIN REQUESTS & ROSTER === */}
          {hallTab === 'hall' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Guild Feed & Join Requests */}
              <div className="lg:col-span-5 space-y-4">
                {isOfficerRole(myMember?.role) && myGuild.joinRequests.length > 0 && (
                  <div className="rounded-2xl bg-[var(--cf-surface)] border border-amber-400/45 p-4 space-y-3">
                    <h3 className="text-sm font-bold text-amber-200 flex items-center gap-2">
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Join Requests ({myGuild.joinRequests.length})</span>
                    </h3>
                    <div className="space-y-2">
                      {myGuild.joinRequests.map((req) => (
                        <div
                          key={req.playerUid}
                          className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {req.name}{' '}
                              <code className="text-[10px] text-amber-300">{req.playerUid}</code>
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">{req.message}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleResolveJoinRequest(req.playerUid, true)}
                              aria-label={`Accept ${req.name}`}
                              className="min-h-[32px] px-2.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleResolveJoinRequest(req.playerUid, false)}
                              aria-label={`Decline ${req.name}`}
                              className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-semibold hover:bg-rose-500 hover:text-white cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 space-y-3">
                  <h3 className="text-sm font-bold text-white">Guild Hall Feed &amp; Chat</h3>
                  <form onSubmit={handleSendChat} className="flex gap-2">
                    <input
                      type="text"
                      maxLength={180}
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Send a message to your Guild..."
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={busy || !chatText.trim()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                    >
                      Send
                    </button>
                  </form>

                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {myGuild.feed.map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-xl border px-3 py-2 text-xs space-y-0.5 ${
                          entry.kind === 'war'
                            ? 'bg-rose-950/35 border-rose-400/35 text-rose-100'
                            : entry.kind === 'treasury'
                              ? 'bg-amber-950/30 border-amber-400/30 text-amber-100'
                              : entry.kind === 'system'
                                ? 'bg-sky-950/30 border-sky-400/25 text-sky-100'
                                : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-amber-300">
                            {entry.senderName}
                            {entry.senderRole ? ` · ${GUILD_ROLE_LABELS[entry.senderRole]}` : ''}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {new Date(entry.createdAtMs).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="break-words leading-relaxed">{entry.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Member Roster */}
              <div className="lg:col-span-7 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    Guild Roster ({myGuild.members.length}/{getGuildLevelDef(myGuild.level).maxMembers})
                  </h3>
                  <span className="text-[11px] text-slate-400">Sorted by Rank &amp; War Score</span>
                </div>

                <div className="space-y-2">
                  {[...myGuild.members]
                    .sort(
                      (a, b) =>
                        getRoleRank(b.role) - getRoleRank(a.role) ||
                        b.warPoints - a.warPoints ||
                        b.donatedCoins - a.donatedCoins
                    )
                    .map((m) => {
                      const isSelf = m.playerUid.toUpperCase() === playerUid.toUpperCase();
                      const canManage =
                        myMember &&
                        !isSelf &&
                        isLeadershipRole(myMember.role) &&
                        getRoleRank(myMember.role) > getRoleRank(m.role);

                      return (
                        <div
                          key={m.playerUid}
                          className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            isSelf
                              ? 'bg-amber-500/10 border-amber-400/45'
                              : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)]'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {m.role === 'leader' && (
                                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                              )}
                              <span className="text-xs sm:text-sm font-bold text-white truncate">
                                {m.name}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  m.role === 'leader'
                                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                    : m.role === 'co_leader'
                                      ? 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/35'
                                      : m.role === 'elder'
                                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                                        : 'bg-white/5 text-slate-300 border border-white/10'
                                }`}
                              >
                                {GUILD_ROLE_LABELS[m.role]}
                              </span>
                              <code className="text-[10px] text-slate-400">{m.playerUid}</code>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400">
                              <span className="text-amber-300">{m.donatedCoins}G Donated</span>
                              <span className="text-sky-300">{m.donatedShards}S Donated</span>
                              <span className="text-rose-300">
                                {m.warStars}★ ({m.warPoints} War Pts)
                              </span>
                            </div>
                          </div>

                          {canManage && (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <select
                                aria-label={`Change role for ${m.name}`}
                                value={m.role}
                                disabled={busy}
                                onChange={(e) =>
                                  void handleMemberRoleAction(
                                    m.playerUid,
                                    'set_role',
                                    e.target.value as GuildRole
                                  )
                                }
                                className="min-h-[32px] px-2 rounded-lg bg-[#0D1320] border border-white/15 text-[11px] text-white"
                              >
                                {myMember?.role === 'leader' && (
                                  <option value="co_leader">Co-Leader</option>
                                )}
                                <option value="elder">Elder</option>
                                <option value="member">Member</option>
                              </select>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleMemberRoleAction(m.playerUid, 'kick')}
                                aria-label={`Remove ${m.name} from Guild`}
                                className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <UserX className="w-3 h-3" aria-hidden="true" />
                                <span>Kick</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {/* === TAB 2: GUILD TREASURY (COINS & SHARDS DONATIONS + GUILD LEVEL UPGRADES) === */}
          {hallTab === 'treasury' && (() => {
            const curLv = getGuildLevelDef(myGuild.level);
            const nextLv = myGuild.level < MAX_GUILD_LEVEL ? getGuildLevelDef(myGuild.level + 1) : null;
            const canAffordUpgrade =
              nextLv !== null &&
              myGuild.treasury.coins >= curLv.upgradeCostCoins &&
              myGuild.treasury.shards >= curLv.upgradeCostShards;

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-4">
                  {/* Treasury Vault & Level Upgrade */}
                  <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-base font-bold text-white flex items-center gap-2">
                        <Coins className="w-5 h-5 text-amber-400" aria-hidden="true" />
                        <span>Guild Treasury Vault</span>
                      </h3>
                      <span className="text-xs text-slate-400 font-mono tabular-nums">
                        Lifetime Donated: {myGuild.treasury.totalCoinsDonated}G · {myGuild.treasury.totalShardsDonated}S
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/35 p-4">
                        <div className="text-xs text-amber-200/80 font-semibold flex items-center gap-1.5">
                          <Coins className="w-4 h-4 text-amber-400" aria-hidden="true" />
                          <span>Treasury Coins</span>
                        </div>
                        <div className="font-mono tabular-nums text-2xl font-bold text-amber-300 mt-1">
                          {myGuild.treasury.coins}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-sky-400/35 p-4">
                        <div className="text-xs text-sky-200/80 font-semibold flex items-center gap-1.5">
                          <Gem className="w-4 h-4 text-sky-400" aria-hidden="true" />
                          <span>Treasury Shards</span>
                        </div>
                        <div className="font-mono tabular-nums text-2xl font-bold text-sky-300 mt-1">
                          {myGuild.treasury.shards}
                        </div>
                      </div>
                    </div>

                    {/* Level Progression */}
                    {nextLv ? (
                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-white/10 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">
                              Upgrade to Guild Level {nextLv.level}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Unlocks {nextLv.maxMembers} Members · +{nextLv.bonusWinGold} Win Gold · War Payout ×{nextLv.warRewardMultiplier}
                            </div>
                          </div>
                          {isLeadershipRole(myMember?.role) && (
                            <button
                              type="button"
                              disabled={busy || !canAffordUpgrade}
                              onClick={() => void handleUpgradeGuild()}
                              className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
                              <span>Upgrade Level</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                          <div className="space-y-1">
                            <div className="flex justify-between text-amber-200">
                              <span>Coins Goal</span>
                              <span>
                                {Math.min(myGuild.treasury.coins, curLv.upgradeCostCoins)} / {curLv.upgradeCostCoins}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                              <div
                                className="h-full bg-amber-400 transition-all"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (myGuild.treasury.coins / Math.max(1, curLv.upgradeCostCoins)) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="flex justify-between text-sky-200">
                              <span>Shards Goal</span>
                              <span>
                                {Math.min(myGuild.treasury.shards, curLv.upgradeCostShards)} / {curLv.upgradeCostShards}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                              <div
                                className="h-full bg-sky-400 transition-all"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (myGuild.treasury.shards / Math.max(1, curLv.upgradeCostShards)) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 p-3.5 text-xs font-semibold text-amber-200">
                        Max Guild Level ({MAX_GUILD_LEVEL}) Reached! Your Treasury fuels Royal War Chests.
                      </div>
                    )}
                  </div>

                  {/* Donate Box */}
                  <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        Donate to Guild Treasury
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-slate-300">
                        Your Wallet: <strong className="text-amber-300">{playerGold}G</strong> ·{' '}
                        <strong className="text-sky-300">{playerShards}S</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy || playerGold < 100}
                        onClick={() => void handleDonateTreasury(100, 0)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 disabled:opacity-45 cursor-pointer"
                      >
                        +100 Coins
                      </button>
                      <button
                        type="button"
                        disabled={busy || playerGold < 250}
                        onClick={() => void handleDonateTreasury(250, 0)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 disabled:opacity-45 cursor-pointer"
                      >
                        +250 Coins
                      </button>
                      <button
                        type="button"
                        disabled={busy || playerShards < 50}
                        onClick={() => void handleDonateTreasury(0, 50)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-xs font-bold text-sky-200 hover:bg-sky-400 hover:text-slate-950 disabled:opacity-45 cursor-pointer"
                      >
                        +50 Shards
                      </button>
                      <button
                        type="button"
                        disabled={busy || playerGold < 100 || playerShards < 50}
                        onClick={() => void handleDonateTreasury(100, 50)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-xs font-bold text-emerald-200 hover:bg-emerald-400 hover:text-slate-950 disabled:opacity-45 cursor-pointer"
                      >
                        +100G &amp; +50S Bundle
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/10">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Custom Coins</label>
                        <input
                          type="number"
                          min={0}
                          max={25000}
                          value={donateCoinsInput}
                          onChange={(e) => setDonateCoinsInput(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] font-mono text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Custom Shards</label>
                        <input
                          type="number"
                          min={0}
                          max={25000}
                          value={donateShardsInput}
                          onChange={(e) => setDonateShardsInput(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] font-mono text-xs text-white"
                        />
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleDonateTreasury(
                              Number(donateCoinsInput) || 0,
                              Number(donateShardsInput) || 0
                            )
                          }
                          className="w-full min-h-[40px] px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 cursor-pointer"
                        >
                          Donate Custom
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Top Treasury Donors */}
                <div className="lg:col-span-5 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-5 space-y-3">
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    <span>Top Treasury Contributors</span>
                  </h3>
                  <div className="space-y-2">
                    {[...myGuild.members]
                      .sort(
                        (a, b) =>
                          b.donatedCoins + b.donatedShards * 2 - (a.donatedCoins + a.donatedShards * 2)
                      )
                      .map((m, idx) => (
                        <div
                          key={m.playerUid}
                          className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-amber-300 w-5">
                              #{idx + 1}
                            </span>
                            <span className="font-bold text-white truncate">{m.name}</span>
                          </div>
                          <div className="font-mono tabular-nums text-[11px] shrink-0">
                            <span className="text-amber-300">{m.donatedCoins}G</span>{' '}
                            <span className="text-slate-500">·</span>{' '}
                            <span className="text-sky-300">{m.donatedShards}S</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* === TAB 3: 24-HOUR GUILD WARS === */}
          {hallTab === 'war' && (
            <div className="space-y-5">
              {activeWar ? (
                (() => {
                  const isChallenger = activeWar.challenger.guildId === myGuild.guildId;
                  const ourSide = isChallenger ? activeWar.challenger : activeWar.opponent;
                  const enemySide = isChallenger ? activeWar.opponent : activeWar.challenger;
                  const totalPts = Math.max(1, ourSide.points + enemySide.points);
                  const ourPct = Math.round((ourSide.points / totalPts) * 100);
                  const remainingMs = Math.max(0, activeWar.endsAtMs - nowMs);
                  const ourWarriors = Object.values(ourSide.contributors).sort(
                    (a, b) => b.points - a.points || b.stars - a.stars
                  );
                  const enemyWarriors = Object.values(enemySide.contributors).sort(
                    (a, b) => b.points - a.points || b.stars - a.stars
                  );

                  return (
                    <div className="space-y-4">
                      <div className="rounded-2xl bg-[var(--cf-surface)] border border-rose-400/40 p-4 sm:p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="inline-flex items-center gap-2 text-xs font-bold text-rose-200">
                            <Swords className="w-4 h-4 text-rose-400" aria-hidden="true" />
                            <span>Guild War in Progress (Live PvP Clash)</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="px-3 py-1 rounded-lg bg-[var(--cf-surface-deep)] border border-amber-400/40 font-mono tabular-nums text-xs font-bold text-amber-300 inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{formatWarCountdown(remainingMs)} remaining</span>
                            </div>
                            {isLeadershipRole(myMember?.role) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleStopGuildWar()}
                                className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold hover:bg-rose-500 hover:text-white cursor-pointer"
                              >
                                Stop / Surrender
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Treasury War Pot Banner */}
                        <div className="rounded-xl bg-gradient-to-r from-amber-500/15 via-yellow-500/20 to-amber-500/15 border border-amber-400/50 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
                              <Trophy className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                                Total Treasury War Pot
                              </div>
                              <div className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                                <span className="text-amber-300">💰 {activeWar.totalPotCoins.toLocaleString()} Coins</span>
                                {activeWar.totalPotShards > 0 && (
                                  <span className="text-sky-300">· 🔷 {activeWar.totalPotShards.toLocaleString()} Shards</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right text-[11px] font-semibold text-amber-200">
                            🏆 Winner takes the entire Pot into their Guild Treasury!
                          </div>
                        </div>

                        {/* Clash Scoreboard */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-emerald-400/35 p-4 flex items-center gap-3">
                            <GuildCrest crestId={ourSide.crestId} size="md" />
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] text-emerald-300 font-bold">
                                [{ourSide.guildTag}] · Lv.{ourSide.guildLevel}
                              </div>
                              <div className="text-sm font-bold text-white truncate">
                                {ourSide.guildName}
                              </div>
                              <div className="font-mono tabular-nums text-xs text-amber-300 mt-1">
                                {ourSide.stars}★ · {ourSide.points} Pts ({ourSide.battlesWon} Wins)
                              </div>
                            </div>
                          </div>

                          <div className="text-center space-y-2">
                            <div
                              style={{ fontFamily: 'var(--font-display)' }}
                              className="text-xl font-bold text-amber-300"
                            >
                              {ourSide.stars} ★ — ★ {enemySide.stars}
                            </div>
                            <div className="h-3 rounded-full bg-rose-950 border border-white/15 overflow-hidden flex">
                              <div
                                className="h-full bg-emerald-400 transition-all"
                                style={{ width: `${ourSide.points + enemySide.points === 0 ? 50 : ourPct}%` }}
                              />
                              <div
                                className="h-full bg-rose-500 transition-all flex-1"
                              />
                            </div>
                            <div className="text-[11px] text-slate-300">
                              Member Win Bonus: <strong className="text-amber-300">{activeWar.winCoinsPerMember}G</strong> &amp;{' '}
                              <strong className="text-sky-300">{activeWar.winShardsPerMember}S</strong>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-rose-400/35 p-4 flex items-center gap-3">
                            <GuildCrest crestId={enemySide.crestId} size="md" />
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] text-rose-300 font-bold">
                                [{enemySide.guildTag}] · Lv.{enemySide.guildLevel}{' '}
                                {enemySide.isNpc ? '· NPC Rival' : '· Live Guild'}
                              </div>
                              <div className="text-sm font-bold text-white truncate">
                                {enemySide.guildName}
                              </div>
                              <div className="font-mono tabular-nums text-xs text-rose-200 mt-1">
                                {enemySide.stars}★ · {enemySide.points} Pts ({enemySide.battlesWon} Wins)
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                          <p className="text-xs text-slate-300">
                            ⚔️ Win <strong>Live Guild vs Guild PvP matches</strong> before the clock hits zero to score 3★ Stars and 45 War Points! (Special and holiday cards prohibited).
                          </p>
                          <button
                            type="button"
                            onClick={onGoToBattle}
                            className="min-h-[42px] px-5 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-300 inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-amber-950/30"
                          >
                            <Swords className="w-4 h-4" aria-hidden="true" />
                            <span>Battle in Live PvP</span>
                          </button>
                        </div>
                      </div>

                      {/* Contributors Side-by-Side */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 space-y-2.5">
                          <h4 className="text-xs sm:text-sm font-bold text-emerald-300">
                            {ourSide.guildName} Top Warriors
                          </h4>
                          {ourWarriors.length === 0 ? (
                            <p className="text-xs text-slate-400 py-3">
                              No PvP duels won yet—win your first match to claim the lead!
                            </p>
                          ) : (
                            ourWarriors.map((c) => (
                              <div
                                key={c.playerUid}
                                className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3 py-2 flex items-center justify-between text-xs"
                              >
                                <span className="font-bold text-white truncate">{c.name}</span>
                                <span className="font-mono tabular-nums text-amber-300">
                                  {c.stars}★ · {c.points} pts ({c.wins}W)
                                </span>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 space-y-2.5">
                          <h4 className="text-xs sm:text-sm font-bold text-rose-300">
                            {enemySide.guildName} Top Warriors
                          </h4>
                          {enemyWarriors.length === 0 ? (
                            <p className="text-xs text-slate-400 py-3">
                              Rival Guild is preparing their opening assault...
                            </p>
                          ) : (
                            enemyWarriors.map((c) => (
                              <div
                                key={c.playerUid}
                                className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3 py-2 flex items-center justify-between text-xs"
                              >
                                <span className="font-bold text-white truncate">{c.name}</span>
                                <span className="font-mono tabular-nums text-rose-200">
                                  {c.stars}★ · {c.points} pts ({c.wins}W)
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="space-y-5">
                  {/* === INCOMING WAR CHALLENGES (WAR MAIL / INVITATIONS) === */}
                  {snapshot.incomingChallenges.length > 0 && (
                    <div className="rounded-2xl bg-[var(--cf-surface)] border-2 border-amber-400/70 p-4 sm:p-6 space-y-4 shadow-xl shadow-amber-950/25">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <div className="flex items-center gap-2">
                          <Mail className="w-5 h-5 text-amber-400 animate-bounce" aria-hidden="true" />
                          <h3 className="text-base sm:text-lg font-bold text-white">
                            Incoming War Challenges ({snapshot.incomingChallenges.length})
                          </h3>
                        </div>
                        <span className="text-xs text-amber-300 font-semibold">
                          War Mail · Leader or Co-Leader Action
                        </span>
                      </div>

                      <div className="space-y-3">
                        {snapshot.incomingChallenges.map((ch) => {
                          const canMatch =
                            myGuild.treasury.coins >= ch.wagerCoins &&
                            myGuild.treasury.shards >= ch.wagerShards;
                          const remainingMs = Math.max(0, ch.expiresAtMs - nowMs);
                          const totalPotCoins = ch.wagerCoins * 2;
                          const totalPotShards = ch.wagerShards * 2;

                          return (
                            <div
                              key={ch.challengeId}
                              className="rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/40 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <GuildCrest crestId={ch.fromCrestId} size="md" />
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-xs font-bold text-amber-300">
                                        [{ch.fromGuildTag}]
                                      </span>
                                      <span className="text-sm font-bold text-white">
                                        {ch.fromGuildName}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-400">
                                      Challenged by Leader <strong className="text-slate-200">{ch.fromLeaderName}</strong> · War Duration: <span className="text-amber-200 font-bold">{ch.durationHours}h</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right">
                                  <div className="text-xs text-slate-300">Matching Stake Required:</div>
                                  <div className="text-sm font-bold text-amber-300 font-mono">
                                    💰 {ch.wagerCoins.toLocaleString()} Coins
                                    {ch.wagerShards > 0 && <span className="text-sky-300"> · 🔷 {ch.wagerShards} Shards</span>}
                                  </div>
                                  <div className="text-[11px] text-emerald-400 font-semibold">
                                    Total Pot: 💰 {totalPotCoins.toLocaleString()} Coins
                                  </div>
                                </div>
                              </div>

                              {!canMatch && (
                                <div className="rounded-lg bg-rose-950/60 border border-rose-400/40 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" aria-hidden="true" />
                                  <span>
                                    Your Treasury only has 💰{myGuild.treasury.coins.toLocaleString()} Coins. You need 💰{ch.wagerCoins.toLocaleString()} Coins to match this stake. Have members donate to accept!
                                  </span>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                                <div className="text-[11px] text-slate-400 font-mono">
                                  Expires in {formatWarCountdown(remainingMs)}
                                </div>

                                {isLeadershipRole(myMember?.role) ? (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={busy || !canMatch}
                                      onClick={() => void handleRespondChallenge(ch.challengeId, 'accept')}
                                      className="min-h-[36px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-md"
                                    >
                                      <Check className="w-4 h-4" aria-hidden="true" />
                                      <span>Accept &amp; Match Stake ({ch.wagerCoins.toLocaleString()}G)</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleRespondChallenge(ch.challengeId, 'decline')}
                                      className="min-h-[36px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-400/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <X className="w-4 h-4" aria-hidden="true" />
                                      <span>Reject</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-xs text-slate-400 italic">
                                    Only Guild Leader or Co-Leader can accept or reject war challenges.
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* === OUTGOING PENDING WAR CHALLENGE === */}
                  {snapshot.outgoingChallenge && (
                    <div className="rounded-2xl bg-[var(--cf-surface)] border border-sky-400/40 p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-5 h-5 text-sky-400 animate-spin" aria-hidden="true" />
                          <h4 className="text-sm sm:text-base font-bold text-white">
                            Outgoing War Challenge Awaiting Response
                          </h4>
                        </div>
                        <span className="text-xs font-mono text-sky-300">
                          Pending rival Guild officer acceptance
                        </span>
                      </div>

                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <GuildCrest crestId={snapshot.outgoingChallenge.toCrestId} size="md" />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-sky-300">
                                [{snapshot.outgoingChallenge.toGuildTag}]
                              </span>
                              <span className="text-sm font-bold text-white">
                                {snapshot.outgoingChallenge.toGuildName}
                              </span>
                            </div>
                            <div className="text-xs text-slate-300 mt-0.5">
                              Escrowed Treasury Wager: <strong className="text-amber-300 font-mono">💰 {snapshot.outgoingChallenge.wagerCoins.toLocaleString()} Coins</strong>
                              {snapshot.outgoingChallenge.wagerShards > 0 && (
                                <span> · <strong className="text-sky-300 font-mono">🔷 {snapshot.outgoingChallenge.wagerShards} Shards</strong></span>
                              )}
                              <span className="text-slate-400"> · Duration: {snapshot.outgoingChallenge.durationHours}h</span>
                            </div>
                          </div>
                        </div>

                        {isLeadershipRole(myMember?.role) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRespondChallenge(snapshot.outgoingChallenge!.challengeId, 'cancel')}
                            className="min-h-[34px] px-3.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-400/40 text-xs font-bold cursor-pointer transition-colors"
                          >
                            Cancel Challenge &amp; Refund Wager
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* === CHALLENGE RIVAL GUILD PANEL (TREASURY WAGER) === */}
                  {!snapshot.outgoingChallenge && (
                    <div className="rounded-2xl bg-[var(--cf-surface)] border border-rose-400/35 p-4 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                            <Swords className="w-5 h-5 text-rose-400" aria-hidden="true" />
                            <span>Challenge a Rival Guild (Treasury Wager)</span>
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-300">
                            Wager funds from your Guild Treasury to challenge a rival Guild. The rival matches your wager upon accepting. Winner takes the entire Treasury Pot!
                          </p>
                        </div>

                        <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/40 px-3.5 py-2 text-right">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Available Guild Treasury</div>
                          <div className="text-sm font-mono font-bold text-amber-300">
                            💰 {myGuild.treasury.coins.toLocaleString()} Coins · 🔷 {myGuild.treasury.shards.toLocaleString()} Shards
                          </div>
                        </div>
                      </div>

                      {/* 1. Target Rival Guild Selector */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-200">
                          1. Select Rival Guild to Challenge
                        </label>
                        {eligibleRivalGuilds.length === 0 ? (
                          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-4 text-xs text-slate-400">
                            No rival Guilds found yet. When other players create or register Guilds, they will appear here!
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                            {eligibleRivalGuilds.map((g) => {
                              const selected = challengeTargetGuildId === g.guildId;
                              const inWar = g.inWar;

                              return (
                                <button
                                  key={g.guildId}
                                  type="button"
                                  disabled={inWar}
                                  onClick={() => setChallengeTargetGuildId(g.guildId)}
                                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                                    inWar
                                      ? 'opacity-40 bg-[var(--cf-surface-deep)] border-[var(--cf-border)] cursor-not-allowed'
                                      : selected
                                        ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400'
                                        : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-amber-400/40'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <GuildCrest crestId={g.crestId} size="sm" />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between">
                                        <span className="font-mono text-xs font-bold text-amber-300">[{g.tag}]</span>
                                        <span className="text-[10px] text-slate-400">Lv.{g.level}</span>
                                      </div>
                                      <div className="text-xs font-bold text-white truncate">{g.name}</div>
                                      <div className="text-[10px] text-slate-400 flex items-center justify-between mt-0.5">
                                        <span>Treasury: 💰{g.treasuryCoins.toLocaleString()}</span>
                                        {inWar && <span className="text-rose-400 font-bold">In War</span>}
                                      </div>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 2. Treasury Wager Inputs */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-semibold text-slate-200">
                            2. Choose Treasury Coins Wager (Funds Escrowed upon Sending)
                          </label>
                          <span className="text-xs text-amber-300 font-mono">
                            Max: {myGuild.treasury.coins.toLocaleString()} Coins
                          </span>
                        </div>

                        {/* Quick Presets */}
                        <div className="flex flex-wrap gap-2">
                          {[100, 500, 1000, 5000, 10000].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              disabled={myGuild.treasury.coins < amt}
                              onClick={() => setChallengeWagerCoins(String(amt))}
                              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer ${
                                challengeWagerCoins === String(amt)
                                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                                  : 'bg-[var(--cf-surface-deep)] text-slate-200 border-[var(--cf-border)] hover:border-amber-400/40 disabled:opacity-40'
                              }`}
                            >
                              💰 {amt.toLocaleString()}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={myGuild.treasury.coins === 0}
                            onClick={() => setChallengeWagerCoins(String(myGuild.treasury.coins))}
                            className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40 hover:bg-amber-500/30 cursor-pointer"
                          >
                            MAX (💰 {myGuild.treasury.coins.toLocaleString()})
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">Custom Coins Wager</label>
                            <input
                              type="number"
                              min="0"
                              max={myGuild.treasury.coins}
                              value={challengeWagerCoins}
                              onChange={(e) => setChallengeWagerCoins(e.target.value)}
                              className="w-full rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2 text-sm text-white font-mono focus:border-amber-400 outline-none"
                              placeholder="Coins to wager..."
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">War Duration</label>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setChallengeDurationHours(24)}
                                className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                  challengeDurationHours === 24
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-[var(--cf-surface-deep)] text-slate-200 border-[var(--cf-border)]'
                                }`}
                              >
                                24 Hours (Standard)
                              </button>
                              <button
                                type="button"
                                onClick={() => setChallengeDurationHours(12)}
                                className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                  challengeDurationHours === 12
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-[var(--cf-surface-deep)] text-slate-200 border-[var(--cf-border)]'
                                }`}
                              >
                                12 Hours (Blitz)
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Pot Preview Box */}
                      <div className="rounded-xl bg-gradient-to-r from-amber-500/10 via-yellow-500/15 to-amber-500/10 border border-amber-400/40 p-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-200">
                          Projected Matched War Pot: <strong className="text-amber-300 font-mono text-sm">💰 {(Math.max(0, parseInt(challengeWagerCoins, 10) || 0) * 2).toLocaleString()} Coins</strong>
                        </div>
                        <div className="text-[11px] text-amber-200">
                          Winner takes all into their Guild Treasury upon victory!
                        </div>
                      </div>

                      {/* Action Button */}
                      {isLeadershipRole(myMember?.role) ? (
                        <button
                          type="button"
                          disabled={busy || !challengeTargetGuildId || (parseInt(challengeWagerCoins, 10) || 0) > myGuild.treasury.coins}
                          onClick={() => void handleSendChallenge()}
                          className="min-h-[46px] px-6 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-lg shadow-rose-950/40"
                        >
                          <Swords className="w-4 h-4" aria-hidden="true" />
                          <span>{busy ? 'Sending War Challenge...' : 'Send Guild War Challenge (Wager Treasury Funds)'}</span>
                        </button>
                      ) : (
                        <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-white/10 px-4 py-3 text-xs text-slate-300">
                          Only Guild <strong>Leader</strong> or <strong>Co-Leader</strong> can challenge rival Guilds using Treasury funds. Ask an officer to challenge a rival!
                        </div>
                      )}
                    </div>
                  )}

                  {/* === WAR RULES & SCORING CARD === */}
                  <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-5 space-y-3">
                    <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-400" aria-hidden="true" />
                      <span>Guild War System &amp; Rules</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3 space-y-1">
                        <div className="font-bold text-amber-300 flex items-center gap-1.5">
                          <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Live Guild vs Guild PvP Only</span>
                        </div>
                        <p className="text-slate-300 text-[11px]">
                          Only real-time duels against players in live PvP battles score War Stars (+3★) and War Points (+45 Pts). Bot and singleplayer battles do not count.
                        </p>
                      </div>

                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3 space-y-1">
                        <div className="font-bold text-rose-300 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Special Cards Banned</span>
                        </div>
                        <p className="text-slate-300 text-[11px]">
                          Special cards and holiday event cards are strictly banned from Guild War decks. Tactical skill and fair duels only!
                        </p>
                      </div>

                      <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3 space-y-1">
                        <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                          <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Treasury Pot to the Victor</span>
                        </div>
                        <p className="text-slate-300 text-[11px]">
                          The winning Guild claims the entire matched Treasury War Pot directly into their Guild Treasury. Draw refunds both wagers.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Past War Log */}
              {snapshot.recentWars.length > 0 && (
                <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 sm:p-5 space-y-3">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    <span>Recent Guild Wars</span>
                  </h4>
                  <div className="space-y-2">
                    {snapshot.recentWars.map((w) => {
                      const isChallenger = w.challenger.guildId === myGuild.guildId;
                      const ours = isChallenger ? w.challenger : w.opponent;
                      const theirs = isChallenger ? w.opponent : w.challenger;
                      const won = w.winnerGuildId === myGuild.guildId;
                      const claimed =
                        w.claimedByUids.includes(playerUid) || claimedWarIds.includes(w.warId);

                      return (
                        <div
                          key={w.warId}
                          className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                won
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : w.winnerGuildId === null
                                    ? 'bg-amber-500/20 text-amber-200'
                                    : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {won ? 'Victory' : w.winnerGuildId === null ? 'Draw' : 'Defeat'}
                            </span>
                            <span className="font-bold text-white">
                              vs [{theirs.guildTag}] {theirs.guildName}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono tabular-nums text-amber-300">
                              {ours.stars}★ ({ours.points}) vs {theirs.stars}★ ({theirs.points})
                            </span>
                            {!claimed && w.status === 'completed' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleClaimWarReward(w)}
                                className="min-h-[30px] px-3 rounded-lg bg-amber-400 text-slate-950 font-bold text-[11px] hover:bg-amber-300 cursor-pointer"
                              >
                                Claim Reward
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
