import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Home,
  Swords,
  PackageOpen,
  Layers,
  Award,
  Coins,
  Gem,
  CheckCircle2,
  X,
  ArrowRight,
} from 'lucide-react';
import { soundFx } from '../lib/audio';

export type TutorialTab = 'home' | 'battle' | 'packs' | 'binder' | 'quests';

export type GuideStepId =
  | 'flip_ace'
  | 'open_pack'
  | 'play_clash'
  | 'visit_binder'
  | 'claim_quests';

export interface GuideStepDef {
  id: GuideStepId;
  tab: TutorialTab;
  tabLabel: string;
  title: string;
  task: string;
  tip: string;
}

export const TUTORIAL_STEPS: GuideStepDef[] = [
  {
    id: 'flip_ace',
    tab: 'home',
    tabLabel: 'Home',
    title: 'Inspect Your Starter Ace',
    task: 'Tap your featured card above to flip it and check its attacks.',
    tip: 'Completes automatically the moment you flip your card.',
  },
  {
    id: 'open_pack',
    tab: 'packs',
    tabLabel: 'Packs',
    title: 'Open Your First Booster Pack',
    task: 'Buy and open any booster pack with your starter Gold to collect new cards.',
    tip: 'You start with 400 Gold — completes automatically when you open a pack.',
  },
  {
    id: 'play_clash',
    tab: 'battle',
    tabLabel: 'Battle',
    title: 'Deploy & Clash in Battle',
    task: 'Start a Solo Bot match, place a unit in a lane, and tap Clash!',
    tip: 'Open lanes hit the enemy Leader directly. Completes on your first Clash.',
  },
  {
    id: 'visit_binder',
    tab: 'binder',
    tabLabel: 'Binder',
    title: 'Inspect or Upgrade a Card',
    task: 'Tap any card in your Binder to inspect it, craft a card, or upgrade a favorite.',
    tip: 'Switch between Deck 1 and Deck 2 anytime at the top of the Binder.',
  },
  {
    id: 'claim_quests',
    tab: 'quests',
    tabLabel: 'Quests',
    title: 'Claim Your Guide Graduation Gift',
    task: 'Check your daily quests and rank here, then press Claim Bonus to finish.',
    tip: 'You can replay this playable guide anytime from Home.',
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
  activeTab: string;
  stepIndex: number;
  completedStepIds: GuideStepId[];
  isReplay: boolean;
  onStepChange: (nextIndex: number, targetTab: TutorialTab) => void;
  onGoToTab: (targetTab: TutorialTab) => void;
  onSkip: () => void;
  onComplete: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  open,
  playerName,
  playerUid,
  activeTab,
  stepIndex,
  completedStepIds,
  isReplay,
  onStepChange,
  onGoToTab,
  onSkip,
  onComplete,
}) => {
  const [minimized, setMinimized] = useState(false);

  const safeIndex = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, stepIndex));
  const step = TUTORIAL_STEPS[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === TUTORIAL_STEPS.length - 1;
  const isStepDone = completedStepIds.includes(step.id);
  const isOnTargetTab = activeTab === step.tab;
  const StepIcon = TAB_ICONS[step.tab];

  // Expand briefly whenever advancing to a new step so the player sees the next playable task
  useEffect(() => {
    setMinimized(false);
  }, [safeIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMinimized(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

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

  if (minimized) {
    return (
      <div className="fixed right-3 bottom-[4.75rem] md:bottom-5 z-40">
        <button
          type="button"
          onClick={() => {
            soundFx.playCardTap();
            setMinimized(false);
          }}
          className="min-h-[42px] px-4 rounded-xl bg-[var(--cf-surface)] border border-amber-400/60 shadow-2xl text-xs font-bold text-amber-200 hover:bg-[var(--cf-surface-alt)] inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <StepIcon className="w-4 h-4 text-amber-300 shrink-0" aria-hidden={true} />
          <span className="tabular-nums">
            Guide · {safeIndex + 1}/{TUTORIAL_STEPS.length}
          </span>
          {isStepDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
          <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
        </button>
      </div>
    );
  }

  return (
    <aside
      role="region"
      aria-live="polite"
      aria-label={`Playable guide step ${safeIndex + 1} of ${TUTORIAL_STEPS.length}: ${step.title}`}
      className="fixed inset-x-3 bottom-[4.5rem] md:bottom-4 z-40 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-[var(--cf-surface)]/95 backdrop-blur-md border border-amber-400/50 shadow-2xl p-3.5 sm:p-4 space-y-3 transition-all duration-200">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                isStepDone
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
              }`}
            >
              {isStepDone ? (
                <CheckCircle2 className="w-5 h-5" aria-hidden={true} />
              ) : (
                <StepIcon className="w-4 h-4" aria-hidden={true} />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-amber-300 flex flex-wrap items-center gap-x-1.5 tabular-nums">
                <span>
                  Guide {safeIndex + 1}/{TUTORIAL_STEPS.length}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className={isStepDone ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                  {isStepDone ? 'Done!' : `For ${playerName}`}
                </span>
              </p>
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-sm sm:text-base font-bold text-white leading-snug"
              >
                {step.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimize guide"
              title="Minimize while playing"
              className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-white hover:bg-[var(--cf-surface-alt)] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronDown className="w-4 h-4" aria-hidden={true} />
            </button>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip guide"
              title="Skip guide"
              className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-white hover:bg-[var(--cf-surface-alt)] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>
        </div>

        {/* Live Action Instruction */}
        <div className="space-y-1 text-xs sm:text-[13px] leading-snug">
          <p className="text-slate-100 font-medium">{step.task}</p>
          <p className="text-[11px] text-slate-400">
            {safeIndex === 0 ? (
              <>
                UID: <span className="tabular-nums font-semibold text-amber-200">{playerUid}</span> · {step.tip}
              </>
            ) : (
              step.tip
            )}
          </p>
        </div>

        {/* Compact Progress Strip */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {TUTORIAL_STEPS.map((s, idx) => {
            const done = completedStepIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                tabIndex={-1}
                onClick={() => {
                  soundFx.playCardTap();
                  onStepChange(idx, s.tab);
                }}
                className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                  done
                    ? 'bg-emerald-400'
                    : idx === safeIndex
                      ? 'bg-amber-400'
                      : 'bg-white/15 hover:bg-white/25'
                }`}
              />
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Skip
            </button>
            {isLast && !isReplay && (
              <span className="hidden sm:inline-flex items-center gap-2 text-[11px] tabular-nums text-amber-300 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />+100
                </span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Gem className="w-3.5 h-3.5" aria-hidden="true" />+25
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isOnTargetTab && !isLast && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playCardTap();
                  onGoToTab(step.tab);
                }}
                className="min-h-[36px] px-3 rounded-xl bg-amber-500/20 border border-amber-400/50 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Go to {step.tabLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              className="min-h-[36px] px-2.5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs font-semibold text-slate-200 hover:border-white/30 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              aria-label="Previous step"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <button
              type="button"
              onClick={goNext}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-all active:scale-[0.98] ${
                isLast || isStepDone
                  ? 'bg-[var(--cf-primary)] text-[var(--cf-primary-text)] hover:bg-[var(--cf-primary-hover)]'
                  : 'bg-[var(--cf-surface-deep)] border border-amber-400/45 text-amber-200 hover:bg-amber-500/15'
              }`}
            >
              <span>
                {isLast
                  ? isReplay
                    ? 'Finish Guide'
                    : 'Claim Bonus'
                  : isStepDone
                    ? 'Next Task'
                    : 'Skip Step'}
              </span>
              {!isLast && <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
