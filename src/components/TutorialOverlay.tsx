import React, { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Swords,
  PackageOpen,
  Layers,
  Award,
  Coins,
  Gem,
  X,
} from 'lucide-react';
import { soundFx } from '../lib/audio';

export type TutorialTab = 'home' | 'battle' | 'packs' | 'binder' | 'quests';

interface TutorialStep {
  tab: TutorialTab;
  title: string;
  body: string;
  tip: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    tab: 'home',
    title: 'Your Home Hub & Player UID',
    body: 'This is your command deck. Tap your featured ace card to flip it, explore the 20-element advantage chart below, and share your permanent UID whenever moderators send gifts.',
    tip: 'Your UID never changes, even if you rename yourself later.',
  },
  {
    tab: 'battle',
    title: 'Deploy, Evolve & Clash',
    body: 'You start each match with 2 Energy (+1 max per turn up to 6). Play units into Lanes 1, 2, or 3, drop a Stage 1 or EX card over a Basic unit to evolve it for bonus ATK and Shield, then press Clash to strike.',
    tip: 'Open lanes damage the enemy Leader directly. Reduce them from 300 HP to 0 to win.',
  },
  {
    tab: 'packs',
    title: 'Open Booster Packs',
    body: 'Spend Gold on 8 elemental booster series to grow your collection. Every pack advances your pity counter toward guaranteed high-rarity pulls.',
    tip: 'You start with 400 Gold — plenty to open packs right after this tour.',
  },
  {
    tab: 'binder',
    title: 'Craft, Upgrade & Build Decks',
    body: 'Salvage extra duplicates for Crown Shards, craft missing cards, and upgrade favorites from Lv. 1 to Lv. 5 to boost HP/ATK and unlock all 5 combat abilities.',
    tip: 'Switch between Deck 1 and Deck 2 at the top of the Binder.',
  },
  {
    tab: 'quests',
    title: 'Quests, Rank & Starter Bonus',
    body: 'Complete quests to earn extra Gold, Shards, and XP as you climb Duelist ranks. You can also copy your UID or rename your player profile anytime right here.',
    tip: 'Finish this tutorial to claim your welcome bonus!',
  },
];

const TAB_ICONS: Record<TutorialTab, React.FC<{ className?: string; 'aria-hidden'?: boolean }>> = {
  home: Home,
  battle: Swords,
  packs: PackageOpen,
  binder: Layers,
  quests: Award,
};

interface TutorialOverlayProps {
  open: boolean;
  playerName: string;
  playerUid: string;
  stepIndex: number;
  isReplay: boolean;
  onStepChange: (nextIndex: number, targetTab: TutorialTab) => void;
  onSkip: () => void;
  onComplete: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  open,
  playerName,
  playerUid,
  stepIndex,
  isReplay,
  onStepChange,
  onSkip,
  onComplete,
}) => {
  const safeIndex = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, stepIndex));
  const step = TUTORIAL_STEPS[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === TUTORIAL_STEPS.length - 1;
  const StepIcon = TAB_ICONS[step.tab];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      } else if (e.key === 'ArrowRight') {
        if (isLast) {
          onComplete();
        } else {
          const next = safeIndex + 1;
          onStepChange(next, TUTORIAL_STEPS[next].tab);
        }
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        const prev = safeIndex - 1;
        onStepChange(prev, TUTORIAL_STEPS[prev].tab);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, safeIndex, isFirst, isLast, onStepChange, onSkip, onComplete]);

  if (!open) return null;

  const goPrev = () => {
    if (isFirst) return;
    soundFx.playCardTap();
    const prev = safeIndex - 1;
    onStepChange(prev, TUTORIAL_STEPS[prev].tab);
  };

  const goNext = () => {
    if (isLast) {
      soundFx.playVictory();
      onComplete();
      return;
    }
    soundFx.playCardTap();
    const next = safeIndex + 1;
    onStepChange(next, TUTORIAL_STEPS[next].tab);
  };

  return (
    <aside
      role="dialog"
      aria-live="polite"
      aria-label={`Tutorial step ${safeIndex + 1} of ${TUTORIAL_STEPS.length}: ${step.title}`}
      className="fixed inset-x-3 bottom-[4.5rem] md:bottom-5 z-40 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[var(--cf-surface)] backdrop-blur-md border border-amber-400/45 shadow-2xl p-4 sm:p-5 space-y-3.5 transition-all duration-200">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
              <StepIcon className="w-5 h-5" aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-amber-300">
                Tutorial · Step {safeIndex + 1} of {TUTORIAL_STEPS.length} · {playerName}
              </p>
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-base sm:text-lg font-bold text-white leading-snug"
              >
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip tutorial"
            className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-white hover:bg-[var(--cf-surface-alt)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
          <p>{step.body}</p>
          <p className="text-xs text-slate-400">
            {safeIndex === 0 ? (
              <>
                Your UID: <span className="font-mono font-semibold text-amber-200">{playerUid}</span> · {step.tip}
              </>
            ) : (
              step.tip
            )}
          </p>
        </div>

        {/* Step Progress Bar */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.tab}
              type="button"
              tabIndex={-1}
              onClick={() => {
                soundFx.playCardTap();
                onStepChange(idx, s.tab);
              }}
              className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                idx <= safeIndex ? 'bg-amber-400' : 'bg-white/15 hover:bg-white/25'
              }`}
            />
          ))}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Skip Tutorial
            </button>
            {isLast && !isReplay && (
              <span className="hidden sm:inline-flex items-center gap-2 text-xs font-mono tabular-nums text-amber-300">
                <span className="inline-flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />+100
                </span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Gem className="w-3.5 h-3.5" aria-hidden="true" />+25
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs font-semibold text-slate-200 hover:border-white/30 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={goNext}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-all"
            >
              <span>
                {isLast ? (isReplay ? 'Finish Tour' : 'Finish & Claim Bonus') : 'Next Step'}
              </span>
              {!isLast && <ChevronRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
