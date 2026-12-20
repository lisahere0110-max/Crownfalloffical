import React from 'react';
import { GUILD_CREST_BY_ID, type GuildCrestId } from '../shared/guilds';

interface GuildCrestProps {
  crestId: GuildCrestId;
  size?: 'sm' | 'md' | 'lg';
}

export const GuildCrest: React.FC<GuildCrestProps> = ({ crestId, size = 'md' }) => {
  const def = GUILD_CREST_BY_ID[crestId] ?? GUILD_CREST_BY_ID.gold_crown;
  const dims =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-14 h-14 rounded-2xl'
        : 'w-11 h-11 rounded-xl';
  const svgDims = size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  return (
    <div
      className={`${dims} bg-gradient-to-br ${def.bgClass} border flex items-center justify-center shrink-0 shadow-inner`}
    >
      <svg
        viewBox="0 0 36 36"
        className={svgDims}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M18 3L30 8V17.5C30 25.1 24.8 30.8 18 33C11.2 30.8 6 25.1 6 17.5V8L18 3Z"
          fill={def.primaryHex}
          fillOpacity="0.88"
          stroke={def.rimHex}
          strokeWidth="2"
        />
        {crestId === 'crimson_blade' && (
          <path
            d="M18 9L21 20H15L18 9ZM14 22H22V24H14V22ZM17 24H19V27H17V24Z"
            fill={def.secondaryHex}
          />
        )}
        {crestId === 'azure_shield' && (
          <path
            d="M18 10L24 13V18.5C24 22.3 21.3 25.2 18 26.5C14.7 25.2 12 22.3 12 18.5V13L18 10Z"
            stroke={def.secondaryHex}
            strokeWidth="2"
            fill={def.secondaryHex}
            fillOpacity="0.25"
          />
        )}
        {crestId === 'gold_crown' && (
          <path
            d="M10 23L12 14L18 18L24 14L26 23H10ZM10 24.5H26V26.5H10V24.5Z"
            fill={def.secondaryHex}
          />
        )}
        {crestId === 'emerald_stag' && (
          <path
            d="M18 10L23 17L18 26L13 17L18 10Z"
            fill={def.secondaryHex}
          />
        )}
        {crestId === 'violet_phoenix' && (
          <path
            d="M18 9C20.5 12 23 14.2 25.5 15.5C22.2 17 20.5 19 18 26C15.5 19 13.8 17 10.5 15.5C13 14.2 15.5 12 18 9Z"
            fill={def.secondaryHex}
          />
        )}
        {crestId === 'obsidian_wolf' && (
          <path
            d="M12 12L15 16H21L24 12L23 22L18 26L13 22L12 12Z"
            fill={def.secondaryHex}
          />
        )}
      </svg>
    </div>
  );
};
