import React, { useEffect } from 'react';
import { Mail, X, Coins, Gem, Gift, CheckCheck, Sparkles, Crown } from 'lucide-react';
import { CARD_BY_ID } from '../shared/cards';
import { type PlayerGrantRecord } from '../shared/moderation';
import { EnergyBadge } from './TradingCard';

interface MailboxModalProps {
  open: boolean;
  onClose: () => void;
  mailbox: PlayerGrantRecord[];
  onClaimOne: (grant: PlayerGrantRecord) => void;
  onClaimAll: () => void;
}

export const MailboxModal: React.FC<MailboxModalProps> = ({
  open,
  onClose,
  mailbox,
  onClaimOne,
  onClaimAll,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Player Mailbox"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] rounded-2xl bg-[#151C2A] border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
              <Mail className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-lg font-bold text-white leading-tight"
              >
                Mailbox
              </h2>
              <p className="text-[11px] text-slate-400">
                {mailbox.length === 0
                  ? 'No unclaimed gifts'
                  : `${mailbox.length} unclaimed gift${mailbox.length === 1 ? '' : 's'} waiting`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mailbox.length > 1 && (
              <button
                type="button"
                onClick={onClaimAll}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Claim All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Mailbox"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#0E131D] text-slate-200 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
          {mailbox.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[#0E131D] border border-white/10 flex items-center justify-center text-slate-500 mx-auto">
                <Gift className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-white">Your mailbox is empty</p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                Cards, Special Tokens, Gold, and Shards sent by moderators to your Player UID or everyone will arrive here for you to claim.
              </p>
            </div>
          ) : (
            mailbox.map((mail) => {
              const card = mail.cardId ? CARD_BY_ID[mail.cardId] : undefined;
              const qty = card ? Math.max(1, mail.cardQty || 1) : 0;
              const dateLabel = mail.createdAtMs
                ? new Date(mail.createdAtMs).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })
                : 'New';

              return (
                <article
                  key={mail.createdAtMs ? `${mail.grantId}:${mail.createdAtMs}` : mail.grantId}
                  className="rounded-xl bg-[#0E131D] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-white truncate">
                        {mail.note || 'Arena Moderator Gift'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {mail.targetKey === 'all' ? 'Global Reward' : `For ${mail.targetName}`} ·{' '}
                        {dateLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onClaimOne(mail)}
                      className="min-h-[38px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 active:scale-[0.98] transition-all shrink-0 cursor-pointer"
                    >
                      Claim
                    </button>
                  </div>

                  {/* Attachments */}
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums pt-2 border-t border-white/10">
                    {mail.gold > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                        <Coins className="w-3.5 h-3.5" aria-hidden="true" />+{mail.gold} Gold
                      </span>
                    )}
                    {mail.shards > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
                        <Gem className="w-3.5 h-3.5" aria-hidden="true" />+{mail.shards} Shards
                      </span>
                    )}
                    {(mail.specialTokens ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-fuchsia-300 font-semibold">
                        <Crown className="w-3.5 h-3.5" aria-hidden="true" />+{mail.specialTokens}{' '}
                        Special Token{(mail.specialTokens ?? 0) === 1 ? '' : 's'}
                      </span>
                    )}
                    {card && (
                      <div className="w-full rounded-lg bg-[#151C2A] border border-amber-400/25 px-3 py-2 flex items-center justify-between gap-2 font-sans">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <EnergyBadge type={card.element} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{card.name}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {card.element} · {card.rarity} · {card.stage}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-300 shrink-0 inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3" aria-hidden="true" />×{qty}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
