import React, { useState } from 'react';
import { Award, CheckCircle2, Coins, Gem, ShieldCheck, Copy, Check, KeyRound, Gift, Clock, Bug, Flag, Scale, Crown } from 'lucide-react';
import {
  BOT_CHALLENGERS,
  QUEST_LIST,
  getDuelistRank,
} from '../shared/cards';
import {
  CHRISTMAS_EVENT_REWARD_GOLD,
  CHRISTMAS_EVENT_REWARD_SHARDS,
  CHRISTMAS_EVENT_TASKS,
  getChristmasEventCountdown,
  isChristmasEventActive,
  isChristmasEventComplete,
} from '../shared/seasonal';
import {
  DAILY_REWARD_GOLD,
  DAILY_REWARD_SHARDS,
  PlayerSave,
  canClaimDailyReward,
} from '../lib/storage';
import { soundFx } from '../lib/audio';
import { type TicketCategory } from '../shared/moderation';

interface QuestsHubProps {
  save: PlayerSave;
  onClaimQuest: (questId: string, gold: number, shards: number) => void;
  onClaimChristmasEvent?: () => void;
  christmasEventActive?: boolean;
  onClaimDailyReward?: () => void;
  onRedeemCode: (codeId: string, gold: number, shards: number) => boolean;
  onRenamePlayer: (nextName: string) => void;
  onOpenSupport?: (tab: TicketCategory) => void;
  onOpenProfile?: () => void;
}

export const QuestsHub: React.FC<QuestsHubProps> = ({
  save,
  onClaimQuest,
  onClaimChristmasEvent,
  christmasEventActive,
  onClaimDailyReward,
  onRedeemCode,
  onRenamePlayer,
  onOpenSupport,
  onOpenProfile,
}) => {
  const [nameInput, setNameInput] = useState(save.playerName);
  const [uidCopied, setUidCopied] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [codeFeedback, setCodeFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );
  const rank = getDuelistRank(save.xp);
  const xpPct = rank.level >= 5 ? 100 : Math.min(100, Math.round((save.xp / rank.nextXp) * 100));

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(save.playerUid).catch(() => {});
    setUidCopied(true);
    setTimeout(() => setUidCopied(false), 1800);
  };

  const handleRedeemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = codeInput.trim();
    if (!trimmed || redeeming) return;
    setRedeeming(true);
    setCodeFeedback(null);
    try {
      const res = await fetch('/api/codes/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCodeFeedback({
          kind: 'err',
          text: data.error || 'Invalid secret code. Try again.',
        });
        return;
      }
      const codeId = typeof data.codeId === 'string' ? data.codeId : '';
      const gold = Math.max(0, Math.round(Number(data.gold) || 0));
      const shards = Math.max(0, Math.round(Number(data.shards) || 0));
      if (!codeId || save.redeemedCodes.includes(codeId)) {
        setCodeFeedback({
          kind: 'err',
          text: 'You have already redeemed this secret code.',
        });
        return;
      }
      const applied = onRedeemCode(codeId, gold, shards);
      if (!applied) {
        setCodeFeedback({
          kind: 'err',
          text: 'You have already redeemed this secret code.',
        });
        return;
      }
      soundFx.playVictory();
      setCodeInput('');
      setCodeFeedback({
        kind: 'ok',
        text: `Success! +${gold} Gold and +${shards} Shards added to your account.`,
      });
    } catch {
      setCodeFeedback({
        kind: 'err',
        text: 'Could not reach server to check code. Please try again.',
      });
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 overflow-x-clip">
      {/* Duelist Rank & Profile Card */}
      <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 min-w-0 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
            <Award className="w-4 h-4" aria-hidden="true" />
            <span>
              Rank Level {rank.level} · {rank.title}
            </span>
          </div>

          <h1
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-2xl sm:text-3xl font-bold text-white"
          >
            {save.playerName}
          </h1>

          <div className="space-y-1.5 max-w-md">
            <div className="flex justify-between text-xs font-mono tabular-nums text-slate-300">
              <span>XP {save.xp}</span>
              <span>{rank.level >= 5 ? 'MAX RANK' : `Next: ${rank.nextXp} XP`}</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-black/50 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2 text-xs">
            <div>
              <span className="text-slate-400">Wins</span>
              <p className="font-mono tabular-nums text-base font-bold text-emerald-300">
                {save.wins}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Packs Opened</span>
              <p className="font-mono tabular-nums text-base font-bold text-amber-300">
                {save.packsOpened}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Crown Shards</span>
              <p className="font-mono tabular-nums text-base font-bold text-sky-300">
                {save.shards}
              </p>
            </div>
          </div>

          {onOpenProfile && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenProfile}
                className="min-h-[38px] px-4 rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/35 hover:border-amber-400 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Crown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>
                  {save.isPremium ? 'Customize Premium Profile & Pet' : 'Open Profile & Premium Preview'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Player UID + Rename Duelist */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/25 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-300">Your Player UID</span>
              <span className="text-[10px] text-slate-400">Permanent ID</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="text-base sm:text-lg font-mono font-bold tracking-wider text-white">
                {save.playerUid}
              </code>
              <button
                type="button"
                onClick={handleCopyUid}
                className="min-h-[36px] px-3 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {uidCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              Share this UID with moderators to receive direct Gold &amp; Shard gifts even if you change your name.
            </p>
          </div>

          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-4 space-y-2.5">
            <label
              htmlFor="duelist-name-input"
              className="block text-xs font-semibold text-slate-200"
            >
              PvP &amp; Discord Display Name
            </label>
            <div className="flex gap-2">
              <input
                id="duelist-name-input"
                type="text"
                value={nameInput}
                maxLength={18}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (nameInput.trim()) {
                    soundFx.playCardTap();
                    onRenamePlayer(nameInput.trim());
                  }
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Christmas Event 2026 */}
      {(typeof christmasEventActive === 'boolean' ? christmasEventActive : isChristmasEventActive()) &&
        isChristmasEventActive() && (() => {
          const ev = save.christmasEvent ?? {
            wins: 0,
            packsOpened: 0,
            weaknessHits: 0,
            claimed: false,
          };
          const countdown = getChristmasEventCountdown();
          const complete = isChristmasEventComplete(ev);
          const ready = complete && !ev.claimed;
          return (
            <div className="rounded-2xl bg-[var(--cf-surface)] border border-amber-400/40 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2
                    style={{ fontFamily: 'var(--font-display)' }}
                    className="text-xl font-bold text-white inline-flex items-center gap-2"
                  >
                    <Gift className="w-5 h-5 text-amber-400" aria-hidden="true" />
                    <span>Christmas Gift Event</span>
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Reward: <strong className="text-amber-300">Santa Claus Card</strong> +{' '}
                    {CHRISTMAS_EVENT_REWARD_GOLD} Gold + {CHRISTMAS_EVENT_REWARD_SHARDS} Shards · Ends Jan 1, 2027
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/35 text-xs font-mono tabular-nums font-bold text-amber-200 self-start sm:self-center">
                  <Clock className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{countdown.label}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {CHRISTMAS_EVENT_TASKS.map((task) => {
                  const cur = Math.min(task.goal, ev[task.statKey] ?? 0);
                  const pct = Math.round((cur / task.goal) * 100);
                  const done = cur >= task.goal;
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={done ? 'font-bold text-emerald-300' : 'font-bold text-white'}>
                          {task.title}
                        </span>
                        <span className="font-mono tabular-nums text-slate-300">
                          {cur}/{task.goal}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">{task.description}</p>
                      <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            done ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end">
                {ev.claimed ? (
                  <span className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Santa Card Claimed
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!ready || !onClaimChristmasEvent}
                    onClick={() => {
                      soundFx.playVictory();
                      onClaimChristmasEvent?.();
                    }}
                    className="min-h-[42px] px-5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Gift className="w-4 h-4" aria-hidden="true" />
                    <span>{ready ? 'Claim Santa Card Reward' : 'Complete All 3 Tasks'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()}

      {/* Daily Reward Check-In (+100 Coins & +50 Shards) */}
      {(() => {
        const dailyReady = canClaimDailyReward(save.lastDailyRewardDate);
        return (
          <div
            className={`rounded-2xl bg-[var(--cf-surface)] border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
              dailyReady ? 'border-amber-400/45' : 'border-[var(--cf-border)]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-bold text-white inline-flex items-center gap-2">
                <Gift className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Daily Reward Check-In</span>
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                <span className="text-amber-300 font-semibold inline-flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />+{DAILY_REWARD_GOLD} Coins
                </span>
                <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                  <Gem className="w-3.5 h-3.5" aria-hidden="true" />+{DAILY_REWARD_SHARDS} Shards
                </span>
                <span className="text-slate-400 font-sans">Resets daily at midnight</span>
              </div>
            </div>

            {dailyReady ? (
              <button
                type="button"
                onClick={() => onClaimDailyReward?.()}
                className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                Claim Daily Reward
              </button>
            ) : (
              <span className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5 shrink-0">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Claimed Today · Next Reset Tomorrow
              </span>
            )}
          </div>
        );
      })()}

      {/* Quests Section */}
      <div className="space-y-3">
        <h2
          style={{ fontFamily: 'var(--font-display)' }}
          className="text-xl font-bold text-white"
        >
          Duelist Quests
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {QUEST_LIST.map((q) => {
            const current = save[q.statKey];
            const progress = Math.min(q.goal, current);
            const pct = Math.round((progress / q.goal) * 100);
            const claimed = save.claimedQuests.includes(q.id);
            const ready = current >= q.goal && !claimed;

            return (
              <div
                key={q.id}
                className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">{q.title}</h3>
                    <span className="font-mono tabular-nums text-xs text-slate-300">
                      {progress}/{q.goal}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{q.description}</p>
                  <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="text-amber-300 inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5" aria-hidden="true" />+{q.rewardGold}
                    </span>
                    <span className="text-sky-300 inline-flex items-center gap-1">
                      <Gem className="w-3.5 h-3.5" aria-hidden="true" />+{q.rewardShards}
                    </span>
                  </div>

                  {claimed ? (
                    <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => {
                        soundFx.playVictory();
                        onClaimQuest(q.id, q.rewardGold, q.rewardShards);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {ready ? 'Claim Reward' : 'In Progress'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Secret Code Redemption Box */}
      <div className="rounded-2xl bg-[var(--cf-surface)] border border-amber-400/25 p-5 space-y-3">
        <div className="space-y-1">
          <h2
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-lg font-bold text-white inline-flex items-center gap-2"
          >
            <KeyRound className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Redeem Secret Code</span>
          </h2>
          <p className="text-xs text-slate-400">
            Have a special Crownfall secret code? Enter it below to unlock bonus rewards (one time per player).
          </p>
        </div>

        <form onSubmit={handleRedeemSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            aria-label="Secret Code"
            value={codeInput}
            maxLength={64}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (codeFeedback) setCodeFeedback(null);
            }}
            placeholder="Enter secret code..."
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={redeeming || !codeInput.trim()}
            className="min-h-[44px] px-6 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            {redeeming ? 'Checking...' : 'Redeem Code'}
          </button>
        </form>

        {codeFeedback && (
          <p
            className={`text-xs font-semibold ${
              codeFeedback.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {codeFeedback.text}
          </p>
        )}
      </div>

      {/* Arena Boss Trophies */}
      <div className="space-y-3">
        <h2
          style={{ fontFamily: 'var(--font-display)' }}
          className="text-xl font-bold text-white"
        >
          Arena Challenger Trophies
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {BOT_CHALLENGERS.map((bot) => {
            const cleared = save.defeatedBosses.includes(bot.id);
            return (
              <div
                key={bot.id}
                className={`rounded-2xl border p-4 flex items-center gap-3 ${
                  cleared
                    ? 'bg-[#142322] border-emerald-400/40'
                    : 'bg-[var(--cf-surface)] border-[var(--cf-border)] opacity-75'
                }`}
              >
                <ShieldCheck
                  className={`w-7 h-7 shrink-0 ${
                    cleared ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{bot.name}</p>
                  <p className="text-xs text-slate-400">
                    {cleared ? 'Defeated' : `${bot.difficulty} Challenger`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Support, Reports, Ban Appeal & Buy Premium Console */}
      {onOpenSupport && (
        <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 space-y-3">
          <div className="space-y-1">
            <h2
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-lg font-bold text-white"
            >
              Support, Reports &amp; Premium Console
            </h2>
            <p className="text-xs text-slate-400">
              Need help, spotted a bug, want to report a player, appeal a ban, or request a Premium Console? Everything goes straight to our Moderation Hub.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenSupport('bug_report')}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-sky-400/35 text-xs font-semibold text-sky-200 hover:border-sky-300 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Bug className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Bug Report</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSupport('player_report')}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-rose-400/35 text-xs font-semibold text-rose-200 hover:border-rose-300 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Player Report</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSupport('ban_appeal')}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/35 text-xs font-semibold text-amber-200 hover:border-amber-300 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ban Appeal</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSupport('buy_premium')}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-fuchsia-400/35 text-xs font-semibold text-fuchsia-200 hover:border-fuchsia-300 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Buy Premium</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
