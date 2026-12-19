import React, { useMemo, useState } from 'react';
import { PackageOpen, Sparkles, Coins, Eye, Layers, Gem, Crown, Lock } from 'lucide-react';
import {
  BOOSTER_PACKS,
  BoosterPackDef,
  CARD_BY_ID,
  GameCard,
  SPECIAL_PACK_DEF,
  SPECIAL_PACK_TOKEN_COST,
  getRarityRank,
  getSalvageValue,
  rollBoosterPack,
  rollSpecialPack,
} from '../shared/cards';
import {
  CardOverride,
  LiveGameConfig,
  PackOverride,
  getEffectivePackConfig,
} from '../shared/moderation';
import { EnergyBadge, TradingCard } from './TradingCard';
import { soundFx } from '../lib/audio';
import quincyArtUrl from '../assets/images/quincy_anime_boy_1797643751475.jpg';
import saraArtUrl from '../assets/images/sara_anime_girl_1797643750979.jpg';
import alphaArtUrl from '../assets/images/alpha_sleek_crimson_1797672611550.jpg';
import ramboArtUrl from '../assets/images/rambo_sleek_amber_1797672611982.jpg';
import zyonArtUrl from '../assets/images/zyon_dark_anime_1797672285690.jpg';
import abiiArtUrl from '../assets/images/abii_dark_anime_1797672286509.jpg';
import macArtUrl from '../assets/images/mac_cool_boy_1797678613383.jpg';
import kenArtUrl from '../assets/images/ken_cute_anime_1797677424497.jpg';

const SPECIAL_PORTRAIT_URLS: Record<string, string> = {
  'quincy-sovereign': quincyArtUrl,
  'sara-lumina': saraArtUrl,
  'mac-celestia': macArtUrl,
  'alpha-eclipse': alphaArtUrl,
  'rambo-obsidian': ramboArtUrl,
  'zyon-stormblade': zyonArtUrl,
  'abii-phantom': abiiArtUrl,
  'ken-cloudpuff': kenArtUrl,
};

interface PackOpenerProps {
  gold: number;
  specialTokens: number;
  pityCounter: number;
  collection: Record<string, number>;
  gameConfig: LiveGameConfig;
  cardOverrides: Record<string, CardOverride>;
  packOverrides: Record<string, PackOverride>;
  onPackOpened: (cards: GameCard[], cost: number, bonusShards: number, pulledChase: boolean) => void;
  onSpecialPackOpened: (card: GameCard, tokenCost: number, bonusShards: number) => void;
  onClaimBonusGold: () => void;
  onGoToBattle: () => void;
}

export const PackOpener: React.FC<PackOpenerProps> = ({
  gold,
  specialTokens,
  pityCounter,
  collection,
  gameConfig,
  cardOverrides,
  packOverrides,
  onPackOpened,
  onSpecialPackOpened,
  onClaimBonusGold,
  onGoToBattle,
}) => {
  const [selectedPack, setSelectedPack] = useState<BoosterPackDef>(BOOSTER_PACKS[0]);
  const [pulledCards, setPulledCards] = useState<GameCard[] | null>(null);
  const [openedSpecialPack, setOpenedSpecialPack] = useState(false);
  const [revealed, setRevealed] = useState<boolean[]>([]);
  const [newFlags, setNewFlags] = useState<boolean[]>([]);
  const [earnedShards, setEarnedShards] = useState(0);
  const [isRipping, setIsRipping] = useState(false);

  const effectiveSelected = getEffectivePackConfig(selectedPack, gameConfig, packOverrides);
  const packsUntilGuaranteed = Math.max(1, effectiveSelected.pityThreshold - pityCounter);
  const specialCards = useMemo(
    () => SPECIAL_PACK_DEF.cardIds.map((id) => CARD_BY_ID[id]).filter(Boolean),
    []
  );

  const disabledCardSet = useMemo(() => {
    const s = new Set<string>();
    for (const ov of Object.values(cardOverrides)) {
      if (ov.disabled) s.add(ov.cardId);
    }
    return s;
  }, [cardOverrides]);

  const handleOpenPack = () => {
    if (effectiveSelected.disabled || gold < effectiveSelected.cost || isRipping) return;
    setIsRipping(true);
    soundFx.playPackRip();

    const forceChase = pityCounter + 1 >= effectiveSelected.pityThreshold;
    const cards = rollBoosterPack(
      selectedPack.id,
      forceChase,
      effectiveSelected.chaseChance,
      disabledCardSet
    );

    const tempCounts = { ...collection };
    const isNewArr: boolean[] = [];
    let bonusShards = 0;

    for (const c of cards) {
      const current = tempCounts[c.id] ?? 0;
      isNewArr.push(current === 0);
      if (current >= 2) {
        bonusShards += Math.round(getSalvageValue(c.rarity) * 0.5);
      }
      tempCounts[c.id] = current + 1;
    }

    const pulledChase = cards.some((c) => getRarityRank(c.rarity) >= 3);

    setTimeout(() => {
      onPackOpened(cards, effectiveSelected.cost, bonusShards, pulledChase);
      setOpenedSpecialPack(false);
      setPulledCards(cards);
      setRevealed(cards.map(() => false));
      setNewFlags(isNewArr);
      setEarnedShards(bonusShards);
      setIsRipping(false);
    }, 320);
  };

  const handleOpenSpecialPack = () => {
    if (specialTokens < SPECIAL_PACK_TOKEN_COST || isRipping) return;
    setIsRipping(true);
    soundFx.playPackRip();

    // Guarantees strictly 1 Special Card per single Special Pack opening
    const card = rollSpecialPack(disabledCardSet);
    const current = collection[card.id] ?? 0;
    const isNew = current === 0;
    const bonusShards = current >= 2 ? Math.round(getSalvageValue(card.rarity) * 0.5) : 0;

    setTimeout(() => {
      onSpecialPackOpened(card, SPECIAL_PACK_TOKEN_COST, bonusShards);
      setOpenedSpecialPack(true);
      setPulledCards([card]);
      setRevealed([false]);
      setNewFlags([isNew]);
      setEarnedShards(bonusShards);
      setIsRipping(false);
    }, 360);
  };

  const handleRevealCard = (idx: number) => {
    if (!pulledCards || revealed[idx]) return;
    const card = pulledCards[idx];
    if (openedSpecialPack || getRarityRank(card.rarity) >= 3) {
      soundFx.playRareReveal();
    } else {
      soundFx.playCardTap();
    }
    setRevealed((prev) => prev.map((v, i) => (i === idx ? true : v)));
  };

  const handleRevealAll = () => {
    if (!pulledCards) return;
    const hasChase = openedSpecialPack || pulledCards.some((c) => getRarityRank(c.rarity) >= 3);
    if (hasChase) {
      soundFx.playRareReveal();
    } else {
      soundFx.playCardTap();
    }
    setRevealed(pulledCards.map(() => true));
  };

  const allRevealed = pulledCards !== null && revealed.every(Boolean);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {!pulledCards ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-amber-400">
                8 Booster Series + Special Pack <span aria-hidden="true">·</span> Pity Counter:{' '}
                <span className="font-mono tabular-nums text-white">
                  EX guaranteed within {packsUntilGuaranteed} pack
                  {packsUntilGuaranteed > 1 ? 's' : ''}
                </span>
                {gameConfig.dropRateMultiplier > 1 && (
                  <span className="ml-2 text-emerald-300 font-mono tabular-nums">
                    ({gameConfig.dropRateMultiplier.toFixed(1)}× EX Event)
                  </span>
                )}
              </p>
              <h1
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-2xl sm:text-3xl font-bold text-white mt-1"
              >
                Choose a Booster Pack
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className="font-mono tabular-nums text-sm font-bold text-fuchsia-300 inline-flex items-center gap-1.5"
                title="Admin-only Special Token currency for Special Pack"
              >
                <Crown className="w-4 h-4 text-fuchsia-400" aria-hidden="true" />
                {specialTokens} Special
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-amber-300 inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" aria-hidden="true" />
                {gold} Gold
              </span>
              {gold < 100 && (
                <button
                  type="button"
                  onClick={onClaimBonusGold}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#1D2638] border border-amber-400/40 text-amber-200 text-xs font-semibold hover:bg-[#263148] cursor-pointer"
                >
                  +100 Free Gold
                </button>
              )}
            </div>
          </div>

          {/* Exclusive Special Pack Banner */}
          <section
            aria-label="Special Pack"
            className="rounded-2xl bg-[#181529] border border-fuchsia-400/40 p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-[0_20px_50px_-20px_rgba(192,132,252,0.3)]"
          >
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-fuchsia-300">
                <Crown className="w-4 h-4 text-fuchsia-400" aria-hidden="true" />
                <span>Admin-Token Exclusive · 1 Special Card Per Pack</span>
              </div>
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-2xl sm:text-3xl font-bold text-white"
              >
                {SPECIAL_PACK_DEF.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl">
                Contains all <strong className="text-white">8 Special Cards</strong> (Quincy, Sara,
                Mac, Alpha, Rambo, Zyon, Abii &amp; Ken). Each opening costs{' '}
                <strong className="text-fuchsia-300">
                  {SPECIAL_PACK_TOKEN_COST} Special Token
                </strong>{' '}
                and awards <strong className="text-white">exactly 1 Special Card</strong>. Only
                admins can grant Special Tokens via your Mailbox.
              </p>

              {/* 8 Special Cards Preview Strip */}
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1">
                {specialCards.map((c) => {
                  const owned = (collection[c.id] ?? 0) > 0;
                  return (
                    <div
                      key={c.id}
                      className={`rounded-xl bg-[#0D0F1B] border overflow-hidden ${
                        owned ? 'border-emerald-400/45' : 'border-white/15'
                      }`}
                    >
                      <div className="aspect-[3/4] overflow-hidden bg-[#090D16]">
                        <img
                          src={SPECIAL_PORTRAIT_URLS[c.id]}
                          alt={c.name}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <p className="px-1.5 py-1 text-[10px] font-bold text-white text-center truncate">
                        {c.name}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col items-center lg:items-end justify-center gap-3">
              <div className="rounded-xl bg-[#0D0F1B] border border-fuchsia-400/30 px-4 py-3 text-center lg:text-right w-full max-w-[300px]">
                <p className="text-[11px] text-slate-400">Your Special Tokens</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-fuchsia-300 inline-flex items-center gap-2 mt-0.5">
                  <Crown className="w-5 h-5 text-fuchsia-400" aria-hidden="true" />
                  <span>{specialTokens}</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Cost: {SPECIAL_PACK_TOKEN_COST} Special Token · Pull: 1 Special Card
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenSpecialPack}
                disabled={specialTokens < SPECIAL_PACK_TOKEN_COST || isRipping}
                className="min-h-[48px] w-full max-w-[300px] px-6 rounded-xl bg-fuchsia-500 text-slate-950 text-sm font-bold hover:bg-fuchsia-400 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {specialTokens < SPECIAL_PACK_TOKEN_COST ? (
                  <>
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Needs Admin Special Token</span>
                  </>
                ) : (
                  <>
                    <Crown className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isRipping
                        ? 'Opening Special Pack...'
                        : `Open Special Pack (${SPECIAL_PACK_TOKEN_COST} Token)`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* 8 Pack Selector Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {BOOSTER_PACKS.map((pack) => {
              const active = selectedPack.id === pack.id;
              const eff = getEffectivePackConfig(pack, gameConfig, packOverrides);
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    soundFx.playCardTap();
                    setSelectedPack(pack);
                  }}
                  className={`rounded-2xl p-3.5 text-left border transition-all flex items-center gap-3 cursor-pointer ${
                    active
                      ? 'bg-[var(--cf-surface-alt)] border-amber-400 ring-1 ring-amber-400'
                      : 'bg-[var(--cf-surface)] border-[var(--cf-border)] hover:border-white/25'
                  } ${eff.disabled ? 'opacity-50' : ''}`}
                >
                  <div className="w-14 h-20 rounded-xl overflow-hidden border border-amber-300/40 shrink-0 bg-[#0B1120]">
                    <img
                      src={pack.featuredImage}
                      alt={pack.featuredName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2
                      style={{ fontFamily: 'var(--font-display)' }}
                      className="text-sm font-bold text-white truncate"
                    >
                      {pack.name}
                    </h2>
                    <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                      {eff.disabled ? 'Temporarily paused by Moderator' : pack.subtitle}
                    </p>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="font-mono tabular-nums text-xs font-bold text-amber-300">
                        {eff.disabled ? 'CLOSED' : `${eff.cost}G`}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {pack.elements.slice(0, 4).map((el) => (
                          <EnergyBadge key={el} type={el} size="xs" />
                        ))}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Pack Ripper Showcase */}
          <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 flex justify-center">
              <button
                type="button"
                onClick={handleOpenPack}
                disabled={effectiveSelected.disabled || gold < effectiveSelected.cost || isRipping}
                className={`relative w-full max-w-[260px] aspect-[5/7] rounded-[24px] p-[5px] bg-gradient-to-br from-amber-200 via-amber-500 to-rose-600 shadow-[0_24px_60px_-15px_rgba(245,158,11,0.35)] transition-transform ${
                  !effectiveSelected.disabled && gold >= effectiveSelected.cost
                    ? 'hover:scale-[1.02] active:scale-[0.98] cursor-pointer'
                    : 'opacity-55 cursor-not-allowed'
                } ${isRipping ? 'scale-105 opacity-70' : ''}`}
              >
                <div className="relative w-full h-full rounded-[19px] bg-[#0B1120] overflow-hidden flex flex-col justify-between p-5 border border-amber-200/40">
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 holo-etched-lines opacity-65"
                  />
                  <div className="relative z-10 flex items-center justify-between text-[11px] text-amber-200 font-semibold border-b border-amber-300/25 pb-2">
                    <span>5 CARDS</span>
                    <span className="font-mono tabular-nums">{effectiveSelected.cost}G</span>
                  </div>

                  <div className="relative z-10 my-auto flex flex-col items-center text-center">
                    <div className="w-28 h-28 rounded-full border-2 border-amber-300/60 overflow-hidden shadow-lg shadow-amber-500/20">
                      <img
                        src={selectedPack.featuredImage}
                        alt={selectedPack.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <h3
                      style={{ fontFamily: 'var(--font-display)' }}
                      className="mt-4 text-xl font-bold text-white"
                    >
                      {selectedPack.name}
                    </h3>
                    <p className="text-xs text-amber-200/90 mt-1">
                      Chase: {selectedPack.featuredName}
                    </p>
                  </div>

                  <div className="relative z-10 pt-3 border-t border-amber-300/25 flex items-center justify-center gap-2 text-xs font-bold text-amber-300">
                    <PackageOpen className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {effectiveSelected.disabled
                        ? 'Pack Paused'
                        : isRipping
                          ? 'Opening...'
                          : `Tap to Rip (${effectiveSelected.cost} Gold)`}
                    </span>
                  </div>
                </div>
              </button>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <h3
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-xl sm:text-2xl font-bold text-white"
              >
                {selectedPack.name} Booster
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {selectedPack.subtitle}. Every card packs a 5-Ability Kit unlocked through Card
                Upgrades (Lv. 1–5). Duplicate pulls beyond 2 copies turn into{' '}
                <strong className="text-sky-300">Crown Shards</strong> for crafting &amp; upgrades!
              </p>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-semibold text-slate-200">Featured Elements:</span>
                {selectedPack.elements.length >= 20 ? (
                  <span className="text-amber-300 font-semibold">All 20 Elements</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                    {selectedPack.elements.map((el) => (
                      <span key={el} className="inline-flex items-center gap-1 text-slate-200">
                        <EnergyBadge type={el} size="xs" />
                        {el}
                      </span>
                    ))}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleOpenPack}
                  disabled={effectiveSelected.disabled || gold < effectiveSelected.cost || isRipping}
                  className="min-h-[48px] px-6 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 cursor-pointer"
                >
                  <PackageOpen className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {effectiveSelected.disabled
                      ? 'Pack Paused by Moderator'
                      : `Open Pack (${effectiveSelected.cost} Gold)`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onGoToBattle}
                  className="min-h-[48px] px-4 rounded-xl bg-[var(--cf-surface-alt)] border border-[var(--cf-border)] text-slate-200 text-xs font-semibold hover:text-white cursor-pointer"
                >
                  Battle for Gold
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Pack Reveal View */
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p
                className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                  openedSpecialPack ? 'text-fuchsia-300' : 'text-amber-400'
                }`}
              >
                {openedSpecialPack ? (
                  <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {openedSpecialPack
                    ? 'Special Pack Opened · Tap card to reveal your 1 Special Card'
                    : `${selectedPack.name} Opened · Tap cards to reveal`}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-1">
                <h2
                  style={{ fontFamily: 'var(--font-display)' }}
                  className="text-2xl font-bold text-white"
                >
                  {openedSpecialPack ? 'Your Special Card Pull' : 'Your 5-Card Pull'}
                </h2>
                {earnedShards > 0 && (
                  <span className="text-xs font-mono tabular-nums text-sky-300 inline-flex items-center gap-1">
                    <Gem className="w-3.5 h-3.5" aria-hidden="true" />+{earnedShards} Duplicate
                    Shards
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!allRevealed && (
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--cf-surface-alt)] border border-[var(--cf-border-strong)] text-slate-100 text-xs font-semibold hover:bg-[var(--cf-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  <span>Reveal {openedSpecialPack ? 'Card' : 'All'}</span>
                </button>
              )}
              {openedSpecialPack ? (
                <button
                  type="button"
                  onClick={handleOpenSpecialPack}
                  disabled={specialTokens < SPECIAL_PACK_TOKEN_COST}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-fuchsia-500 text-slate-950 text-xs font-bold hover:bg-fuchsia-400 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  <span>Open Another ({SPECIAL_PACK_TOKEN_COST} Token)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenPack}
                  disabled={effectiveSelected.disabled || gold < effectiveSelected.cost}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PackageOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Open Another ({effectiveSelected.cost}G)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPulledCards(null);
                  setOpenedSpecialPack(false);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-slate-300 text-xs font-semibold hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>
          </div>

          {openedSpecialPack ? (
            <div className="flex flex-col items-center justify-center py-4 gap-3">
              {pulledCards.map((card, idx) => (
                <div key={`${card.id}-${idx}`} className="flex flex-col items-center gap-3 w-full max-w-[330px]">
                  <TradingCard
                    card={card}
                    size="lg"
                    isFlipped={!revealed[idx]}
                    interactiveTilt={revealed[idx]}
                    autoShimmer={revealed[idx]}
                    onClick={() => handleRevealCard(idx)}
                    badgeText={newFlags[idx] ? 'NEW SPECIAL' : 'SPECIAL'}
                    cardOverrides={cardOverrides}
                  />
                  <p className="text-sm text-center text-white font-bold">
                    {revealed[idx] ? card.name : 'Tap to Reveal Your Special Card'}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {pulledCards.map((card, idx) => (
                <div key={`${card.id}-${idx}`} className="flex flex-col items-center gap-2">
                  <TradingCard
                    card={card}
                    size="md"
                    isFlipped={!revealed[idx]}
                    interactiveTilt={revealed[idx]}
                    onClick={() => handleRevealCard(idx)}
                    badgeText={newFlags[idx] ? 'NEW' : undefined}
                    cardOverrides={cardOverrides}
                  />
                  <p className="text-xs text-center text-slate-300 font-medium truncate w-full">
                    {revealed[idx] ? card.name : 'Tap to Reveal'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
