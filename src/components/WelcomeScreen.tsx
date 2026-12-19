import React, { useState } from 'react';
import { ChevronRight, ShieldCheck, Swords, PackageOpen, Award } from 'lucide-react';
import { BOOSTER_PACKS, CARD_BY_ID, CARD_CATALOG } from '../shared/cards';
import { soundFx } from '../lib/audio';
import { TradingCard } from './TradingCard';

interface WelcomeScreenProps {
  initialName: string;
  playerUid: string;
  onComplete: (chosenName: string) => void;
}

const NAME_SUGGESTIONS = ['Solarius', 'Valkyrie', 'Astral', 'Ember', 'Tempest'];

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  initialName,
  playerUid,
  onComplete,
}) => {
  const [nameInput, setNameInput] = useState(
    initialName && initialName !== 'Duelist' ? initialName : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [cardFlipped, setCardFlipped] = useState(false);

  const showcaseCard = CARD_BY_ID['astral-solarius-ex'] ?? CARD_CATALOG[2];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (cleaned.length < 2) {
      setError('Please enter a name between 2 and 18 characters.');
      return;
    }
    setError(null);
    soundFx.playVictory();
    onComplete(cleaned);
  };

  return (
    <section
      aria-label="Welcome to Crownfall"
      className="min-h-screen w-full text-slate-100 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12"
    >
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Featured Card Anchor */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <TradingCard
            card={showcaseCard}
            level={1}
            size="lg"
            isFlipped={cardFlipped}
            interactiveTilt={true}
            autoShimmer={true}
            onClick={() => setCardFlipped((v) => !v)}
            badgeText="STARTER ACE"
          />
          <p className="mt-3 text-xs text-slate-400">
            Drag to tilt foil <span aria-hidden="true">·</span> Tap card to flip
          </p>
        </div>

        {/* Right: Welcome & Name Setup */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              {CARD_CATALOG.length} Cards <span aria-hidden="true">·</span> 20 Elements{' '}
              <span aria-hidden="true">·</span> {BOOSTER_PACKS.length} Booster Series
            </p>
            <h1
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-4xl sm:text-5xl font-bold text-white leading-tight [text-wrap:balance]"
            >
              Welcome to Crownfall
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Build your deck, evolve units across three battle lanes, and challenge friends live in Discord. Set your player name below to begin your guided tutorial.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 sm:p-6 space-y-4 max-w-lg"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="welcome-player-name"
                  className="text-xs font-semibold text-slate-200"
                >
                  Choose Your Player Name
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {nameInput.trim().length}/18
                </span>
              </div>
              <input
                id="welcome-player-name"
                type="text"
                autoFocus
                maxLength={18}
                autoComplete="nickname"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter your duelist name..."
                className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              {error && <p className="text-xs text-rose-300">{error}</p>}
            </div>

            {/* Quick name inspiration */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span>Quick pick:</span>
              {NAME_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    soundFx.playCardTap();
                    setNameInput(suggestion);
                    setError(null);
                  }}
                  className="text-amber-300/90 hover:text-amber-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Your permanent gift UID:</span>
              </span>
              <span className="font-mono font-bold tracking-wider text-amber-200 tabular-nums">
                {playerUid}
              </span>
            </div>

            <button
              type="submit"
              className="min-h-[52px] w-full px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] font-bold text-sm hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <span>Continue to Tutorial</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          {/* Compact plain-text overview of what's next */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-xl text-xs text-slate-300 pt-1">
            <div className="flex items-start gap-2">
              <Swords className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">3-Lane Duels</p>
                <p className="text-slate-400 mt-0.5">Solo AI &amp; live PvP</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <PackageOpen className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">Starter Pack Ready</p>
                <p className="text-slate-400 mt-0.5">400 Gold &amp; 100 Shards</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Award className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">Tutorial Bonus</p>
                <p className="text-slate-400 mt-0.5">+100 Gold · +25 Shards</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
