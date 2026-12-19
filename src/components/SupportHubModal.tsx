import React, { useEffect, useState } from 'react';
import {
  Bug,
  Flag,
  Scale,
  Crown,
  X,
  CheckCircle2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  PREMIUM_CONSOLE_PLANS,
  TicketCategory,
  generateTicketId,
} from '../shared/moderation';
import { submitModerationTicketToFirestore } from '../lib/firebase';
import { soundFx } from '../lib/audio';

interface SupportHubModalProps {
  open: boolean;
  initialTab?: TicketCategory;
  playerName: string;
  playerUid: string;
  discordUserId?: string | null;
  onClose: () => void;
}

const BUG_AREAS = ['Battle Arena', 'Pack Shop', 'Cards & Binder', 'Discord Activity', 'Christmas Theme', 'Other'];
const REPORT_REASONS = ['Cheating / Exploits', 'Harassment / Abuse', 'Impersonation', 'Inappropriate Name', 'Other'];

export const SupportHubModal: React.FC<SupportHubModalProps> = ({
  open,
  initialTab = 'bug_report',
  playerName,
  playerUid,
  discordUserId,
  onClose,
}) => {
  const [tab, setTab] = useState<TicketCategory>(initialTab);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [targetPlayer, setTargetPlayer] = useState('');
  const [bugArea, setBugArea] = useState(BUG_AREAS[0]);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [selectedPlan, setSelectedPlan] = useState<string>(PREMIUM_CONSOLE_PLANS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTicketId, setSentTicketId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
      setSentTicketId(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const switchTab = (next: TicketCategory) => {
    setTab(next);
    setError(null);
    setSentTicketId(null);
    setSubject('');
    setMessage('');
    setTargetPlayer('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const activePlan = PREMIUM_CONSOLE_PLANS.find((p) => p.id === selectedPlan) ?? PREMIUM_CONSOLE_PLANS[0];
    const finalSubject =
      tab === 'buy_premium'
        ? (subject.trim() || `Buy ${activePlan.name} (${activePlan.priceLabel})`).slice(0, 100)
        : tab === 'ban_appeal'
          ? (subject.trim() || `Ban Appeal — ${playerName}`).slice(0, 100)
          : subject.trim().slice(0, 100);
    const finalMessage = message.trim().slice(0, 1000);
    const finalContact = contact.trim().slice(0, 100);
    const finalTarget = tab === 'player_report' ? targetPlayer.trim().slice(0, 60) : '';
    const finalSubType =
      tab === 'bug_report'
        ? bugArea
        : tab === 'player_report'
          ? reportReason
          : tab === 'buy_premium'
            ? `${activePlan.name} (${activePlan.priceLabel})`.slice(0, 60)
            : 'Ban Appeal';

    if (finalSubject.length < 3) {
      setError('Please enter a short subject (at least 3 characters).');
      return;
    }
    if (tab === 'player_report' && !finalTarget) {
      setError('Please enter the player name or UID you are reporting.');
      return;
    }
    if (tab === 'buy_premium' && !finalContact) {
      setError('Please share your Discord tag or email so our team can reach you.');
      return;
    }
    if (finalMessage.length < 5) {
      setError('Please write a brief description (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    const ticketId = generateTicketId();

    const payload = {
      ticketId,
      category: tab,
      subject: finalSubject,
      message: finalMessage,
      senderName: playerName || 'Duelist',
      senderUid: playerUid || 'UNKNOWN',
      discordUserId: discordUserId || undefined,
      contact: finalContact || undefined,
      targetPlayer: finalTarget || undefined,
      subType: finalSubType,
    };

    const postToUrl = async (url: string): Promise<void> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          const err = new Error(data.error || `Server error (${res.status})`);
          (err as Error & { status?: number }).status = res.status;
          throw err;
        }
      } finally {
        window.clearTimeout(timer);
      }
    };

    const submitViaServer = async (): Promise<void> => {
      try {
        await postToUrl('/api/tickets/submit');
      } catch (firstErr) {
        const status = (firstErr as Error & { status?: number })?.status;
        if (status && status >= 400 && status < 500 && status !== 404) {
          throw firstErr;
        }
        await postToUrl('/.proxy/api/tickets/submit');
      }
    };

    const submitViaFirestoreWithTimeout = (): Promise<void> =>
      new Promise((resolve, reject) => {
        let settled = false;
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Cloud direct sync timed out inside Discord.'));
          }
        }, 2500);

        submitModerationTicketToFirestore(payload)
          .then(() => {
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              resolve();
            }
          })
          .catch((err) => {
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              reject(err);
            }
          });
      });

    try {
      const serverPromise = submitViaServer();
      const fsPromise = submitViaFirestoreWithTimeout();

      // Prevent unhandled rejection noise if the secondary channel settles late
      fsPromise.catch(() => {});

      let delivered = false;
      let serverError: unknown = null;
      try {
        await serverPromise;
        delivered = true;
      } catch (err) {
        serverError = err;
        try {
          await fsPromise;
          delivered = true;
        } catch {
          // Both channels failed
        }
      }

      if (!delivered) {
        const reason =
          serverError instanceof Error && serverError.name !== 'AbortError'
            ? serverError.message
            : 'Could not send your message right now. Please try again.';
        setError(reason);
        return;
      }

      soundFx.playVictory();
      setSentTicketId(ticketId);
      setSubject('');
      setMessage('');
      setTargetPlayer('');
    } catch {
      setError('Could not send your message right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Support, Reports, Ban Appeal and Premium Console"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--cf-border)] flex items-center justify-between gap-3">
          <div>
            <h2
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-lg font-bold text-white"
            >
              Support &amp; Premium Console
            </h2>
            <p className="text-[11px] text-slate-400">
              All messages go directly to the Crownfall Moderation Hub.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support modal"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--cf-surface-alt)] text-slate-200 hover:text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 4 Category Tabs (Fixed Grid — no horizontal scrolling) */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-[var(--cf-border)] bg-[var(--cf-surface-deep)] grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(
            [
              { id: 'bug_report', label: 'Bug Report', icon: Bug },
              { id: 'player_report', label: 'Player Report', icon: Flag },
              { id: 'ban_appeal', label: 'Ban Appeal', icon: Scale },
              { id: 'buy_premium', label: 'Buy Premium', icon: Crown },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--cf-surface)] text-amber-300 border-amber-400/60'
                    : 'bg-transparent text-slate-400 border-transparent hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden flex-1 space-y-4">
          {sentTicketId ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" aria-hidden="true" />
              <h3 className="text-lg font-bold text-white">Sent to Moderation Hub!</h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-sm mx-auto leading-relaxed">
                Our moderators received your message and will review it shortly.
              </p>
              <p className="text-[11px] font-mono text-amber-300 bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] rounded-xl px-3 py-1.5 inline-block">
                Ticket ID: {sentTicketId}
              </p>
              <div className="pt-2 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSentTicketId(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--cf-surface-alt)] border border-[var(--cf-border-strong)] text-xs font-semibold text-white cursor-pointer"
                >
                  Send Another
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Sender identity summary */}
              <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Sending as <strong className="text-white">{playerName}</strong>
                </span>
                <span className="font-mono text-amber-300">{playerUid}</span>
              </div>

              {tab === 'buy_premium' && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-amber-300">
                    Choose a Premium Pack (Indian Currency · INR ₹)
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {PREMIUM_CONSOLE_PLANS.map((plan) => {
                      const active = selectedPlan === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlan(plan.id)}
                          className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--cf-surface-alt)] border-amber-400'
                              : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/40 text-[10px] font-bold text-fuchsia-300">
                                {plan.packNumber}
                              </span>
                              <span>{plan.name}</span>
                            </span>
                            <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                              {plan.priceLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-1.5">{plan.highlights}</p>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Submitting sends your pack request straight to the owner in the Moderation Hub — no payment info is collected here.
                  </p>
                </div>
              )}

              {tab === 'bug_report' && (
                <div className="space-y-1">
                  <label htmlFor="tkt-bug-area" className="text-xs font-semibold text-slate-200 block">
                    Where did the bug happen?
                  </label>
                  <select
                    id="tkt-bug-area"
                    value={bugArea}
                    onChange={(e) => setBugArea(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    {BUG_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {tab === 'player_report' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="tkt-target" className="text-xs font-semibold text-slate-200 block">
                      Player Name or UID *
                    </label>
                    <input
                      id="tkt-target"
                      type="text"
                      value={targetPlayer}
                      maxLength={60}
                      onChange={(e) => setTargetPlayer(e.target.value)}
                      placeholder="e.g. CF-XXXXXX or name"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tkt-reason" className="text-xs font-semibold text-slate-200 block">
                      Reason
                    </label>
                    <select
                      id="tkt-reason"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      {REPORT_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="tkt-subject" className="text-xs font-semibold text-slate-200 block">
                  Subject {tab === 'buy_premium' || tab === 'ban_appeal' ? '(optional)' : '*'}
                </label>
                <input
                  id="tkt-subject"
                  type="text"
                  value={subject}
                  maxLength={100}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={
                    tab === 'bug_report'
                      ? 'Short summary of the bug...'
                      : tab === 'player_report'
                        ? 'Summary of the issue...'
                        : tab === 'ban_appeal'
                          ? `Ban Appeal — ${playerName}`
                          : 'Custom note or server name...'
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tkt-contact" className="text-xs font-semibold text-slate-200 block">
                  Contact (Discord tag or email) {tab === 'buy_premium' ? '*' : '(optional)'}
                </label>
                <input
                  id="tkt-contact"
                  type="text"
                  value={contact}
                  maxLength={100}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g. @username or you@email.com"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tkt-message" className="text-xs font-semibold text-slate-200 block">
                  {tab === 'ban_appeal'
                    ? 'Why should your suspension be lifted? *'
                    : tab === 'buy_premium'
                      ? 'Custom profile, pet or custom card details *'
                      : 'Details *'}
                </label>
                <textarea
                  id="tkt-message"
                  rows={4}
                  value={message}
                  maxLength={1000}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    tab === 'bug_report'
                      ? 'Explain what happened and how to reproduce it...'
                      : tab === 'player_report'
                        ? 'Describe what the player did and when...'
                        : tab === 'ban_appeal'
                          ? 'Be honest and polite — explain what happened...'
                          : 'Share your custom profile style, pet note, or custom card idea...'
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-y"
                />
                <p className="text-[10px] text-slate-400 text-right font-mono tabular-nums">
                  {message.length}/1000
                </p>
              </div>

              {error && (
                <p className="text-xs font-semibold text-rose-300 bg-rose-950/60 border border-rose-400/35 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] w-full px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-sm font-bold hover:bg-[var(--cf-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Sending...' : 'Send to Moderation Hub'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
