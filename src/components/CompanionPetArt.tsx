import React from 'react';
import { type CompanionPetId } from '../shared/moderation';

interface CompanionPetArtProps {
  petId: CompanionPetId;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const CompanionPetArt: React.FC<CompanionPetArtProps> = ({
  petId,
  size = 'md',
  className = '',
}) => {
  const dim =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  if (petId === 'astral_kitsune') {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${dim} ${className}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="kitsuneGlow" cx="50%" cy="45%" r="52%">
            <stop offset="0%" stopColor="#f0abfc" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#kitsuneGlow)" />
        {/* Fluffy celestial tails */}
        <path
          d="M42 46 C55 44, 59 30, 52 20 C49 27, 45 31, 39 36 Z"
          fill="#c084fc"
        />
        <path
          d="M44 48 C56 50, 60 39, 55 31 C51 36, 46 40, 41 42 Z"
          fill="#e879f9"
          opacity="0.85"
        />
        {/* Body */}
        <ellipse cx="30" cy="43" rx="12" ry="11" fill="#f5f3ff" />
        <path d="M22 40 Q30 47 38 40 L35 51 L25 51 Z" fill="#ddd6fe" />
        {/* Fox ears */}
        <polygon points="18,26 14,10 26,20" fill="#a855f7" />
        <polygon points="18,24 16,13 24,20" fill="#f5d0fe" />
        <polygon points="40,26 44,10 32,20" fill="#a855f7" />
        <polygon points="40,24 42,13 34,20" fill="#f5d0fe" />
        {/* Head */}
        <ellipse cx="29" cy="28" rx="13" ry="11" fill="#faf5ff" />
        {/* Forehead crescent star */}
        <circle cx="29" cy="22" r="2.2" fill="#fbbf24" />
        {/* Eyes & nose */}
        <ellipse cx="24" cy="28" rx="2.1" ry="2.6" fill="#312e81" />
        <ellipse cx="34" cy="28" rx="2.1" ry="2.6" fill="#312e81" />
        <circle cx="23.4" cy="27.2" r="0.8" fill="#ffffff" />
        <circle cx="33.4" cy="27.2" r="0.8" fill="#ffffff" />
        <polygon points="29,33 27.5,31.2 30.5,31.2" fill="#e11d48" />
        {/* Floating star */}
        <circle cx="13" cy="36" r="1.8" fill="#fde047" />
        <circle cx="51" cy="15" r="1.6" fill="#7dd3fc" />
      </svg>
    );
  }

  if (petId === 'ember_phoenix') {
    return (
      <svg viewBox="0 0 64 64" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <radialGradient id="phoenixGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb923c" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#7c2d12" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#phoenixGlow)" />
        {/* Wings & tail */}
        <path d="M16 36 C8 28, 12 18, 22 28 Z" fill="#f97316" />
        <path d="M48 36 C56 28, 52 18, 42 28 Z" fill="#f97316" />
        <path d="M28 48 L32 58 L36 48 Z" fill="#fbbf24" />
        {/* Crest */}
        <path d="M29 18 L32 8 L36 18 L39 11 L37 21 Z" fill="#facc15" />
        {/* Body */}
        <ellipse cx="32" cy="36" rx="13" ry="14" fill="#fb923c" />
        <ellipse cx="32" cy="40" rx="8" ry="9" fill="#fef08a" />
        {/* Eyes & beak */}
        <circle cx="27" cy="31" r="2.3" fill="#1e1b4b" />
        <circle cx="37" cy="31" r="2.3" fill="#1e1b4b" />
        <circle cx="26.3" cy="30.2" r="0.8" fill="#ffffff" />
        <circle cx="36.3" cy="30.2" r="0.8" fill="#ffffff" />
        <polygon points="32,37 29.5,33.5 34.5,33.5" fill="#f59e0b" />
      </svg>
    );
  }

  if (petId === 'frost_owl') {
    return (
      <svg viewBox="0 0 64 64" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <radialGradient id="owlGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#082f49" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#owlGlow)" />
        {/* Ear tufts */}
        <polygon points="20,21 15,12 26,18" fill="#0284c7" />
        <polygon points="44,21 49,12 38,18" fill="#0284c7" />
        {/* Body */}
        <ellipse cx="32" cy="36" rx="15" ry="16" fill="#e0f2fe" />
        <ellipse cx="32" cy="41" rx="9" ry="10" fill="#ffffff" />
        {/* Wings */}
        <path d="M17 31 Q12 40 20 47 Q22 39 20 32 Z" fill="#38bdf8" />
        <path d="M47 31 Q52 40 44 47 Q42 39 44 32 Z" fill="#38bdf8" />
        {/* Face mask */}
        <circle cx="26" cy="28" r="5.5" fill="#bae6fd" />
        <circle cx="38" cy="28" r="5.5" fill="#bae6fd" />
        <circle cx="26" cy="28" r="2.6" fill="#0f172a" />
        <circle cx="38" cy="28" r="2.6" fill="#0f172a" />
        <circle cx="25.2" cy="27.2" r="0.9" fill="#ffffff" />
        <circle cx="37.2" cy="27.2" r="0.9" fill="#ffffff" />
        <polygon points="32,33.5 29.8,30 34.2,30" fill="#fbbf24" />
      </svg>
    );
  }

  if (petId === 'void_spirit') {
    return (
      <svg viewBox="0 0 64 64" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <radialGradient id="wispGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#064e3b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#wispGlow)" />
        {/* Wisp tail */}
        <path d="M22 40 Q32 58 42 40 Q46 20 32 14 Q18 20 22 40 Z" fill="#065f46" />
        <path d="M24 38 Q32 51 40 38 Q42 23 32 19 Q22 23 24 38 Z" fill="#10b981" />
        {/* Glowing eyes */}
        <ellipse cx="27" cy="30" rx="2.5" ry="3.2" fill="#ecfdf5" />
        <ellipse cx="37" cy="30" rx="2.5" ry="3.2" fill="#ecfdf5" />
        {/* Orbiting mote */}
        <circle cx="48" cy="20" r="2.5" fill="#6ee7b7" />
        <circle cx="16" cy="24" r="1.8" fill="#a7f3d0" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={`${dim} ${className}`} aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="32" cy="32" r="6" fill="rgba(148,163,184,0.35)" />
    </svg>
  );
};
