import React, { useState } from 'react';
import {
  Swords,
  PackageOpen,
  Layers,
  Award,
  BookOpen,
  ChevronRight,
  X,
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
}

export const HomeHub: React.FC<HomeHubProps> = ({ save, onNavigate }) => {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [aceFlipped, setAceFlipped] = useState(false);
  const [selectedEl, setSelectedEl] = useState<CombatElement>('Fire');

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
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('battle')}
              className="min-h-[54px] px-5 rounded-2xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 active:scale-[0.98] transition-all flex items-center justify-between cursor-pointer shadow-lg shadow-amber-500/15"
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
              className="min-h-[54px] px-5 rounded-2xl bg-[#161F30] border border-amber-400/40 text-amber-200 font-bold text-sm hover:bg-[#1E2940] active:scale-[0.98] transition-all flex items-center justify-between cursor-pointer"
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
              className="min-h-[48px] rounded-xl bg-[#151C2A] border border-white/10 px-3 py-2.5 text-left hover:border-white/25 transition-colors cursor-pointer"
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
              className="min-h-[48px] rounded-xl bg-[#151C2A] border border-white/10 px-3 py-2.5 text-left hover:border-white/25 transition-colors cursor-pointer"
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
              className="min-h-[48px] rounded-xl bg-[#151C2A] border border-white/10 px-3 py-2.5 text-left hover:border-amber-400/40 transition-colors cursor-pointer"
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

      {/* Interactive 20-Element Matrix + 3-Step Format */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-white/10">
        <div className="lg:col-span-6 rounded-2xl bg-[#151C2A] border border-white/10 p-5 space-y-4">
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
        <div className="lg:col-span-6 rounded-2xl bg-[#151C2A] border border-white/10 p-5 space-y-3">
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
                      ? 'bg-[#202C45] border-amber-400 ring-1 ring-amber-400'
                      : 'bg-[#0F1522] border-white/10 hover:border-white/25'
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

          <div className="rounded-xl bg-[#0E131E] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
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
            className="w-full max-w-lg rounded-2xl bg-[#151C2A] border border-white/15 p-5 sm:p-6 space-y-4"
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
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#1D2638] text-white inline-flex items-center justify-center cursor-pointer"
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
          </div>
        </div>
      )}
    </div>
  );
};
