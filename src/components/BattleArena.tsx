import React, { useEffect, useRef, useState } from 'react';
import {
  Swords,
  Shield,
  Zap,
  Users,
  Trophy,
  Copy,
  Check,
  Sparkles,
  LogOut,
  Flame,
  CloudLightning,
  CheckCircle2,
  Heart,
  BookOpen,
  X,
  Crown,
  Lock,
  Coins,
} from 'lucide-react';
import {
  ALL_ELEMENTS,
  ARENA_MASTER_BOT,
  ARENA_WEATHERS,
  BOT_CHALLENGERS,
  BotChallenger,
  CARD_BY_ID,
  ELEMENT_MATRIX,
  MAX_CARD_LEVEL,
  STARTER_DECK,
  getElementMultiplier,
  type ArenaWeather,
  type CombatElement,
  type GameCard,
} from '../shared/cards';
import {
  type CardOverride,
  type PlayerProfileConfig,
  getEffectiveCardStats,
} from '../shared/moderation';
import type { GuildWarBattleType } from '../shared/guilds';
import { EnergyBadge } from './TradingCard';
import { CompanionPetArt } from './CompanionPetArt';
import { soundFx } from '../lib/audio';

const MAX_LEADER_HP = 300;
const MIN_WAGER_COINS = 100;

interface AdaptiveWagerProfile {
  tierLabel: string;
  botName: string;
  botTitle: string;
  difficulty: 'Normal' | 'Hard' | 'Boss' | 'Master';
  botLv: number;
  avgPlayerLv: number;
  deckSummary: string;
  deck: string[];
  usesSmartAi: boolean;
}

function buildAdaptiveWagerProfile(
  playerDeck: string[],
  cardLevels: Record<string, number>
): AdaptiveWagerProfile {
  const validIds = playerDeck.filter((id) => Boolean(CARD_BY_ID[id]));
  const sample = validIds.length > 0 ? validIds : STARTER_DECK;
  let lvSum = 0;
  let exOrLegendCount = 0;
  let stage1Count = 0;

  for (const cid of sample) {
    const c = CARD_BY_ID[cid];
    const lv = Math.max(1, Math.min(MAX_CARD_LEVEL, cardLevels[cid] ?? 1));
    lvSum += lv;
    if (
      c?.isEX ||
      c?.stage === 'Stage 2' ||
      c?.rarity === 'Obsidian EX' ||
      c?.rarity === 'Gold Hyper Rare' ||
      c?.rarity === 'Galaxy Cosmos'
    ) {
      exOrLegendCount += 1;
    } else if (c?.stage === 'Stage 1') {
      stage1Count += 1;
    }
  }

  const avgLv = lvSum / sample.length;
  const matchedLv = Math.max(1, Math.min(MAX_CARD_LEVEL, Math.round(avgLv)));

  if (avgLv < 1.65 && exOrLegendCount === 0 && stage1Count <= 1) {
    return {
      tierLabel: 'Newcomer Mirror',
      botName: 'Rookie Mirror Bot',
      botTitle: 'Starter Card Tier · Lv. ' + matchedLv,
      difficulty: 'Normal',
      botLv: matchedLv,
      avgPlayerLv: avgLv,
      deckSummary: 'Starter & Common Basic Cards',
      deck: [
        'cinderlynx',
        'cinderlynx',
        'tidefin',
        'sparkkit',
        'duskling',
        'sprouthorn',
        'starlight-potion',
        'aegis-barrier',
      ],
      usesSmartAi: false,
    };
  }

  if (avgLv < 2.65 && exOrLegendCount <= 1) {
    return {
      tierLabel: 'Rising Mirror',
      botName: 'Tactician Mirror Bot',
      botTitle: 'Balanced Stage 1 Tier · Lv. ' + matchedLv,
      difficulty: 'Hard',
      botLv: matchedLv,
      avgPlayerLv: avgLv,
      deckSummary: 'Upgraded Stage 1 & Rare Cards',
      deck: [
        'cinderlynx',
        'ignis-drake',
        'tidefin',
        'sparkkit',
        'voltgeist-raijin-ex',
        'ember-totem',
        'energy-surge',
        'starlight-potion',
      ],
      usesSmartAi: false,
    };
  }

  if (avgLv < 3.8 && exOrLegendCount <= 4) {
    return {
      tierLabel: 'Veteran Mirror',
      botName: 'Elite Mirror Bot',
      botTitle: 'Veteran EX Tier · Lv. ' + matchedLv,
      difficulty: 'Boss',
      botLv: matchedLv,
      avgPlayerLv: avgLv,
      deckSummary: 'Stage 1/2 EX & Tactical Trainers',
      deck: [
        'duskling',
        'noctis-umbra-ex',
        'tidefin',
        'abyssal-leviathan-ex',
        'sprouthorn',
        'verdant-elderwood-ex',
        'energy-surge',
        'crownfall-elixir',
      ],
      usesSmartAi: true,
    };
  }

  return {
    tierLabel: 'Pro Legend Mirror',
    botName: 'Apex Mirror Bot',
    botTitle: 'Pro Legend Tier · Lv. ' + matchedLv,
    difficulty: 'Master',
    botLv: matchedLv,
    avgPlayerLv: avgLv,
    deckSummary: 'Championship EX & Legend Cards',
    deck: [
      'quincy-sovereign',
      'sara-lumina',
      'alpha-eclipse',
      'zyon-stormblade',
      'duskling',
      'noctis-umbra-ex',
      'energy-surge',
      'starlight-potion',
    ],
    usesSmartAi: true,
  };
}

interface LaneUnit {
  instanceId: string;
  cardId: string;
  level: number;
  hp: number;
  maxHp: number;
  atk: number;
  shield: number;
  burned: boolean;
}

interface PlayerBattleState {
  playerId: string;
  name: string;
  connected: boolean;
  leaderHp: number;
  maxLeaderHp: number;
  mana: number;
  maxMana: number;
  deck: string[];
  hand: string[];
  cardLevels: Record<string, number>;
  lanes: [LaneUnit | null, LaneUnit | null, LaneUnit | null];
}

interface OpponentView {
  playerId: string;
  name: string;
  connected: boolean;
  leaderHp: number;
  maxLeaderHp: number;
  mana: number;
  maxMana: number;
  handCount: number;
  lanes: [LaneUnit | null, LaneUnit | null, LaneUnit | null];
}

interface RoomView {
  code: string;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  phase?: 'OPENING_DEPLOY' | 'ALTERNATING';
  weather?: ArenaWeather;
  roundNumber?: number;
  turnNumber: number;
  activeTurnPlayerId: string;
  firstPlayerId?: string | null;
  secondPlayerId?: string | null;
  selfOpeningLocked?: boolean;
  opponentOpeningLocked?: boolean;
  opponentOpeningDeployedCount?: number;
  selfBonusPending?: boolean;
  opponentBonusPending?: boolean;
  winnerId: string | null;
  lastEvent: string;
  self: PlayerBattleState;
  opponent: OpponentView | null;
}

interface BattleArenaProps {
  playerName: string;
  playerUid: string;
  playerGold: number;
  isPremium?: boolean;
  profile?: PlayerProfileConfig;
  deck: string[];
  cardLevels: Record<string, number>;
  cardOverrides: Record<string, CardOverride>;
  defeatedBosses: string[];
  arenaMasterWins?: number;
  discordInstanceId: string | null;
  discordUserId: string | null;
  onSpendGold: (amount: number) => boolean;
  onMatchFinished: (
    won: boolean,
    rewardGold: number,
    challengerId?: string,
    battleType?: GuildWarBattleType
  ) => void;
  onTrackEvolution: () => void;
  onTrackWeaknessHit: () => void;
  onGoToPacks: () => void;
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getCardPlayCost(card: GameCard): number {
  if (card.kind === 'Trainer') return 1;
  if (card.stage === 'Basic') return 1;
  if (card.stage === 'Stage 1') return card.isEX ? 3 : 2;
  return 4;
}

function getUnlockedAbilities(card: GameCard, level: number) {
  return card.abilities.filter((ab) => level >= ab.unlockLevel);
}

function makeLaneUnit(
  card: GameCard,
  level = 1,
  cardOverrides?: Record<string, CardOverride>
): LaneUnit {
  const clamped = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  const stats = getEffectiveCardStats(card, clamped, cardOverrides);
  let startShield = 0;
  for (const ab of getUnlockedAbilities(card, clamped)) {
    if (ab.effect === 'iron_shell') startShield += ab.value;
  }
  return {
    instanceId: makeLocalId('u'),
    cardId: card.id,
    level: clamped,
    hp: stats.hp,
    maxHp: stats.hp,
    atk: stats.atk,
    shield: startShield,
    burned: false,
  };
}

function weatherBonus(weather: ArenaWeather, element: string): number {
  if (weather === 'Solar Flare' && (element === 'Fire' || element === 'Plasma' || element === 'Light')) return 15;
  if (weather === 'Monsoon Surge' && (element === 'Water' || element === 'Ice' || element === 'Lightning')) return 15;
  if (weather === 'Eclipse Veil' && (element === 'Shadow' || element === 'Void' || element === 'Cosmic')) return 15;
  return 0;
}

function drawIntoPlayer(p: PlayerBattleState): void {
  if (p.hand.length >= 6) return;
  if (p.deck.length === 0) {
    p.deck = shuffleArr([...STARTER_DECK]);
  }
  const next = p.deck.shift();
  if (next) p.hand.push(next);
}

function initPlayer(
  id: string,
  name: string,
  deckIds: string[],
  cardLevels: Record<string, number>
): PlayerBattleState {
  const deck = shuffleArr(deckIds);
  const hand = deck.splice(0, 4);
  return {
    playerId: id,
    name,
    connected: true,
    leaderHp: MAX_LEADER_HP,
    maxLeaderHp: MAX_LEADER_HP,
    mana: 2,
    maxMana: 2,
    deck,
    hand,
    cardLevels: { ...cardLevels },
    lanes: [null, null, null],
  };
}

const ArenaLaneCard: React.FC<{
  unit: LaneUnit | null;
  isOpponent?: boolean;
  isLunging?: boolean;
  isHit?: boolean;
  popupText?: string | null;
  concealedLabel?: string | null;
  targetMode?: 'deploy' | 'evolve' | 'trainer' | null;
  onClick?: () => void;
}> = ({
  unit,
  isOpponent = false,
  isLunging = false,
  isHit = false,
  popupText = null,
  concealedLabel = null,
  targetMode = null,
  onClick,
}) => {
  if (!unit) {
    if (concealedLabel) {
      return (
        <div className="relative w-full aspect-[5/6] rounded-2xl border border-indigo-400/35 bg-[#121A2D] p-2 flex flex-col items-center justify-center text-center gap-1.5 select-none">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
            <Lock className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-semibold text-indigo-200">{concealedLabel}</span>
        </div>
      );
    }

    const borderClass =
      targetMode === 'deploy'
        ? 'border-amber-400 bg-amber-500/15 text-amber-200 ring-1 ring-amber-400'
        : targetMode === 'trainer'
          ? 'border-sky-400 bg-sky-500/15 text-sky-200'
          : 'border-white/10 bg-[#0D1320]/65 text-slate-500';

    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className={`relative w-full aspect-[5/6] rounded-2xl border border-dashed ${borderClass} p-2 flex flex-col items-center justify-center text-center transition-all ${
          onClick ? 'cursor-pointer active:scale-[0.97]' : 'cursor-default'
        }`}
      >
        <span className="text-[11px] font-semibold">
          {targetMode === 'deploy'
            ? 'Tap to Deploy'
            : targetMode === 'trainer'
              ? 'Tap to Cast'
              : isOpponent
                ? 'Open'
                : 'Empty Lane'}
        </span>
      </button>
    );
  }

  const card = CARD_BY_ID[unit.cardId];
  if (!card) return null;
  const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
  const hpColor = hpPct > 50 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-rose-500';
  const elMeta = card.element !== 'Star' ? ELEMENT_MATRIX[card.element as CombatElement] : null;

  const ringClass =
    targetMode === 'evolve'
      ? 'border-emerald-400 ring-2 ring-emerald-400'
      : targetMode === 'trainer'
        ? 'border-sky-400 ring-2 ring-sky-400'
        : card.isEX
          ? 'border-amber-400/75'
          : 'border-white/20';

  const lungeTransform = isLunging
    ? isOpponent
      ? 'translate-y-2 scale-105'
      : '-translate-y-2 scale-105'
    : isHit
      ? 'translate-x-1 scale-95'
      : '';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative w-full aspect-[5/6] rounded-2xl border-2 ${ringClass} overflow-hidden bg-[#0C121F] flex flex-col justify-between text-left transition-transform duration-150 ${lungeTransform} ${
        onClick ? 'cursor-pointer active:scale-[0.97]' : 'cursor-default'
      }`}
    >
      {/* Card Art */}
      <div className="absolute inset-0 z-0 bg-[#0C121F]">
        {card.imageUrl ? (
          <>
            <img
              src={card.imageUrl}
              alt={card.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            {elMeta && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${elMeta.badgeBg} opacity-25 mix-blend-color`}
              />
            )}
          </>
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${
              elMeta ? elMeta.badgeBg : 'from-[#1C2845] to-[#0B101D]'
            } opacity-35 flex items-center justify-center`}
          >
            <EnergyBadge type={card.element} size="md" />
          </div>
        )}
      </div>

      {/* Floating Damage / Buff Popup */}
      {popupText && (
        <span className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-lg bg-rose-600 text-white font-mono tabular-nums text-[11px] font-bold shadow-lg whitespace-nowrap">
          {popupText}
        </span>
      )}

      {/* Top Strip: Name, Level & Element */}
      <div className="relative z-10 px-2 pt-1.5 pb-3 bg-gradient-to-b from-black/85 via-black/55 to-transparent flex items-start justify-between gap-1">
        <div className="min-w-0">
          <p className="text-[10px] sm:text-xs font-bold text-white truncate drop-shadow">
            {card.name}
          </p>
          <p className="font-mono tabular-nums text-[9px] text-amber-300 font-semibold">
            Lv.{unit.level}
          </p>
        </div>
        <EnergyBadge type={card.element} size="xs" />
      </div>

      {/* Bottom Stats Strip: ATK / HP Bar / Shield */}
      <div className="relative z-10 px-2 pt-4 pb-1.5 bg-gradient-to-t from-black/95 via-black/75 to-transparent space-y-1">
        {(targetMode === 'evolve' || targetMode === 'trainer') && (
          <p
            className={`text-[9.5px] font-bold text-center ${
              targetMode === 'evolve' ? 'text-emerald-300' : 'text-sky-300'
            }`}
          >
            {targetMode === 'evolve' ? 'TAP TO EVOLVE' : 'TAP TO CAST'}
          </p>
        )}

        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
          <span className="font-bold text-amber-300">{unit.atk} ATK</span>
          <div className="flex items-center gap-1">
            {unit.burned && <Flame className="w-3 h-3 text-orange-400" aria-hidden="true" />}
            {unit.shield > 0 && (
              <span className="text-sky-300 font-bold inline-flex items-center">
                <Shield className="w-2.5 h-2.5 mr-0.5" aria-hidden="true" />
                {unit.shield}
              </span>
            )}
            <span className="font-bold text-white">{unit.hp}</span>
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
          <div
            className={`h-full ${hpColor} transition-all duration-300`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>
    </button>
  );
};

export const BattleArena: React.FC<BattleArenaProps> = ({
  playerName,
  playerUid,
  playerGold,
  isPremium = false,
  profile,
  deck,
  cardLevels,
  cardOverrides,
  defeatedBosses,
  arenaMasterWins = 0,
  discordInstanceId,
  discordUserId,
  onSpendGold,
  onMatchFinished,
  onTrackEvolution,
  onTrackWeaknessHit,
  onGoToPacks,
}) => {
  const [mode, setMode] = useState<'LOBBY' | 'BOT' | 'PVP'>('LOBBY');
  const [activeBot, setActiveBot] = useState<BotChallenger>(BOT_CHALLENGERS[0]);
  const [wagerInput, setWagerInput] = useState<number>(MIN_WAGER_COINS);
  const [activeWager, setActiveWager] = useState<number>(0);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [pvpError, setPvpError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [roomView, setRoomView] = useState<RoomView | null>(null);
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [isClashing, setIsClashing] = useState(false);
  const [lungingLane, setLungingLane] = useState<{ side: 'self' | 'opp'; idx: number } | null>(
    null
  );
  const [hitLane, setHitLane] = useState<{ side: 'self' | 'opp'; idx: number } | null>(null);
  const [lanePopups, setLanePopups] = useState<Record<string, string>>({});
  const [showMatchRules, setShowMatchRules] = useState(false);
  const [lookupEl, setLookupEl] = useState<CombatElement>('Fire');
  const [matchStats, setMatchStats] = useState({ damageDealt: 0, kos: 0, weaknessHits: 0 });

  const botFullRef = useRef<PlayerBattleState | null>(null);
  const activeBotSmartAiRef = useRef<boolean>(false);
  const rewardClaimedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (roomView?.status === 'FINISHED' && !rewardClaimedRef.current) {
      rewardClaimedRef.current = true;
      const won = roomView.winnerId === roomView.self.playerId;
      if (won) soundFx.playVictory();
      const reward =
        mode === 'BOT' && activeWager > 0
          ? won
            ? activeWager * 2
            : 0
          : won
            ? mode === 'BOT'
              ? activeBot.rewardGold
              : 150
            : mode === 'BOT' && activeBot.difficulty === 'Master'
              ? 65
              : 50;
      const challengerId =
        mode === 'BOT' && won && activeWager === 0 ? activeBot.id : undefined;
      const battleType: GuildWarBattleType = 'pvp';
      onMatchFinished(won, reward, challengerId, battleType);
    }
  }, [roomView, mode, activeBot, activeWager, onMatchFinished]);

  const flashPopup = (key: string, text: string) => {
    setLanePopups((prev) => ({ ...prev, [key]: text }));
    setTimeout(() => {
      setLanePopups((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 750);
  };

  // === START SOLO VS CHALLENGER ===
  const startBotMatch = (challenger: BotChallenger) => {
    rewardClaimedRef.current = false;
    setActiveWager(0);
    setActiveBot(challenger);
    setSelectedHandIdx(null);
    setIsClashing(false);
    setMatchStats({ damageDealt: 0, kos: 0, weaknessHits: 0 });
    activeBotSmartAiRef.current = challenger.difficulty === 'Master';

    const botLvl =
      challenger.difficulty === 'Master'
        ? 5
        : challenger.difficulty === 'Boss'
          ? 3
          : challenger.difficulty === 'Hard'
            ? 2
            : 1;
    const botLevels: Record<string, number> = {};
    for (const cid of challenger.deck) botLevels[cid] = botLvl;

    const self = initPlayer('local-player', playerName, deck, cardLevels);
    const bot = initPlayer('bot-ai', challenger.name, challenger.deck, botLevels);
    if (challenger.difficulty === 'Master') {
      bot.maxLeaderHp = 450;
      bot.leaderHp = 450;
      const vanguard = CARD_BY_ID['duskling'];
      if (vanguard) {
        bot.lanes[1] = makeLaneUnit(vanguard, botLvl, cardOverrides);
      }
    }
    botFullRef.current = bot;

    const weather = ARENA_WEATHERS[Math.floor(Math.random() * ARENA_WEATHERS.length)].id;

    setMode('BOT');
    setRoomView({
      code: 'SOLO',
      status: 'PLAYING',
      weather,
      turnNumber: 1,
      activeTurnPlayerId: 'local-player',
      winnerId: null,
      lastEvent:
        challenger.difficulty === 'Master'
          ? `Arena Master Vanguard ready (${weather}) — prove your mastery!`
          : `Tap a card below, place it in a lane, then hit CLASH!`,
      self,
      opponent: {
        playerId: bot.playerId,
        name: bot.name,
        connected: true,
        leaderHp: bot.leaderHp,
        maxLeaderHp: bot.maxLeaderHp,
        mana: bot.mana,
        maxMana: bot.maxMana,
        handCount: bot.hand.length,
        lanes: bot.lanes,
      },
    });
  };

  // === START ADAPTIVE COIN WAGER BOT MATCH (MIN 100 COINS, BOT MATCHES STAKE) ===
  const startWagerBotMatch = (rawStake: number) => {
    const cleanStake = Math.floor(Number(rawStake) || 0);
    if (cleanStake < MIN_WAGER_COINS || playerGold < cleanStake) return;
    if (!onSpendGold(cleanStake)) return;

    const adaptive = buildAdaptiveWagerProfile(deck, cardLevels);
    const wagerBot: BotChallenger = {
      id: 'wager-mirror-bot',
      name: adaptive.botName,
      title: adaptive.botTitle,
      difficulty: adaptive.difficulty,
      rewardGold: cleanStake * 2,
      accent: 'text-amber-300',
      description: `${adaptive.tierLabel} · ${adaptive.deckSummary}`,
      deck: adaptive.deck,
    };

    rewardClaimedRef.current = false;
    setActiveWager(cleanStake);
    setActiveBot(wagerBot);
    setSelectedHandIdx(null);
    setIsClashing(false);
    setMatchStats({ damageDealt: 0, kos: 0, weaknessHits: 0 });
    activeBotSmartAiRef.current = adaptive.usesSmartAi;

    const botLevels: Record<string, number> = {};
    for (const cid of adaptive.deck) botLevels[cid] = adaptive.botLv;

    const self = initPlayer('local-player', playerName, deck, cardLevels);
    const bot = initPlayer('bot-ai', wagerBot.name, wagerBot.deck, botLevels);
    botFullRef.current = bot;

    const weather = ARENA_WEATHERS[Math.floor(Math.random() * ARENA_WEATHERS.length)].id;

    soundFx.playEnergyAttach();
    setMode('BOT');
    setRoomView({
      code: 'WAGER',
      status: 'PLAYING',
      weather,
      turnNumber: 1,
      activeTurnPlayerId: 'local-player',
      winnerId: null,
      lastEvent: `Coin Duel! Pot: ${cleanStake * 2} Coins (${cleanStake} yours + ${cleanStake} Bot) · ${adaptive.tierLabel}`,
      self,
      opponent: {
        playerId: bot.playerId,
        name: bot.name,
        connected: true,
        leaderHp: bot.leaderHp,
        maxLeaderHp: bot.maxLeaderHp,
        mana: bot.mana,
        maxMana: bot.maxMana,
        handCount: bot.hand.length,
        lanes: bot.lanes,
      },
    });
  };

  // === ANIMATED SOLO CLASH + BOT RESPONSE ===
  const handleSoloClash = async () => {
    if (!roomView || isClashing || roomView.status !== 'PLAYING') return;
    const bot = botFullRef.current;
    if (!bot) return;

    setIsClashing(true);
    setSelectedHandIdx(null);

    const weather = roomView.weather ?? 'Standard';
    const workingSelf: PlayerBattleState = structuredClone(roomView.self);
    const workingBot: PlayerBattleState = structuredClone(bot);

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // 1. Player's 3 Lanes strike left-to-right
    for (let i = 0; i < 3; i += 1) {
      const attacker = workingSelf.lanes[i];
      if (!attacker) continue;
      const atkCard = CARD_BY_ID[attacker.cardId];
      if (!atkCard) continue;

      setLungingLane({ side: 'self', idx: i });
      const unlockedAtk = getUnlockedAbilities(atkCard, attacker.level);
      let dmg = attacker.atk + weatherBonus(weather, atkCard.element);
      let pierce = false;

      for (const ab of unlockedAtk) {
        if (ab.effect === 'power_strike') dmg += ab.value;
        if (ab.effect === 'berserk_fury' && attacker.hp <= attacker.maxHp / 2) dmg += ab.value;
        if (ab.effect === 'pierce_armor') pierce = true;
      }

      const defender = workingBot.lanes[i];

      if (defender) {
        const defCard = CARD_BY_ID[defender.cardId];
        const mult = defCard ? getElementMultiplier(atkCard.element, defCard.element) : 1;
        const isWeak = mult > 1;
        dmg = Math.round(dmg * mult);
        if (isWeak) {
          onTrackWeaknessHit();
        }
        if (!pierce && defender.shield > 0) {
          const abs = Math.min(defender.shield, dmg);
          dmg -= abs;
          defender.shield -= abs;
        }
        defender.hp = Math.max(0, defender.hp - dmg);

        for (const ab of unlockedAtk) {
          if (ab.effect === 'ember_burn' && defender.hp > 0) defender.burned = true;
          if (ab.effect === 'vampiric_drain') {
            attacker.hp = Math.min(attacker.maxHp, attacker.hp + ab.value);
          }
          if (ab.effect === 'shield_pulse') attacker.shield += ab.value;
        }

        if (defCard && defender.hp > 0) {
          for (const dab of getUnlockedAbilities(defCard, defender.level)) {
            if (dab.effect === 'thorns_reflect') {
              attacker.hp = Math.max(10, attacker.hp - dab.value);
            }
          }
        }

        soundFx.playHit(isWeak);
        setHitLane({ side: 'opp', idx: i });
        flashPopup(
          `opp-${i}`,
          mult > 1 ? `-${dmg} ×2!` : mult < 1 ? `-${dmg} ×0.5` : `-${dmg}`
        );
        const koed = defender.hp <= 0;
        if (koed) {
          workingBot.lanes[i] = null;
        }
        setMatchStats((s) => ({
          damageDealt: s.damageDealt + dmg,
          kos: s.kos + (koed ? 1 : 0),
          weaknessHits: s.weaknessHits + (isWeak ? 1 : 0),
        }));
      } else {
        workingBot.leaderHp = Math.max(0, workingBot.leaderHp - dmg);
        for (const ab of unlockedAtk) {
          if (ab.effect === 'vampiric_drain') {
            attacker.hp = Math.min(attacker.maxHp, attacker.hp + ab.value);
          }
          if (ab.effect === 'shield_pulse') attacker.shield += ab.value;
        }
        soundFx.playHit(false);
        flashPopup(`opp-leader`, `-${dmg} DIRECT!`);
        setMatchStats((s) => ({ ...s, damageDealt: s.damageDealt + dmg }));
      }

      setRoomView((prev) =>
        prev
          ? {
              ...prev,
              self: structuredClone(workingSelf),
              opponent: {
                ...prev.opponent!,
                leaderHp: workingBot.leaderHp,
                lanes: structuredClone(workingBot.lanes),
              },
            }
          : null
      );

      await sleep(280);
      setLungingLane(null);
      setHitLane(null);

      if (workingBot.leaderHp <= 0) {
        botFullRef.current = workingBot;
        setRoomView((prev) =>
          prev
            ? {
                ...prev,
                status: 'FINISHED',
                winnerId: workingSelf.playerId,
                lastEvent: `Victory! You defeated ${workingBot.name}!`,
              }
            : null
        );
        setIsClashing(false);
        return;
      }
    }

    // 2. Bot's Turn: refill Mana, draw, trigger start-of-turn Regen/Burn, deploy, then Clash
    const nextTurn = roomView.turnNumber + 1;
    workingBot.maxMana = Math.min(6, Math.ceil(nextTurn / 2) + 1);
    workingBot.mana = workingBot.maxMana;
    drawIntoPlayer(workingBot);

    for (let i = 0; i < 3; i += 1) {
      const u = workingBot.lanes[i];
      if (!u) continue;
      const c = CARD_BY_ID[u.cardId];
      if (c) {
        for (const ab of getUnlockedAbilities(c, u.level)) {
          if (ab.effect === 'swift_regen') u.hp = Math.min(u.maxHp, u.hp + ab.value);
        }
      }
      if (u.burned) {
        u.hp = Math.max(10, u.hp - 20);
        u.burned = false;
      }
    }

    if (activeBot.difficulty === 'Master' || activeBotSmartAiRef.current) {
      // Championship Pro AI: uses Energy Surge, Evolutions, tactical Heals/Shields/Burns, and optimal lane-scoring
      for (let pass = 0; pass < 6; pass += 1) {
        if (workingBot.mana <= 0) break;
        let acted = false;

        // 1. Play Energy Surge for instant +2⚡ net ramp
        const surgeIdx = workingBot.hand.findIndex(
          (cid) => CARD_BY_ID[cid]?.trainerEffect === 'energy_surge'
        );
        if (surgeIdx !== -1 && workingBot.mana >= 1) {
          workingBot.mana -= 1;
          workingBot.hand.splice(surgeIdx, 1);
          workingBot.mana += 2;
          acted = true;
          continue;
        }

        // 2. Evolve existing lane units immediately for +20 ATK & +20 Shield
        for (let hi = 0; hi < workingBot.hand.length; hi += 1) {
          const card = CARD_BY_ID[workingBot.hand[hi]];
          if (!card || card.kind !== 'Creature' || !card.evolvesFrom) continue;
          const evoLane = workingBot.lanes.findIndex((u) => u?.cardId === card.evolvesFrom);
          const evoCost = Math.max(1, getCardPlayCost(card) - 1);
          if (evoLane !== -1 && workingBot.mana >= evoCost) {
            const lvl = workingBot.cardLevels[card.id] ?? 5;
            workingBot.mana -= evoCost;
            workingBot.hand.splice(hi, 1);
            const evoUnit = makeLaneUnit(card, lvl, cardOverrides);
            evoUnit.atk += 20;
            evoUnit.shield = (workingBot.lanes[evoLane]?.shield ?? 0) + 20;
            workingBot.lanes[evoLane] = evoUnit;
            acted = true;
            break;
          }
        }
        if (acted) continue;

        // 3. Heal high-value damaged units with Starlight Potion
        const healIdx = workingBot.hand.findIndex(
          (cid) => CARD_BY_ID[cid]?.trainerEffect === 'heal_60'
        );
        if (healIdx !== -1 && workingBot.mana >= 1) {
          const hurtLane = [0, 1, 2]
            .filter((idx) => {
              const u = workingBot.lanes[idx];
              return u && u.maxHp - u.hp >= 40;
            })
            .sort(
              (a, b) =>
                (workingBot.lanes[b]?.atk ?? 0) - (workingBot.lanes[a]?.atk ?? 0)
            )[0];
          if (hurtLane !== undefined) {
            const u = workingBot.lanes[hurtLane]!;
            u.hp = Math.min(u.maxHp, u.hp + 60);
            u.burned = false;
            workingBot.mana -= 1;
            workingBot.hand.splice(healIdx, 1);
            acted = true;
            continue;
          }
        }

        // 4. Score all (Creature, empty lane) placements for counter & threat play
        const emptyLanes = [0, 1, 2].filter((idx) => !workingBot.lanes[idx]);
        if (emptyLanes.length > 0) {
          let bestMove: { handIdx: number; laneIdx: number; score: number } | null = null;
          for (let hi = 0; hi < workingBot.hand.length; hi += 1) {
            const card = CARD_BY_ID[workingBot.hand[hi]];
            if (!card || card.kind !== 'Creature') continue;
            const cost = getCardPlayCost(card);
            if (workingBot.mana < cost) continue;
            const lvl = workingBot.cardLevels[card.id] ?? 5;
            const stats = getEffectiveCardStats(card, lvl, cardOverrides);

            for (const laneIdx of emptyLanes) {
              const pUnit = workingSelf.lanes[laneIdx];
              const pCard = pUnit ? CARD_BY_ID[pUnit.cardId] : null;
              let score = Math.round(stats.atk * 0.65 + stats.hp * 0.22);
              score += weatherBonus(weather, card.element) * 2;
              if (pUnit && pCard) {
                const mult = getElementMultiplier(card.element, pCard.element);
                if (mult > 1) score += 140;
                else if (mult < 1) score -= 110;
                score += 65 + Math.round(pUnit.atk * 0.4);
              } else {
                score += 45;
              }
              if (!bestMove || score > bestMove.score) {
                bestMove = { handIdx: hi, laneIdx, score };
              }
            }
          }

          if (bestMove) {
            const chosen = CARD_BY_ID[workingBot.hand[bestMove.handIdx]]!;
            const lvl = workingBot.cardLevels[chosen.id] ?? 5;
            workingBot.mana -= getCardPlayCost(chosen);
            workingBot.hand.splice(bestMove.handIdx, 1);
            workingBot.lanes[bestMove.laneIdx] = makeLaneUnit(chosen, lvl, cardOverrides);
            acted = true;
            continue;
          }
        }

        // 5. Fallback Shield / Draw / Burn Trainers if mana remains
        const supportIdx = workingBot.hand.findIndex((cid) => {
          const eff = CARD_BY_ID[cid]?.trainerEffect;
          return eff === 'draw_2' || eff === 'shield_40' || eff === 'burn_30';
        });
        if (supportIdx !== -1 && workingBot.mana >= 1) {
          const tCard = CARD_BY_ID[workingBot.hand[supportIdx]]!;
          workingBot.mana -= 1;
          workingBot.hand.splice(supportIdx, 1);
          if (tCard.trainerEffect === 'draw_2') {
            drawIntoPlayer(workingBot);
            drawIntoPlayer(workingBot);
          } else if (tCard.trainerEffect === 'shield_40') {
            const bestUnitLane = [0, 1, 2].find((idx) => workingBot.lanes[idx]);
            if (bestUnitLane !== undefined && workingBot.lanes[bestUnitLane]) {
              workingBot.lanes[bestUnitLane]!.shield += 40;
            }
          } else if (tCard.trainerEffect === 'burn_30') {
            const targetLane = [0, 1, 2].find((idx) => workingSelf.lanes[idx]) ?? 0;
            const enemyUnit = workingSelf.lanes[targetLane];
            if (enemyUnit) {
              enemyUnit.hp = Math.max(0, enemyUnit.hp - 30);
              enemyUnit.burned = true;
              if (enemyUnit.hp <= 0) workingSelf.lanes[targetLane] = null;
            } else {
              workingSelf.leaderHp = Math.max(0, workingSelf.leaderHp - 30);
            }
          }
          acted = true;
        }

        if (!acted) break;
      }
    } else {
      for (let pass = 0; pass < 3; pass += 1) {
        let played = false;
        for (let hi = 0; hi < workingBot.hand.length; hi += 1) {
          const card = CARD_BY_ID[workingBot.hand[hi]];
          if (!card || card.kind !== 'Creature') continue;
          const cost = getCardPlayCost(card);
          const lvl = workingBot.cardLevels[card.id] ?? 1;

          if (card.evolvesFrom) {
            const evoLane = workingBot.lanes.findIndex((u) => u?.cardId === card.evolvesFrom);
            if (evoLane !== -1 && workingBot.mana >= Math.max(1, cost - 1)) {
              workingBot.mana -= Math.max(1, cost - 1);
              workingBot.hand.splice(hi, 1);
              const evoUnit = makeLaneUnit(card, lvl, cardOverrides);
              evoUnit.atk += 20;
              evoUnit.shield += 20;
              workingBot.lanes[evoLane] = evoUnit;
              played = true;
              break;
            }
          }

          if (workingBot.mana >= cost) {
            const emptyLanes = [0, 1, 2].filter((idx) => !workingBot.lanes[idx]);
            if (emptyLanes.length > 0) {
              const bestLane =
                emptyLanes.find((idx) => {
                  const pUnit = workingSelf.lanes[idx];
                  const pCard = pUnit ? CARD_BY_ID[pUnit.cardId] : null;
                  return pCard && getElementMultiplier(card.element, pCard.element) > 1;
                }) ?? emptyLanes[0];
              workingBot.mana -= cost;
              workingBot.hand.splice(hi, 1);
              workingBot.lanes[bestLane] = makeLaneUnit(card, lvl, cardOverrides);
              played = true;
              break;
            }
          }
        }
        if (!played) break;
      }
    }

    setRoomView((prev) =>
      prev
        ? {
            ...prev,
            lastEvent: `${workingBot.name} deploys & clashes back!`,
            opponent: {
              ...prev.opponent!,
              handCount: workingBot.hand.length,
              lanes: structuredClone(workingBot.lanes),
            },
          }
        : null
    );
    await sleep(360);

    // Bot's 3 Lanes strike
    for (let i = 0; i < 3; i += 1) {
      const attacker = workingBot.lanes[i];
      if (!attacker) continue;
      const atkCard = CARD_BY_ID[attacker.cardId];
      if (!atkCard) continue;

      setLungingLane({ side: 'opp', idx: i });
      const unlockedAtk = getUnlockedAbilities(atkCard, attacker.level);
      let dmg = attacker.atk + weatherBonus(weather, atkCard.element);
      let pierce = false;
      for (const ab of unlockedAtk) {
        if (ab.effect === 'power_strike') dmg += ab.value;
        if (ab.effect === 'berserk_fury' && attacker.hp <= attacker.maxHp / 2) dmg += ab.value;
        if (ab.effect === 'pierce_armor') pierce = true;
      }

      const defender = workingSelf.lanes[i];

      if (defender) {
        const defCard = CARD_BY_ID[defender.cardId];
        const mult = defCard ? getElementMultiplier(atkCard.element, defCard.element) : 1;
        const isWeak = mult > 1;
        dmg = Math.round(dmg * mult);

        if (!pierce && defender.shield > 0) {
          const abs = Math.min(defender.shield, dmg);
          dmg -= abs;
          defender.shield -= abs;
        }
        defender.hp = Math.max(0, defender.hp - dmg);

        for (const ab of unlockedAtk) {
          if (ab.effect === 'ember_burn' && defender.hp > 0) defender.burned = true;
          if (ab.effect === 'vampiric_drain') {
            attacker.hp = Math.min(attacker.maxHp, attacker.hp + ab.value);
          }
          if (ab.effect === 'shield_pulse') attacker.shield += ab.value;
        }
        if (defCard && defender.hp > 0) {
          for (const dab of getUnlockedAbilities(defCard, defender.level)) {
            if (dab.effect === 'thorns_reflect') {
              attacker.hp = Math.max(10, attacker.hp - dab.value);
            }
          }
        }

        soundFx.playHit(isWeak);
        setHitLane({ side: 'self', idx: i });
        flashPopup(
          `self-${i}`,
          mult > 1 ? `-${dmg} ×2!` : mult < 1 ? `-${dmg} ×0.5` : `-${dmg}`
        );
        if (defender.hp <= 0) {
          workingSelf.lanes[i] = null;
        }
      } else {
        workingSelf.leaderHp = Math.max(0, workingSelf.leaderHp - dmg);
        soundFx.playHit(false);
        flashPopup(`self-leader`, `-${dmg} DIRECT!`);
      }

      setRoomView((prev) =>
        prev
          ? {
              ...prev,
              self: structuredClone(workingSelf),
              opponent: {
                ...prev.opponent!,
                lanes: structuredClone(workingBot.lanes),
              },
            }
          : null
      );
      await sleep(260);
      setLungingLane(null);
      setHitLane(null);

      if (workingSelf.leaderHp <= 0) {
        botFullRef.current = workingBot;
        setRoomView((prev) =>
          prev
            ? {
                ...prev,
                status: 'FINISHED',
                winnerId: workingBot.playerId,
                lastEvent: `${workingBot.name} shattered your Leader!`,
              }
            : null
        );
        setIsClashing(false);
        return;
      }
    }

    // 3. Start Player's Next Turn
    const playerTurn = nextTurn + 1;
    workingSelf.maxMana = Math.min(6, Math.ceil(playerTurn / 2) + 1);
    workingSelf.mana = workingSelf.maxMana;
    drawIntoPlayer(workingSelf);

    for (let i = 0; i < 3; i += 1) {
      const u = workingSelf.lanes[i];
      if (!u) continue;
      const c = CARD_BY_ID[u.cardId];
      if (c) {
        for (const ab of getUnlockedAbilities(c, u.level)) {
          if (ab.effect === 'swift_regen') u.hp = Math.min(u.maxHp, u.hp + ab.value);
        }
      }
      if (u.burned) {
        u.hp = Math.max(10, u.hp - 20);
        u.burned = false;
      }
    }

    botFullRef.current = workingBot;
    setRoomView({
      code: 'SOLO',
      status: 'PLAYING',
      weather,
      turnNumber: playerTurn,
      activeTurnPlayerId: workingSelf.playerId,
      winnerId: null,
      lastEvent: `Turn ${Math.ceil(playerTurn / 2)} · ${workingSelf.mana}⚡ Energy refilled!`,
      self: workingSelf,
      opponent: {
        playerId: workingBot.playerId,
        name: workingBot.name,
        connected: true,
        leaderHp: workingBot.leaderHp,
        maxLeaderHp: workingBot.maxLeaderHp,
        mana: workingBot.mana,
        maxMana: workingBot.maxMana,
        handCount: workingBot.hand.length,
        lanes: workingBot.lanes,
      },
    });
    setIsClashing(false);
  };

  // === CONNECT WEBSOCKET PVP ===
  const connectPvP = (type: 'room:create' | 'room:join', codeOrRequested?: string) => {
    setPvpError(null);
    rewardClaimedRef.current = false;
    setSelectedHandIdx(null);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setMode('PVP');
      ws.send(
        JSON.stringify({
          type,
          payload:
            type === 'room:create'
              ? {
                  name: playerName,
                  playerUid,
                  discordUserId,
                  deck,
                  cardLevels,
                  requestedCode: codeOrRequested,
                }
              : {
                  name: playerName,
                  playerUid,
                  discordUserId,
                  deck,
                  cardLevels,
                  code: codeOrRequested,
                },
        })
      );
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'room:error') {
          setPvpError(msg.payload.message);
          setMode('LOBBY');
          setRoomView(null);
          ws.close();
        } else if (msg.type === 'admin:kicked') {
          setPvpError(msg.payload?.reason || 'Removed from match by Moderator.');
          setMode('LOBBY');
          setRoomView(null);
          ws.close();
        } else if (msg.type === 'admin:ban') {
          setPvpError(`Suspended: ${msg.payload?.reason || 'Account suspended'}`);
          setMode('LOBBY');
          setRoomView(null);
          ws.close();
        } else if (msg.type === 'room:state') {
          setRoomView(msg.payload as RoomView);
        }
      } catch {
        // ignore
      }
    };

    ws.onerror = () => {
      setPvpError('Could not connect to multiplayer server.');
      setMode('LOBBY');
    };
  };

  const handlePlayHandCardToLane = (laneIdx: number) => {
    if (!roomView || selectedHandIdx === null || isClashing) return;
    const card = CARD_BY_ID[roomView.self.hand[selectedHandIdx]];
    if (!card || cardOverrides[card.id]?.disabled) return;

    if (mode === 'PVP') {
      if (card.evolvesFrom && roomView.self.lanes[laneIdx]?.cardId === card.evolvesFrom) {
        onTrackEvolution();
      }
      wsRef.current?.send(
        JSON.stringify({
          type: 'battle:action',
          payload: { kind: 'PLAY_TO_LANE', handIndex: selectedHandIdx, laneIndex: laneIdx },
        })
      );
      setSelectedHandIdx(null);
      return;
    }

    const nextRoom: RoomView = structuredClone(roomView);
    const self = nextRoom.self;
    const bot = botFullRef.current;
    if (!bot) return;

    const cost = getCardPlayCost(card);
    if (self.mana < cost) return;

    if (card.kind === 'Trainer') {
      self.mana -= cost;
      self.hand.splice(selectedHandIdx, 1);
      const friendly = self.lanes[laneIdx];
      const enemy = bot.lanes[laneIdx];

      soundFx.playEnergyAttach();
      if (card.trainerEffect === 'heal_60' && friendly) {
        friendly.hp = Math.min(friendly.maxHp, friendly.hp + 60);
        friendly.burned = false;
        flashPopup(`self-${laneIdx}`, '+60 HP');
        nextRoom.lastEvent = `Healed ${CARD_BY_ID[friendly.cardId]?.name} (+60 HP)!`;
      } else if (card.trainerEffect === 'shield_40' && friendly) {
        friendly.shield += 40;
        flashPopup(`self-${laneIdx}`, '+40 SHIELD');
        nextRoom.lastEvent = `Shielded ${CARD_BY_ID[friendly.cardId]?.name} (+40)!`;
      } else if (card.trainerEffect === 'energy_surge') {
        self.mana += 2;
        nextRoom.lastEvent = `Energy Surge! +2⚡ Mana ready!`;
      } else if (card.trainerEffect === 'draw_2') {
        drawIntoPlayer(self);
        drawIntoPlayer(self);
        nextRoom.lastEvent = `Drew 2 cards!`;
      } else if (card.trainerEffect === 'revive_basic' && !friendly) {
        const summon = CARD_BY_ID[Math.random() < 0.5 ? 'cinderlynx' : 'tidefin'];
        self.lanes[laneIdx] = makeLaneUnit(summon, self.cardLevels[summon.id] ?? 1, cardOverrides);
        nextRoom.lastEvent = `Summoned ${summon.name} into Lane ${laneIdx + 1}!`;
      } else if (card.trainerEffect === 'burn_30') {
        if (enemy) {
          enemy.hp = Math.max(0, enemy.hp - 30);
          enemy.burned = true;
          flashPopup(`opp-${laneIdx}`, '-30 BURN');
          if (enemy.hp <= 0) bot.lanes[laneIdx] = null;
          nextRoom.opponent = { ...nextRoom.opponent!, lanes: structuredClone(bot.lanes) };
        } else {
          bot.leaderHp = Math.max(0, bot.leaderHp - 30);
          flashPopup('opp-leader', '-30');
          nextRoom.opponent = { ...nextRoom.opponent!, leaderHp: bot.leaderHp };
        }
        nextRoom.lastEvent = `Ember Totem blasted Lane ${laneIdx + 1}!`;
      } else {
        self.leaderHp = Math.min(self.maxLeaderHp, self.leaderHp + 25);
        nextRoom.lastEvent = `${card.name} restored +25 Leader HP.`;
      }

      setSelectedHandIdx(null);
      setRoomView(nextRoom);
      return;
    }

    const lvl = self.cardLevels[card.id] ?? 1;
    const existing = self.lanes[laneIdx];
    if (!existing) {
      self.mana -= cost;
      self.hand.splice(selectedHandIdx, 1);
      self.lanes[laneIdx] = makeLaneUnit(card, lvl, cardOverrides);
      soundFx.playCardTap();
      nextRoom.lastEvent = `Deployed Lv.${lvl} ${card.name} to Lane ${laneIdx + 1}!`;
      setSelectedHandIdx(null);
      setRoomView(nextRoom);
      return;
    }

    if (card.evolvesFrom && existing.cardId === card.evolvesFrom) {
      const evoCost = Math.max(1, cost - 1);
      if (self.mana < evoCost) return;
      self.mana -= evoCost;
      self.hand.splice(selectedHandIdx, 1);
      const evolved = makeLaneUnit(card, lvl, cardOverrides);
      evolved.atk += 20;
      evolved.shield = existing.shield + 20;
      self.lanes[laneIdx] = evolved;
      soundFx.playRareReveal();
      onTrackEvolution();
      flashPopup(`self-${laneIdx}`, 'EVOLVED!');
      nextRoom.lastEvent = `Evolved into Lv.${lvl} ${card.name} (+20 ATK & Shield)!`;
      setSelectedHandIdx(null);
      setRoomView(nextRoom);
    }
  };

  const leaveMatch = () => {
    wsRef.current?.send(JSON.stringify({ type: 'room:leave' }));
    wsRef.current?.close();
    wsRef.current = null;
    setActiveWager(0);
    setRoomView(null);
    setMode('LOBBY');
  };

  const handleCopyRoomCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  // === LOBBY SCREEN ===
  if (mode === 'LOBBY' || !roomView) {
    return (
      <div className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6 overflow-x-clip">
        <div>
          <p className="text-xs font-semibold text-amber-400">
            Quick Clash Arena <span aria-hidden="true">·</span> 20 Elements · Lv. 1–5 Upgrades
          </p>
          <h1
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-2xl sm:text-4xl font-bold text-white mt-1.5"
          >
            Pick a Challenger or Duel Friends
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-2xl">
            Deploy upgraded cards into 3 lanes, trigger 5-ability passives, and tap{' '}
            <strong className="text-amber-300">CLASH!</strong> to strike across every lane!
          </p>
        </div>

        {pvpError && (
          <div className="rounded-xl bg-rose-950/60 border border-rose-400/40 px-4 py-3 text-xs text-rose-200">
            {pvpError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BOT_CHALLENGERS.map((bot, idx) => {
            const defeated = defeatedBosses.includes(bot.id);
            const isNextStage =
              !defeated &&
              BOT_CHALLENGERS.slice(0, idx).every((prev) =>
                defeatedBosses.includes(prev.id)
              );

            return (
              <div
                key={bot.id}
                className={`rounded-2xl bg-[var(--cf-surface)] border p-5 flex flex-col justify-between gap-4 ${
                  isNextStage ? 'border-amber-400/60' : 'border-[var(--cf-border)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-bold ${bot.accent}`}>
                      Stage {idx + 1} · {bot.difficulty} · +{bot.rewardGold}G
                    </span>
                    {defeated ? (
                      <span className="text-emerald-300 font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Cleared
                      </span>
                    ) : isNextStage ? (
                      <span className="text-amber-300 font-semibold">Next Stage</span>
                    ) : null}
                  </div>
                  <h2
                    style={{ fontFamily: 'var(--font-display)' }}
                    className="text-lg font-bold text-white"
                  >
                    {bot.name}
                  </h2>
                  <p className="text-xs text-slate-400">{bot.title}</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{bot.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => startBotMatch(bot)}
                  className="min-h-[46px] w-full rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  <span>Play Stage {idx + 1}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Repeatable Endgame Boss: Arena Master (Unlocks after clearing all 3 stages · Not for Quests) */}
        {(() => {
          const stagesClearedCount = BOT_CHALLENGERS.filter((b) =>
            defeatedBosses.includes(b.id)
          ).length;
          const unlocked = stagesClearedCount >= BOT_CHALLENGERS.length;
          return (
            <div
              className={`rounded-2xl bg-[var(--cf-surface)] border p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center ${
                unlocked ? 'border-rose-400/50' : 'border-[var(--cf-border)]'
              }`}
            >
              <div className="lg:col-span-8 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="text-rose-300 inline-flex items-center gap-1.5 font-bold">
                    <Crown className="w-4 h-4 text-rose-400" aria-hidden="true" />
                    {ARENA_MASTER_BOT.title}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-amber-300 font-mono tabular-nums">
                    +{ARENA_MASTER_BOT.rewardGold}G per Win
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400">Not for Quests</span>
                </div>

                <h2
                  style={{ fontFamily: 'var(--font-display)' }}
                  className="text-xl sm:text-2xl font-bold text-white"
                >
                  {ARENA_MASTER_BOT.name}
                </h2>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {ARENA_MASTER_BOT.description}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono tabular-nums">
                  <span className={unlocked ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                    Stages Cleared: {stagesClearedCount}/{BOT_CHALLENGERS.length}
                  </span>
                  <span className="text-slate-300">450 Leader HP · Lv. 5 Championship Deck</span>
                  {unlocked && (
                    <span className="text-rose-300 font-semibold">
                      Your Master Wins: {arenaMasterWins}
                    </span>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 min-w-0 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={!unlocked}
                  onClick={() => startBotMatch(ARENA_MASTER_BOT)}
                  className={`min-h-[48px] w-full px-4 rounded-xl text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-2 ${
                    unlocked
                      ? 'bg-rose-500 text-white hover:bg-rose-400 active:scale-[0.98] cursor-pointer shadow-lg shadow-rose-500/20'
                      : 'bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {unlocked ? (
                    <>
                      <Swords className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {arenaMasterWins > 0 ? 'Fight Arena Master Again' : 'Challenge Arena Master'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span>
                        Locked ({stagesClearedCount}/{BOT_CHALLENGERS.length} Stages)
                      </span>
                    </>
                  )}
                </button>
                <p className="text-[11px] text-center text-slate-400">
                  {unlocked
                    ? 'Unlimited rematches available anytime.'
                    : 'Defeat Kai, Lyra, and Nox above to unlock.'}
                </p>
              </div>
            </div>
          );
        })()}

        {/* Coin Wager Adaptive Bot Duel (Minimum 100 Coins · Bot Matches Stake & Scales to Your Deck) */}
        {(() => {
          const adaptive = buildAdaptiveWagerProfile(deck, cardLevels);
          const stakeValid =
            wagerInput >= MIN_WAGER_COINS &&
            wagerInput <= playerGold &&
            playerGold >= MIN_WAGER_COINS;
          const potCoins = Math.max(MIN_WAGER_COINS, wagerInput) * 2;
          return (
            <div className="rounded-2xl bg-[var(--cf-surface)] border border-amber-400/40 p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="text-amber-300 inline-flex items-center gap-1.5 font-bold">
                    <Coins className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    Coin Wager Bot Duel
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-emerald-300 font-mono tabular-nums">
                    Min {MIN_WAGER_COINS} Coins · 2× Winner Pot
                  </span>
                </div>

                <h2
                  style={{ fontFamily: 'var(--font-display)' }}
                  className="text-xl sm:text-2xl font-bold text-white"
                >
                  Adaptive Coin Challenge ({adaptive.botName})
                </h2>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Invest at least <strong className="text-amber-300">100 Coins</strong> and the Bot matches your
                  exact stake into a double pot. The Bot automatically selects cards and levels matching your
                  active deck—starter cards vs. newcomers, upgraded EX legends vs. pros!
                </p>

                <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                  <span className="text-sky-300 font-semibold">
                    Your Deck Avg: Lv. {adaptive.avgPlayerLv.toFixed(1)}
                  </span>
                  <span className="text-amber-300 font-semibold">
                    Matched Tier: {adaptive.tierLabel}
                  </span>
                  <span className="text-slate-300 font-sans">
                    Bot Uses: {adaptive.deckSummary} (Lv. {adaptive.botLv})
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 min-w-0 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-semibold">Choose Your Stake</span>
                  <span className="font-mono tabular-nums text-amber-300 font-bold">
                    Balance: {playerGold} Coins
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {[100, 200, 350, 500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={playerGold < preset}
                      onClick={() => setWagerInput(preset)}
                      className={`min-h-[36px] rounded-xl font-mono tabular-nums text-xs font-bold transition-colors ${
                        wagerInput === preset
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-slate-200 hover:border-amber-400/50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="number"
                    min={MIN_WAGER_COINS}
                    max={Math.max(MIN_WAGER_COINS, playerGold)}
                    step={50}
                    aria-label="Coin wager amount"
                    value={wagerInput}
                    onChange={(e) => {
                      const val = Math.floor(Number(e.target.value) || 0);
                      setWagerInput(val);
                    }}
                    className="w-28 min-h-[44px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-sm font-mono tabular-nums font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={!stakeValid}
                    onClick={() => startWagerBotMatch(wagerInput)}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {playerGold < MIN_WAGER_COINS
                        ? `Need ${MIN_WAGER_COINS} Coins`
                        : !stakeValid
                          ? 'Invalid Stake'
                          : `Play for ${potCoins} Pot`}
                    </span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 text-center">
                  You invest {Math.max(0, wagerInput)} + Bot invests {Math.max(0, wagerInput)} = Winner takes{' '}
                  {potCoins} Coins.
                </p>
              </div>
            </div>
          );
        })()}

        {/* Live WebSocket PvP */}
        <div className="rounded-2xl bg-[var(--cf-surface)] border border-sky-400/25 p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Real-Time Multiplayer (+150 Gold per Win)</span>
            </div>
            <h2
              style={{ fontFamily: 'var(--font-display)' }}
              className="text-xl font-bold text-white"
            >
              Live PvP Friend Duel
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Create a 4-character room code to share in Discord chat and battle your friend live!
            </p>
            <p className="text-[11px] text-sky-200/85 leading-relaxed">
              Fair PvP Rules: 50/50 coin flip · Blind Turn-1 deploy &amp; simultaneous Clash · 2nd player gets +1 card &amp; +1⚡ on Turn 2.
            </p>
          </div>

          <div className="lg:col-span-5 space-y-2.5">
            {discordInstanceId && (
              <button
                type="button"
                onClick={() => connectPvP('room:create', discordInstanceId)}
                className="min-h-[44px] w-full rounded-xl bg-indigo-500 text-white text-xs font-bold hover:bg-indigo-400 transition-colors cursor-pointer"
              >
                Join Discord Channel Room
              </button>
            )}

            <button
              type="button"
              onClick={() => connectPvP('room:create')}
              className="min-h-[44px] w-full rounded-xl bg-[var(--cf-surface-alt)] border border-sky-400/40 text-sky-200 text-xs font-bold hover:bg-[var(--cf-surface-hover)] transition-colors cursor-pointer"
            >
              Create PvP Room
            </button>

            <div className="flex gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="Room Code (e.g. X7K2)"
                maxLength={12}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-sm font-mono uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (joinCodeInput.trim()) connectPvP('room:join', joinCodeInput.trim());
                }}
                className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === WAITING FOR PVP OPPONENT ===
  if (roomView.status === 'WAITING') {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 text-center space-y-6">
        <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-6 space-y-4">
          <p className="text-xs font-semibold text-sky-300">Live PvP Room Ready</p>
          <h2
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-2xl font-bold text-white"
          >
            Share Room Code
          </h2>
          <div className="flex items-center justify-center gap-3">
            <span className="font-mono tabular-nums text-3xl font-bold tracking-widest text-amber-300 px-5 py-2.5 rounded-xl bg-[var(--cf-surface-deep)] border border-amber-400/40">
              {roomView.code}
            </span>
            <button
              type="button"
              onClick={() => handleCopyRoomCode(roomView.code)}
              aria-label="Copy room code"
              className="min-h-[48px] min-w-[48px] rounded-xl bg-[var(--cf-surface-alt)] text-white inline-flex items-center justify-center cursor-pointer"
            >
              {copiedCode ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
            </button>
          </div>
          <button
            type="button"
            onClick={leaveMatch}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--cf-surface-alt)] text-slate-300 text-xs font-semibold hover:text-white cursor-pointer"
          >
            Cancel Room
          </button>
        </div>
      </div>
    );
  }

  // === ACTIVE 3-LANE QUICK CLASH ARENA ===
  const { self, opponent } = roomView;
  const isOpeningDeploy =
    mode === 'PVP' && roomView.phase === 'OPENING_DEPLOY' && roomView.status === 'PLAYING';
  const isOpeningLocked = Boolean(roomView.selfOpeningLocked);
  const isMyTurn =
    roomView.status === 'PLAYING' &&
    !isClashing &&
    (isOpeningDeploy ? !isOpeningLocked : roomView.activeTurnPlayerId === self.playerId);
  const amIFirstPlayer = roomView.firstPlayerId === self.playerId;
  const amISecondPlayer = roomView.secondPlayerId === self.playerId;

  const selectedCard =
    selectedHandIdx !== null ? CARD_BY_ID[self.hand[selectedHandIdx]] : null;

  const weatherMeta =
    ARENA_WEATHERS.find((w) => w.id === (roomView.weather ?? 'Standard')) ??
    ARENA_WEATHERS[0];

  const oppHpPct = opponent
    ? Math.max(0, Math.min(100, (opponent.leaderHp / opponent.maxLeaderHp) * 100))
    : 100;
  const selfHpPct = Math.max(0, Math.min(100, (self.leaderHp / self.maxLeaderHp) * 100));
  const lookupMeta = ELEMENT_MATRIX[lookupEl];

  return (
    <div className="max-w-4xl w-full mx-auto px-2.5 sm:px-6 py-3 space-y-2.5 pb-20 md:pb-8 overflow-x-clip">
      {/* Opponent Leader Bar + Weather + Exit */}
      <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-3 flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white truncate">
              {opponent?.name ?? 'Opponent'}
            </span>
            <div className="relative flex items-center gap-1.5 font-mono tabular-nums font-bold text-rose-300 shrink-0">
              {lanePopups['opp-leader'] && (
                <span className="absolute -bottom-6 right-0 z-30 px-2 py-0.5 rounded bg-rose-600 text-white text-[11px]">
                  {lanePopups['opp-leader']}
                </span>
              )}
              <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" aria-hidden="true" />
              <span>
                {opponent?.leaderHp ?? 0}/{opponent?.maxLeaderHp ?? MAX_LEADER_HP}
              </span>
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden">
            <div
              className="h-full bg-rose-500 transition-all duration-300"
              style={{ width: `${oppHpPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowMatchRules((p) => !p)}
            aria-label="Toggle 20-element matrix"
            className="min-h-[38px] px-2.5 rounded-xl bg-[var(--cf-surface-alt)] text-amber-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Matrix</span>
          </button>

          <button
            type="button"
            onClick={leaveMatch}
            className="min-h-[38px] px-3 rounded-xl bg-[var(--cf-surface-alt)] text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Collapsible 20-Element Matrix Quick Lookup */}
      {showMatchRules && (
        <div className="rounded-xl bg-[var(--cf-surface)] border border-amber-400/35 p-3 space-y-2 text-[11px] text-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-amber-300">20-Element Quick Matrix</span>
            <button
              type="button"
              onClick={() => setShowMatchRules(false)}
              aria-label="Close counters"
              className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {ALL_ELEMENTS.map((el) => (
              <button
                key={el}
                type="button"
                onClick={() => setLookupEl(el)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                  lookupEl === el
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#0F1624] text-slate-300 hover:text-white'
                }`}
              >
                <EnergyBadge type={el} size="xs" />
                {el}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <strong className="text-emerald-300">{lookupEl} ×2 vs:</strong>{' '}
              {lookupMeta.strongAgainst.join(' & ')}
            </span>
            <span>
              <strong className="text-rose-300">×0.5 vs:</strong>{' '}
              {lookupMeta.weakAgainst.join(' & ')}
            </span>
          </div>
        </div>
      )}

      {/* Arena Weather & Live Event Strip */}
      <div className="flex items-center justify-between gap-2 px-1 text-[11px]">
        <span className="text-amber-200 font-medium truncate">{roomView.lastEvent}</span>
        <span className="text-sky-300 inline-flex items-center gap-1 shrink-0">
          <CloudLightning className="w-3.5 h-3.5" aria-hidden="true" />
          {weatherMeta.label}
        </span>
      </div>

      {/* Fair PvP Round, Coin Flip & Turn-1 Status Strip */}
      {mode === 'PVP' && roomView.status === 'PLAYING' && (
        <div className="rounded-xl bg-[var(--cf-surface)] border border-sky-400/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-slate-200 min-w-0">
            <span className="font-bold text-amber-300 font-mono tabular-nums">
              Round {roomView.roundNumber ?? 1}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              {isOpeningDeploy
                ? 'Simultaneous Turn-1 Deploy'
                : amIFirstPlayer
                  ? 'Coin Flip: You go 1st'
                  : `Coin Flip: ${opponent?.name ?? 'Opponent'} goes 1st`}
            </span>
            {(amISecondPlayer || roomView.selfBonusPending || roomView.opponentBonusPending) && (
              <>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-sky-300 font-semibold">
                  {amISecondPlayer
                    ? roomView.selfBonusPending
                      ? 'Your 2nd-Player Bonus: +1 Card & +1⚡ Turn 2'
                      : 'Your 2nd-Player Bonus Active'
                    : roomView.opponentBonusPending
                      ? `${opponent?.name ?? 'Opponent'} has +1⚡ Turn 2`
                      : '2nd-Player Bonus Claimed'}
                </span>
              </>
            )}
          </div>

          {isOpeningDeploy && (
            <div className="flex items-center gap-2 font-mono tabular-nums text-indigo-200 shrink-0">
              <span>
                Opp Cards Placed: {roomView.opponentOpeningDeployedCount ?? 0}/3
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className={roomView.opponentOpeningLocked ? 'text-emerald-300 font-bold' : 'text-slate-300'}>
                {roomView.opponentOpeningLocked ? 'Opp Ready' : 'Opp Choosing'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 3-LANE BATTLEFIELD */}
      <div className="rounded-2xl bg-[#111724] border border-white/10 p-2.5 sm:p-4 space-y-2.5">
        {/* Opponent 3 Lanes */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {[0, 1, 2].map((idx) => (
            <ArenaLaneCard
              key={`opp-${idx}`}
              unit={opponent?.lanes[idx] ?? null}
              isOpponent={true}
              concealedLabel={
                isOpeningDeploy
                  ? roomView.opponentOpeningLocked
                    ? 'Locked In'
                    : 'Hidden Deploy'
                  : null
              }
              isLunging={lungingLane?.side === 'opp' && lungingLane.idx === idx}
              isHit={hitLane?.side === 'opp' && hitLane.idx === idx}
              popupText={lanePopups[`opp-${idx}`] ?? null}
            />
          ))}
        </div>

        {/* Center Clash Matchup Indicators */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center py-0.5">
          {[0, 1, 2].map((idx) => {
            if (isOpeningDeploy) {
              return (
                <div key={`mid-${idx}`} className="text-[10px] font-bold text-indigo-300">
                  BLIND TURN 1 · LANE {idx + 1}
                </div>
              );
            }
            const myU = self.lanes[idx];
            const oppU = opponent?.lanes[idx];
            const myCard = myU ? CARD_BY_ID[myU.cardId] : null;
            const oppCard = oppU ? CARD_BY_ID[oppU.cardId] : null;
            const mult =
              myCard && oppCard ? getElementMultiplier(myCard.element, oppCard.element) : 1;
            const openHit = myU && !oppU;

            return (
              <div key={`mid-${idx}`} className="text-[10px] font-bold">
                {mult > 1 ? (
                  <span className="text-amber-300">×2 ADVANTAGE</span>
                ) : mult < 1 ? (
                  <span className="text-rose-300">×0.5 RESIST</span>
                ) : openHit ? (
                  <span className="text-emerald-300">DIRECT HIT</span>
                ) : (
                  <span className="text-slate-600">LANE {idx + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Player 3 Lanes */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {[0, 1, 2].map((idx) => {
            const unit = self.lanes[idx];
            let targetMode: 'deploy' | 'evolve' | 'trainer' | null = null;
            let canTarget = false;

            if (isMyTurn && selectedCard) {
              if (selectedCard.kind === 'Trainer') {
                targetMode = 'trainer';
                canTarget = true;
              } else if (!unit) {
                targetMode = 'deploy';
                canTarget = self.mana >= getCardPlayCost(selectedCard);
              } else if (
                selectedCard.evolvesFrom &&
                unit.cardId === selectedCard.evolvesFrom
              ) {
                targetMode = 'evolve';
                canTarget = self.mana >= Math.max(1, getCardPlayCost(selectedCard) - 1);
              }
            }

            return (
              <ArenaLaneCard
                key={`self-${idx}`}
                unit={unit}
                isLunging={lungingLane?.side === 'self' && lungingLane.idx === idx}
                isHit={hitLane?.side === 'self' && hitLane.idx === idx}
                popupText={lanePopups[`self-${idx}`] ?? null}
                targetMode={canTarget ? targetMode : null}
                onClick={canTarget ? () => handlePlayHandCardToLane(idx) : undefined}
              />
            );
          })}
        </div>
      </div>

      {/* Player Leader HP, Mana & CLASH Button */}
      <div className="rounded-2xl bg-[#141B29] border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[160px] space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white inline-flex items-center gap-1.5 min-w-0">
              {isPremium && profile?.petId && profile.petId !== 'none' ? (
                <CompanionPetArt petId={profile.petId} size="sm" className="!w-5 !h-5 shrink-0" />
              ) : isPremium ? (
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              ) : null}
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums text-amber-300 shrink-0">
                {self.mana}/{self.maxMana} Energy
              </span>
              {isPremium && (
                <span className="hidden sm:inline text-[11px] text-fuchsia-300 font-semibold truncate">
                  · {profile?.title || 'Premium'}
                </span>
              )}
            </span>
            <span className="relative font-mono tabular-nums font-bold text-emerald-300">
              {lanePopups['self-leader'] && (
                <span className="absolute -top-6 right-0 z-30 px-2 py-0.5 rounded bg-rose-600 text-white text-[11px]">
                  {lanePopups['self-leader']}
                </span>
              )}
              {self.leaderHp}/{self.maxLeaderHp} HP
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${selfHpPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!isMyTurn}
          onClick={() => {
            if (mode === 'BOT') {
              handleSoloClash();
            } else if (isOpeningDeploy) {
              soundFx.playCardTap();
              wsRef.current?.send(
                JSON.stringify({ type: 'battle:action', payload: { kind: 'LOCK_OPENING' } })
              );
              setSelectedHandIdx(null);
            } else {
              wsRef.current?.send(
                JSON.stringify({ type: 'battle:action', payload: { kind: 'CLASH' } })
              );
              setSelectedHandIdx(null);
            }
          }}
          className="min-h-[48px] px-6 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.97] transition-all inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-lg shadow-amber-500/20"
        >
          {isOpeningDeploy && isOpeningLocked ? (
            <Lock className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Swords className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {isClashing
              ? 'Clashing...'
              : isOpeningDeploy
                ? isOpeningLocked
                  ? 'Waiting for Opponent...'
                  : 'Lock In & Clash!'
                : isMyTurn
                  ? 'CLASH!'
                  : 'Enemy Turn'}
          </span>
        </button>
      </div>

      {/* Hand Cards Tray (Fixed Responsive Grid — all hand cards stay visible without scrolling) */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {self.hand.map((cardId, idx) => {
          const card = CARD_BY_ID[cardId];
          if (!card) return null;
          const lvl = self.cardLevels[cardId] ?? 1;
          const baseCost = getCardPlayCost(card);
          const hasEvoMatch =
            Boolean(card.evolvesFrom) &&
            self.lanes.some((u) => u?.cardId === card.evolvesFrom);
          const effectiveCost = hasEvoMatch ? Math.max(1, baseCost - 1) : baseCost;
          const isDisabled = Boolean(cardOverrides[cardId]?.disabled);
          const affordable = !isDisabled && isMyTurn && self.mana >= effectiveCost;
          const isSelected = selectedHandIdx === idx;
          const liveStats = getEffectiveCardStats(card, lvl, cardOverrides);
          const atk = liveStats.atk;
          const hp = liveStats.hp;

          return (
            <button
              key={`${cardId}-${idx}`}
              type="button"
              disabled={!affordable}
              onClick={() => {
                soundFx.playCardTap();
                setSelectedHandIdx(isSelected ? null : idx);
              }}
              className={`w-full min-w-0 rounded-2xl border-2 p-2 text-left transition-all flex flex-col justify-between gap-1.5 ${
                isSelected
                  ? 'bg-[#1D2B44] border-amber-400 ring-2 ring-amber-400 -translate-y-1'
                  : affordable
                    ? 'bg-[#162033] border-white/20 hover:border-amber-300 cursor-pointer'
                    : 'bg-[#111724] border-white/10 opacity-50 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono tabular-nums text-xs font-bold text-amber-300">
                  {effectiveCost}⚡
                </span>
                <span className="font-mono tabular-nums text-[10px] text-sky-300">Lv.{lvl}</span>
                <EnergyBadge type={card.element} size="xs" />
              </div>

              {card.imageUrl && (
                <div className="w-full h-12 sm:h-14 rounded-lg overflow-hidden border border-white/10">
                  <img
                    src={card.imageUrl}
                    alt={card.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="min-w-0">
                <p className="text-[11px] font-bold text-white truncate">{card.name}</p>
                <p className="text-[10px] font-mono tabular-nums text-slate-300 truncate">
                  {card.kind === 'Trainer'
                    ? 'Item Spell'
                    : hasEvoMatch
                      ? 'EVOLVE (+20)'
                      : `${atk} ATK · ${hp} HP`}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Victory / Defeat Modal */}
      {roomView.status === 'FINISHED' && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--cf-surface)] border border-amber-400/40 p-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Trophy className="w-8 h-8" aria-hidden="true" />
            </div>

            <div>
              <p className="text-xs font-semibold text-amber-300">
                {roomView.winnerId === self.playerId ? 'Victory!' : 'Defeat'}
              </p>
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-2xl font-bold text-white mt-1"
              >
                {roomView.winnerId === self.playerId ? 'You Won the Clash!' : 'Match Finished'}
              </h2>
              <p className="text-xs text-slate-300 mt-1.5">
                {mode === 'BOT' && activeWager > 0
                  ? roomView.winnerId === self.playerId
                    ? `You won the ${activeWager * 2} Coin Pot! (+${activeWager} Net Profit & +60 XP)`
                    : `Bot claimed the ${activeWager * 2} Coin Pot (-${activeWager} Coins · +25 XP).`
                  : roomView.winnerId === self.playerId
                    ? `Reward: +${mode === 'BOT' ? activeBot.rewardGold : 150} Gold & +60 XP!`
                    : `Reward: +${mode === 'BOT' && activeBot.difficulty === 'Master' ? 65 : 50} Gold & +25 XP.`}
              </p>
            </div>

            {mode === 'BOT' && (
              <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-white/10 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400">Damage</span>
                  <p className="font-mono tabular-nums font-bold text-white">
                    {matchStats.damageDealt}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400">Card KOs</span>
                  <p className="font-mono tabular-nums font-bold text-amber-300">
                    {matchStats.kos}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400">×2 Hits</span>
                  <p className="font-mono tabular-nums font-bold text-rose-300">
                    {matchStats.weaknessHits}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                disabled={mode === 'BOT' && activeWager > 0 && playerGold < activeWager}
                onClick={() => {
                  if (mode === 'BOT') {
                    if (activeWager > 0) {
                      startWagerBotMatch(activeWager);
                    } else {
                      startBotMatch(activeBot);
                    }
                  } else {
                    leaveMatch();
                  }
                }}
                className="min-h-[46px] w-full rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-sm font-bold hover:bg-[var(--cf-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {mode === 'BOT'
                  ? activeWager > 0
                    ? playerGold < activeWager
                      ? `Need ${activeWager} Coins to Rematch`
                      : `Rematch (${activeWager} Coin Stake)`
                    : activeBot.difficulty === 'Master'
                      ? 'Rematch Arena Master'
                      : 'Rematch'
                  : 'Back to Battle Lobby'}
              </button>
              {mode === 'BOT' && (
                <button
                  type="button"
                  onClick={leaveMatch}
                  className="min-h-[44px] w-full rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] text-slate-200 text-xs font-semibold hover:text-white cursor-pointer"
                >
                  Back to Battle Lobby
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  leaveMatch();
                  onGoToPacks();
                }}
                className="min-h-[44px] w-full rounded-xl bg-[var(--cf-surface-alt)] text-slate-100 text-xs font-semibold hover:bg-[var(--cf-surface-hover)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>Open Booster Packs</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
