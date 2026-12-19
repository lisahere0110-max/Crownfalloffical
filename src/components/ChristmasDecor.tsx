import React from 'react';
import christmasBackdropUrl from '../assets/images/christmas_winter_backdrop_1797679865603.jpg';

const SNOWFLAKES = [
  { left: '3%', size: 4.5, duration: 14, delay: -2, opacity: 0.62 },
  { left: '9%', size: 3, duration: 19, delay: -8, opacity: 0.45 },
  { left: '15%', size: 5.5, duration: 16, delay: -5, opacity: 0.68 },
  { left: '22%', size: 3.5, duration: 22, delay: -12, opacity: 0.48 },
  { left: '28%', size: 4, duration: 17, delay: -1, opacity: 0.56 },
  { left: '35%', size: 3, duration: 20, delay: -9, opacity: 0.4 },
  { left: '43%', size: 5, duration: 18, delay: -4, opacity: 0.52 },
  { left: '51%', size: 3, duration: 21, delay: -14, opacity: 0.44 },
  { left: '58%', size: 5.5, duration: 15, delay: -7, opacity: 0.6 },
  { left: '66%', size: 3.5, duration: 23, delay: -3, opacity: 0.48 },
  { left: '73%', size: 4.5, duration: 17, delay: -11, opacity: 0.64 },
  { left: '80%', size: 3, duration: 19, delay: -6, opacity: 0.5 },
  { left: '87%', size: 5, duration: 15, delay: -13, opacity: 0.62 },
  { left: '94%', size: 3.5, duration: 20, delay: -4, opacity: 0.54 },
  { left: '6%', size: 2.5, duration: 24, delay: -15, opacity: 0.36 },
  { left: '19%', size: 3, duration: 23, delay: -10, opacity: 0.42 },
  { left: '39%', size: 2.5, duration: 25, delay: -16, opacity: 0.35 },
  { left: '62%', size: 3.5, duration: 20, delay: -5, opacity: 0.46 },
  { left: '77%', size: 4, duration: 18, delay: -9, opacity: 0.52 },
  { left: '91%', size: 2.5, duration: 22, delay: -1, opacity: 0.4 },
];

const CRYSTAL_FLAKES = [
  { left: '6%', size: 15, duration: 21, delay: -3 },
  { left: '16%', size: 12, duration: 26, delay: -11 },
  { left: '31%', size: 13, duration: 24, delay: -7 },
  { left: '48%', size: 11, duration: 28, delay: -15 },
  { left: '69%', size: 14, duration: 22, delay: -5 },
  { left: '84%', size: 16, duration: 20, delay: -9 },
  { left: '93%', size: 12, duration: 25, delay: -2 },
];

const BULB_COLORS = ['#FDE68A', '#EF4444', '#FBBF24', '#34D399'];

const GiftBoxSvg: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  box: string;
  ribbon: string;
  lid: string;
  rotate?: number;
}> = ({ x, y, w, h, box, ribbon, lid, rotate = 0 }) => (
  <g transform={`translate(${x}, ${y}) rotate(${rotate})`}>
    <rect x={0} y={4} width={w} height={h} rx={2} fill={box} />
    <rect x={-1.5} y={0} width={w + 3} height={6} rx={1.5} fill={lid} />
    <rect x={w / 2 - 2} y={0} width={4} height={h + 4} fill={ribbon} />
    <rect x={0} y={h / 2 + 2} width={w} height={3.2} fill={ribbon} />
    {/* Bow */}
    <ellipse cx={w / 2 - 3.5} cy={-1} rx={3.5} ry={2} transform={`rotate(-20 ${w / 2 - 3.5} -1)`} fill={ribbon} />
    <ellipse cx={w / 2 + 3.5} cy={-1} rx={3.5} ry={2} transform={`rotate(20 ${w / 2 + 3.5} -1)`} fill={ribbon} />
  </g>
);

const SantaSleigh: React.FC = () => (
  <div
    aria-hidden="true"
    className="fixed inset-x-0 bottom-[74px] md:bottom-[14px] pointer-events-none z-[16] overflow-hidden h-12"
  >
    <div className="cf-santa-fly absolute bottom-0 left-0 flex items-end">
      <svg
        viewBox="0 0 260 72"
        className="w-[128px] sm:w-[152px] h-auto drop-shadow-[0_3px_8px_rgba(0,0,0,0.42)]"
      >
        <defs>
          <linearGradient id="cf-sleigh-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="60%" stopColor="#B91C1C" />
            <stop offset="100%" stopColor="#7F1D1D" />
          </linearGradient>
          <linearGradient id="cf-gold-trim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#FEF3C7" />
          </linearGradient>
          <radialGradient id="cf-magic-trail" cx="100%" cy="50%" r="100%">
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft golden sleigh stardust trail behind runners */}
        <ellipse cx="26" cy="54" rx="24" ry="5" fill="url(#cf-magic-trail)" />
        <circle cx="14" cy="49" r="1.6" fill="#FEF3C7" opacity="0.8" />
        <circle cx="24" cy="44" r="1.2" fill="#FDE68A" opacity="0.7" />
        <circle cx="8" cy="56" r="1.3" fill="#FFFBEB" opacity="0.65" />

        {/* Reindeer harness reins */}
        <path
          d="M118,36 Q146,42 178,34"
          fill="none"
          stroke="#FCD34D"
          strokeWidth="1.2"
          opacity="0.85"
        />
        <path
          d="M116,40 Q150,48 206,36"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="1.1"
          opacity="0.75"
        />

        {/* Gift boxes stacked in the back of the sleigh */}
        <GiftBoxSvg x={48} y={24} w={17} h={16} box="#0EA5E9" lid="#38BDF8" ribbon="#FDE047" rotate={-8} />
        <GiftBoxSvg x={62} y={20} w={19} h={20} box="#10B981" lid="#34D399" ribbon="#EF4444" rotate={4} />
        <GiftBoxSvg x={55} y={13} w={14} h={12} box="#A855F7" lid="#C084FC" ribbon="#FDE68A" rotate={-4} />

        {/* Santa Claus */}
        <g transform="translate(82, 16)">
          {/* Coat torso */}
          <path d="M5,16 C5,10 21,10 22,16 L24,29 L3,29 Z" fill="#DC2626" />
          <rect x="3" y="25" width="21" height="4" rx="2" fill="#F8FAFC" />
          {/* Belt */}
          <rect x="4" y="21" width="19" height="3.2" fill="#1E293B" />
          <rect x="11" y="20.6" width="5" height="4" rx="0.8" fill="#FBBF24" />
          {/* Waving arm */}
          <path d="M18,16 L27,10" stroke="#DC2626" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="28" cy="9" r="2.6" fill="#F8FAFC" />
          {/* Head */}
          <circle cx="13" cy="11" r="6" fill="#FDBA74" />
          {/* Rosy cheek & eye */}
          <circle cx="15.5" cy="10" r="0.9" fill="#0F172A" />
          <circle cx="16.5" cy="12" r="1.1" fill="#FB7185" opacity="0.55" />
          {/* Beard */}
          <path d="M8,13 C8,19 18,20 19,13 C16,14.5 11,14.5 8,13 Z" fill="#F8FAFC" />
          {/* Santa Hat */}
          <path d="M6,8 C9,1 18,0 20,7 Z" fill="#DC2626" />
          <path d="M8,3 C4,3 1,6 0,9" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="0" cy="9.5" r="2.3" fill="#F8FAFC" />
          <rect x="5.5" y="6.5" width="14.5" height="3" rx="1.5" fill="#F8FAFC" />
        </g>

        {/* Sleigh body & curved gold runners */}
        <path
          d="M38,32 C42,46 52,51 68,51 L108,51 C116,51 122,45 123,36 C123,33 120,31 117,33 C114,36 109,38 103,38 L66,38 C56,38 48,34 44,29 C41,26 37,28 38,32 Z"
          fill="url(#cf-sleigh-body)"
          stroke="url(#cf-gold-trim)"
          strokeWidth="1.8"
        />
        {/* Decorative gold scroll on sleigh side */}
        <path
          d="M52,44 C64,47 84,42 104,45"
          fill="none"
          stroke="#FDE68A"
          strokeWidth="1.4"
          opacity="0.85"
        />
        {/* Sleigh runners */}
        <path
          d="M34,58 L114,58 C124,58 130,54 131,47 C131,44 128,43 126,45"
          fill="none"
          stroke="url(#cf-gold-trim)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <line x1="56" y1="51" x2="54" y2="58" stroke="#FBBF24" strokeWidth="2.2" />
        <line x1="98" y1="51" x2="98" y2="58" stroke="#FBBF24" strokeWidth="2.2" />

        {/* Back reindeer */}
        <g transform="translate(152, 24)">
          <path d="M12,20 L7,31 M16,20 L14,31 M28,20 L27,31 M31,20 L36,30" stroke="#78350F" strokeWidth="2.3" strokeLinecap="round" />
          <ellipse cx="22" cy="18" rx="13" ry="6.5" fill="#92400E" />
          <path d="M30,15 L36,7 L42,8 L41,13 L35,15 Z" fill="#92400E" />
          {/* Antlers */}
          <path d="M36,7 L34,1 M35,4 L31,3 M38,7 L40,1 M39,4 L43,3" stroke="#D97706" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="42" cy="10" r="1.5" fill="#451A03" />
          <circle cx="10" cy="16" r="2" fill="#FEF3C7" />
        </g>

        {/* Lead reindeer (Rudolph with soft glowing red nose) */}
        <g transform="translate(196, 20)">
          <path d="M12,20 L6,31 M16,20 L15,31 M28,20 L28,31 M31,20 L37,29" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="22" cy="18" rx="13.5" ry="6.8" fill="#A16207" />
          <path d="M30,15 L37,6 L44,8 L42,13 L35,15 Z" fill="#A16207" />
          {/* Antlers */}
          <path d="M37,6 L34,0 M35,3 L31,2 M39,6 L41,0 M40,3 L44,2" stroke="#F59E0B" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="29" y="15" width="7" height="3" rx="1.2" transform="rotate(-18 32 16)" fill="#DC2626" />
          <circle cx="44" cy="10" r="4.5" fill="#EF4444" opacity="0.32" />
          <circle cx="44" cy="10" r="2.1" fill="#EF4444" />
          <circle cx="43.4" cy="9.4" r="0.7" fill="#FEE2E2" />
          <circle cx="10" cy="16" r="2" fill="#FEF3C7" />
        </g>
      </svg>
    </div>
  </div>
);

export const ChristmasBackdrop: React.FC = () => (
  <>
    {/* Base winter forest scene + ambient snowfall */}
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#0B1915]"
    >
      <img
        src={christmasBackdropUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover opacity-65"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#081310]/55 via-[#0B1915]/40 to-[#081310]/72" />
      {/* Subtle frost vignette around the screen edges */}
      <div
        className="absolute inset-0"
        style={{
          boxShadow: 'inset 0 0 110px rgba(219, 234, 254, 0.22)',
        }}
      />
      {/* Drifting snow particles */}
      <div className="absolute inset-0">
        {SNOWFLAKES.map((flake, idx) => (
          <span
            key={`s-${idx}`}
            className="cf-snowflake"
            style={{
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
            }}
          />
        ))}
        {CRYSTAL_FLAKES.map((flake, idx) => (
          <span
            key={`c-${idx}`}
            className="cf-crystal-flake"
            style={{
              left: flake.left,
              fontSize: `${flake.size}px`,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
            }}
          >
            ❄
          </span>
        ))}
      </div>
    </div>

    {/* Moving Santa Claus with his sleigh & gift boxes gliding across the upper sky */}
    <SantaSleigh />

    {/* Slim, realistic layered snowbank along the bottom edge with small tucked gift boxes */}
    <div
      aria-hidden="true"
      className="fixed inset-x-0 bottom-16 md:bottom-0 pointer-events-none z-[15] overflow-hidden h-9 sm:h-11"
    >
      <svg
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        className="w-full h-full block"
      >
        <defs>
          <linearGradient id="cf-snow-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.92" />
            <stop offset="45%" stopColor="#BFDBFE" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="cf-snow-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="32%" stopColor="#E2E8F0" />
            <stop offset="78%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
          <linearGradient id="cf-snow-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="28%" stopColor="#F1F5F9" />
            <stop offset="70%" stopColor="#DBEAFE" />
            <stop offset="100%" stopColor="#BFDBFE" />
          </linearGradient>
          <linearGradient id="cf-snow-rim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#E0F2FE" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        {/* Back shaded snow dune */}
        <path
          d="M0,74 C115,32 230,36 355,68 C475,98 615,82 745,56 C890,26 1025,48 1155,74 C1260,94 1360,36 1440,52 L1440,160 L0,160 Z"
          fill="url(#cf-snow-far)"
        />
        {/* Crisp moonlit ridge along back dune */}
        <path
          d="M0,74 C115,32 230,36 355,68 C475,98 615,82 745,56 C890,26 1025,48 1155,74 C1260,94 1360,36 1440,52"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3"
          opacity="0.7"
        />

        {/* Deep middle sculpted snowbank */}
        <path
          d="M0,96 C95,64 210,70 330,100 C465,132 595,118 725,92 C865,64 1005,86 1140,106 C1270,126 1355,76 1440,86 L1440,160 L0,160 Z"
          fill="url(#cf-snow-mid)"
        />
        {/* Shadow pocket beneath the front crest for realistic volume */}
        <path
          d="M0,118 C135,92 260,104 415,122 C580,140 765,116 940,108 C1110,100 1280,118 1440,104 L1440,160 L0,160 Z"
          fill="#93C5FD"
          opacity="0.34"
        />

        {/* Thick foreground fresh snow drift */}
        <path
          d="M0,114 C120,88 245,102 385,120 C540,140 725,116 895,104 C1065,92 1245,122 1440,98 L1440,160 L0,160 Z"
          fill="url(#cf-snow-front)"
        />
        <path
          d="M0,114 C120,88 245,102 385,120 C540,140 725,116 895,104 C1065,92 1245,122 1440,98"
          fill="none"
          stroke="url(#cf-snow-rim)"
          strokeWidth="4"
        />

        {/* Sparkling powder highlights */}
        <circle cx="145" cy="118" r="2.2" fill="#FFFFFF" opacity="0.95" />
        <circle cx="290" cy="126" r="1.8" fill="#FFFFFF" opacity="0.85" />
        <circle cx="485" cy="142" r="2.4" fill="#FFFFFF" opacity="0.9" />
        <circle cx="670" cy="134" r="1.9" fill="#FFFFFF" opacity="0.9" />
        <circle cx="885" cy="120" r="2.5" fill="#FFFFFF" opacity="0.95" />
        <circle cx="1095" cy="132" r="2" fill="#FFFFFF" opacity="0.85" />
        <circle cx="1275" cy="126" r="2.3" fill="#FFFFFF" opacity="0.95" />
        <circle cx="1370" cy="116" r="1.8" fill="#FFFFFF" opacity="0.9" />
      </svg>

      {/* Crisp small aspect-preserved gift boxes resting in the left & right snowbanks */}
      <svg
        viewBox="0 0 90 50"
        className="absolute bottom-0.5 sm:bottom-1 left-2 sm:left-6 w-11 sm:w-14 h-auto drop-shadow-[0_2px_4px_rgba(15,23,42,0.35)]"
      >
        <GiftBoxSvg x={8} y={14} w={30} h={24} box="#DC2626" lid="#EF4444" ribbon="#FDE047" rotate={-7} />
        <GiftBoxSvg x={44} y={22} w={25} h={18} box="#0284C7" lid="#38BDF8" ribbon="#F8FAFC" rotate={6} />
      </svg>
      <svg
        viewBox="0 0 90 50"
        className="absolute bottom-0.5 sm:bottom-1 right-2 sm:right-6 w-11 sm:w-14 h-auto drop-shadow-[0_2px_4px_rgba(15,23,42,0.35)]"
      >
        <GiftBoxSvg x={16} y={22} w={24} h={18} box="#9333EA" lid="#C084FC" ribbon="#FCD34D" rotate={-5} />
        <GiftBoxSvg x={44} y={13} w={31} h={25} box="#059669" lid="#10B981" ribbon="#FDE68A" rotate={7} />
      </svg>
    </div>
  </>
);

export const ChristmasStringLights: React.FC = () => {
  const bulbs = Array.from({ length: 20 }, (_, i) => i);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -bottom-3 h-4 overflow-hidden"
    >
      {/* Scalloped evergreen garland wire */}
      <svg
        viewBox="0 0 1200 18"
        preserveAspectRatio="none"
        className="w-full h-3.5 block"
      >
        <path
          d="M0,2 Q60,15 120,2 T240,2 T360,2 T480,2 T600,2 T720,2 T840,2 T960,2 T1080,2 T1200,2"
          fill="none"
          stroke="#1F5140"
          strokeWidth="3.5"
        />
        <path
          d="M0,2 Q60,15 120,2 T240,2 T360,2 T480,2 T600,2 T720,2 T840,2 T960,2 T1080,2 T1200,2"
          fill="none"
          stroke="#E2F1FF"
          strokeWidth="1"
          strokeDasharray="6 14"
          opacity="0.7"
        />
      </svg>
      <div className="absolute inset-x-0 top-0.5 flex items-start justify-around px-2">
        {bulbs.map((i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          return (
            <span
              key={i}
              className="cf-light-bulb"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 9px 2px ${color}`,
                animationDelay: `${(i % 4) * 0.6}s`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
