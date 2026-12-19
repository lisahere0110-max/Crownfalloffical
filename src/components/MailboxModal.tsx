import React, { useEffect } from 'react';
import { Mail, X, Coins, Gem, Gift, CheckCheck, Sparkles, Crown, Heart } from 'lucide-react';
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

  const hasOnlyWishes = mailbox.length > 0 && mailbox.every((m) => m.kind === 'wish');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Player Mailbox"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--cf-border)] flex items-center justify-between gap-3">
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
                  ? 'No unclaimed mail'
                  : hasOnlyWishes
                    ? `${mailbox.length} seasonal message${mailbox.length === 1 ? '' : 's'} waiting`
                    : `${mailbox.length} unclaimed message${mailbox.length === 1 ? '' : 's'} waiting`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mailbox.length > 1 && (
              <button
                type="button"
                onClick={onClaimAll}
                className="min-h-[38px] px-3.5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{hasOnlyWishes ? 'Mark All Read' : 'Claim All'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Mailbox"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--cf-surface-deep)] text-slate-200 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden flex-1 space-y-3">
          {mailbox.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] flex items-center justify-center text-slate-500 mx-auto">
                <Gift className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-white">Your mailbox is empty</p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                Cards, Special Tokens, Gold, Shards, and seasonal greetings sent to your Player UID or all players will arrive here.
              </p>
            </div>
          ) : (
            mailbox.map((mail) => {
              const card = mail.cardId ? CARD_BY_ID[mail.cardId] : undefined;
              const qty = card ? Math.max(1, mail.cardQty || 1) : 0;
              const isWish = mail.kind === 'wish';
              const hasPremium = Boolean(mail.grantPremium);
              const hasRewards =
                mail.gold > 0 ||
                mail.shards > 0 ||
                (mail.specialTokens ?? 0) > 0 ||
                hasPremium ||
                Boolean(card);
              const dateLabel = mail.createdAtMs
                ? new Date(mail.createdAtMs).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })
                : 'New';

              return (
                <article
                  key={mail.createdAtMs ? `${mail.grantId}:${mail.createdAtMs}` : mail.grantId}
                  className={`rounded-xl bg-[var(--cf-surface-deep)] border p-4 space-y-3 ${
                    isWish ? 'border-amber-300/45' : 'border-[var(--cf-border)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-white flex items-center gap-1.5">
                        {isWish && (
                          <Heart
                            className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{mail.note || 'Arena Moderator Gift'}</span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {isWish
                          ? `From ${mail.issuedBy || 'Crownfall Team'}`
                          : mail.targetKey === 'all'
                            ? 'Global Reward'
                            : `For ${mail.targetName}`}{' '}
                        · {dateLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onClaimOne(mail)}
                      className="min-h-[38px] px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      {hasRewards ? 'Claim' : 'Mark Read'}
                    </button>
                  </div>

                  {mail.message && (
                    <p className="text-xs sm:text-sm text-amber-50/90 leading-relaxed pt-2 border-t border-[var(--cf-border)]">
                      {mail.message}
                    </p>
                  )}

                  {/* Attachments */}
                  {hasRewards && (
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums pt-2 border-t border-[var(--cf-border)]">
                      {hasPremium && (
                        <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold font-sans">
                          <Crown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                          Premium Profile &amp; Pets Unlocked
                        </span>
                      )}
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
                        <div className="w-full rounded-lg bg-[var(--cf-surface)] border border-amber-400/25 px-3 py-2 flex items-center justify-between gap-2 font-sans">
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
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
