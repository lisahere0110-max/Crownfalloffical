import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Crown,
  Megaphone,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  Radio,
} from 'lucide-react';
import {
  DISCORD_ANNOUNCEMENT_KEYS,
  DISCORD_CATEGORY_LABELS,
  DISCORD_CHANNEL_BY_KEY,
  DISCORD_OFFICIAL_CHANNELS,
  DISCORD_PANEL_TEMPLATES,
  type DiscordAnnouncementChannelKey,
  type DiscordChannelCategory,
  type DiscordChannelKey,
  type DiscordOfficialStatusResponse,
  type DiscordPanelKey,
} from '../shared/discordOfficial';

interface DiscordOfficialTabProps {
  adminToken: string | null;
  onStatusNotice: (notice: { kind: 'ok' | 'err'; text: string }) => void;
}

const CATEGORIES: DiscordChannelCategory[] = ['info', 'studio', 'premium'];

export const DiscordOfficialTab: React.FC<DiscordOfficialTabProps> = ({
  adminToken,
  onStatusNotice,
}) => {
  const [state, setState] = useState<DiscordOfficialStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [verifiedGuild, setVerifiedGuild] = useState<{
    name: string;
    memberCount: number | null;
  } | null>(null);

  // Local editable drafts
  const [channelDrafts, setChannelDrafts] = useState<Partial<Record<DiscordChannelKey, string>>>({});
  const [autoUpdateStatus, setAutoUpdateStatus] = useState(true);
  const [autoPostPremium, setAutoPostPremium] = useState(true);
  const [mirrorBroadcasts, setMirrorBroadcasts] = useState(false);

  // Announcement composer
  const [announceTarget, setAnnounceTarget] =
    useState<DiscordAnnouncementChannelKey>('announces');
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceVersion, setAnnounceVersion] = useState('');
  const [announceBody, setAnnounceBody] = useState('');

  // Editable panel drawer
  const [editingPanel, setEditingPanel] = useState<DiscordPanelKey | null>(null);
  const [panelTitleDraft, setPanelTitleDraft] = useState('');
  const [panelBodyDraft, setPanelBodyDraft] = useState('');

  const applyServerState = useCallback((next: DiscordOfficialStatusResponse) => {
    setState(next);
    setChannelDrafts({ ...next.config.channels });
    setAutoUpdateStatus(next.config.autoUpdateStatus);
    setAutoPostPremium(next.config.autoPostPremium);
    setMirrorBroadcasts(next.config.mirrorBroadcasts);
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken) h.Authorization = `Bearer ${adminToken}`;
    return h;
  }, [adminToken]);

  const loadStatus = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/discord-official', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Could not load Discord status.' });
        return;
      }
      applyServerState(data as DiscordOfficialStatusResponse);
    } catch {
      onStatusNotice({ kind: 'err', text: 'Network error loading Discord server status.' });
    } finally {
      setLoading(false);
    }
  }, [adminToken, applyServerState, onStatusNotice]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleVerify = async () => {
    if (!adminToken) return;
    setBusyAction('verify');
    try {
      const res = await fetch('/api/admin/discord-official/verify', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data?.state) applyServerState(data.state);
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Verification failed.' });
        return;
      }
      setVerifiedGuild(data.guild);
      onStatusNotice({
        kind: 'ok',
        text: `Connected to official server "${data.guild.name}".`,
      });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Unable to reach verification route.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAutoDetect = async () => {
    if (!adminToken) return;
    setBusyAction('detect');
    try {
      const res = await fetch('/api/admin/discord-official/auto-detect', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data?.state) applyServerState(data.state);
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Auto-detect failed.' });
        return;
      }
      onStatusNotice({
        kind: 'ok',
        text: `Matched ${data.matchedCount} of ${DISCORD_OFFICIAL_CHANNELS.length} channels automatically.`,
      });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Unable to auto-detect Discord channels.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveConfig = async () => {
    if (!adminToken) return;
    setBusyAction('save');
    try {
      const res = await fetch('/api/admin/discord-official/config', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          autoUpdateStatus,
          autoPostPremium,
          mirrorBroadcasts,
          channels: channelDrafts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Could not save Discord settings.' });
        return;
      }
      if (data?.state) applyServerState(data.state);
      onStatusNotice({ kind: 'ok', text: 'Saved official Discord server settings.' });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Network error saving Discord settings.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshLiveStatus = async () => {
    if (!adminToken) return;
    setBusyAction('status');
    try {
      const res = await fetch('/api/admin/discord-official/status/refresh', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data?.state) applyServerState(data.state);
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Status refresh failed.' });
        return;
      }
      onStatusNotice({
        kind: 'ok',
        text: data.edited
          ? 'Updated live status card in #game-status.'
          : 'Published live status card in #game-status.',
      });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Network error updating live status.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestPremium = async () => {
    if (!adminToken) return;
    setBusyAction('premium');
    try {
      const res = await fetch('/api/admin/discord-official/test-premium', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ displayName: 'Crownfall Preview' }),
      });
      const data = await res.json();
      if (data?.state) applyServerState(data.state);
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Test shoutout failed.' });
        return;
      }
      onStatusNotice({ kind: 'ok', text: 'Posted preview Premium shoutout in #premium-members.' });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Network error posting test shoutout.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    if (!announceTitle.trim() || !announceBody.trim()) {
      onStatusNotice({ kind: 'err', text: 'Enter both a title and message first.' });
      return;
    }
    setBusyAction('announce');
    try {
      const res = await fetch('/api/admin/discord-official/announcement', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          channelKey: announceTarget,
          title: announceTitle.trim(),
          version: announceVersion.trim(),
          message: announceBody.trim(),
        }),
      });
      const data = await res.json();
      if (data?.state) applyServerState(data.state);
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Could not post announcement.' });
        return;
      }
      setAnnounceTitle('');
      setAnnounceVersion('');
      setAnnounceBody('');
      onStatusNotice({
        kind: 'ok',
        text: `Posted to #${DISCORD_CHANNEL_BY_KEY[announceTarget].discordName}.`,
      });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Network error sending announcement.' });
    } finally {
      setBusyAction(null);
    }
  };

  const openPanelEditor = (key: DiscordPanelKey) => {
    const tpl = DISCORD_PANEL_TEMPLATES[key];
    setEditingPanel(key);
    setPanelTitleDraft(tpl.title);
    setPanelBodyDraft(tpl.description);
  };

  const handleSyncPanel = async (
    key: DiscordPanelKey,
    customTitle?: string,
    customDesc?: string
  ) => {
    if (!adminToken) return;
    setBusyAction(`panel:${key}`);
    try {
      const res = await fetch('/api/admin/discord-official/panel', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          panelKey: key,
          ...(customTitle ? { title: customTitle } : {}),
          ...(customDesc ? { description: customDesc } : {}),
        }),
      });
      const data = await res.json();
      if (data?.state) applyServerState(data.state);
      if (!res.ok) {
        onStatusNotice({ kind: 'err', text: data?.error || 'Panel sync failed.' });
        return;
      }
      setEditingPanel(null);
      onStatusNotice({
        kind: 'ok',
        text: data.edited
          ? `Updated #${DISCORD_CHANNEL_BY_KEY[key].discordName} panel in place.`
          : `Published #${DISCORD_CHANNEL_BY_KEY[key].discordName} panel.`,
      });
    } catch {
      onStatusNotice({ kind: 'err', text: 'Network error syncing panel.' });
    } finally {
      setBusyAction(null);
    }
  };

  if (!adminToken) {
    return (
      <div className="rounded-xl bg-[#0C111B] border border-white/10 p-6 text-center text-sm text-slate-300">
        Sign in to the Admin Console to manage your official Crownfall Support Discord server.
      </div>
    );
  }

  const ready = Boolean(state?.ready);

  return (
    <div className="space-y-6">
      {/* Header & Connection Check */}
      <div className="rounded-2xl bg-[#0C111B] border border-white/10 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Crownfall Support Server Controller</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Locked exclusively to your official server ID. Other Discord servers can never access or trigger these automations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleVerify()}
              disabled={busyAction !== null}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#161F31] border border-white/15 hover:border-amber-400/50 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${busyAction === 'verify' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Verify Connection</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAutoDetect()}
              disabled={busyAction !== null || !ready}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-400/45 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Auto-Detect Channels</span>
            </button>
          </div>
        </div>

        {/* Clean Unboxed Status Strip */}
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
          <span className={state?.botTokenConfigured ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
            Bot Token: {state?.botTokenConfigured ? 'Configured' : 'Missing in Secrets'}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className={state?.officialGuildIdConfigured ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
            Official Server ID:{' '}
            {state?.officialGuildIdConfigured ? state.officialGuildIdMasked : 'Missing in Secrets'}
          </span>
          {verifiedGuild && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-sky-300 font-semibold">
                {verifiedGuild.name}
                {verifiedGuild.memberCount !== null ? ` (${verifiedGuild.memberCount} members)` : ''}
              </span>
            </>
          )}
          {state && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-300">
                Players {state.liveStats.activePlayers} · Rooms {state.liveStats.activeRooms} · Wars{' '}
                {state.liveStats.activeGuildWars}
              </span>
            </>
          )}
        </div>

        {!ready && !loading && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Add <span className="font-semibold">DISCORD_BOT_TOKEN</span> and{' '}
              <span className="font-semibold">OFFICIAL_DISCORD_GUILD_ID</span> in{' '}
              <span className="font-semibold">Settings → Secrets</span>, then restart and click Verify Connection.
              Make sure the bot role has View Channel, Send Messages, and Embed Links permissions on your locked channels.
            </span>
          </div>
        )}
      </div>

      {/* Automations & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#0C111B] border border-white/10 p-4 sm:p-5 space-y-4">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Automatic Controls</span>
          </h4>

          <div className="space-y-3 text-xs sm:text-sm">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="font-semibold text-slate-100">Auto-update live status</p>
                <p className="text-xs text-slate-400">
                  Edits one clean message in #game-status every 3 minutes and whenever Maintenance changes.
                </p>
              </div>
              <input
                type="checkbox"
                checked={autoUpdateStatus}
                onChange={(e) => setAutoUpdateStatus(e.target.checked)}
                className="mt-1 w-4 h-4 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="font-semibold text-slate-100">Auto-announce new Premium members</p>
                <p className="text-xs text-slate-400">
                  Posts player name and Crownfall UID in #premium-members when you grant Premium (never emails).
                </p>
              </div>
              <input
                type="checkbox"
                checked={autoPostPremium}
                onChange={(e) => setAutoPostPremium(e.target.checked)}
                className="mt-1 w-4 h-4 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="font-semibold text-slate-100">Mirror in-game broadcast banner</p>
                <p className="text-xs text-slate-400">
                  Also sends new in-game Admin announcements straight into #announces.
                </p>
              </div>
              <input
                type="checkbox"
                checked={mirrorBroadcasts}
                onChange={(e) => setMirrorBroadcasts(e.target.checked)}
                className="mt-1 w-4 h-4 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => void handleRefreshLiveStatus()}
              disabled={busyAction !== null || !ready}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Update Status Now</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestPremium()}
              disabled={busyAction !== null || !ready}
              className="min-h-[38px] px-3.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/40 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Send Test Shoutout</span>
            </button>
          </div>

          {state?.config.lastStatusUpdateMs && (
            <p className="text-[11px] tabular-nums text-slate-400">
              Last status sync: {new Date(state.config.lastStatusUpdateMs).toLocaleString()}
            </p>
          )}
        </div>

        {/* Announcement & Changelog Publisher */}
        <form
          onSubmit={handleSendAnnouncement}
          className="rounded-2xl bg-[#0C111B] border border-white/10 p-4 sm:p-5 space-y-3"
        >
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Post Announcement or Changelog</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={announceTarget}
              onChange={(e) => setAnnounceTarget(e.target.value as DiscordAnnouncementChannelKey)}
              className="min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400"
            >
              {DISCORD_ANNOUNCEMENT_KEYS.map((key) => (
                <option key={key} value={key}>
                  #{DISCORD_CHANNEL_BY_KEY[key].discordName}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={40}
              value={announceVersion}
              onChange={(e) => setAnnounceVersion(e.target.value)}
              placeholder="Optional version (e.g. v1.4)"
              className="min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <input
            type="text"
            maxLength={200}
            value={announceTitle}
            onChange={(e) => setAnnounceTitle(e.target.value)}
            placeholder="Headline (e.g. Guild War Treasury Update)"
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#151D2E] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />

          <textarea
            rows={4}
            maxLength={3500}
            value={announceBody}
            onChange={(e) => setAnnounceBody(e.target.value)}
            placeholder="Write your update notes here (supports Discord markdown)..."
            className="w-full p-3 rounded-xl bg-[#151D2E] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />

          <button
            type="submit"
            disabled={busyAction !== null || !ready}
            className="min-h-[40px] w-full px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] hover:bg-[var(--cf-primary-hover)] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Send to #{DISCORD_CHANNEL_BY_KEY[announceTarget].discordName}</span>
          </button>
        </form>
      </div>

      {/* Channel Directory & One-Click Panel Sync */}
      <div className="rounded-2xl bg-[#0C111B] border border-white/10 p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-white">Channel Mapping &amp; Official Panels</h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Turn on Discord Developer Mode, right-click a channel, and choose Copy Channel ID — or click Auto-Detect Channels above.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveConfig()}
            disabled={busyAction !== null}
            className="min-h-[38px] px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] hover:bg-[var(--cf-primary-hover)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Channel Settings</span>
          </button>
        </div>

        <div className="space-y-5">
          {CATEGORIES.map((cat) => {
            const items = DISCORD_OFFICIAL_CHANNELS.filter((c) => c.category === cat);
            return (
              <div key={cat} className="space-y-2.5">
                <h5 className="text-xs font-bold text-amber-300 border-b border-white/10 pb-1.5">
                  {DISCORD_CATEGORY_LABELS[cat]}
                </h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map((meta) => {
                    const panelKey = meta.isPanel ? (meta.key as DiscordPanelKey) : null;
                    const hasSynced = panelKey ? Boolean(state?.config.panelMessageIds[panelKey]) : false;
                    const isStatusChannel = meta.key === 'gameStatus';
                    const statusSynced = isStatusChannel && Boolean(state?.config.statusMessageId);

                    return (
                      <div
                        key={meta.key}
                        className="rounded-xl bg-[#131A29] border border-white/10 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              #{meta.discordName}
                            </p>
                            <p className="text-[11px] text-slate-400">{meta.purpose}</p>
                          </div>
                          {(hasSynced || statusSynced) && (
                            <span className="text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              Synced
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={channelDrafts[meta.key] ?? ''}
                            onChange={(e) =>
                              setChannelDrafts((prev) => ({
                                ...prev,
                                [meta.key]: e.target.value.replace(/[^\d]/g, '').slice(0, 22),
                              }))
                            }
                            placeholder="Paste channel ID (17–20 digits)"
                            className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg bg-[#0B101A] border border-white/10 text-xs tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                          />
                          {panelKey && (
                            <button
                              type="button"
                              disabled={busyAction !== null || !ready || !state?.config.channels[panelKey]}
                              onClick={() => openPanelEditor(panelKey)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-sky-500/15 border border-sky-400/35 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                            >
                              {hasSynced ? 'Edit Panel' : 'Publish'}
                            </button>
                          )}
                        </div>

                        {panelKey && editingPanel === panelKey && (
                          <div className="pt-2 border-t border-white/10 space-y-2">
                            <input
                              type="text"
                              maxLength={200}
                              value={panelTitleDraft}
                              onChange={(e) => setPanelTitleDraft(e.target.value)}
                              className="w-full min-h-[34px] px-2.5 rounded-lg bg-[#0B101A] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                            <textarea
                              rows={3}
                              maxLength={3500}
                              value={panelBodyDraft}
                              onChange={(e) => setPanelBodyDraft(e.target.value)}
                              className="w-full p-2.5 rounded-lg bg-[#0B101A] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingPanel(null)}
                                className="min-h-[32px] px-3 rounded-lg text-[11px] text-slate-400 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() =>
                                  void handleSyncPanel(panelKey, panelTitleDraft, panelBodyDraft)
                                }
                                className="min-h-[32px] px-3 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-bold hover:bg-amber-300 cursor-pointer disabled:opacity-50"
                              >
                                {hasSynced ? 'Update in Place' : 'Publish Panel'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Bot Activity Log */}
      {state && state.config.recentLogs.length > 0 && (
        <div className="rounded-2xl bg-[#0C111B] border border-white/10 p-4 sm:p-5 space-y-2.5">
          <h4 className="text-sm font-bold text-white">Recent Discord Bot Activity</h4>
          <div className="divide-y divide-white/5 max-h-56 overflow-y-auto pr-1">
            {state.config.recentLogs.map((entry) => (
              <div
                key={entry.id}
                className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex flex-wrap items-center gap-x-2">
                  <span
                    className={`font-semibold ${entry.ok ? 'text-emerald-300' : 'text-rose-300'}`}
                  >
                    {entry.ok ? 'Done' : 'Error'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-semibold text-white">{entry.action}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-300">{entry.summary}</span>
                </div>
                <span className="text-[11px] tabular-nums text-slate-500 shrink-0">
                  {new Date(entry.atMs).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
