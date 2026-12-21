import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Swords,
  PackageOpen,
  Award,
  Check,
  Flame,
  Droplets,
  Zap,
} from 'lucide-react';
import { BOOSTER_PACKS, CARD_BY_ID, CARD_CATALOG } from '../shared/cards';
import { soundFx } from '../lib/audio';
import { TradingCard } from './TradingCard';

interface WelcomeScreenProps {
  initialName: string;
  playerUid: string;
  onComplete: (chosenName: string, starterCardId: string) => void;
}

const NAME_SUGGESTIONS = ['Solarius', 'Valkyrie', 'Astral', 'Ember', 'Tempest'];

const STARTER_OPTIONS = [
  {
    id: 'astral-solarius-ex',
    label: 'Ember Path',
    tagline: 'High-impact solar strikes and blazing finishers',
    accent: 'text-amber-300 border-amber-400/55 bg-amber-500/12',
    Icon: Flame,
  },
  {
    id: 'abyssal-leviathan-ex',
    label: 'Tide Path',
    tagline: 'Steady tidal pressure with heavy maelstrom swings',
    accent: 'text-sky-300 border-sky-400/55 bg-sky-500/12',
    Icon: Droplets,
  },
  {
    id: 'voltgeist-raijin-ex',
    label: 'Storm Path',
    tagline: 'Fast arc chains and sharp thunder burst damage',
    accent: 'text-yellow-200 border-yellow-400/55 bg-yellow-500/12',
    Icon: Zap,
  },
] as const;

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  initialName,
  playerUid,
  onComplete,
}) => {
  const [step, setStep] = useState<'name' | 'starter'>('name');
  const [nameInput, setNameInput] = useState(
    initialName && initialName !== 'Duelist' ? initialName : ''
  );
  const [cleanedName, setCleanedName] = useState('');
  const [selectedStarterId, setSelectedStarterId] = useState<string>(STARTER_OPTIONS[0].id);
  const [error, setError] = useState<string | null>(null);
  const [cardFlipped, setCardFlipped] = useState(false);

  const selectedMeta =
    STARTER_OPTIONS.find((opt) => opt.id === selectedStarterId) ?? STARTER_OPTIONS[0];
  const showcaseCard = CARD_BY_ID[selectedStarterId] ?? CARD_CATALOG[2];

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (cleaned.length < 2) {
      setError('Please enter a name between 2 and 18 characters.');
      return;
    }
    setError(null);
    setCleanedName(cleaned);
    soundFx.playCardTap();
    setStep('starter');
  };

  const handleStartAdventure = () => {
    const finalName = cleanedName || nameInput.trim().replace(/\s+/g, ' ').slice(0, 18) || 'Duelist';
    soundFx.playVictory();
    onComplete(finalName, selectedStarterId);
  };

  return (
    <section
      aria-label="Welcome to Crownfall"
      className="min-h-screen w-full text-slate-100 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12"
    >
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Live Selected Card Anchor */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <TradingCard
            card={showcaseCard}
            level={1}
            size="lg"
            isFlipped={cardFlipped}
            interactiveTilt={true}
            autoShimmer={true}
            onClick={() => {
              soundFx.playCardTap();
              setCardFlipped((v) => !v);
            }}
            badgeText={step === 'starter' ? 'YOUR STARTER' : 'STARTER ACE'}
          />
          <p className="mt-3 text-xs text-slate-400">
            Drag to tilt foil <span aria-hidden="true">·</span> Tap card to flip
          </p>
        </div>

        {/* Right: Playable 2-Step Setup */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Setup · Step {step === 'name' ? '1' : '2'} of 2{' '}
              <span aria-hidden="true">·</span> {CARD_CATALOG.length} Cards{' '}
              <span aria-hidden="true">·</span> {BOOSTER_PACKS.length} Booster Series
            </p>
            <h1
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-4xl sm:text-5xl font-bold text-white leading-tight [text-wrap:balance]"
            >
              {step === 'name' ? 'Welcome to Crownfall' : `Choose your ace, ${cleanedName}`}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              {step === 'name'
                ? 'First, tell us what rivals should call you in duels and guild halls. Next, pick your starter ace card to kick off a quick playable guide.'
                : 'Tap any starter path below to preview its signature card on the left. You will keep this ace right in your collection and follow a short interactive guide.'}
            </p>
          </div>

          {step === 'name' ? (
            <form
              onSubmit={handleNameSubmit}
              className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 sm:p-6 space-y-4 max-w-lg"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="welcome-player-name"
                    className="text-xs font-semibold text-slate-200"
                  >
                    What should we call you?
                  </label>
                  <span className="text-[11px] tabular-nums text-slate-400">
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
                <span className="tabular-nums font-bold tracking-wide text-amber-200">
                  {playerUid}
                </span>
              </div>

              <button
                type="submit"
                className="min-h-[52px] w-full px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] font-bold text-sm hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <span>Next: Pick Starter Ace</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 sm:p-6 space-y-4 max-w-xl">
              <div className="grid grid-cols-1 gap-2.5">
                {STARTER_OPTIONS.map((option) => {
                  const card = CARD_BY_ID[option.id];
                  const isSelected = option.id === selectedStarterId;
                  const Icon = option.Icon;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        soundFx.playCardTap();
                        setSelectedStarterId(option.id);
                        setCardFlipped(false);
                      }}
                      className={`w-full text-left rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? `${option.accent} shadow-md`
                          : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-black/30 border border-white/10 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-bold text-white truncate">
                              {card?.name ?? option.label}
                            </span>
                            <span className="text-xs text-slate-400">
                              {option.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-0.5">
                            {option.tagline}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-amber-400 border-amber-300 text-slate-950'
                            : 'border-white/15 text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playCardTap();
                    setStep('name');
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs font-semibold text-slate-200 hover:border-white/30 inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Name</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartAdventure}
                  className="min-h-[48px] flex-1 px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] font-bold text-sm hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <span>Start Playable Guide</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-[11px] text-slate-400 text-center">
                Pinned ace: <span className="font-semibold text-slate-200">{showcaseCard.name}</span> · {selectedMeta.label}
              </p>
            </div>
          )}

          {/* Compact plain-text overview */}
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
                <p className="font-semibold text-white">Guide Bonus</p>
                <p className="text-slate-400 mt-0.5">+100 Gold · +25 Shards</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
