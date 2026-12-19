import React, { useRef, useState } from 'react';
import {
  Flame,
  Droplets,
  Zap,
  Moon,
  Leaf,
  Star,
  Shield,
  FlaskConical,
  Sparkles,
  RotateCw,
  Snowflake,
  Mountain,
  Wind,
  Sun,
  Eye,
  Crown,
  Gem,
  Hourglass,
  Music,
  Heart,
  Orbit,
  Globe,
} from 'lucide-react';
import {
  ELEMENT_MATRIX,
  MAX_CARD_LEVEL,
  type CombatElement,
  type EnergyType,
  type FoilRarity,
  type GameCard,
} from '../shared/cards';
import { type CardOverride, getEffectiveCardStats } from '../shared/moderation';
import quincyArtUrl from '../assets/images/quincy_anime_boy_1797643751475.jpg';
import saraArtUrl from '../assets/images/sara_anime_girl_1797643750979.jpg';
import alphaArtUrl from '../assets/images/alpha_sleek_crimson_1797672611550.jpg';
import ramboArtUrl from '../assets/images/rambo_sleek_amber_1797672611982.jpg';
import zyonArtUrl from '../assets/images/zyon_dark_anime_1797672285690.jpg';
import abiiArtUrl from '../assets/images/abii_dark_anime_1797672286509.jpg';
import macArtUrl from '../assets/images/mac_cool_boy_1797678613383.jpg';
import kenArtUrl from '../assets/images/ken_cute_anime_1797677424497.jpg';
import pavanaiArtUrl from '../assets/images/pavanai_cool_man_1797684366865.jpg';
import iraArtUrl from '../assets/images/ira_cute_girl_1797684368968.jpg';
import santaArtUrl from '../assets/images/santa_claus_holiday_1797685064288.jpg';

const BUNDLED_CARD_ART: Record<string, string> = {
  'quincy-sovereign': quincyArtUrl,
  'sara-lumina': saraArtUrl,
  'alpha-eclipse': alphaArtUrl,
  'rambo-obsidian': ramboArtUrl,
  'zyon-stormblade': zyonArtUrl,
  'abii-phantom': abiiArtUrl,
  'mac-celestia': macArtUrl,
  'ken-cloudpuff': kenArtUrl,
  'pavanai-tempest': pavanaiArtUrl,
  'ira-blossom': iraArtUrl,
  'santa-claus-2026': santaArtUrl,
};

interface TradingCardProps {
  card: GameCard;
  level?: number;
  size?: 'sm' | 'md' | 'lg';
  isFlipped?: boolean;
  interactiveTilt?: boolean;
  autoShimmer?: boolean;
  onClick?: () => void;
  badgeText?: string;
  cardOverrides?: Record<string, CardOverride>;
}

const RARITY_STYLES: Record<
  FoilRarity,
  {
    outerBorder: string;
    innerTrim: string;
    accentText: string;
    holoGradient: string;
    stars: string;
    code: string;
    isHolo: boolean;
    showStars: boolean;
  }
> = {
  Common: {
    outerBorder: 'bg-gradient-to-br from-slate-500 via-slate-600 to-slate-700',
    innerTrim: 'border-slate-300/25',
    accentText: 'text-slate-300',
    holoGradient:
      'linear-gradient(115deg, transparent 25%, rgba(255,255,255,0.1) 50%, transparent 75%)',
    stars: '●',
    code: 'C',
    isHolo: false,
    showStars: false,
  },
  Rare: {
    outerBorder: 'bg-gradient-to-br from-sky-300 via-blue-500 to-sky-700',
    innerTrim: 'border-sky-200/40',
    accentText: 'text-sky-300',
    holoGradient:
      'linear-gradient(115deg, transparent 15%, rgba(56,189,248,0.28) 45%, rgba(255,255,255,0.22) 55%, transparent 85%)',
    stars: '◆',
    code: 'R',
    isHolo: true,
    showStars: false,
  },
  'Illustration Rare': {
    outerBorder: 'bg-gradient-to-br from-slate-100 via-sky-200 to-amber-200',
    innerTrim: 'border-white/45',
    accentText: 'text-amber-300',
    holoGradient:
      'linear-gradient(115deg, transparent 12%, rgba(255,110,199,0.28) 32%, rgba(253,224,71,0.34) 48%, rgba(56,189,248,0.3) 64%, transparent 88%)',
    stars: '★ ★ ★',
    code: 'IR',
    isHolo: true,
    showStars: false,
  },
  'Galaxy Cosmos': {
    outerBorder: 'bg-gradient-to-br from-sky-300 via-indigo-400 to-amber-300',
    innerTrim: 'border-sky-200/50',
    accentText: 'text-sky-300',
    holoGradient:
      'linear-gradient(110deg, transparent 10%, rgba(56,189,248,0.35) 30%, rgba(192,132,252,0.32) 50%, rgba(251,191,36,0.32) 70%, transparent 88%)',
    stars: '★ ★ ★',
    code: 'SAR',
    isHolo: true,
    showStars: true,
  },
  'Obsidian EX': {
    outerBorder: 'bg-gradient-to-br from-zinc-600 via-rose-500 to-amber-400',
    innerTrim: 'border-rose-400/50',
    accentText: 'text-rose-300',
    holoGradient:
      'linear-gradient(120deg, transparent 16%, rgba(244,63,94,0.34) 38%, rgba(251,146,60,0.36) 54%, rgba(255,255,255,0.28) 68%, transparent 86%)',
    stars: '★ ★ ★',
    code: 'EX',
    isHolo: true,
    showStars: false,
  },
  'Gold Hyper Rare': {
    outerBorder: 'bg-gradient-to-br from-amber-100 via-yellow-500 to-amber-700',
    innerTrim: 'border-amber-200/65',
    accentText: 'text-amber-200',
    holoGradient:
      'linear-gradient(125deg, transparent 12%, rgba(254,240,138,0.42) 38%, rgba(245,158,11,0.35) 52%, rgba(255,255,255,0.38) 64%, transparent 86%)',
    stars: '★ ★ ★ ★',
    code: 'HR',
    isHolo: true,
    showStars: true,
  },
};

export function renderElementIcon(type: EnergyType, className: string): React.ReactNode {
  switch (type) {
    case 'Fire':
      return <Flame className={className} aria-hidden="true" />;
    case 'Water':
      return <Droplets className={className} aria-hidden="true" />;
    case 'Lightning':
      return <Zap className={className} aria-hidden="true" />;
    case 'Shadow':
      return <Moon className={className} aria-hidden="true" />;
    case 'Nature':
      return <Leaf className={className} aria-hidden="true" />;
    case 'Ice':
      return <Snowflake className={className} aria-hidden="true" />;
    case 'Earth':
      return <Mountain className={className} aria-hidden="true" />;
    case 'Wind':
      return <Wind className={className} aria-hidden="true" />;
    case 'Metal':
      return <Shield className={className} aria-hidden="true" />;
    case 'Light':
      return <Sun className={className} aria-hidden="true" />;
    case 'Psychic':
      return <Eye className={className} aria-hidden="true" />;
    case 'Dragon':
      return <Crown className={className} aria-hidden="true" />;
    case 'Venom':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'Crystal':
      return <Gem className={className} aria-hidden="true" />;
    case 'Plasma':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'Sand':
      return <Hourglass className={className} aria-hidden="true" />;
    case 'Sound':
      return <Music className={className} aria-hidden="true" />;
    case 'Blood':
      return <Heart className={className} aria-hidden="true" />;
    case 'Void':
      return <Orbit className={className} aria-hidden="true" />;
    case 'Cosmic':
      return <Globe className={className} aria-hidden="true" />;
    case 'Star':
      return <Star className={className} aria-hidden="true" />;
  }
}

export const EnergyBadge: React.FC<{ type: EnergyType; size?: 'xs' | 'sm' | 'md' }> = ({
  type,
  size = 'sm',
}) => {
  const dim = size === 'md' ? 'w-6 h-6' : size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const iconDim = size === 'md' ? 'w-3.5 h-3.5' : size === 'xs' ? 'w-2 h-2' : 'w-2.5 h-2.5';

  const bgGradient =
    type === 'Star'
      ? 'from-slate-200 to-slate-400 border-white/80 text-slate-900'
      : `${ELEMENT_MATRIX[type].badgeBg} border-white/40 text-white`;

  return (
    <span
      title={`${type} Energy`}
      className={`${dim} rounded-full border bg-gradient-to-br inline-flex items-center justify-center shrink-0 shadow-sm ${bgGradient}`}
    >
      {renderElementIcon(type, iconDim)}
    </span>
  );
};

const CustomCardArt: React.FC<{
  card: GameCard;
}> = ({ card }) => {
  const theme = card.svgTheme ?? '';
  const el = card.element;

  if (theme === 'potion' || theme === 'elixir') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#1A132B] via-[#2E1E4A] to-[#0B0917] flex flex-col items-center justify-center relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 50% 42%, rgba(244, 114, 182, 0.35), transparent 62%)',
          }}
        />
        <div className="relative z-10 w-24 h-24 rounded-full border border-white/15 bg-black/25 flex items-center justify-center -mt-12">
          <FlaskConical className="w-12 h-12 text-pink-300" aria-hidden="true" />
        </div>
      </div>
    );
  }

  const meta = el === 'Star' ? null : ELEMENT_MATRIX[el as CombatElement];
  const badgeGrad = meta ? meta.badgeBg : 'from-amber-300 to-slate-500';

  return (
    <div className="w-full h-full bg-[#090E1A] flex flex-col items-center justify-center relative overflow-hidden">
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-br ${badgeGrad} opacity-30`}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 40%, rgba(255, 255, 255, 0.14), transparent 60%)',
        }}
      />
      <div
        className={`relative z-10 w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-white/25 bg-gradient-to-br ${badgeGrad} bg-opacity-80 flex items-center justify-center -mt-12 shadow-[0_0_28px_rgba(255,255,255,0.2)]`}
      >
        {renderElementIcon(el, 'w-10 h-10 sm:w-12 sm:h-12 text-white drop-shadow')}
      </div>
      <span className="sr-only">{card.name}</span>
    </div>
  );
};

export const TradingCard: React.FC<TradingCardProps> = ({
  card,
  level = 1,
  size = 'lg',
  isFlipped = false,
  interactiveTilt = true,
  autoShimmer = false,
  onClick,
  badgeText,
  cardOverrides,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const wasDragging = useRef(false);

  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50, active: false });
  const [imgFailed, setImgFailed] = useState(false);

  const clampedLevel = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  const liveStats = getEffectiveCardStats(card, clampedLevel, cardOverrides);
  const displayHp = liveStats.hp;
  const displayAtk = liveStats.atk;
  const primaryAbility = card.abilities[0];
  const unlockedAbilities = Math.min(5, clampedLevel);

  const theme = RARITY_STYLES[card.rarity];
  const isCompact = size === 'sm';
  const isMedium = size === 'md';

  const updateTiltFromClient = (clientX: number, clientY: number) => {
    if (!interactiveTilt || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const ry = (x - 0.5) * 16;
    const rx = (0.5 - y) * 16;
    setTilt({
      rx,
      ry,
      mx: Math.round(x * 100),
      my: Math.round(y * 100),
      active: true,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
    wasDragging.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerDownPos.current) {
      const dx = Math.abs(e.clientX - pointerDownPos.current.x);
      const dy = Math.abs(e.clientY - pointerDownPos.current.y);
      if (dx > 8 || dy > 8) wasDragging.current = true;
    }
    updateTiltFromClient(e.clientX, e.clientY);
  };

  const handlePointerEnd = () => {
    pointerDownPos.current = null;
    setTilt({ rx: 0, ry: 0, mx: 50, my: 50, active: false });
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!interactiveTilt) return;
    const touch = e.touches[0];
    if (!touch) return;
    wasDragging.current = true;
    updateTiltFromClient(touch.clientX, touch.clientY);
  };

  const handleClick = () => {
    if (wasDragging.current) {
      wasDragging.current = false;
      return;
    }
    onClick?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && onClick) {
      e.preventDefault();
      onClick();
    }
  };

  const widthClass =
    size === 'lg'
      ? 'max-w-[330px] w-full'
      : size === 'md'
        ? 'w-full'
        : 'w-full max-w-[140px]';

  const outerRadius = isCompact ? 'rounded-xl p-[3px]' : 'rounded-[20px] p-[5px]';
  const innerRadius = isCompact ? 'rounded-[9px]' : 'rounded-[15px]';

  return (
    <div className={`card-perspective ${widthClass} mx-auto select-none`}>
      <div
        ref={cardRef}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onTouchMove={handleTouchMove}
        onTouchEnd={handlePointerEnd}
        style={
          tilt.active
            ? {
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(1.015)`,
                transition: 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
              }
            : {
                transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
              }
        }
        className={`relative w-full aspect-[5/7] ${
          onClick ? 'cursor-pointer' : ''
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
          interactiveTilt ? 'touch-pan-y' : ''
        } ${!tilt.active && autoShimmer ? 'card-auto-tilt' : ''}`}
      >
        <div
          className={`card-preserve-3d relative w-full h-full ${
            isFlipped ? 'card-rotate-y-180' : ''
          }`}
        >
          {/* CARD FRONT */}
          <div
            className={`card-backface-hidden absolute inset-0 ${outerRadius} ${theme.outerBorder} shadow-2xl shadow-black/70`}
          >
            <div
              className={`relative w-full h-full ${innerRadius} overflow-hidden border ${theme.innerTrim} bg-[#090D16] flex flex-col justify-between`}
            >
              {/* Art Layer with Elemental Atmospheric Tint */}
              <div className="absolute inset-0 z-0 overflow-hidden bg-[#090D16]">
                {(BUNDLED_CARD_ART[card.id] || card.imageUrl) && !imgFailed ? (
                  <>
                    <img
                      src={BUNDLED_CARD_ART[card.id] || card.imageUrl}
                      alt={`${card.name} trading card artwork`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className={`w-full h-full object-cover ${
                        BUNDLED_CARD_ART[card.id] || card.relationship
                          ? 'scale-[1.03] object-top'
                          : card.stage === 'Basic'
                            ? 'scale-[1.06] object-center'
                            : card.stage === 'Stage 1'
                              ? 'scale-[1.1] object-top'
                              : 'scale-[1.03] object-center'
                      }`}
                    />
                    {card.element !== 'Star' && !BUNDLED_CARD_ART[card.id] && !card.relationship && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${
                          ELEMENT_MATRIX[card.element].badgeBg
                        } opacity-25 mix-blend-color`}
                      />
                    )}
                  </>
                ) : (
                  <CustomCardArt card={card} />
                )}
              </div>

              {/* Etched Micro-Lines + Holo */}
              {theme.isHolo && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 holo-etched-lines opacity-70"
                  />
                  {theme.showStars && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 holo-cosmos-stars opacity-75"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 opacity-80"
                    style={{
                      backgroundImage: theme.holoGradient,
                      backgroundSize: '220% 220%',
                      backgroundPosition: `${tilt.mx}% ${tilt.my}%`,
                      mixBlendMode: 'color-dodge',
                    }}
                  />
                </>
              )}

              {/* Header Overlay */}
              <div
                className={`relative z-20 ${
                  isCompact ? 'px-2 pt-1.5 pb-3' : isMedium ? 'px-2.5 pt-2 pb-4' : 'px-3.5 pt-3 pb-5'
                } bg-gradient-to-b from-[#070B13]/92 via-[#070B13]/68 to-transparent`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    {!isCompact && (
                      <p
                        className={`text-[9.5px] font-semibold tracking-wide truncate ${theme.accentText}`}
                      >
                        {badgeText
                          ? `${badgeText} · Lv.${clampedLevel}`
                          : `${card.stage} · Lv.${clampedLevel}`}
                      </p>
                    )}
                    <h3
                      style={{ fontFamily: 'var(--font-display)' }}
                      className={`${
                        isCompact
                          ? 'text-[11px]'
                          : isMedium
                            ? 'text-xs sm:text-sm'
                            : 'text-lg'
                      } font-bold text-white leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] truncate`}
                    >
                      {card.name}
                    </h3>
                  </div>

                  <div className="shrink-0 flex items-center gap-1">
                    {card.kind === 'Creature' && (
                      <span
                        className={`font-mono tabular-nums font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] ${
                          isCompact ? 'text-[11px]' : isMedium ? 'text-xs' : 'text-lg'
                        }`}
                      >
                        {displayHp}
                      </span>
                    )}
                    <EnergyBadge
                      type={card.element}
                      size={isCompact ? 'xs' : isMedium ? 'sm' : 'md'}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Moves / Trainer Panel */}
              <div
                className={`relative z-20 ${
                  isCompact ? 'px-2 pt-3 pb-1.5' : isMedium ? 'px-2.5 pt-4 pb-2' : 'px-3.5 pt-6 pb-2.5'
                } bg-gradient-to-t from-[#060910]/96 via-[#0A101C]/86 to-transparent`}
              >
                {card.kind === 'Trainer' ? (
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold tracking-wider text-amber-300">
                      ITEM / TRAINER
                    </p>
                    <p
                      className={`${
                        isCompact ? 'text-[9px] line-clamp-2' : isMedium ? 'text-[10.5px]' : 'text-xs'
                      } text-slate-100 leading-snug`}
                    >
                      {card.trainerText}
                    </p>
                  </div>
                ) : (
                  <div className={isCompact ? 'space-y-0.5' : 'space-y-1.5'}>
                    {!isCompact && primaryAbility && (
                      <div className="pb-1 border-b border-white/15">
                        <p className="text-[10px] font-semibold text-amber-200 truncate">
                          <span className="text-rose-400 font-bold mr-1">
                            {unlockedAbilities}/5 KIT
                          </span>
                          {primaryAbility.name}
                        </p>
                        {!isMedium && (
                          <p className="text-[10.5px] text-slate-200/90 leading-snug mt-0.5">
                            {primaryAbility.description}
                          </p>
                        )}
                      </div>
                    )}

                    {(isCompact ? card.moves.slice(1) : card.moves).map((move, idx) => {
                      const shownDamage =
                        idx === card.moves.length - 1 || isCompact ? displayAtk : move.damage;
                      return (
                        <div key={move.name}>
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1 min-w-0">
                              <div className="flex items-center gap-0.5 shrink-0">
                                {move.energyCost.map((e, i) => (
                                  <EnergyBadge
                                    key={`${move.name}-${i}`}
                                    type={e}
                                    size="xs"
                                  />
                                ))}
                              </div>
                              <span
                                className={`${
                                  isCompact
                                    ? 'text-[9.5px]'
                                    : isMedium
                                      ? 'text-[11px]'
                                      : 'text-xs'
                                } font-bold text-white truncate`}
                              >
                                {move.name}
                              </span>
                            </div>
                            <span
                              className={`font-mono tabular-nums font-bold text-amber-200 shrink-0 ${
                                isCompact ? 'text-[10px]' : isMedium ? 'text-xs' : 'text-sm'
                              }`}
                            >
                              {shownDamage}
                              {move.damageSuffix ?? ''}
                            </span>
                          </div>
                          {size === 'lg' && move.description && (
                            <p className="text-[10px] text-slate-200/85 leading-snug mt-0.5">
                              {move.description}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isCompact && card.relationship && (
                  <p className="mt-1.5 text-[9.5px] font-semibold text-pink-300 flex items-center gap-1 truncate">
                    <Heart
                      className="w-2.5 h-2.5 fill-pink-400 text-pink-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{card.relationship.label}</span>
                  </p>
                )}

                {!isCompact && !card.relationship && card.shortDescription && (
                  <p className="mt-1.5 text-[9.5px] italic text-slate-300/90 leading-snug line-clamp-1">
                    {card.shortDescription}
                  </p>
                )}

                {!isCompact && (
                  <div className="mt-1.5 pt-1.5 border-t border-white/15 flex items-center justify-between text-[9.5px] text-slate-400">
                    <span className="truncate font-mono tabular-nums">
                      {card.collectorNumber} · {theme.code} · {card.element}
                    </span>
                    <span className={`font-semibold shrink-0 ${theme.accentText}`}>
                      {theme.stars}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CARD BACK */}
          <div
            className={`card-backface-hidden card-rotate-y-180 absolute inset-0 ${outerRadius} ${theme.outerBorder} shadow-2xl shadow-black/70`}
          >
            <div
              className={`relative w-full h-full ${innerRadius} bg-[#0B1221] border border-amber-300/35 p-4 flex flex-col justify-between overflow-hidden`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-45"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 50%, rgba(245, 158, 11, 0.34) 0%, rgba(30, 58, 138, 0.38) 48%, transparent 78%)',
                }}
              />
              <div className="relative z-10 flex items-center justify-between text-[10px] text-amber-200/80">
                <span
                  style={{ fontFamily: 'var(--font-display)' }}
                  className="font-bold tracking-wider"
                >
                  CROWNFALL
                </span>
                <span className="font-mono tabular-nums">{card.collectorNumber}</span>
              </div>

              <div className="relative z-10 my-auto flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full border-2 border-amber-400/60 bg-gradient-to-br from-[#1B2845] to-[#0B101D] flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,0.25)]">
                  <svg
                    viewBox="0 0 64 64"
                    className="w-9 h-9 text-amber-300"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    aria-hidden="true"
                  >
                    <path
                      d="M16 42L20 22L29 30L32 16L35 30L44 22L48 42H16Z"
                      strokeLinejoin="round"
                    />
                    <path d="M20 47H44" strokeLinecap="round" />
                  </svg>
                </div>
                {!isCompact && (
                  <p className="mt-3 text-[11px] text-slate-300 inline-flex items-center gap-1">
                    <RotateCw className="w-3 h-3" aria-hidden="true" />
                    <span>Tap to reveal</span>
                  </p>
                )}
              </div>

              <div className="relative z-10 text-center text-[9.5px] text-slate-400">
                Crownfall · 20 Elements
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
