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
  Gift,
  Clock,
  CheckCircle2,
  Coins,
  Gem,
  Crown,
  User,
  Shield,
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
import {
  CHRISTMAS_EVENT_CARD_ID,
  CHRISTMAS_EVENT_REWARD_GOLD,
  CHRISTMAS_EVENT_REWARD_SHARDS,
  CHRISTMAS_EVENT_TASKS,
  getChristmasEventCountdown,
  isChristmasEventActive,
  isChristmasEventComplete,
} from '../shared/seasonal';
import {
  DAILY_REWARD_GOLD,
  DAILY_REWARD_SHARDS,
  PlayerSave,
  canClaimDailyReward,
} from '../lib/storage';
import {
  COMPANION_PETS,
  PROFILE_BANNERS,
  PROFILE_FRAMES,
} from '../shared/moderation';
import {
  GuildClientSnapshot,
  formatWarCountdown,
  getGuildLevelDef,
} from '../shared/guilds';
import { EnergyBadge, TradingCard } from './TradingCard';
import { CompanionPetArt } from './CompanionPetArt';
import { GuildCrest } from './GuildCrest';
import { soundFx } from '../lib/audio';

interface HomeHubProps {
  save: PlayerSave;
  guildSnapshot?: GuildClientSnapshot | null;
  onNavigate: (tab: 'battle' | 'packs' | 'binder' | 'quests' | 'guilds') => void;
  onStartTutorial?: () => void;
  onClaimChristmasEvent?: () => void;
  christmasEventActive?: boolean;
  onClaimDailyReward?: () => void;
  onOpenProfile?: () => void;
  onAceFlip?: () => void;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  save,
  guildSnapshot,
  onNavigate,
  onStartTutorial,
  onClaimChristmasEvent,
  christmasEventActive,
  onClaimDailyReward,
  onOpenProfile,
  onAceFlip,
}) => {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [aceFlipped, setAceFlipped] = useState(false);
  const [santaFlipped, setSantaFlipped] = useState(false);
  const [eventNow, setEventNow] = useState<Date>(() => new Date());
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
        'Mac holds the strongest Shield & Guard specialty among the legends, protecting allies under twilight starlight.',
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
        'Alpha hits harder than any other friend legend with his 245 DMG crimson katana finisher beneath the crescent moon.',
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
        'Rambo boasts the highest HP (365) among the friend legends, absorbing massive storm damage while smashing back.',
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
        'Zyon delivers the fastest heavy opening hit (145 DMG Move 1) among the legends with twin purple void blades.',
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
        'Abiiyee excels at staying alive and wearing rivals down with emerald phantom wisps and balanced dark-mystic power.',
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
    {
      id: 'pavanai-tempest',
      badge: 'TOP CRIT',
      powerTitle: 'Best Precision & Crit',
      eyebrow: 'Special Legend · Precision Storm Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Pavanai stays calm under twilight skies, striking weak spots with pinpoint golden storm sparks for top precision.',
      borderClass: 'border-blue-400/35',
      eyebrowClass: 'text-blue-300',
      statClass: 'text-amber-300',
      dotClass: 'bg-blue-400',
      isCouple: false,
      isCute: false,
    },
    {
      id: 'ira-blossom',
      badge: 'TOP HEAL',
      powerTitle: 'Best Heal & Support',
      eyebrow: 'Special Legend · Blossom Support Specialist',
      summaryLabel: 'Top Specialty',
      summary:
        'Ira brightens every duel with drifting cherry blossoms and warm fairy sparkles, keeping allies restored and strong.',
      borderClass: 'border-pink-300/35',
      eyebrowClass: 'text-pink-200',
      statClass: 'text-rose-200',
      dotClass: 'bg-pink-300',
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

  const showcaseCard =
    save.isPremium &&
    save.profile?.showcaseCardId &&
    (save.collection[save.profile.showcaseCardId] ?? 0) > 0
      ? CARD_BY_ID[save.profile.showcaseCardId]
      : undefined;
  const heroCard = showcaseCard ?? CARD_BY_ID[aceCardId] ?? CARD_CATALOG[2];
  const heroLevel = save.cardLevels[heroCard.id] ?? 1;
  const rank = getDuelistRank(save.xp);
  const discoveredCount = CARD_CATALOG.filter((c) => (save.collection[c.id] ?? 0) > 0).length;
  const matrixEntry = ELEMENT_MATRIX[selectedEl];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setEventNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const showChristmasEvent =
    (typeof christmasEventActive === 'boolean'
      ? christmasEventActive
      : isChristmasEventActive(eventNow)) && isChristmasEventActive(eventNow);
  const eventCountdown = getChristmasEventCountdown(eventNow);
  const santaCard = CARD_BY_ID[CHRISTMAS_EVENT_CARD_ID];
  const eventProgress = save.christmasEvent ?? {
    wins: 0,
    packsOpened: 0,
    weaknessHits: 0,
    claimed: false,
  };
  const eventComplete = isChristmasEventComplete(eventProgress);
  const eventReadyToClaim = showChristmasEvent && eventComplete && !eventProgress.claimed;

  const equippedBanner = save.isPremium
    ? PROFILE_BANNERS.find((b) => b.id === save.profile?.bannerId) ?? PROFILE_BANNERS[0]
    : undefined;
  const equippedFrame = save.isPremium
    ? PROFILE_FRAMES.find((f) => f.id === save.profile?.frameId) ?? PROFILE_FRAMES[0]
    : undefined;
  const equippedPet = save.isPremium
    ? COMPANION_PETS.find((p) => p.id === save.profile?.petId) ?? COMPANION_PETS[0]
    : undefined;

  return (
    <div className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-10 space-y-8 overflow-x-clip">
      {/* Main Game Hero: Ace / Showcase Card + Play Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Featured Showcase or Deck Ace Card */}
        <div className="lg:col-span-5 min-w-0 flex flex-col items-center">
          <div className="w-full max-w-[290px] sm:max-w-[330px]">
            <TradingCard
              card={heroCard}
              level={heroLevel}
              size="lg"
              isFlipped={aceFlipped}
              interactiveTilt={true}
              autoShimmer={true}
              onClick={() => {
                setAceFlipped((p) => !p);
                onAceFlip?.();
              }}
              badgeText={showcaseCard ? 'SHOWCASE' : 'DECK ACE'}
            />
          </div>
          <p className="mt-3 text-xs text-slate-400 text-center">
            {showcaseCard ? 'Pinned Showcase Card' : 'Active Deck Ace'}{' '}
            <span aria-hidden="true">·</span> Drag to tilt foil{' '}
            <span aria-hidden="true">·</span> Tap to flip
          </p>
        </div>

        {/* Right: Player Hub & Primary Actions */}
        <div className="lg:col-span-7 min-w-0 space-y-6">
          <div>
            <p className="text-xs font-semibold text-amber-400 flex flex-wrap items-center gap-1.5">
              {save.isPremium && (
                <span className="inline-flex items-center gap-1 text-fuchsia-300">
                  <Crown className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>{save.profile?.title || 'Premium'}</span>
                  <span aria-hidden="true">·</span>
                </span>
              )}
              <span>
                {rank.title} · Level {rank.level}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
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
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUid}
                className="min-h-[34px] px-3 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] hover:border-amber-400/50 text-xs tabular-nums text-amber-200 inline-flex items-center gap-2 cursor-pointer transition-colors"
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
              {onOpenProfile && (() => {
                const activePet = save.isPremium
                  ? COMPANION_PETS.find((p) => p.id === save.profile?.petId)
                  : undefined;
                const activeBanner = save.isPremium
                  ? PROFILE_BANNERS.find((b) => b.id === save.profile?.bannerId)
                  : undefined;
                return (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      save.isPremium && activeBanner
                        ? `bg-gradient-to-r ${activeBanner.gradientClass} ${activeBanner.borderClass} text-amber-200 hover:border-amber-300`
                        : 'bg-[var(--cf-surface)] border-[var(--cf-border-strong)] hover:border-amber-400/50 text-slate-100'
                    }`}
                  >
                    {activePet && activePet.id !== 'none' ? (
                      <CompanionPetArt petId={activePet.id} size="sm" className="!w-5 !h-5" />
                    ) : save.isPremium ? (
                      <Crown className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    ) : (
                      <User className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    )}
                    <span>{save.isPremium ? 'Premium Profile' : 'Profile & Pets'}</span>
                  </button>
                );
              })()}
              {uidCopied && (
                <span className="text-[11px] text-emerald-300 font-semibold">Copied!</span>
              )}
            </div>

            {save.isPremium && equippedBanner && equippedFrame && onOpenProfile && (
              <div
                onClick={onOpenProfile}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenProfile();
                  }
                }}
                className={`mt-4 rounded-2xl bg-gradient-to-r ${equippedBanner.gradientClass} border ${equippedBanner.borderClass} p-3 flex items-center justify-between gap-3 cursor-pointer hover:border-amber-300/70 transition-colors`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${equippedFrame.ringClass} ${equippedFrame.glowClass}`}
                  >
                    {equippedPet && equippedPet.id !== 'none' ? (
                      <CompanionPetArt petId={equippedPet.id} size="md" />
                    ) : (
                      <Crown className="w-5 h-5 text-amber-300" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className={`text-[11px] font-semibold ${equippedBanner.accentTextClass} truncate`}>
                      {save.profile?.title || 'Premium'}
                      {equippedPet && equippedPet.id !== 'none' ? ` · Pet: ${equippedPet.name}` : ''}
                    </p>
                    <p className="text-xs text-slate-200 truncate">
                      {save.profile?.bio?.trim()
                        ? save.profile.bio.trim()
                        : 'Tap to customize your Premium Banner, Frame, Title & Pet'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-amber-200 shrink-0 px-2.5 py-1 rounded-lg bg-black/35 border border-white/10">
                  Edit
                </span>
              </div>
            )}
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
              <p className="tabular-nums text-sm font-bold text-white mt-0.5">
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
              <p className="tabular-nums text-sm font-bold text-white mt-0.5">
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

          {/* Daily Reward Strip (+100 Coins & +50 Shards) */}
          {(() => {
            const dailyReady = canClaimDailyReward(save.lastDailyRewardDate, eventNow);
            return (
              <div
                className={`rounded-2xl bg-[var(--cf-surface)] border p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 ${
                  dailyReady ? 'border-amber-400/45' : 'border-[var(--cf-border)]'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>Daily Reward</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                    <span className="text-amber-300 font-semibold inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5" aria-hidden="true" />+{DAILY_REWARD_GOLD} Coins
                    </span>
                    <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                      <Gem className="w-3.5 h-3.5" aria-hidden="true" />+{DAILY_REWARD_SHARDS} Shards
                    </span>
                  </div>
                </div>

                {dailyReady ? (
                  <button
                    type="button"
                    onClick={() => onClaimDailyReward?.()}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Claim Daily Reward
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 shrink-0">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Claimed Today
                  </span>
                )}
              </div>
            );
          })()}

          {/* Guild Hall & 24h Guild War Quick Access */}
          {(() => {
            const myGuild = guildSnapshot?.myGuild ?? null;
            const myApp = guildSnapshot?.myApplication ?? null;
            const activeWar = guildSnapshot?.activeWar ?? null;
            const lvDef = myGuild ? getGuildLevelDef(myGuild.level) : null;
            const remainingMs = activeWar ? Math.max(0, activeWar.endsAtMs - eventNow.getTime()) : 0;

            return (
              <button
                type="button"
                onClick={() => onNavigate('guilds')}
                className={`w-full rounded-2xl bg-[var(--cf-surface)] border p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  activeWar?.status === 'active'
                    ? 'border-rose-400/45 hover:border-rose-300/70'
                    : myGuild
                      ? 'border-amber-400/35 hover:border-amber-300/65'
                      : 'border-[var(--cf-border)] hover:border-amber-400/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {myGuild ? (
                    <GuildCrest crestId={myGuild.crestId} size="sm" />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                      <Shield className="w-4 h-4" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    {myGuild && lvDef ? (
                      <>
                        <p className="text-xs font-bold text-white truncate">
                          <span className="tabular-nums text-amber-300 mr-1.5">[{myGuild.tag}]</span>
                          {myGuild.name} · Lv.{myGuild.level}
                        </p>
                        <p className="text-[11px] text-slate-300 truncate tabular-nums">
                          {activeWar?.status === 'active'
                            ? `WAR LIVE · ${activeWar.challenger.stars}★ vs ${activeWar.opponent.stars}★ · ${formatWarCountdown(remainingMs)}`
                            : (guildSnapshot?.incomingChallenges && guildSnapshot.incomingChallenges.length > 0)
                              ? `⚔️ ${guildSnapshot.incomingChallenges.length} War Challenge Received! Tap to Review`
                              : `Vault: ${myGuild.treasury.coins.toLocaleString()} Coins · ${myGuild.treasury.shards.toLocaleString()} Shards · +${lvDef.bonusWinGold} Win Bonus`}
                        </p>
                      </>
                    ) : myApp?.status === 'pending' ? (
                      <>
                        <p className="text-xs font-bold text-amber-200 truncate">
                          Guild Charter Pending Admin Approval
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          [{myApp.guildTag}] {myApp.guildName} · Tap to view status or browse Guilds
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-bold text-white truncate">
                          Guilds, Treasury &amp; 24-Hour Guild Wars
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          Join a Guild, donate Coins &amp; Shards, or apply to lead your own Guild
                        </p>
                      </>
                    )}
                  </div>
                </div>

                <span className="text-xs font-bold text-amber-300 inline-flex items-center gap-1 shrink-0">
                  <span>{myGuild ? 'Guild Hall' : 'Explore'}</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </button>
            );
          })()}
        </div>
      </div>

      {/* Christmas Gift Event 2026 (Auto-ends January 1, 2027) */}
      {showChristmasEvent && santaCard && (
        <section
          aria-label="Christmas Gift Event"
          className="rounded-2xl bg-[var(--cf-surface)] border border-amber-400/40 p-5 sm:p-6 space-y-5 shadow-lg"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--cf-border)]">
            <div>
              <p className="text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limited Holiday Event · Ends Jan 1, 2027</span>
              </p>
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-xl sm:text-2xl font-bold text-white mt-0.5"
              >
                Christmas Gift Event — Santa Claus Card
              </h2>
            </div>

            <div className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/35 text-xs tabular-nums font-bold text-amber-200">
              <Clock className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>{eventCountdown.label}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Reward Card Preview */}
            <div className="lg:col-span-5 min-w-0 flex flex-col items-center">
              <div className="w-full max-w-[240px] sm:max-w-[260px]">
                <TradingCard
                  card={santaCard}
                  level={save.cardLevels[santaCard.id] ?? 1}
                  size="md"
                  isFlipped={santaFlipped}
                  interactiveTilt={true}
                  autoShimmer={true}
                  onClick={() => setSantaFlipped((p) => !p)}
                  badgeText={eventProgress.claimed ? 'UNLOCKED' : 'EVENT REWARD'}
                />
              </div>
              <p className="mt-2.5 text-[11px] text-slate-400 text-center">
                Tap card to flip · Exclusive event reward (not in packs)
              </p>
            </div>

            {/* Event Details, Rewards & Task Progress */}
            <div className="lg:col-span-7 min-w-0 space-y-4">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Complete all 3 holiday tasks before <strong className="text-white">January 1, 2027</strong> to
                claim the exclusive <strong className="text-amber-300">Santa Claus</strong> Gold Hyper Rare card
                plus bonus Gold and Shards! Once the event ends, it automatically closes — claimed cards stay in
                your collection forever.
              </p>

              {/* Rewards Summary */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2.5 text-xs">
                <span className="font-bold text-amber-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  1× Santa Claus (Gold Hyper Rare)
                </span>
                <span className="tabular-nums font-bold text-amber-200 inline-flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />+
                  {CHRISTMAS_EVENT_REWARD_GOLD} Gold
                </span>
                <span className="tabular-nums font-bold text-sky-300 inline-flex items-center gap-1">
                  <Gem className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />+
                  {CHRISTMAS_EVENT_REWARD_SHARDS} Shards
                </span>
              </div>

              {/* 3 Event Tasks */}
              <div className="space-y-2.5">
                {CHRISTMAS_EVENT_TASKS.map((task) => {
                  const cur = Math.min(task.goal, eventProgress[task.statKey] ?? 0);
                  const pct = Math.round((cur / task.goal) * 100);
                  const done = cur >= task.goal;
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-semibold inline-flex items-center gap-1.5 ${
                            done ? 'text-emerald-300' : 'text-white'
                          }`}
                        >
                          {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          <span>{task.title}</span>
                        </span>
                        <span className="tabular-nums text-slate-300">
                          {cur}/{task.goal}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            done ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* CTA Row */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {eventProgress.claimed ? (
                  <>
                    <span className="min-h-[42px] px-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Santa Card Claimed</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('binder')}
                      className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] transition-colors cursor-pointer"
                    >
                      View in Binder
                    </button>
                  </>
                ) : eventReadyToClaim && onClaimChristmasEvent ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playVictory();
                      onClaimChristmasEvent();
                    }}
                    className="min-h-[46px] px-6 rounded-xl bg-amber-400 text-slate-950 text-sm font-bold hover:bg-amber-300 active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <Gift className="w-4 h-4" aria-hidden="true" />
                    <span>Claim Santa Card Reward</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('battle')}
                      className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Swords className="w-4 h-4" aria-hidden="true" />
                      <span>Play Battle</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('packs')}
                      className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs font-semibold text-amber-200 hover:border-amber-400/50 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <PackageOpen className="w-4 h-4 text-amber-400" aria-hidden="true" />
                      <span>Open Packs</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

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
            className={`rounded-2xl bg-[var(--cf-surface)] border ${activeMeta.borderClass} p-4 sm:p-6 space-y-5 transition-colors duration-300 overflow-hidden`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="min-w-0">
                <p className={`text-xs font-semibold ${activeMeta.eyebrowClass} inline-flex items-center gap-1.5`}>
                  {activeMeta.isCouple ? (
                    <Heart className="w-3.5 h-3.5 fill-pink-400 text-pink-400 shrink-0" aria-hidden="true" />
                  ) : activeMeta.isCute ? (
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{activeMeta.eyebrow}</span>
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
              <div className="lg:col-span-6 min-w-0 flex flex-col items-center gap-3">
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
                  className="w-full max-w-[290px] sm:max-w-[330px] touch-pan-y select-none"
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
              <div className="lg:col-span-6 min-w-0 space-y-4">
                <div className="space-y-1.5">
                  <p className={`text-xs tabular-nums font-semibold ${activeMeta.statClass}`}>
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
        <div className="lg:col-span-6 min-w-0 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 space-y-4">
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
        <div className="lg:col-span-6 min-w-0 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-5 space-y-3">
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
