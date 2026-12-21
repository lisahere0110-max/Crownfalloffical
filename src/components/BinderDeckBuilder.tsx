import React, { useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  X,
  CheckCircle2,
  AlertTriangle,
  Gem,
  Wand2,
  Hammer,
  ArrowUpCircle,
  Search,
  Coins,
  Lock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  ALL_ELEMENTS,
  CARD_BY_ID,
  CARD_CATALOG,
  DECK_SIZE,
  ELEMENT_MATRIX,
  EnergyType,
  GameCard,
  MAX_CARD_LEVEL,
  getCardMaxHp,
  getCraftCost,
  getRarityRank,
  getSalvageValue,
  getUpgradeCost,
  isSpecialCardId,
  isEventCardId,
  type CombatElement,
} from '../shared/cards';
import { type CardOverride, getEffectiveCardStats } from '../shared/moderation';
import { EnergyBadge, TradingCard } from './TradingCard';
import { soundFx } from '../lib/audio';

interface BinderDeckBuilderProps {
  gold: number;
  shards: number;
  collection: Record<string, number>;
  cardLevels: Record<string, number>;
  cardOverrides: Record<string, CardOverride>;
  decks: [string[], string[]];
  activeDeckIdx: 0 | 1;
  onSelectDeckSlot: (idx: 0 | 1) => void;
  onChangeDeck: (nextDeck: string[]) => void;
  onCraftCard: (cardId: string, cost: number) => void;
  onSalvageExtras: (cardId: string, shardsGained: number) => void;
  onUpgradeCard: (cardId: string, goldCost: number, shardCost: number) => void;
  onInspectCard?: () => void;
}

type FilterOption = 'All' | 'Trainer' | EnergyType;

const FILTERS: FilterOption[] = ['All', 'Trainer', ...ALL_ELEMENTS];
const PAGE_SIZE = 24;

export const BinderDeckBuilder: React.FC<BinderDeckBuilderProps> = ({
  gold,
  shards,
  collection,
  cardLevels,
  cardOverrides,
  decks,
  activeDeckIdx,
  onSelectDeckSlot,
  onChangeDeck,
  onCraftCard,
  onSalvageExtras,
  onUpgradeCard,
  onInspectCard,
}) => {
  const [filter, setFilter] = useState<FilterOption>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [inspectedCard, setInspectedCard] = useState<GameCard | null>(null);
  const [flippedInspect, setFlippedInspect] = useState(false);

  const deck = decks[activeDeckIdx];
  const ownedUniqueCount = CARD_CATALOG.filter((c) => (collection[c.id] ?? 0) > 0).length;

  const deckCounts: Record<string, number> = {};
  for (const id of deck) {
    deckCounts[id] = (deckCounts[id] ?? 0) + 1;
  }

  const basicCount = deck.filter((id) => CARD_BY_ID[id]?.stage === 'Basic').length;
  const deckValid = deck.length === DECK_SIZE && basicCount >= 2;

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CARD_CATALOG.filter((card) => {
      if (ownedOnly && (collection[card.id] ?? 0) <= 0) return false;
      if (filter === 'Trainer' && card.kind !== 'Trainer') return false;
      if (filter !== 'All' && filter !== 'Trainer' && card.element !== filter) return false;
      if (q) {
        const hit =
          card.name.toLowerCase().includes(q) ||
          card.element.toLowerCase().includes(q) ||
          card.rarity.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [filter, searchQuery, ownedOnly, collection]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleCards = filteredCards.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleFilterChange = (f: FilterOption) => {
    setFilter(f);
    setPage(1);
  };

  const handleAddCard = (cardId: string) => {
    if (cardOverrides[cardId]?.disabled) return;
    const owned = collection[cardId] ?? 0;
    const inDeck = deckCounts[cardId] ?? 0;
    if (deck.length >= DECK_SIZE || inDeck >= owned || inDeck >= 2) return;
    soundFx.playCardTap();
    onChangeDeck([...deck, cardId]);
  };

  const handleRemoveCard = (cardId: string) => {
    const idx = deck.lastIndexOf(cardId);
    if (idx === -1) return;
    soundFx.playCardTap();
    const copy = [...deck];
    copy.splice(idx, 1);
    onChangeDeck(copy);
  };

  const handleAutoBuild = () => {
    const ownedCards = CARD_CATALOG.filter(
      (c) => (collection[c.id] ?? 0) > 0 && !cardOverrides[c.id]?.disabled
    );
    const sorted = [...ownedCards].sort((a, b) => {
      const lvA = cardLevels[a.id] ?? 1;
      const lvB = cardLevels[b.id] ?? 1;
      return (
        lvB - lvA ||
        getRarityRank(b.rarity) - getRarityRank(a.rarity) ||
        getCardMaxHp(b, lvB) - getCardMaxHp(a, lvA)
      );
    });
    const nextDeck: string[] = [];

    for (const c of sorted) {
      if (c.stage === 'Basic' && nextDeck.length < 4) {
        const copies = Math.min(2, collection[c.id] ?? 0, 4 - nextDeck.length);
        for (let i = 0; i < copies; i += 1) nextDeck.push(c.id);
      }
    }
    for (const c of sorted) {
      if (nextDeck.length >= DECK_SIZE) break;
      if (c.evolvesFrom && !nextDeck.includes(c.evolvesFrom)) continue;
      const already = nextDeck.filter((id) => id === c.id).length;
      const maxAllowed = Math.min(2, collection[c.id] ?? 0);
      if (already < maxAllowed) {
        nextDeck.push(c.id);
      }
    }
    for (const c of sorted) {
      if (nextDeck.length >= DECK_SIZE) break;
      const already = nextDeck.filter((id) => id === c.id).length;
      const maxAllowed = Math.min(2, collection[c.id] ?? 0);
      if (already < maxAllowed) {
        nextDeck.push(c.id);
      }
    }
    if (nextDeck.length === DECK_SIZE) {
      soundFx.playRareReveal();
      onChangeDeck(nextDeck);
    }
  };

  const inspectedOwned = inspectedCard ? collection[inspectedCard.id] ?? 0 : 0;
  const inspectedLevel = inspectedCard ? cardLevels[inspectedCard.id] ?? 1 : 1;
  const upgradeCost = inspectedCard
    ? getUpgradeCost(inspectedLevel, inspectedCard.rarity)
    : { gold: 0, shards: 0 };
  const canUpgrade =
    Boolean(inspectedCard) &&
    inspectedOwned > 0 &&
    inspectedLevel < MAX_CARD_LEVEL &&
    gold >= upgradeCost.gold &&
    shards >= upgradeCost.shards;

  const inspectedMatrix =
    inspectedCard && inspectedCard.element !== 'Star'
      ? ELEMENT_MATRIX[inspectedCard.element as CombatElement]
      : null;

  return (
    <div className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6 overflow-x-clip">
      {/* Header + Currencies + Deck Slot Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-400">
            Collector Binder &amp; Upgrade Forge <span aria-hidden="true">·</span>{' '}
            <span className="tabular-nums">
              {ownedUniqueCount}/{CARD_CATALOG.length} Discovered
            </span>
          </p>
          <h1
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-2xl sm:text-3xl font-bold text-white mt-1"
          >
            Binder, Upgrades &amp; Decks
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl bg-[var(--cf-surface)] border border-amber-400/30 px-3.5 py-2 flex items-center gap-2 text-xs">
            <Coins className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span className="tabular-nums font-bold text-amber-300">{gold}G</span>
          </div>

          <div className="rounded-xl bg-[var(--cf-surface)] border border-sky-400/30 px-3.5 py-2 flex items-center gap-2 text-xs">
            <Gem className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span className="tabular-nums font-bold text-sky-300">
              {shards} Shards
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)]">
            {([0, 1] as const).map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => onSelectDeckSlot(slot)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeDeckIdx === slot
                    ? 'bg-[var(--cf-primary)] text-[var(--cf-primary-text)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Deck {slot + 1}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Deck Strip */}
      <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="tabular-nums text-sm font-bold text-white">
              Deck {activeDeckIdx + 1}: {deck.length}/{DECK_SIZE}
            </span>
            {deckValid ? (
              <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Battle Ready ({basicCount} Basic)
              </span>
            ) : (
              <span className="text-xs font-semibold text-amber-200 inline-flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                Need {DECK_SIZE} cards &amp; 2+ Basic
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleAutoBuild}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--cf-surface-alt)] border border-amber-400/35 text-amber-200 text-xs font-semibold hover:bg-[var(--cf-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Auto-Build Best Deck</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(deckCounts).map(([cardId, count]) => {
            const c = CARD_BY_ID[cardId];
            if (!c) return null;
            const lv = cardLevels[cardId] ?? 1;
            return (
              <button
                key={cardId}
                type="button"
                onClick={() => handleRemoveCard(cardId)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--cf-surface-alt)] border border-[var(--cf-border)] hover:border-rose-400/50 text-xs text-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span className="font-semibold">{c.name}</span>
                <span className="tabular-nums text-[11px] text-sky-300">Lv.{lv}</span>
                <span className="tabular-nums text-amber-300">×{count}</span>
                <Minus className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + Owned Filter + 20-Element Scroller */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${CARD_CATALOG.length} cards, elements, or rarities...`}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setOwnedOnly((p) => !p);
              setPage(1);
            }}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              ownedOnly
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-slate-300 hover:text-white'
            }`}
          >
            {ownedOnly ? `Owned Only (${ownedUniqueCount})` : `Show All ${CARD_CATALOG.length}`}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => handleFilterChange(f)}
                className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--cf-primary)] text-[var(--cf-primary-text)]'
                    : 'bg-[var(--cf-surface)] border border-[var(--cf-border)] text-slate-300 hover:text-white'
                }`}
              >
                {f !== 'All' && f !== 'Trainer' && <EnergyBadge type={f} size="xs" />}
                <span>{f}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Card Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3.5">
        {visibleCards.map((card) => {
          const owned = collection[card.id] ?? 0;
          const level = cardLevels[card.id] ?? 1;
          const inDeck = deckCounts[card.id] ?? 0;
          const isDisabled = Boolean(cardOverrides[card.id]?.disabled);
          const canAdd =
            !isDisabled && owned > 0 && inDeck < owned && inDeck < 2 && deck.length < DECK_SIZE;
          const craftCost = getCraftCost(card.rarity);
          const salvageVal = getSalvageValue(card.rarity);
          const hasExtras = owned > 2;

          return (
            <div
              key={card.id}
              className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-2.5 flex flex-col justify-between gap-2"
            >
              <div className={owned === 0 || isDisabled ? 'opacity-45 grayscale' : ''}>
                <TradingCard
                  card={card}
                  level={level}
                  size="md"
                  interactiveTilt={false}
                  cardOverrides={cardOverrides}
                  badgeText={isDisabled ? 'BANNED' : undefined}
                  onClick={() => {
                    setFlippedInspect(false);
                    setInspectedCard(card);
                    onInspectCard?.();
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-1">
                  <span className="font-semibold text-slate-100 truncate">{card.name}</span>
                  <span className="tabular-nums text-slate-400 shrink-0">
                    {isDisabled ? 'BANNED' : owned > 0 ? `×${owned}` : '0'}
                  </span>
                </div>

                {owned > 0 ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRemoveCard(card.id)}
                        disabled={inDeck === 0}
                        aria-label={`Remove ${card.name}`}
                        className="min-h-[36px] flex-1 rounded-xl bg-[var(--cf-surface-alt)] text-slate-200 hover:bg-[var(--cf-surface-hover)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <span className="tabular-nums text-[11px] font-bold text-amber-300 px-1">
                        {inDeck}/2
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddCard(card.id)}
                        disabled={!canAdd}
                        aria-label={`Add ${card.name}`}
                        className="min-h-[36px] flex-1 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] hover:bg-[var(--cf-primary-hover)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFlippedInspect(false);
                        setInspectedCard(card);
                        onInspectCard?.();
                      }}
                      className="w-full min-h-[34px] rounded-lg bg-[var(--cf-surface-alt)] border border-amber-400/30 text-[11px] font-semibold text-amber-200 hover:bg-[var(--cf-surface-hover)] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Lv.{level}/{MAX_CARD_LEVEL} · 5 Abilities
                      </span>
                    </button>

                    {hasExtras && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playEnergyAttach();
                          onSalvageExtras(card.id, salvageVal);
                        }}
                        className="w-full min-h-[32px] rounded-lg bg-[var(--cf-surface-alt)] border border-sky-400/30 text-[11px] font-semibold text-sky-300 hover:bg-[var(--cf-surface-hover)] cursor-pointer"
                      >
                        Salvage Extra (+{salvageVal}S)
                      </button>
                    )}
                  </div>
                ) : isEventCardId(card.id) ? (
                  <div className="w-full min-h-[38px] rounded-xl bg-[#241b11] border border-amber-400/40 text-[11px] font-semibold text-amber-300 inline-flex items-center justify-center gap-1.5 px-2 text-center">
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Event Exclusive</span>
                  </div>
                ) : isSpecialCardId(card.id) ? (
                  <div className="w-full min-h-[38px] rounded-xl bg-[#181529] border border-fuchsia-400/35 text-[11px] font-semibold text-fuchsia-300 inline-flex items-center justify-center gap-1.5 px-2 text-center">
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Special Pack Only</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={shards < craftCost}
                    onClick={() => {
                      soundFx.playRareReveal();
                      onCraftCard(card.id, craftCost);
                    }}
                    className="w-full min-h-[38px] rounded-xl bg-[var(--cf-surface-alt)] border border-sky-400/40 text-xs font-semibold text-sky-200 hover:bg-sky-500 hover:text-slate-950 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Craft ({craftCost}S)</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
          <p className="text-xs text-slate-400 tabular-nums">
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filteredCards.length)} of {filteredCards.length} cards
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[40px] px-3 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-xs font-semibold text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <span className="tabular-nums text-xs text-slate-300 px-2">
              {safePage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[40px] px-3 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-xs font-semibold text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Card Inspector & 5-Ability Upgrade Modal */}
      {inspectedCard && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setInspectedCard(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:col-span-5 flex flex-col items-center gap-2">
              <TradingCard
                card={inspectedCard}
                level={inspectedLevel}
                size="lg"
                isFlipped={flippedInspect}
                interactiveTilt={true}
                autoShimmer={true}
                cardOverrides={cardOverrides}
                onClick={() => setFlippedInspect((prev) => !prev)}
              />
              <p className="text-[11px] text-slate-400">Drag to tilt · Tap card to flip</p>
            </div>

            <div className="md:col-span-7 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-300">
                      {inspectedCard.element} · {inspectedCard.rarity} · Lv.{inspectedLevel}/
                      {MAX_CARD_LEVEL}
                    </p>
                    <h2
                      style={{ fontFamily: 'var(--font-display)' }}
                      className="text-xl sm:text-2xl font-bold text-white mt-0.5"
                    >
                      {inspectedCard.name}
                    </h2>
                    {inspectedCard.kind === 'Creature' && (
                      <p className="tabular-nums text-xs text-slate-300 mt-1">
                        HP {getEffectiveCardStats(inspectedCard, inspectedLevel, cardOverrides).hp} · ATK{' '}
                        {getEffectiveCardStats(inspectedCard, inspectedLevel, cardOverrides).atk}
                        {inspectedMatrix && (
                          <span>
                            {' '}
                            · ×2 vs {inspectedMatrix.strongAgainst.join(' & ')}
                          </span>
                        )}
                      </p>
                    )}
                    {inspectedCard.relationship && (
                      <p className="text-xs font-semibold text-pink-300 mt-1">
                        ♥ {inspectedCard.relationship.label} · {inspectedCard.relationship.bondBonus}
                      </p>
                    )}
                    {inspectedCard.shortDescription && (
                      <p className="text-xs italic text-slate-300 mt-1">
                        {inspectedCard.shortDescription}
                      </p>
                    )}
                    {cardOverrides[inspectedCard.id]?.disabled && (
                      <p className="text-xs font-bold text-rose-300 mt-1">
                        Temporarily banned from ranked battles by Arena Moderator.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectedCard(null)}
                    aria-label="Close card inspector"
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--cf-surface-alt)] text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                {/* All 5 Abilities */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-200">
                    5-Ability Kit ({Math.min(5, inspectedLevel)}/5 Unlocked)
                  </p>
                  <div className="space-y-1.5 max-h-[230px] overflow-y-auto pr-1">
                    {inspectedCard.abilities.map((ab) => {
                      const unlocked = inspectedLevel >= ab.unlockLevel;
                      return (
                        <div
                          key={`${inspectedCard.id}-ab-${ab.unlockLevel}`}
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            unlocked
                              ? 'bg-[var(--cf-surface-alt)] border-emerald-400/35 text-slate-100'
                              : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] text-slate-400 opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold inline-flex items-center gap-1.5">
                              {unlocked ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Lock
                                  className="w-3.5 h-3.5 text-slate-500 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              {ab.name}
                            </span>
                            <span className="tabular-nums text-[10px] font-semibold">
                              {unlocked ? 'ACTIVE' : `Lv.${ab.unlockLevel}`}
                            </span>
                          </div>
                          <p className="text-[11px] mt-0.5 leading-snug">{ab.description}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Upgrade Action Bar */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                {inspectedOwned <= 0 ? (
                  <p className="text-xs text-slate-400">
                    Craft or pull this card first to unlock Level 1–5 upgrades.
                  </p>
                ) : inspectedLevel >= MAX_CARD_LEVEL ? (
                  <div className="min-h-[44px] rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 flex items-center justify-center text-xs font-bold text-emerald-300">
                    MAX LEVEL REACHED (Lv. 5/5 · All 5 Abilities Active)
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canUpgrade}
                    onClick={() => {
                      soundFx.playRareReveal();
                      onUpgradeCard(inspectedCard.id, upgradeCost.gold, upgradeCost.shards);
                    }}
                    className="min-h-[48px] w-full rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
                    <span>
                      Upgrade to Lv.{inspectedLevel + 1} ({upgradeCost.gold}G · {upgradeCost.shards}{' '}
                      Shards)
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
