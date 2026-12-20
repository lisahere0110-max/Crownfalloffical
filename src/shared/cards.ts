export const ALL_ELEMENTS = [
  'Fire',
  'Water',
  'Lightning',
  'Shadow',
  'Nature',
  'Ice',
  'Earth',
  'Wind',
  'Metal',
  'Light',
  'Psychic',
  'Dragon',
  'Venom',
  'Crystal',
  'Plasma',
  'Sand',
  'Sound',
  'Blood',
  'Void',
  'Cosmic',
] as const;

export type EnergyType = (typeof ALL_ELEMENTS)[number] | 'Star';
export type CombatElement = (typeof ALL_ELEMENTS)[number];

export interface ElementMeta {
  id: CombatElement;
  title: string;
  strongAgainst: [CombatElement, CombatElement];
  weakAgainst: [CombatElement, CombatElement];
  badgeBg: string;
  textColor: string;
}

// Deterministic 20x20 balanced elemental matrix:
// Each element deals x2 DMG to +1 and +3 mod 20, and takes x2 DMG from -1 and -3 mod 20.
const ELEMENT_COLOR_PALETTE: Record<
  CombatElement,
  { title: string; badgeBg: string; textColor: string }
> = {
  Fire: { title: 'Pyre', badgeBg: 'from-orange-500 to-rose-600', textColor: 'text-orange-300' },
  Water: { title: 'Tide', badgeBg: 'from-sky-400 to-blue-600', textColor: 'text-sky-300' },
  Lightning: { title: 'Volt', badgeBg: 'from-yellow-300 to-amber-500', textColor: 'text-yellow-300' },
  Shadow: { title: 'Umbra', badgeBg: 'from-violet-600 to-slate-900', textColor: 'text-violet-300' },
  Nature: { title: 'Verdant', badgeBg: 'from-emerald-400 to-green-700', textColor: 'text-emerald-300' },
  Ice: { title: 'Frost', badgeBg: 'from-cyan-300 to-sky-600', textColor: 'text-cyan-300' },
  Earth: { title: 'Terra', badgeBg: 'from-amber-600 to-stone-700', textColor: 'text-amber-300' },
  Wind: { title: 'Gale', badgeBg: 'from-teal-300 to-emerald-600', textColor: 'text-teal-300' },
  Metal: { title: 'Steel', badgeBg: 'from-slate-300 to-slate-600', textColor: 'text-slate-200' },
  Light: { title: 'Radiant', badgeBg: 'from-amber-200 to-yellow-500', textColor: 'text-amber-200' },
  Psychic: { title: 'Mind', badgeBg: 'from-fuchsia-400 to-purple-700', textColor: 'text-fuchsia-300' },
  Dragon: { title: 'Wyrm', badgeBg: 'from-indigo-500 to-rose-700', textColor: 'text-indigo-300' },
  Venom: { title: 'Toxin', badgeBg: 'from-lime-400 to-purple-800', textColor: 'text-lime-300' },
  Crystal: { title: 'Prism', badgeBg: 'from-pink-300 to-cyan-500', textColor: 'text-pink-300' },
  Plasma: { title: 'Nova', badgeBg: 'from-rose-400 to-violet-600', textColor: 'text-rose-300' },
  Sand: { title: 'Dune', badgeBg: 'from-yellow-500 to-amber-800', textColor: 'text-yellow-200' },
  Sound: { title: 'Echo', badgeBg: 'from-sky-300 to-indigo-600', textColor: 'text-sky-200' },
  Blood: { title: 'Crimson', badgeBg: 'from-red-600 to-rose-950', textColor: 'text-red-300' },
  Void: { title: 'Abyss', badgeBg: 'from-zinc-700 to-black', textColor: 'text-zinc-300' },
  Cosmic: { title: 'Astral', badgeBg: 'from-indigo-400 to-amber-400', textColor: 'text-indigo-200' },
};

// Explicit intuitive anchors + cyclic completion for a fair 20x20 matrix
export const ELEMENT_MATRIX: Record<CombatElement, ElementMeta> = Object.fromEntries(
  ALL_ELEMENTS.map((el, i) => {
    const n = ALL_ELEMENTS.length;
    const s1 = ALL_ELEMENTS[(i + 4) % n];
    const s2 = ALL_ELEMENTS[(i + 7) % n];
    const w1 = ALL_ELEMENTS[(i - 4 + n) % n];
    const w2 = ALL_ELEMENTS[(i - 7 + n) % n];
    const pal = ELEMENT_COLOR_PALETTE[el];
    return [
      el,
      {
        id: el,
        title: pal.title,
        strongAgainst: [s1, s2],
        weakAgainst: [w1, w2],
        badgeBg: pal.badgeBg,
        textColor: pal.textColor,
      },
    ];
  })
) as Record<CombatElement, ElementMeta>;

export function getElementMultiplier(attacker: EnergyType, defender: EnergyType): number {
  if (attacker === 'Star' || defender === 'Star') return 1;
  const meta = ELEMENT_MATRIX[attacker];
  if (!meta) return 1;
  if (meta.strongAgainst.includes(defender)) return 2;
  if (meta.weakAgainst.includes(defender)) return 0.5;
  return 1;
}

export type FoilRarity =
  | 'Common'
  | 'Rare'
  | 'Illustration Rare'
  | 'Galaxy Cosmos'
  | 'Obsidian EX'
  | 'Gold Hyper Rare';

export type CardKind = 'Creature' | 'Trainer';
export type CardStage = 'Basic' | 'Stage 1' | 'Stage 2' | 'Trainer';

export type AbilityEffectKey =
  | 'power_strike'
  | 'iron_shell'
  | 'vampiric_drain'
  | 'ember_burn'
  | 'thorns_reflect'
  | 'pierce_armor'
  | 'berserk_fury'
  | 'swift_regen'
  | 'shield_pulse'
  | 'mana_spark';

export interface CardAbility {
  name: string;
  unlockLevel: number;
  effect: AbilityEffectKey;
  value: number;
  description: string;
}

export interface CardMove {
  name: string;
  energyCost: EnergyType[];
  damage: number;
  damageSuffix?: string;
  description?: string;
}

export interface CardRelationship {
  partnerId: string;
  partnerName: string;
  label: string;
  bondBonus: string;
}

export interface GameCard {
  id: string;
  kind: CardKind;
  name: string;
  stage: CardStage;
  evolvesFrom?: string;
  isEX?: boolean;
  hp: number;
  element: EnergyType;
  rarity: FoilRarity;
  abilities: [CardAbility, CardAbility, CardAbility, CardAbility, CardAbility];
  moves: CardMove[];
  trainerEffect?:
    | 'heal_60'
    | 'energy_surge'
    | 'shield_40'
    | 'draw_2'
    | 'revive_basic'
    | 'burn_30';
  trainerText?: string;
  weakness: CombatElement;
  resistance: CombatElement;
  retreatCost: number;
  collectorNumber: string;
  setName: string;
  imageUrl?: string;
  svgTheme?: string;
  relationship?: CardRelationship;
  shortDescription?: string;
}

const ABILITY_TEMPLATES: {
  namePrefix: string;
  effect: AbilityEffectKey;
  baseVal: number;
  desc: (v: number) => string;
}[] = [
  {
    namePrefix: 'Apex Strike',
    effect: 'power_strike',
    baseVal: 15,
    desc: (v) => `Deals +${v} bonus clash damage.`,
  },
  {
    namePrefix: 'Aegis Shell',
    effect: 'iron_shell',
    baseVal: 20,
    desc: (v) => `Starts with +${v} Shield armor.`,
  },
  {
    namePrefix: 'Siphon Pulse',
    effect: 'vampiric_drain',
    baseVal: 20,
    desc: (v) => `Heals ${v} HP on every attack.`,
  },
  {
    namePrefix: 'Scorch Mark',
    effect: 'ember_burn',
    baseVal: 20,
    desc: (v) => `Applies Burn (-${v} HP/turn) on hit.`,
  },
  {
    namePrefix: 'Mirror Thorns',
    effect: 'thorns_reflect',
    baseVal: 15,
    desc: (v) => `Reflects ${v} damage back to attackers.`,
  },
  {
    namePrefix: 'Armor Breaker',
    effect: 'pierce_armor',
    baseVal: 100,
    desc: () => `Ignores enemy Shields during Clash.`,
  },
  {
    namePrefix: 'Last Stand',
    effect: 'berserk_fury',
    baseVal: 30,
    desc: (v) => `Gains +${v} ATK when below 50% HP.`,
  },
  {
    namePrefix: 'Vital Bloom',
    effect: 'swift_regen',
    baseVal: 15,
    desc: (v) => `Regenerates +${v} HP each turn.`,
  },
  {
    namePrefix: 'Bastion Aura',
    effect: 'shield_pulse',
    baseVal: 15,
    desc: (v) => `Gains +${v} Shield after attacking.`,
  },
  {
    namePrefix: 'Energy Echo',
    effect: 'mana_spark',
    baseVal: 1,
    desc: () => `Reduces deployment cost by 1 when evolved.`,
  },
];

function buildFiveAbilities(seed: number, element: EnergyType, scale = 1): [
  CardAbility,
  CardAbility,
  CardAbility,
  CardAbility,
  CardAbility,
] {
  const picks: CardAbility[] = [];
  for (let slot = 0; slot < 5; slot += 1) {
    const tpl = ABILITY_TEMPLATES[(seed + slot * 3) % ABILITY_TEMPLATES.length];
    const val =
      tpl.effect === 'pierce_armor' || tpl.effect === 'mana_spark'
        ? tpl.baseVal
        : Math.round(tpl.baseVal * scale + slot * 5);
    picks.push({
      name: `${element} ${tpl.namePrefix}`,
      unlockLevel: slot + 1,
      effect: tpl.effect,
      value: val,
      description: tpl.desc(val),
    });
  }
  return picks as [CardAbility, CardAbility, CardAbility, CardAbility, CardAbility];
}

// 17 Flagship Handcrafted Cards (keeping original IDs & painted art!)
const CORE_17_CARDS: GameCard[] = [
  {
    id: 'cinderlynx',
    kind: 'Creature',
    name: 'Cinderlynx',
    stage: 'Basic',
    hp: 90,
    element: 'Fire',
    rarity: 'Common',
    abilities: buildFiveAbilities(1, 'Fire', 1),
    moves: [
      { name: 'Ember Pounce', energyCost: ['Fire'], damage: 30 },
      { name: 'Searing Claw', energyCost: ['Fire', 'Star'], damage: 50 },
    ],
    weakness: ELEMENT_MATRIX.Fire.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Fire.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '001/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_cinder_cub_1797587221751.jpg',
  },
  {
    id: 'ignis-drake',
    kind: 'Creature',
    name: 'Ignis Drake',
    stage: 'Stage 1',
    evolvesFrom: 'cinderlynx',
    hp: 165,
    element: 'Fire',
    rarity: 'Rare',
    abilities: buildFiveAbilities(2, 'Fire', 1.25),
    moves: [
      { name: 'Flame Fang', energyCost: ['Fire', 'Star'], damage: 75 },
      { name: 'Volcanic Dive', energyCost: ['Fire', 'Fire', 'Star'], damage: 115 },
    ],
    weakness: ELEMENT_MATRIX.Fire.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Fire.strongAgainst[0],
    retreatCost: 2,
    collectorNumber: '002/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_ignis_drake_1797586620783.jpg',
  },
  {
    id: 'astral-solarius-ex',
    kind: 'Creature',
    name: 'Astral Solarius EX',
    stage: 'Stage 2',
    evolvesFrom: 'ignis-drake',
    isEX: true,
    hp: 300,
    element: 'Fire',
    rarity: 'Gold Hyper Rare',
    abilities: buildFiveAbilities(3, 'Fire', 1.5),
    moves: [
      { name: 'Blazing Dive', energyCost: ['Fire', 'Star'], damage: 115 },
      { name: 'Cataclysmic Nova', energyCost: ['Fire', 'Fire', 'Star'], damage: 205, damageSuffix: '+' },
    ],
    weakness: ELEMENT_MATRIX.Fire.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Fire.strongAgainst[0],
    retreatCost: 2,
    collectorNumber: '003/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_fullart_pyroclasm_wyvern_1797586994087.jpg',
  },
  {
    id: 'tidefin',
    kind: 'Creature',
    name: 'Tidefin',
    stage: 'Basic',
    hp: 95,
    element: 'Water',
    rarity: 'Common',
    abilities: buildFiveAbilities(4, 'Water', 1),
    moves: [
      { name: 'Pearl Splash', energyCost: ['Water'], damage: 30 },
      { name: 'Coral Rush', energyCost: ['Water', 'Star'], damage: 50 },
    ],
    weakness: ELEMENT_MATRIX.Water.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Water.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '004/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_aqua_sprite_1797587225211.jpg',
  },
  {
    id: 'abyssal-leviathan-ex',
    kind: 'Creature',
    name: 'Abyssal Leviathan EX',
    stage: 'Stage 1',
    evolvesFrom: 'tidefin',
    isEX: true,
    hp: 255,
    element: 'Water',
    rarity: 'Galaxy Cosmos',
    abilities: buildFiveAbilities(5, 'Water', 1.4),
    moves: [
      { name: 'Riptide Surge', energyCost: ['Water', 'Star'], damage: 95 },
      { name: 'Maelstrom Abyss', energyCost: ['Water', 'Water', 'Star'], damage: 175 },
    ],
    weakness: ELEMENT_MATRIX.Water.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Water.strongAgainst[0],
    retreatCost: 2,
    collectorNumber: '005/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_tidal_leviathan_1797587222129.jpg',
  },
  {
    id: 'sparkkit',
    kind: 'Creature',
    name: 'Sparkkit',
    stage: 'Basic',
    hp: 85,
    element: 'Lightning',
    rarity: 'Common',
    abilities: buildFiveAbilities(6, 'Lightning', 1),
    moves: [
      { name: 'Static Snap', energyCost: ['Lightning'], damage: 35 },
      { name: 'Arc Dash', energyCost: ['Lightning', 'Star'], damage: 55 },
    ],
    weakness: ELEMENT_MATRIX.Lightning.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Lightning.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '006/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_storm_valkyrie_1797587222616.jpg',
    svgTheme: 'sparkkit',
  },
  {
    id: 'voltgeist-raijin-ex',
    kind: 'Creature',
    name: 'Voltgeist Raijin EX',
    stage: 'Stage 1',
    evolvesFrom: 'sparkkit',
    isEX: true,
    hp: 245,
    element: 'Lightning',
    rarity: 'Illustration Rare',
    abilities: buildFiveAbilities(7, 'Lightning', 1.4),
    moves: [
      { name: 'Thunder Fang', energyCost: ['Lightning', 'Star'], damage: 95 },
      { name: 'Tempest Judgment', energyCost: ['Lightning', 'Lightning', 'Star'], damage: 180 },
    ],
    weakness: ELEMENT_MATRIX.Lightning.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Lightning.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '007/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_storm_valkyrie_1797587222616.jpg',
  },
  {
    id: 'duskling',
    kind: 'Creature',
    name: 'Duskling',
    stage: 'Basic',
    hp: 90,
    element: 'Shadow',
    rarity: 'Common',
    abilities: buildFiveAbilities(8, 'Shadow', 1),
    moves: [
      { name: 'Night Peck', energyCost: ['Shadow'], damage: 35 },
      { name: 'Eclipse Wing', energyCost: ['Shadow', 'Star'], damage: 55 },
    ],
    weakness: ELEMENT_MATRIX.Shadow.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Shadow.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '008/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_umbra_reaper_1797587224306.jpg',
    svgTheme: 'duskling',
  },
  {
    id: 'noctis-umbra-ex',
    kind: 'Creature',
    name: 'Noctis Umbra EX',
    stage: 'Stage 1',
    evolvesFrom: 'duskling',
    isEX: true,
    hp: 250,
    element: 'Shadow',
    rarity: 'Obsidian EX',
    abilities: buildFiveAbilities(9, 'Shadow', 1.45),
    moves: [
      { name: 'Lunar Talon', energyCost: ['Shadow', 'Star'], damage: 95 },
      { name: 'Shattered Eclipse', energyCost: ['Shadow', 'Shadow', 'Star'], damage: 185 },
    ],
    weakness: ELEMENT_MATRIX.Shadow.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Shadow.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '009/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_umbra_reaper_1797587224306.jpg',
  },
  {
    id: 'sprouthorn',
    kind: 'Creature',
    name: 'Sprouthorn',
    stage: 'Basic',
    hp: 100,
    element: 'Nature',
    rarity: 'Common',
    abilities: buildFiveAbilities(10, 'Nature', 1),
    moves: [
      { name: 'Vine Lash', energyCost: ['Nature'], damage: 30 },
      { name: 'Amber Horn', energyCost: ['Nature', 'Star'], damage: 50 },
    ],
    weakness: ELEMENT_MATRIX.Nature.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Nature.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '010/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_sylvan_titan_1797587224145.jpg',
    svgTheme: 'sprouthorn',
  },
  {
    id: 'verdant-elderwood-ex',
    kind: 'Creature',
    name: 'Verdant Elderwood EX',
    stage: 'Stage 1',
    evolvesFrom: 'sprouthorn',
    isEX: true,
    hp: 270,
    element: 'Nature',
    rarity: 'Gold Hyper Rare',
    abilities: buildFiveAbilities(11, 'Nature', 1.45),
    moves: [
      { name: 'Emerald Antler', energyCost: ['Nature', 'Star'], damage: 90 },
      { name: 'Celestial Canopy', energyCost: ['Nature', 'Nature', 'Star'], damage: 170 },
    ],
    weakness: ELEMENT_MATRIX.Nature.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Nature.strongAgainst[0],
    retreatCost: 2,
    collectorNumber: '011/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_sylvan_titan_1797587224145.jpg',
  },
  {
    id: 'starlight-potion',
    kind: 'Trainer',
    name: 'Starlight Potion',
    stage: 'Trainer',
    hp: 0,
    element: 'Star',
    rarity: 'Rare',
    abilities: buildFiveAbilities(12, 'Light', 1),
    moves: [],
    trainerEffect: 'heal_60',
    trainerText: 'Restore 60 HP to a friendly creature in any lane.',
    weakness: 'Shadow',
    resistance: 'Light',
    retreatCost: 0,
    collectorNumber: '012/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_arcane_relic_artifact_1797589952625.jpg',
    svgTheme: 'potion',
  },
  {
    id: 'energy-surge',
    kind: 'Trainer',
    name: 'Energy Surge',
    stage: 'Trainer',
    hp: 0,
    element: 'Lightning',
    rarity: 'Rare',
    abilities: buildFiveAbilities(13, 'Lightning', 1),
    moves: [],
    trainerEffect: 'energy_surge',
    trainerText: 'Gain +2⚡ Energy immediately this turn.',
    weakness: ELEMENT_MATRIX.Lightning.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Lightning.strongAgainst[0],
    retreatCost: 0,
    collectorNumber: '013/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_storm_valkyrie_1797587222616.jpg',
    svgTheme: 'surge',
  },
  {
    id: 'aegis-barrier',
    kind: 'Trainer',
    name: 'Aegis Barrier',
    stage: 'Trainer',
    hp: 0,
    element: 'Water',
    rarity: 'Rare',
    abilities: buildFiveAbilities(14, 'Water', 1),
    moves: [],
    trainerEffect: 'shield_40',
    trainerText: 'Grant +40 Shield to a creature in any lane.',
    weakness: ELEMENT_MATRIX.Water.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Water.strongAgainst[0],
    retreatCost: 0,
    collectorNumber: '014/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_titan_earth_steel_1797589950985.jpg',
    svgTheme: 'aegis',
  },
  {
    id: 'crownfall-elixir',
    kind: 'Trainer',
    name: 'Crownfall Elixir',
    stage: 'Trainer',
    hp: 0,
    element: 'Star',
    rarity: 'Rare',
    abilities: buildFiveAbilities(15, 'Cosmic', 1),
    moves: [],
    trainerEffect: 'draw_2',
    trainerText: 'Draw 2 cards immediately from your deck.',
    weakness: 'Void',
    resistance: 'Cosmic',
    retreatCost: 0,
    collectorNumber: '015/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_arcane_relic_artifact_1797589952625.jpg',
    svgTheme: 'elixir',
  },
  {
    id: 'phoenix-feather',
    kind: 'Trainer',
    name: 'Phoenix Feather',
    stage: 'Trainer',
    hp: 0,
    element: 'Fire',
    rarity: 'Illustration Rare',
    abilities: buildFiveAbilities(16, 'Fire', 1.2),
    moves: [],
    trainerEffect: 'revive_basic',
    trainerText: 'Summon a Basic Ember or Tide creature into an open lane.',
    weakness: ELEMENT_MATRIX.Fire.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Fire.strongAgainst[0],
    retreatCost: 0,
    collectorNumber: '016/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_fullart_pyroclasm_wyvern_1797586994087.jpg',
    svgTheme: 'feather',
  },
  {
    id: 'ember-totem',
    kind: 'Trainer',
    name: 'Ember Totem',
    stage: 'Trainer',
    hp: 0,
    element: 'Fire',
    rarity: 'Rare',
    abilities: buildFiveAbilities(17, 'Fire', 1.1),
    moves: [],
    trainerEffect: 'burn_30',
    trainerText: 'Blast an enemy lane for 30 DMG and inflict Burn.',
    weakness: ELEMENT_MATRIX.Fire.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Fire.strongAgainst[0],
    retreatCost: 0,
    collectorNumber: '017/217',
    setName: 'Crownfall Genesis',
    imageUrl: '/src/assets/images/card_ignis_drake_1797586620783.jpg',
    svgTheme: 'totem',
  },
];

// === GENERATE 200 MORE UNIQUE CARDS (10 PER ELEMENT ACROSS ALL 20 ELEMENTS = 200 CARDS!) ===
const ELEMENT_PREFIXES: Record<CombatElement, [string, string]> = {
  Fire: ['Pyro', 'Magma'],
  Water: ['Brine', 'Nautilus'],
  Lightning: ['Arc', 'Tempest'],
  Shadow: ['Grim', 'Dread'],
  Nature: ['Briar', 'Canopy'],
  Ice: ['Glacier', 'Rime'],
  Earth: ['Granite', 'Quake'],
  Wind: ['Zephyr', 'Cyclone'],
  Metal: ['Cobalt', 'Aegis'],
  Light: ['Solaris', 'Halo'],
  Psychic: ['Astris', 'Oracle'],
  Dragon: ['Wyrm', 'Scale'],
  Venom: ['Blight', 'Viper'],
  Crystal: ['Quartz', 'Prism'],
  Plasma: ['Ion', 'Reactor'],
  Sand: ['Sirocco', 'Mirage'],
  Sound: ['Resonant', 'Chime'],
  Blood: ['Crimson', 'Sanguine'],
  Void: ['Null', 'Rift'],
  Cosmic: ['Nebula', 'Zenith'],
};

const ARCHETYPES: {
  suffix: string;
  stage: CardStage;
  rarity: FoilRarity;
  hp: number;
  dmg: number;
  isEX?: boolean;
  trainerEffect?: GameCard['trainerEffect'];
}[] = [
  { suffix: 'Cub', stage: 'Basic', rarity: 'Common', hp: 85, dmg: 45 },
  { suffix: 'Scout', stage: 'Basic', rarity: 'Common', hp: 90, dmg: 50 },
  { suffix: 'Sprite', stage: 'Basic', rarity: 'Common', hp: 95, dmg: 55 },
  { suffix: 'Hound', stage: 'Basic', rarity: 'Rare', hp: 110, dmg: 65 },
  { suffix: 'Guardian', stage: 'Stage 1', rarity: 'Rare', hp: 165, dmg: 105 },
  { suffix: 'Valkyrie', stage: 'Stage 1', rarity: 'Illustration Rare', hp: 195, dmg: 130 },
  { suffix: 'Colossus', stage: 'Stage 1', rarity: 'Galaxy Cosmos', hp: 225, dmg: 155, isEX: true },
  { suffix: 'Sovereign EX', stage: 'Stage 2', rarity: 'Obsidian EX', hp: 270, dmg: 185, isEX: true },
  { suffix: 'Apex EX', stage: 'Stage 2', rarity: 'Gold Hyper Rare', hp: 310, dmg: 215, isEX: true },
  { suffix: 'Relic', stage: 'Trainer', rarity: 'Rare', hp: 0, dmg: 0, trainerEffect: 'shield_40' },
];

const TRAINER_CYCLE: {
  effect: NonNullable<GameCard['trainerEffect']>;
  text: string;
}[] = [
  { effect: 'heal_60', text: 'Restore 60 HP to a friendly lane creature.' },
  { effect: 'shield_40', text: 'Grant +40 Shield to a friendly lane creature.' },
  { effect: 'energy_surge', text: 'Gain +2⚡ Energy immediately this turn.' },
  { effect: 'draw_2', text: 'Draw 2 cards immediately from your deck.' },
  { effect: 'burn_30', text: 'Deal 30 DMG and apply Burn to an enemy lane.' },
];

const ART_FILES = {
  cinderCub: '/src/assets/images/card_cinder_cub_1797587221751.jpg',
  ignisDrake: '/src/assets/images/card_ignis_drake_1797586620783.jpg',
  pyroWyvern: '/src/assets/images/card_fullart_pyroclasm_wyvern_1797586994087.jpg',
  aquaSprite: '/src/assets/images/card_aqua_sprite_1797587225211.jpg',
  tidalLeviathan: '/src/assets/images/card_tidal_leviathan_1797587222129.jpg',
  stormValkyrie: '/src/assets/images/card_storm_valkyrie_1797587222616.jpg',
  umbraReaper: '/src/assets/images/card_umbra_reaper_1797587224306.jpg',
  sylvanTitan: '/src/assets/images/card_sylvan_titan_1797587224145.jpg',
  frostDragon: '/src/assets/images/card_frost_crystal_dragon_1797589952831.jpg',
  titanSteel: '/src/assets/images/card_titan_earth_steel_1797589950985.jpg',
  cosmicWyrm: '/src/assets/images/card_cosmic_astral_wyrm_1797589953648.jpg',
  radiantOracle: '/src/assets/images/card_radiant_oracle_angel_1797589949817.jpg',
  venomHydra: '/src/assets/images/card_venom_crimson_hydra_1797589953044.jpg',
  arcaneRelic: '/src/assets/images/card_arcane_relic_artifact_1797589952625.jpg',
} as const;

const ELEMENT_ART_POOLS: Record<CombatElement, [string, string, string]> = {
  Fire: [ART_FILES.cinderCub, ART_FILES.ignisDrake, ART_FILES.pyroWyvern],
  Water: [ART_FILES.aquaSprite, ART_FILES.tidalLeviathan, ART_FILES.frostDragon],
  Lightning: [ART_FILES.stormValkyrie, ART_FILES.cosmicWyrm, ART_FILES.radiantOracle],
  Shadow: [ART_FILES.umbraReaper, ART_FILES.venomHydra, ART_FILES.cosmicWyrm],
  Nature: [ART_FILES.sylvanTitan, ART_FILES.aquaSprite, ART_FILES.venomHydra],
  Ice: [ART_FILES.frostDragon, ART_FILES.aquaSprite, ART_FILES.tidalLeviathan],
  Earth: [ART_FILES.titanSteel, ART_FILES.sylvanTitan, ART_FILES.ignisDrake],
  Wind: [ART_FILES.stormValkyrie, ART_FILES.frostDragon, ART_FILES.radiantOracle],
  Metal: [ART_FILES.titanSteel, ART_FILES.stormValkyrie, ART_FILES.pyroWyvern],
  Light: [ART_FILES.radiantOracle, ART_FILES.cosmicWyrm, ART_FILES.stormValkyrie],
  Psychic: [ART_FILES.radiantOracle, ART_FILES.cosmicWyrm, ART_FILES.umbraReaper],
  Dragon: [ART_FILES.pyroWyvern, ART_FILES.ignisDrake, ART_FILES.frostDragon],
  Venom: [ART_FILES.venomHydra, ART_FILES.umbraReaper, ART_FILES.sylvanTitan],
  Crystal: [ART_FILES.frostDragon, ART_FILES.radiantOracle, ART_FILES.arcaneRelic],
  Plasma: [ART_FILES.cosmicWyrm, ART_FILES.pyroWyvern, ART_FILES.stormValkyrie],
  Sand: [ART_FILES.titanSteel, ART_FILES.cinderCub, ART_FILES.ignisDrake],
  Sound: [ART_FILES.stormValkyrie, ART_FILES.radiantOracle, ART_FILES.cosmicWyrm],
  Blood: [ART_FILES.venomHydra, ART_FILES.umbraReaper, ART_FILES.pyroWyvern],
  Void: [ART_FILES.umbraReaper, ART_FILES.cosmicWyrm, ART_FILES.venomHydra],
  Cosmic: [ART_FILES.cosmicWyrm, ART_FILES.radiantOracle, ART_FILES.frostDragon],
};

function build200ExpansionCards(): GameCard[] {
  const out: GameCard[] = [];
  let num = 18;

  for (let eIdx = 0; eIdx < ALL_ELEMENTS.length; eIdx += 1) {
    const el = ALL_ELEMENTS[eIdx];
    const [p1, p2] = ELEMENT_PREFIXES[el];
    const meta = ELEMENT_MATRIX[el];
    const artPool = ELEMENT_ART_POOLS[el];
    let basicIds: string[] = [];
    let stage1Id = '';

    for (let slot = 0; slot < 10; slot += 1) {
      const arch = ARCHETYPES[slot];
      const prefix = slot % 2 === 0 ? p1 : p2;
      const name = `${prefix} ${arch.suffix}`;
      const id = `${el.toLowerCase()}-${arch.suffix.toLowerCase().replace(/\s+/g, '-')}-${slot}`;
      const collectorNumber = `${String(num).padStart(3, '0')}/217`;
      num += 1;

      if (arch.stage === 'Basic') {
        basicIds.push(id);
      } else if (arch.stage === 'Stage 1' && !stage1Id) {
        stage1Id = id;
      }

      const evolvesFrom =
        arch.stage === 'Stage 1'
          ? basicIds[slot % basicIds.length]
          : arch.stage === 'Stage 2'
            ? stage1Id
            : undefined;

      const trainerSpec =
        arch.stage === 'Trainer'
          ? TRAINER_CYCLE[eIdx % TRAINER_CYCLE.length]
          : undefined;

      const cardImageUrl =
        arch.stage === 'Trainer'
          ? ART_FILES.arcaneRelic
          : arch.stage === 'Basic'
            ? artPool[slot % 2]
            : arch.stage === 'Stage 1'
              ? artPool[(slot + 1) % 3]
              : artPool[2];

      out.push({
        id,
        kind: arch.stage === 'Trainer' ? 'Trainer' : 'Creature',
        name,
        stage: arch.stage,
        evolvesFrom,
        isEX: arch.isEX,
        hp: arch.hp,
        element: el,
        rarity: arch.rarity,
        abilities: buildFiveAbilities(
          eIdx * 10 + slot,
          el,
          arch.isEX ? 1.4 : arch.stage === 'Stage 1' ? 1.2 : 1
        ),
        moves:
          arch.stage === 'Trainer'
            ? []
            : [
                {
                  name: `${meta.title} Pulse`,
                  energyCost: [el],
                  damage: Math.round(arch.dmg * 0.65),
                },
                {
                  name: `${prefix} Impact`,
                  energyCost: [el, 'Star'],
                  damage: arch.dmg,
                },
              ],
        trainerEffect: trainerSpec?.effect,
        trainerText: trainerSpec?.text,
        weakness: meta.weakAgainst[0],
        resistance: meta.strongAgainst[0],
        retreatCost: arch.isEX ? 2 : 1,
        collectorNumber,
        setName: 'Crownfall Expansion',
        imageUrl: cardImageUrl,
        svgTheme: el.toLowerCase(),
      });
    }
  }
  return out;
}

export const EXPANSION_200_CARDS: GameCard[] = build200ExpansionCards();

export const LEGENDARY_COUPLE_CARDS: GameCard[] = [
  {
    id: 'quincy-sovereign',
    kind: 'Creature',
    name: 'Quincy',
    stage: 'Basic',
    isEX: true,
    hp: 380,
    element: 'Cosmic',
    rarity: 'Gold Hyper Rare',
    abilities: buildFiveAbilities(218, 'Cosmic', 2.0),
    moves: [
      {
        name: 'Starlight Vow',
        energyCost: ['Cosmic', 'Star'],
        damage: 145,
        description: 'Shields Sara and strikes with radiant golden light.',
      },
      {
        name: 'Eternal Crown',
        energyCost: ['Cosmic', 'Light', 'Star'],
        damage: 260,
        damageSuffix: '+',
        description: 'Most powerful attack in Crownfall. Bonded to Sara.',
      },
    ],
    weakness: ELEMENT_MATRIX.Cosmic.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Cosmic.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '218/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/quincy_anime_boy_1797643751475.jpg',
    relationship: {
      partnerId: 'sara-lumina',
      partnerName: 'Sara',
      label: 'Boyfriend of Sara',
      bondBonus: 'Twin Heart Bond · Always fights beside Sara',
    },
  },
  {
    id: 'sara-lumina',
    kind: 'Creature',
    name: 'Sara',
    stage: 'Basic',
    isEX: true,
    hp: 355,
    element: 'Crystal',
    rarity: 'Gold Hyper Rare',
    abilities: buildFiveAbilities(219, 'Crystal', 1.85),
    moves: [
      {
        name: 'Crystal Bloom',
        energyCost: ['Crystal', 'Star'],
        damage: 130,
        description: 'Wraps Quincy and allies in shimmering star petals.',
      },
      {
        name: 'Astral Serenade',
        energyCost: ['Crystal', 'Light', 'Star'],
        damage: 235,
        damageSuffix: '+',
        description: 'Second strongest attack in Crownfall. Bonded to Quincy.',
      },
    ],
    weakness: ELEMENT_MATRIX.Crystal.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Crystal.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '219/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/sara_anime_girl_1797643750979.jpg',
    relationship: {
      partnerId: 'quincy-sovereign',
      partnerName: 'Quincy',
      label: 'Girlfriend of Quincy',
      bondBonus: 'Twin Heart Bond · Always shines beside Quincy',
    },
  },
];

export const LEGENDARY_DARK_CARDS: GameCard[] = [
  {
    id: 'alpha-eclipse',
    kind: 'Creature',
    name: 'Alpha',
    stage: 'Basic',
    isEX: true,
    hp: 320,
    element: 'Blood',
    rarity: 'Obsidian EX',
    abilities: buildFiveAbilities(220, 'Blood', 1.78),
    moves: [
      {
        name: 'Crimson Howl',
        energyCost: ['Blood', 'Star'],
        damage: 135,
        description: 'Calls the eclipse slash and shreds enemy defenses.',
      },
      {
        name: 'Eclipse Dominion',
        energyCost: ['Blood', 'Shadow', 'Star'],
        damage: 245,
        damageSuffix: '+',
        description: 'Top Burst Striker — highest finisher strike among the legends.',
      },
    ],
    weakness: ELEMENT_MATRIX.Blood.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Blood.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '220/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/alpha_sleek_crimson_1797672611550.jpg',
    shortDescription: 'Top Burst Striker · Silver-haired crimson blade sovereign.',
  },
  {
    id: 'rambo-obsidian',
    kind: 'Creature',
    name: 'Rambo',
    stage: 'Basic',
    isEX: true,
    hp: 365,
    element: 'Fire',
    rarity: 'Obsidian EX',
    abilities: buildFiveAbilities(221, 'Fire', 1.78),
    moves: [
      {
        name: 'Ashen Breaker',
        energyCost: ['Fire', 'Star'],
        damage: 120,
        description: 'Heavy volcanic strike that cracks fortified armor.',
      },
      {
        name: 'Obsidian Cataclysm',
        energyCost: ['Fire', 'Metal', 'Star'],
        damage: 205,
        damageSuffix: '+',
        description: 'Top Iron Tank — highest HP wall among the legends.',
      },
    ],
    weakness: ELEMENT_MATRIX.Fire.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Fire.strongAgainst[0],
    retreatCost: 2,
    collectorNumber: '221/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/rambo_sleek_amber_1797672611982.jpg',
    shortDescription: 'Top Iron Tank · Unbreakable storm brawler with blazing amber aura.',
  },
  {
    id: 'zyon-stormblade',
    kind: 'Creature',
    name: 'Zyon',
    stage: 'Basic',
    isEX: true,
    hp: 325,
    element: 'Void',
    rarity: 'Obsidian EX',
    abilities: buildFiveAbilities(222, 'Void', 1.78),
    moves: [
      {
        name: 'Volt Blink',
        energyCost: ['Void', 'Star'],
        damage: 145,
        description: 'Top Opening Strike — fastest combo slash among the legends.',
      },
      {
        name: 'Void Arc Requiem',
        energyCost: ['Void', 'Lightning', 'Star'],
        damage: 225,
        damageSuffix: '+',
        description: 'Twin cyber-lightning blades tear straight through reality.',
      },
    ],
    weakness: ELEMENT_MATRIX.Void.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Void.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '222/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/zyon_dark_anime_1797672285690.jpg',
    shortDescription: 'Top Swift Striker · Silent assassin with twin purple void blades.',
  },
  {
    id: 'abii-phantom',
    kind: 'Creature',
    name: 'Abiiyee',
    stage: 'Basic',
    isEX: true,
    hp: 340,
    element: 'Shadow',
    rarity: 'Obsidian EX',
    abilities: buildFiveAbilities(223, 'Shadow', 1.78),
    moves: [
      {
        name: 'Phantom Shard',
        energyCost: ['Shadow', 'Star'],
        damage: 125,
        description: 'Fires floating obsidian shards from deep forest mist.',
      },
      {
        name: 'Emerald Eclipse',
        energyCost: ['Shadow', 'Venom', 'Star'],
        damage: 215,
        damageSuffix: '+',
        description: 'Top Sustain & Drain — emerald wisps siphon and silence foes.',
      },
    ],
    weakness: ELEMENT_MATRIX.Shadow.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Shadow.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '223/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/abii_dark_anime_1797672286509.jpg',
    shortDescription: 'Top Drain & Sustain Mystic · Guarded by emerald phantom wisps.',
  },
];

export const LEGENDARY_CUTE_CARDS: GameCard[] = [
  {
    id: 'mac-celestia',
    kind: 'Creature',
    name: 'Mac',
    stage: 'Basic',
    isEX: true,
    hp: 350,
    element: 'Light',
    rarity: 'Galaxy Cosmos',
    abilities: buildFiveAbilities(224, 'Light', 1.78),
    moves: [
      {
        name: 'Starlight Scarf',
        energyCost: ['Light', 'Star'],
        damage: 125,
        description: 'Wraps allies in cozy golden starlight shields.',
      },
      {
        name: 'Golden Wishburst',
        energyCost: ['Light', 'Cosmic', 'Star'],
        damage: 215,
        damageSuffix: '+',
        description: 'Top Shield & Guard — unmatched team defense among the legends.',
      },
    ],
    weakness: ELEMENT_MATRIX.Light.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Light.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '224/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/mac_cool_boy_1797678613383.jpg',
    shortDescription: 'Top Shield & Guard · Cool twilight defender with golden starlight.',
  },
  {
    id: 'ken-cloudpuff',
    kind: 'Creature',
    name: 'Ken',
    stage: 'Basic',
    isEX: true,
    hp: 335,
    element: 'Wind',
    rarity: 'Galaxy Cosmos',
    abilities: buildFiveAbilities(225, 'Wind', 1.78),
    moves: [
      {
        name: 'Petal Breeze',
        energyCost: ['Wind', 'Star'],
        damage: 125,
        description: 'Sends floating blossom petals spinning across enemy lanes.',
      },
      {
        name: 'Skyward Whisper',
        energyCost: ['Wind', 'Light', 'Star'],
        damage: 215,
        damageSuffix: '+',
        description: 'Top Mobility — only Special Legend with 0 Retreat Cost.',
      },
    ],
    weakness: ELEMENT_MATRIX.Wind.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Wind.strongAgainst[0],
    retreatCost: 0,
    collectorNumber: '225/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/ken_cute_anime_1797677424497.jpg',
    shortDescription: 'Top Speed & Mobility · Retreats for 0 Energy on drifting wind.',
  },
  {
    id: 'pavanai-tempest',
    kind: 'Creature',
    name: 'Pavanai',
    stage: 'Basic',
    isEX: true,
    hp: 330,
    element: 'Lightning',
    rarity: 'Obsidian EX',
    abilities: buildFiveAbilities(226, 'Lightning', 1.78),
    moves: [
      {
        name: 'Storm Snap',
        energyCost: ['Lightning', 'Star'],
        damage: 130,
        description: 'Sharp rooftop spark strike tuned for pinpoint precision.',
      },
      {
        name: 'Tempest Precision',
        energyCost: ['Lightning', 'Wind', 'Star'],
        damage: 230,
        damageSuffix: '+',
        description: 'Top Crit & Precision — locks onto weak spots under golden stormlight.',
      },
    ],
    weakness: ELEMENT_MATRIX.Lightning.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Lightning.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '226/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/pavanai_cool_man_1797684366865.jpg',
    shortDescription: 'Top Crit & Precision · Cool twilight duelist wielding golden storm sparks.',
  },
  {
    id: 'ira-blossom',
    kind: 'Creature',
    name: 'Ira',
    stage: 'Basic',
    isEX: true,
    hp: 345,
    element: 'Nature',
    rarity: 'Galaxy Cosmos',
    abilities: buildFiveAbilities(227, 'Nature', 1.78),
    moves: [
      {
        name: 'Petal Mend',
        energyCost: ['Nature', 'Star'],
        damage: 115,
        description: 'Sends gentle cherry blossoms swirling to restore team vitality.',
      },
      {
        name: 'Blossom Radiance',
        energyCost: ['Nature', 'Light', 'Star'],
        damage: 210,
        damageSuffix: '+',
        description: 'Top Heal & Support — keeps allies glowing strong through long clashes.',
      },
    ],
    weakness: ELEMENT_MATRIX.Nature.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Nature.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '227/228',
    setName: 'Crownfall Legends',
    imageUrl: '/src/assets/images/ira_cute_girl_1797684368968.jpg',
    shortDescription: 'Top Heal & Support · Cheerful blossom mage radiating warm fairy light.',
  },
];

export const EVENT_EXCLUSIVE_CARDS: GameCard[] = [
  {
    id: 'santa-claus-2026',
    kind: 'Creature',
    name: 'Santa Claus',
    stage: 'Basic',
    isEX: true,
    hp: 340,
    element: 'Ice',
    rarity: 'Gold Hyper Rare',
    abilities: buildFiveAbilities(228, 'Ice', 1.72),
    moves: [
      {
        name: 'Jingle Lantern',
        energyCost: ['Ice', 'Star'],
        damage: 115,
        description: 'Warm golden lantern light chills foes and shields allies.',
      },
      {
        name: 'Starlight Sleigh',
        energyCost: ['Ice', 'Light', 'Star'],
        damage: 205,
        damageSuffix: '+',
        description: 'Christmas Event 2026 Exclusive — delivers a joyful blizzard finisher.',
      },
    ],
    weakness: ELEMENT_MATRIX.Ice.weakAgainst[0],
    resistance: ELEMENT_MATRIX.Ice.strongAgainst[0],
    retreatCost: 1,
    collectorNumber: '228/228',
    setName: 'Christmas Event 2026',
    imageUrl: '/src/assets/images/santa_claus_holiday_1797685064288.jpg',
    shortDescription: 'Christmas Event 2026 Exclusive · Jolly winter guardian bearing starlight gifts.',
  },
];

export const CARD_CATALOG: GameCard[] = [
  ...CORE_17_CARDS,
  ...EXPANSION_200_CARDS,
  ...LEGENDARY_COUPLE_CARDS,
  ...LEGENDARY_DARK_CARDS,
  ...LEGENDARY_CUTE_CARDS,
  ...EVENT_EXCLUSIVE_CARDS,
];

export const SPECIAL_CARD_IDS = [
  'quincy-sovereign', // #1
  'sara-lumina',      // #2
  'mac-celestia',
  'alpha-eclipse',
  'rambo-obsidian',
  'zyon-stormblade',
  'abii-phantom',
  'ken-cloudpuff',
  'pavanai-tempest',
  'ira-blossom',
] as const;

const SPECIAL_CARD_ID_SET = new Set<string>(SPECIAL_CARD_IDS);

export function isSpecialCardId(cardId: string): boolean {
  return SPECIAL_CARD_ID_SET.has(cardId);
}

export const EVENT_CARD_IDS = ['santa-claus-2026'] as const;

const EVENT_CARD_ID_SET = new Set<string>(EVENT_CARD_IDS);

export function isEventCardId(cardId: string): boolean {
  return EVENT_CARD_ID_SET.has(cardId);
}

export const SPECIAL_PACK_TOKEN_COST = 1;

export interface SpecialPackDef {
  id: 'special_pack';
  name: string;
  subtitle: string;
  tokenCost: number;
  cardIds: readonly string[];
}

export const SPECIAL_PACK_DEF: SpecialPackDef = {
  id: 'special_pack',
  name: 'Special Pack',
  subtitle: 'Contains the 10 Crownfall Special Cards · Opens with Admin-granted Special Tokens · Exactly 1 Special Card per opening.',
  tokenCost: SPECIAL_PACK_TOKEN_COST,
  cardIds: SPECIAL_CARD_IDS,
};

export const CARD_BY_ID: Record<string, GameCard> = Object.fromEntries(
  CARD_CATALOG.map((card) => [card.id, card])
);

export const STARTER_COLLECTION: Record<string, number> = {
  cinderlynx: 2,
  'ignis-drake': 1,
  tidefin: 2,
  sparkkit: 1,
  duskling: 1,
  sprouthorn: 1,
  'starlight-potion': 2,
  'energy-surge': 1,
  'aegis-barrier': 1,
  'ice-cub-0': 1,
  'earth-cub-0': 1,
  'wind-cub-0': 1,
  'dragon-cub-0': 1,
};

export const STARTER_DECK: string[] = [
  'cinderlynx',
  'cinderlynx',
  'ignis-drake',
  'tidefin',
  'tidefin',
  'sparkkit',
  'starlight-potion',
  'energy-surge',
];

export interface BotChallenger {
  id: string;
  name: string;
  title: string;
  difficulty: 'Normal' | 'Hard' | 'Boss' | 'Master';
  rewardGold: number;
  accent: string;
  description: string;
  deck: string[];
}

export const BOT_CHALLENGERS: BotChallenger[] = [
  {
    id: 'kai',
    name: 'Captain Kai',
    title: 'Volcanic Vanguard',
    difficulty: 'Normal',
    rewardGold: 110,
    accent: 'text-orange-300',
    description: 'Aggressive Fire & Plasma striker with Burn pressure.',
    deck: [
      'cinderlynx',
      'cinderlynx',
      'ignis-drake',
      'sparkkit',
      'voltgeist-raijin-ex',
      'ember-totem',
      'energy-surge',
      'starlight-potion',
    ],
  },
  {
    id: 'lyra',
    name: 'Tideweaver Lyra',
    title: 'Sanctuary Warden',
    difficulty: 'Hard',
    rewardGold: 150,
    accent: 'text-sky-300',
    description: 'Water, Ice & Nature endurance deck stacked with Shields.',
    deck: [
      'tidefin',
      'tidefin',
      'abyssal-leviathan-ex',
      'sprouthorn',
      'verdant-elderwood-ex',
      'aegis-barrier',
      'starlight-potion',
      'crownfall-elixir',
    ],
  },
  {
    id: 'nox',
    name: 'Grandmaster Nox',
    title: 'Eclipse Sovereign',
    difficulty: 'Boss',
    rewardGold: 220,
    accent: 'text-amber-300',
    description: 'Championship EX deck featuring Astral Solarius EX and Cosmic Apex.',
    deck: [
      'cinderlynx',
      'ignis-drake',
      'astral-solarius-ex',
      'duskling',
      'noctis-umbra-ex',
      'phoenix-feather',
      'energy-surge',
      'crownfall-elixir',
    ],
  },
];

export const ARENA_MASTER_BOT: BotChallenger = {
  id: 'arena-master',
  name: 'Arena Master',
  title: 'Grand Champion · Repeatable Pro Boss',
  difficulty: 'Master',
  rewardGold: 400,
  accent: 'text-rose-300',
  description:
    'Unlocked after clearing all 3 Challenger Stages. Wields Lv. 5 Legends, 450 Leader HP, and ruthless counter-AI — only true pros can win.',
  deck: [
    'duskling',
    'noctis-umbra-ex',
    'tidefin',
    'abyssal-leviathan-ex',
    'quincy-sovereign',
    'alpha-eclipse',
    'energy-surge',
    'starlight-potion',
  ],
};

export type ArenaWeather = 'Standard' | 'Solar Flare' | 'Monsoon Surge' | 'Eclipse Veil';

export const ARENA_WEATHERS: { id: ArenaWeather; label: string; effectText: string }[] = [
  { id: 'Standard', label: 'Grand Stadium', effectText: 'Balanced arena · No elemental modifier.' },
  { id: 'Solar Flare', label: 'Solar Flare', effectText: 'Fire, Plasma & Light deal +15 DMG.' },
  { id: 'Monsoon Surge', label: 'Monsoon Surge', effectText: 'Water, Ice & Lightning deal +15 DMG.' },
  { id: 'Eclipse Veil', label: 'Eclipse Veil', effectText: 'Shadow, Void & Cosmic deal +15 DMG.' },
];

export type PackType =
  | 'inferno_tide'
  | 'storm_eclipse'
  | 'terra_steel'
  | 'astral_wyrm'
  | 'venom_echo'
  | 'prism_collector'
  | 'shadow_vault'
  | 'apex_chase';

export interface BoosterPackDef {
  id: PackType;
  name: string;
  subtitle: string;
  cost: number;
  elements: CombatElement[];
  featuredImage: string;
  featuredName: string;
}

export const BOOSTER_PACKS: BoosterPackDef[] = [
  {
    id: 'inferno_tide',
    name: 'Inferno & Tide',
    subtitle: 'Fire, Water, Ice & Plasma boosters',
    cost: 100,
    elements: ['Fire', 'Water', 'Ice', 'Plasma'],
    featuredImage: '/src/assets/images/card_fullart_pyroclasm_wyvern_1797586994087.jpg',
    featuredName: 'Astral Solarius EX',
  },
  {
    id: 'storm_eclipse',
    name: 'Storm & Eclipse',
    subtitle: 'Lightning, Shadow, Nature & Void boosters',
    cost: 100,
    elements: ['Lightning', 'Shadow', 'Nature', 'Void'],
    featuredImage: '/src/assets/images/card_storm_valkyrie_1797587222616.jpg',
    featuredName: 'Voltgeist Raijin EX',
  },
  {
    id: 'terra_steel',
    name: 'Terra & Steel',
    subtitle: 'Earth, Metal, Sand & Crystal titans',
    cost: 100,
    elements: ['Earth', 'Metal', 'Sand', 'Crystal'],
    featuredImage: '/src/assets/images/card_titan_earth_steel_1797589950985.jpg',
    featuredName: 'Cobalt Apex EX',
  },
  {
    id: 'astral_wyrm',
    name: 'Astral & Wyrm',
    subtitle: 'Dragon, Cosmic, Light & Psychic legends',
    cost: 110,
    elements: ['Dragon', 'Cosmic', 'Light', 'Psychic'],
    featuredImage: '/src/assets/images/card_cosmic_astral_wyrm_1797589953648.jpg',
    featuredName: 'Nebula Sovereign EX',
  },
  {
    id: 'venom_echo',
    name: 'Venom & Echo',
    subtitle: 'Venom, Wind, Sound & Blood specialists',
    cost: 100,
    elements: ['Venom', 'Wind', 'Sound', 'Blood'],
    featuredImage: '/src/assets/images/card_venom_crimson_hydra_1797589953044.jpg',
    featuredName: 'Blight Apex EX',
  },
  {
    id: 'prism_collector',
    name: 'Prism Collector',
    subtitle: 'High Illustration & Cosmos rates across all 20 elements',
    cost: 140,
    elements: [...ALL_ELEMENTS],
    featuredImage: '/src/assets/images/card_frost_crystal_dragon_1797589952831.jpg',
    featuredName: 'Prism Valkyrie',
  },
  {
    id: 'shadow_vault',
    name: 'Shadow Vault',
    subtitle: 'Boosted Obsidian EX, Void, Blood & Shadow cards',
    cost: 160,
    elements: ['Shadow', 'Void', 'Blood', 'Dragon'],
    featuredImage: '/src/assets/images/card_umbra_reaper_1797587224306.jpg',
    featuredName: 'Noctis Umbra EX',
  },
  {
    id: 'apex_chase',
    name: 'Apex Royal Box',
    subtitle: 'Guaranteed Holographic EX or Gold Hyper Rare!',
    cost: 240,
    elements: [...ALL_ELEMENTS],
    featuredImage: '/src/assets/images/card_radiant_oracle_angel_1797589949817.jpg',
    featuredName: 'Gold Hyper Rare EX',
  },
];

export const PACK_COST = 100;
export const DECK_SIZE = 8;
export const PRIZE_GOAL = 3;
export const PITY_THRESHOLD = 4;
export const MAX_CARD_LEVEL = 5;

export function getRarityRank(rarity: FoilRarity): number {
  switch (rarity) {
    case 'Common':
      return 1;
    case 'Rare':
      return 2;
    case 'Illustration Rare':
      return 3;
    case 'Galaxy Cosmos':
      return 4;
    case 'Obsidian EX':
      return 5;
    case 'Gold Hyper Rare':
      return 6;
  }
}

export function getCraftCost(rarity: FoilRarity): number {
  switch (rarity) {
    case 'Common':
      return 40;
    case 'Rare':
      return 90;
    case 'Illustration Rare':
      return 180;
    case 'Galaxy Cosmos':
      return 220;
    case 'Obsidian EX':
      return 220;
    case 'Gold Hyper Rare':
      return 300;
  }
}

export function getSalvageValue(rarity: FoilRarity): number {
  switch (rarity) {
    case 'Common':
      return 15;
    case 'Rare':
      return 35;
    case 'Illustration Rare':
      return 75;
    case 'Galaxy Cosmos':
      return 90;
    case 'Obsidian EX':
      return 90;
    case 'Gold Hyper Rare':
      return 130;
  }
}

export function getUpgradeCost(currentLevel: number, rarity: FoilRarity): { gold: number; shards: number } {
  const rank = getRarityRank(rarity);
  return {
    gold: 40 * currentLevel + rank * 15,
    shards: 20 * currentLevel + rank * 10,
  };
}

export function getUpgradedMultiplier(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  return 1 + (clamped - 1) * 0.16;
}

export function getCardAttackPower(card: GameCard, level = 1): number {
  if (card.moves.length === 0) return 0;
  const base = card.moves[card.moves.length - 1].damage;
  return Math.max(30, Math.round(base * 0.6 * getUpgradedMultiplier(level)));
}

export function getCardMaxHp(card: GameCard, level = 1): number {
  if (card.hp <= 0) return 0;
  return Math.round(card.hp * getUpgradedMultiplier(level));
}

export function rollBoosterPack(
  packType: PackType,
  forceChase = false,
  chaseChanceOverride?: number,
  disabledIds?: Set<string>
): GameCard[] {
  const def = BOOSTER_PACKS.find((p) => p.id === packType) ?? BOOSTER_PACKS[0];
  const elSet = new Set<EnergyType>(def.elements);

  const isEnabledNonSpecial = (c: GameCard) =>
    !isSpecialCardId(c.id) && !isEventCardId(c.id) && (!disabledIds || !disabledIds.has(c.id));
  const pool = CARD_CATALOG.filter(
    (c) => (elSet.has(c.element) || c.element === 'Star') && isEnabledNonSpecial(c)
  );
  const commons = pool.filter((c) => c.rarity === 'Common');
  const rares = pool.filter((c) => c.rarity === 'Rare');
  const chase = pool.filter((c) => getRarityRank(c.rarity) >= 3);

  const fallbackCommons = CARD_CATALOG.filter(
    (c) => c.rarity === 'Common' && isEnabledNonSpecial(c)
  );
  const fallbackRares = CARD_CATALOG.filter(
    (c) => c.rarity === 'Rare' && isEnabledNonSpecial(c)
  );
  const fallbackChase = CARD_CATALOG.filter(
    (c) => getRarityRank(c.rarity) >= 3 && isEnabledNonSpecial(c)
  );

  const pick = <T,>(arr: T[], fb: T[]): T => {
    const src =
      arr.length > 0
        ? arr
        : fb.length > 0
          ? fb
          : CARD_CATALOG.filter((c) => !isSpecialCardId(c.id) && !isEventCardId(c.id));
    return src[Math.floor(Math.random() * src.length)] as T;
  };

  const pulled: GameCard[] = [
    pick(commons, fallbackCommons),
    pick(commons, fallbackCommons),
    pick([...commons, ...rares], fallbackCommons),
    pick(rares, fallbackRares),
  ];

  const guaranteedChase =
    packType === 'apex_chase' ||
    packType === 'shadow_vault' ||
    packType === 'prism_collector' ||
    forceChase;

  const chance = typeof chaseChanceOverride === 'number' ? chaseChanceOverride : 0.48;
  if (guaranteedChase || Math.random() < chance) {
    pulled.push(pick(chase, fallbackChase));
  } else {
    pulled.push(pick(rares, fallbackRares));
  }

  return pulled;
}

/**
 * Opens one Special Pack and guarantees strictly ONE Special Card from the Special Cards pool.
 */
export function rollSpecialPack(disabledIds?: Set<string>): GameCard {
  const allSpecial = SPECIAL_CARD_IDS.map((id) => CARD_BY_ID[id]).filter(Boolean);
  const enabledSpecial = allSpecial.filter((c) => !disabledIds || !disabledIds.has(c.id));
  const pool = enabledSpecial.length > 0 ? enabledSpecial : allSpecial;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  goal: number;
  rewardGold: number;
  rewardShards: number;
  statKey: 'wins' | 'packsOpened' | 'evolutions' | 'weaknessHits';
}

export const QUEST_LIST: QuestDef[] = [
  {
    id: 'q-win-2',
    title: 'Arena Challenger',
    description: 'Win 2 battles against any challenger or friend.',
    goal: 2,
    rewardGold: 150,
    rewardShards: 40,
    statKey: 'wins',
  },
  {
    id: 'q-pack-2',
    title: 'Holo Collector',
    description: 'Open 2 booster packs in the Pack Shop.',
    goal: 2,
    rewardGold: 120,
    rewardShards: 50,
    statKey: 'packsOpened',
  },
  {
    id: 'q-evolve-2',
    title: 'Apex Evolution',
    description: 'Evolve a creature mid-battle 2 times.',
    goal: 2,
    rewardGold: 130,
    rewardShards: 60,
    statKey: 'evolutions',
  },
  {
    id: 'q-weak-3',
    title: 'Elemental Master',
    description: 'Land 3 ×2 Element Advantage strikes in battle.',
    goal: 3,
    rewardGold: 140,
    rewardShards: 60,
    statKey: 'weaknessHits',
  },
];

export function getDuelistRank(xp: number): { title: string; level: number; nextXp: number } {
  if (xp < 150) return { title: 'Bronze Initiate', level: 1, nextXp: 150 };
  if (xp < 400) return { title: 'Silver Striker', level: 2, nextXp: 400 };
  if (xp < 800) return { title: 'Gold Vanguard', level: 3, nextXp: 800 };
  if (xp < 1400) return { title: 'Obsidian Tactician', level: 4, nextXp: 1400 };
  return { title: 'Crownfall Grandmaster', level: 5, nextXp: xp };
}
