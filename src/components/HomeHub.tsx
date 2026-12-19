import React, { useEffect, useRef, useState } from 'react';
import {
  Swords,
  PackageOpen,
  Layers,
  Award,
  BookOpen,
  ChevronRight,
  X,
  Copy,
  Check,
  Heart,
  Flame,
  Sparkles,
} from 'lucide-react';
import {
  ALL_ELEMENTS,
  BOOSTER_PACKS,
  CARD_BY_ID,
  CARD_CATALOG,
  ELEMENT_MATRIX,
  PACK_COST,
  getDuelistRank,
  getRarityRank,
  type CombatElement,
} from '../shared/cards';
import { PlayerSave } from '../lib/storage';
import { EnergyBadge, TradingCard } from './TradingCard';

interface HomeHubProps {
  save: PlayerSave;
  onNavigate: (tab: 'battle' | 'packs' | 'binder' | 'quests') => void;
  onStartTutorial?: () => void;
}

export const HomeHub: React.FC<HomeHubProps> = ({ save, onNavigate, onStartTutorial }) => {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [aceFlipped, setAceFlipped] = useState(false);
  const [featuredLegendIdx, setFeaturedLegendIdx] = useState(0);
  const [legendFlipped, setLegendFlipped] = useState(false);
  const [selectedEl, setSelectedEl] = useState<CombatElement>('Fire');
  const [uidCopied, setUidCopied] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);
  const [isSwipingLegend, setIsSwipingLegend] = useState(false);

  const featuredLegends = [
    {
      id: 'quincy-sovereign',
      badge: 'TWIN SOVEREIGN',
      powerTitle: 'Crownfall Lead (#1)',
      eyebrow: 'Crownfall Legends · Boyfriend & Girlfriend',
      summaryLabel: 'Twin Heart Bond',
      summary:
        "Quincy is Sara's Boyfriend and leads the Crownfall Legends alongside Sara with the highest overall power.",
      borderClass: 'border-pink-400/25',
      eyebrowClass: 'text-pink-300',
      statClass: 'text-amber-300',
      dotClass: 'bg-amber-400',
      isCouple: true,
      isCute: true,
    },
    {
      id: 'sara-lumina',
      badge: 'STARLIGHT QUEEN',
      powerTitle: 'Crownfall Co-Lead (#2)',
      eyebrow: 'Crownfall Legends · Boyfriend & Girlfriend',
      summaryLabel: 'Twin Heart Bond',
      summary:
        "Sara is Quincy's Girlfriend and shines beside him as the radiant co-lead of the Crownfall Legends.",
      borderClass: 'border-pink-400/25',
      eyebrowClass: 'text-pink-300',
      statClass: 'text-amber-300',
      dotClass: 'bg-pink-400',
      isCouple: true,
      isCute: true,
    },
    {
      id: 'mac-celestia',
      badge: 'TOP SHIELD',
      powerTitle: 'Best Shield & Guard',
      eyebrow: 'Special Legend · Team Defense Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Mac holds the strongest Shield & Guard specialty among the six legends, protecting allies under twilight starlight.',
      borderClass: 'border-sky-300/35',
      eyebrowClass: 'text-sky-300',
      statClass: 'text-amber-200',
      dotClass: 'bg-sky-300',
      isCouple: false,
      isCute: true,
    },
    {
      id: 'alpha-eclipse',
      badge: 'TOP BURST',
      powerTitle: 'Highest Finisher DMG',
      eyebrow: 'Special Legend · Crimson Burst Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Alpha hits harder than any other legend of the six with his 245 DMG crimson katana finisher beneath the crescent moon.',
      borderClass: 'border-rose-500/35',
      eyebrowClass: 'text-rose-300',
      statClass: 'text-rose-300',
      dotClass: 'bg-rose-500',
      isCouple: false,
      isCute: false,
    },
    {
      id: 'rambo-obsidian',
      badge: 'TOP TANK',
      powerTitle: 'Highest HP Wall',
      eyebrow: 'Special Legend · Frontline Tank Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Rambo boasts the highest HP (365) of the six legends, absorbing massive storm damage while smashing back.',
      borderClass: 'border-orange-500/35',
      eyebrowClass: 'text-orange-300',
      statClass: 'text-orange-300',
      dotClass: 'bg-orange-500',
      isCouple: false,
      isCute: false,
    },
    {
      id: 'zyon-stormblade',
      badge: 'TOP OPENER',
      powerTitle: 'Fastest Move 1 Strike',
      eyebrow: 'Special Legend · Swift Combo Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Zyon delivers the fastest heavy opening hit (145 DMG Move 1) among the six legends with twin purple void blades.',
      borderClass: 'border-violet-500/35',
      eyebrowClass: 'text-violet-300',
      statClass: 'text-violet-300',
      dotClass: 'bg-violet-400',
      isCouple: false,
      isCute: false,
    },
    {
      id: 'abii-phantom',
      badge: 'TOP SUSTAIN',
      powerTitle: 'Best Drain & Control',
      eyebrow: 'Special Legend · Emerald Sustain Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Abii excels at staying alive and wearing rivals down with emerald phantom wisps and balanced dark-mystic power.',
      borderClass: 'border-emerald-500/35',
      eyebrowClass: 'text-emerald-300',
      statClass: 'text-emerald-300',
      dotClass: 'bg-emerald-400',
      isCouple: false,
      isCute: false,
    },
    {
      id: 'ken-cloudpuff',
      badge: 'TOP SPEED',
      powerTitle: '0 Retreat Cost',
      eyebrow: 'Special Legend · Wind Mobility Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Ken is the only Special Legend who retreats for 0 Energy, letting your team swap lanes effortlessly on glowing wind.',
      borderClass: 'border-cyan-300/35',
      eyebrowClass: 'text-cyan-300',
      statClass: 'text-cyan-200',
      dotClass: 'bg-cyan-300',
      isCouple: false,
      isCute: true,
    },
  ].filter((entry) => Boolean(CARD_BY_ID[entry.id]));

  const legendCount = featuredLegends.length;
  const safeLegendIdx = legendCount > 0 ? featuredLegendIdx % legendCount : 0;

  const stepLegendCard = (delta: 1 | -1) => {
    if (legendCount === 0) return;
    setFeaturedLegendIdx((prev) => (prev + delta + legendCount) % legendCount);
    setLegendFlipped(false);
  };

  useEffect(() => {
    if (legendCount < 2 || legendFlipped || isSwipingLegend) return;
    const timer = window.setTimeout(() => {
      setFeaturedLegendIdx((prev) => (prev + 1) % legendCount);
      setLegendFlipped(false);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [safeLegendIdx, legendCount, legendFlipped, isSwipingLegend]);

  const handleLegendSwipeStart = (x: number, y: number) => {
    swipeStartRef.current = { x, y };
    didSwipeRef.current = false;
    setIsSwipingLegend(true);
  };

  const handleLegendSwipeCancel = () => {
    swipeStartRef.current = null;
    setIsSwipingLegend(false);
  };

  const handleLegendSwipeEnd = (x: number, y: number) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    setIsSwipingLegend(false);
    if (!start) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      didSwipeRef.current = true;
      stepLegendCard(dx < 0 ? 1 : -1);
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 120);
    }
  };

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(save.playerUid).catch(() => {});
    setUidCopied(true);
    setTimeout(() => setUidCopied(false), 1800);
  };

  const activeDeck = save.decks[save.activeDeckIdx];
  const aceCardId =
    [...activeDeck].sort(
      (a, b) =>
        getRarityRank(CARD_BY_ID[b]?.rarity ?? 'Common') -
        getRarityRank(CARD_BY_ID[a]?.rarity ?? 'Common')
    )[0] ?? 'astral-solarius-ex';

  const aceCard = CARD_BY_ID[aceCardId] ?? CARD_CATALOG[2];
  const aceLevel = save.cardLevels[aceCard.id] ?? 1;
  const rank = getDuelistRank(save.xp);
  const discoveredCount = CARD_CATALOG.filter((c) => (save.collection[c.id] ?? 0) > 0).length;
  const matrixEntry = ELEMENT_MATRIX[selectedEl];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      {/* Main Game Hero: Ace Card Showcase + Play Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Featured Ace Card */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <TradingCard
            card={aceCard}
            level={aceLevel}
            size="lg"
            isFlipped={aceFlipped}
            interactiveTilt={true}
            autoShimmer={true}
            onClick={() => setAceFlipped((p) => !p)}
            badgeText="DECK ACE"
          />
          <p className="mt-3 text-xs text-slate-400">
            Active Deck Ace <span aria-hidden="true">·</span> Drag to tilt foil{' '}
            <span aria-hidden="true">·</span> Tap to flip
          </p>
        </div>

        {/* Right: Player Hub & Primary Actions */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <p className="text-xs font-semibold text-amber-400">
              {rank.title} · Level {rank.level} <span aria-hidden="true">·</span>{' '}
              <span className="font-mono tabular-nums">
                {save.wins}W – {save.losses}L
              </span>
            </p>
            <h1
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-3xl sm:text-4xl font-bold text-white mt-1.5 leading-tight [text-wrap:balance]"
            >
              Ready to Clash, {save.playerName}?
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Collect {CARD_CATALOG.length} cards across 20 elements, open {BOOSTER_PACKS.length}{' '}
              booster series, unlock 5-ability kits up to Lv. 5, and duel live in Discord.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUid}
                className="min-h-[34px] px-3 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] hover:border-amber-400/50 text-xs font-mono text-amber-200 inline-flex items-center gap-2 cursor-pointer transition-colors"
                title="Copy your permanent Player UID for gifts"
              >
                <span className="text-slate-400">UID:</span>
                <span className="font-bold tracking-wider">{save.playerUid}</span>
                {uidCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                )}
              </button>
              {uidCopied && (
                <span className="text-[11px] text-emerald-300 font-semibold">Copied!</span>
              )}
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('battle')}
              className="min-h-[54px] px-5 rounded-2xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] font-bold text-sm hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all flex items-center justify-between cursor-pointer shadow-lg"
            >
              <span className="inline-flex items-center gap-2.5">
                <Swords className="w-5 h-5" aria-hidden="true" />
                <span>Play Battle</span>
              </span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('packs')}
              className="min-h-[54px] px-5 rounded-2xl bg-[var(--cf-surface)] border border-amber-400/40 text-amber-200 font-bold text-sm hover:bg-[var(--cf-surface-alt)] active:scale-[0.98] transition-all flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                <PackageOpen className="w-5 h-5 text-amber-400" aria-hidden="true" />
                <span>
                  Open Packs ({Math.floor(save.gold / PACK_COST)} Ready)
                </span>
              </span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Secondary Quick Links */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('binder')}
              className="min-h-[48px] rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] px-3 py-2.5 text-left hover:border-white/25 transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                Collection
              </span>
              <p className="font-mono tabular-nums text-sm font-bold text-white mt-0.5">
                {discoveredCount}/{CARD_CATALOG.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('quests')}
              className="min-h-[48px] rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] px-3 py-2.5 text-left hover:border-white/25 transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                Stages Cleared
              </span>
              <p className="font-mono tabular-nums text-sm font-bold text-white mt-0.5">
                {save.defeatedBosses.length}/3
              </p>
            </button>

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="min-h-[48px] rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] px-3 py-2.5 text-left hover:border-amber-400/40 transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                Guide
              </span>
              <p className="text-sm font-bold text-emerald-300 mt-0.5">How to Play</p>
            </button>
          </div>
        </div>
      </div>

      {/* Featured Crownfall Legends: Swipeable Auto-Advancing Single-Card Showcase */}
      {featuredLegends.length > 0 && (() => {
        const activeMeta = featuredLegends[safeLegendIdx];
        const activeLegendCard = CARD_BY_ID[activeMeta.id];
        if (!activeLegendCard) return null;
        const activeOwned = (save.collection[activeLegendCard.id] ?? 0) > 0;
        const maxDamage = Math.max(...activeLegendCard.moves.map((m) => m.damage), 0);
        const activePowerLabel = `${activeLegendCard.name} · ${activeMeta.powerTitle} · ${activeLegendCard.hp} HP · ${maxDamage} DMG`;
        const nextLegendCard =
          CARD_BY_ID[featuredLegends[(safeLegendIdx + 1) % featuredLegends.length].id];

        return (
          <section
            aria-label="Featured Crownfall Legends"
            className={`rounded-2xl bg-[var(--cf-surface)] border ${activeMeta.borderClass} p-5 sm:p-6 space-y-5 transition-colors duration-300`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className={`text-xs font-semibold ${activeMeta.eyebrowClass} inline-flex items-center gap-1.5`}>
                  {activeMeta.isCouple ? (
                    <Heart className="w-3.5 h-3.5 fill-pink-400 text-pink-400" aria-hidden="true" />
                  ) : activeMeta.isCute ? (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{activeMeta.eyebrow}</span>
                </p>
                <h2
                  style={{ fontFamily: 'var(--font-display)' }}
                  className="text-xl sm:text-2xl font-bold text-white mt-0.5"
                >
                  {activeLegendCard.name}
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Swipe left or right · Next: {nextLegendCard?.name ?? 'Legend'} · Tap card to flip
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Single Swipeable Card Viewport */}
              <div className="lg:col-span-6 flex flex-col items-center gap-3">
                <div
                  onPointerDown={(e) => handleLegendSwipeStart(e.clientX, e.clientY)}
                  onPointerUp={(e) => handleLegendSwipeEnd(e.clientX, e.clientY)}
                  onPointerCancel={handleLegendSwipeCancel}
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    if (t) handleLegendSwipeStart(t.clientX, t.clientY);
                  }}
                  onTouchEnd={(e) => {
                    const t = e.changedTouches[0];
                    if (t) handleLegendSwipeEnd(t.clientX, t.clientY);
                  }}
                  onTouchCancel={handleLegendSwipeCancel}
                  className="w-full max-w-[330px] touch-pan-y select-none"
                >
                  <TradingCard
                    key={activeLegendCard.id}
                    card={activeLegendCard}
                    level={save.cardLevels[activeLegendCard.id] ?? 1}
                    size="lg"
                    isFlipped={legendFlipped}
                    interactiveTilt={true}
                    autoShimmer={true}
                    onClick={() => {
                      if (didSwipeRef.current) return;
                      setLegendFlipped((p) => !p);
                    }}
                    badgeText={activeMeta.badge}
                  />
                </div>

                {/* Non-interactive slide indicator dots */}
                <div className="flex items-center justify-center gap-2" aria-hidden="true">
                  {featuredLegends.map((item, idx) => (
                    <span
                      key={item.id}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        idx === safeLegendIdx ? `w-6 ${item.dotClass}` : 'w-2 bg-white/25'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Active Card Details & Story */}
              <div className="lg:col-span-6 space-y-4">
                <div className="space-y-1.5">
                  <p className={`text-xs font-mono tabular-nums font-semibold ${activeMeta.statClass}`}>
                    {activePowerLabel}
                  </p>
                  {activeLegendCard.relationship ? (
                    <p className="text-sm text-pink-300 font-semibold inline-flex items-center gap-1.5">
                      <Heart className="w-4 h-4 fill-pink-400 text-pink-400" aria-hidden="true" />
                      <span>{activeLegendCard.relationship.label}</span>
                    </p>
                  ) : (
                    <p className={`text-sm font-semibold ${activeMeta.eyebrowClass}`}>
                      {activeLegendCard.shortDescription}
                    </p>
                  )}
                  <p className="text-xs text-slate-300 leading-relaxed max-w-md pt-1">
                    <span className="text-white font-semibold">{activeMeta.summaryLabel}:</span>{' '}
                    {activeMeta.summary}
                  </p>
                </div>

                <div className="text-xs text-slate-400">
                  Status:{' '}
                  <span className={activeOwned ? 'text-emerald-300 font-semibold' : 'text-fuchsia-300 font-semibold'}>
                    {activeOwned
                      ? 'In Your Collection'
                      : 'Special Pack Exclusive (Requires Admin Special Token)'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('binder')}
                    className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    View in Binder
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('packs')}
                    className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs font-semibold text-slate-200 hover:border-amber-400/40 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Packs
                  </button>
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Interactive 20-Element Matrix + 3-Step Format */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-[var(--cf-border)]">
        <div className="lg:col-span-6 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 space-y-4">
          <h2
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-lg font-bold text-white"
          >
            Standard Battle Format &amp; Card Upgrades
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <p className="font-bold text-amber-300">01. Auto Energy</p>
              <p className="text-slate-300 leading-relaxed">
                Start with 2⚡ Energy (+1 Max/turn up to 6⚡). Tap any card and place it into Lane
                1, 2, or 3.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-bold text-emerald-300">02. Lane Evolution</p>
              <p className="text-slate-300 leading-relaxed">
                Drop a Stage 1 or EX card onto its Basic card for -1⚡ cost, +20 ATK, and +20
                Shield.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-bold text-sky-300">03. 5 Abilities (Lv. 1–5)</p>
              <p className="text-slate-300 leading-relaxed">
                Upgrade cards in the Binder with Gold &amp; Shards (+16% HP/ATK per level) to
                unlock all 5 passives.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-bold text-rose-300">04. Clash &amp; Win</p>
              <p className="text-slate-300 leading-relaxed">
                Tap <strong>CLASH!</strong> to strike all 3 lanes. Open lanes hit the enemy Leader
                directly!
              </p>
            </div>
          </div>
        </div>

        {/* Interactive 20-Element Matrix Explorer */}
        <div className="lg:col-span-6 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-lg font-bold text-white"
            >
              20-Element Advantage Matrix
            </h2>
            <span className="text-[11px] text-slate-400">Tap any element</span>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {ALL_ELEMENTS.map((el) => {
              const active = selectedEl === el;
              return (
                <button
                  key={el}
                  type="button"
                  onClick={() => setSelectedEl(el)}
                  title={el}
                  className={`min-h-[38px] rounded-xl border flex flex-col items-center justify-center gap-0.5 p-1 transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--cf-surface-alt)] border-amber-400 ring-1 ring-amber-400'
                      : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                  }`}
                >
                  <EnergyBadge type={el} size="xs" />
                  <span className="text-[9px] text-slate-200 truncate w-full text-center">
                    {el}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <EnergyBadge type={selectedEl} size="md" />
              <div>
                <p className={`font-bold ${matrixEntry.textColor}`}>
                  {selectedEl} · {matrixEntry.title}
                </p>
                <p className="text-[11px] text-slate-400">Balanced 20×20 combat chart</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-[10px] font-semibold text-emerald-300 block">
                  ×2 Strong vs.
                </span>
                <div className="flex items-center gap-2 mt-0.5 text-white font-semibold">
                  {matrixEntry.strongAgainst.map((target) => (
                    <span key={target} className="inline-flex items-center gap-1">
                      <EnergyBadge type={target} size="xs" />
                      {target}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-rose-300 block">
                  ×0.5 Weak vs.
                </span>
                <div className="flex items-center gap-2 mt-0.5 text-slate-300 font-semibold">
                  {matrixEntry.weakAgainst.map((target) => (
                    <span key={target} className="inline-flex items-center gap-1">
                      <EnergyBadge type={target} size="xs" />
                      {target}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Rules Guide"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-lg font-bold text-white"
              >
                Crownfall Game Guide
              </h2>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Close rules"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--cf-surface-alt)] text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
              <p>
                <strong className="text-white">Goal:</strong> Reduce the enemy Leader from{' '}
                <strong className="text-emerald-300">300 HP</strong> to 0 before they defeat you.
              </p>
              <p>
                <strong className="text-white">20-Element Matrix:</strong> Every element deals{' '}
                <strong className="text-emerald-300">×2 DMG</strong> to 2 elements and{' '}
                <strong className="text-rose-300">×0.5 DMG</strong> to 2 elements.
              </p>
              <p>
                <strong className="text-white">5-Ability Upgrades:</strong> Tap any owned card in
                your Binder to upgrade from <strong className="text-amber-300">Lv. 1 to Lv. 5</strong>
                , scaling HP/ATK and unlocking all 5 combat abilities!
              </p>
            </div>

            {onStartTutorial && (
              <div className="pt-3 border-t border-[var(--cf-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setRulesOpen(false);
                    onStartTutorial();
                  }}
                  className="min-h-[44px] w-full px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] transition-colors cursor-pointer"
                >
                  Replay Interactive Tutorial
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
