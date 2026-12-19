import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Lock,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { CARD_BY_ID, CARD_CATALOG, getDuelistRank } from '../shared/cards';
import {
  COMPANION_PETS,
  DEFAULT_PLAYER_PROFILE,
  PROFILE_BANNERS,
  PROFILE_FRAMES,
  PROFILE_TITLES,
  type CompanionPetId,
  type PlayerProfileConfig,
  type ProfileBannerId,
  type ProfileFrameId,
} from '../shared/moderation';
import { type PlayerSave } from '../lib/storage';
import { soundFx } from '../lib/audio';
import { TradingCard } from './TradingCard';
import { CompanionPetArt } from './CompanionPetArt';

interface ProfileModalProps {
  open: boolean;
  save: PlayerSave;
  onClose: () => void;
  onSaveProfile: (nextName: string, nextProfile: PlayerProfileConfig) => void;
  onBuyPremium: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  save,
  onClose,
  onSaveProfile,
  onBuyPremium,
}) => {
  const [nameDraft, setNameDraft] = useState(save.playerName);
  const [profileDraft, setProfileDraft] = useState<PlayerProfileConfig>(
    save.profile ?? { ...DEFAULT_PLAYER_PROFILE }
  );
  const [cardSearch, setCardSearch] = useState('');
  const [uidCopied, setUidCopied] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNameDraft(save.playerName);
    setProfileDraft(save.profile ?? { ...DEFAULT_PLAYER_PROFILE });
    setCardSearch('');
    setSavedBanner(false);
  }, [open, save.playerName, save.profile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const ownedCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    return CARD_CATALOG.filter((c) => {
      if ((save.collection[c.id] ?? 0) <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.element.toLowerCase().includes(q) ||
        c.rarity.toLowerCase().includes(q)
      );
    }).slice(0, 24);
  }, [cardSearch, save.collection]);

  if (!open) return null;

  const isPremium = Boolean(save.isPremium);
  const rank = getDuelistRank(save.xp);
  const xpPct = rank.level >= 5 ? 100 : Math.min(100, Math.round((save.xp / rank.nextXp) * 100));
  const totalGames = save.wins + save.losses;
  const winRate = totalGames > 0 ? Math.round((save.wins / totalGames) * 100) : 0;
  const discoveredCount = CARD_CATALOG.filter((c) => (save.collection[c.id] ?? 0) > 0).length;

  const activeBanner =
    PROFILE_BANNERS.find((b) => b.id === profileDraft.bannerId) ?? PROFILE_BANNERS[0];
  const activeFrame =
    PROFILE_FRAMES.find((f) => f.id === profileDraft.frameId) ?? PROFILE_FRAMES[0];
  const activePet =
    COMPANION_PETS.find((p) => p.id === profileDraft.petId) ?? COMPANION_PETS[0];
  const showcaseCard =
    profileDraft.showcaseCardId && CARD_BY_ID[profileDraft.showcaseCardId]
      ? CARD_BY_ID[profileDraft.showcaseCardId]
      : undefined;

  const draftUsesLockedPremium =
    !isPremium &&
    (profileDraft.bannerId !== 'default' ||
      profileDraft.frameId !== 'default' ||
      profileDraft.petId !== 'none' ||
      profileDraft.title !== 'Duelist' ||
      profileDraft.bio.trim().length > 0 ||
      Boolean(profileDraft.showcaseCardId));

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(save.playerUid).catch(() => {});
    setUidCopied(true);
    setTimeout(() => setUidCopied(false), 1800);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameDraft.trim().slice(0, 18) || save.playerName;
    const sanitizedProfile: PlayerProfileConfig = isPremium
      ? {
          bannerId: profileDraft.bannerId,
          frameId: profileDraft.frameId,
          title: profileDraft.title,
          bio: profileDraft.bio.trim().slice(0, 120),
          petId: profileDraft.petId,
          showcaseCardId:
            profileDraft.showcaseCardId && (save.collection[profileDraft.showcaseCardId] ?? 0) > 0
              ? profileDraft.showcaseCardId
              : '',
        }
      : { ...DEFAULT_PLAYER_PROFILE };

    soundFx.playCardTap();
    onSaveProfile(cleanName, sanitizedProfile);
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2200);
  };

  const selectBanner = (id: ProfileBannerId) => {
    soundFx.playCardTap();
    setProfileDraft((prev) => ({ ...prev, bannerId: id }));
  };

  const selectFrame = (id: ProfileFrameId) => {
    soundFx.playCardTap();
    setProfileDraft((prev) => ({ ...prev, frameId: id }));
  };

  const selectPet = (id: CompanionPetId) => {
    soundFx.playCardTap();
    setProfileDraft((prev) => ({ ...prev, petId: id }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Duelist Profile and Premium Studio"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[var(--cf-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
              {isPremium ? (
                <Crown className="w-4 h-4 text-amber-300" aria-hidden="true" />
              ) : (
                <User className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-lg font-bold text-white leading-tight truncate"
              >
                Duelist Profile
              </h2>
              <p className="text-[11px] text-slate-400">
                {isPremium
                  ? 'Premium Profile unlocked · All themes, frames & companion pets active'
                  : 'Customize your display name or preview Premium profile themes & pets'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--cf-surface-deep)] text-slate-200 hover:text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSave} className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden flex-1 space-y-6">
          {/* Live Profile Card Preview */}
          <section
            aria-label="Live Profile Card Preview"
            className={`rounded-2xl bg-gradient-to-br ${activeBanner.gradientClass} border ${activeBanner.borderClass} p-4 sm:p-5 space-y-4 shadow-xl`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {/* Framed Avatar Emblem */}
                <div className="relative shrink-0">
                  <div
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center ${activeFrame.ringClass} ${activeFrame.glowClass}`}
                  >
                    {profileDraft.petId !== 'none' ? (
                      <CompanionPetArt petId={profileDraft.petId} size="lg" />
                    ) : (
                      <span
                        style={{ fontFamily: 'var(--font-display)' }}
                        className="text-2xl sm:text-3xl font-bold text-amber-200"
                      >
                        {(nameDraft.trim() || save.playerName || 'D').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  {isPremium && (
                    <span
                      title="Verified Premium Member"
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-md border border-slate-950"
                    >
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-semibold ${activeBanner.accentTextClass}`}>
                      {profileDraft.title || 'Duelist'}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">
                      ·
                    </span>
                    <span className="text-amber-300 font-semibold">
                      Lv.{rank.level} {rank.title}
                    </span>
                    {!isPremium && draftUsesLockedPremium && (
                      <>
                        <span aria-hidden="true" className="text-slate-500">
                          ·
                        </span>
                        <span className="text-fuchsia-300 font-semibold inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          Preview Mode
                        </span>
                      </>
                    )}
                  </div>

                  <h3
                    style={{ fontFamily: 'var(--font-display)' }}
                    className="text-xl sm:text-2xl font-bold text-white truncate"
                  >
                    {nameDraft.trim() || save.playerName}
                  </h3>

                  {profileDraft.bio.trim() ? (
                    <p className="text-xs text-slate-200/90 leading-relaxed max-w-md break-words">
                      {profileDraft.bio.trim()}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {profileDraft.petId !== 'none'
                        ? `Companion: ${activePet.name}`
                        : 'Crownfall Duelist · Active Deck Ready'}
                    </p>
                  )}
                </div>
              </div>

              {/* UID + Pet Summary */}
              <div className="flex sm:flex-col items-start sm:items-end justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="min-h-[34px] px-3 rounded-xl bg-black/40 border border-white/15 hover:border-amber-400/50 text-xs font-mono text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{save.playerUid}</span>
                  {uidCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  )}
                </button>
                {profileDraft.petId !== 'none' && (
                  <span className="text-[11px] text-fuchsia-200 font-semibold inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-fuchsia-300" aria-hidden="true" />
                    <span>Pet: {activePet.name}</span>
                  </span>
                )}
              </div>
            </div>

            {/* XP + Stats Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-white/10 items-center">
              <div className="md:col-span-5 space-y-1.5">
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-200">
                  <span>XP {save.xp}</span>
                  <span>{rank.level >= 5 ? 'MAX RANK' : `Next: ${rank.nextXp} XP`}</span>
                </div>
                <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>

              <div className="md:col-span-7 grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl bg-black/30 px-2 py-2">
                  <span className="text-[10px] text-slate-400 block">Wins</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-emerald-300">
                    {save.wins}
                  </span>
                </div>
                <div className="rounded-xl bg-black/30 px-2 py-2">
                  <span className="text-[10px] text-slate-400 block">Win Rate</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-amber-300">
                    {winRate}%
                  </span>
                </div>
                <div className="rounded-xl bg-black/30 px-2 py-2">
                  <span className="text-[10px] text-slate-400 block">Cards</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-sky-300">
                    {discoveredCount}/{CARD_CATALOG.length}
                  </span>
                </div>
                <div className="rounded-xl bg-black/30 px-2 py-2">
                  <span className="text-[10px] text-slate-400 block">Packs</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-white">
                    {save.packsOpened}
                  </span>
                </div>
              </div>
            </div>

            {showcaseCard && (
              <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center gap-4">
                <TradingCard
                  card={showcaseCard}
                  level={save.cardLevels[showcaseCard.id] ?? 1}
                  size="sm"
                  badgeText="FAVORITE"
                />
                <div className="text-center sm:text-left space-y-1">
                  <p className="text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Featured Showcase Card</span>
                  </p>
                  <p className="text-sm font-bold text-white">{showcaseCard.name}</p>
                  <p className="text-xs text-slate-300">
                    {showcaseCard.element} · {showcaseCard.rarity} · Lv.{' '}
                    {save.cardLevels[showcaseCard.id] ?? 1}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Standard Free Section: Display Name */}
          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="profile-name-input" className="text-xs font-bold text-white">
                Display Name (Free for All Players)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {nameDraft.length}/18
              </span>
            </div>
            <input
              id="profile-name-input"
              type="text"
              value={nameDraft}
              maxLength={18}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Enter Duelist name..."
              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] text-sm text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Premium Membership Status / Upgrade CTA */}
          {!isPremium && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-500/15 via-fuchsia-500/15 to-indigo-500/15 border border-amber-400/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-amber-200 inline-flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Premium Profile Features Locked</span>
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  You can preview custom banners, frames, titles, bios, showcase cards, and companion pets like{' '}
                  <strong className="text-fuchsia-200">Astral Kitsune</strong> above. Unlock any Premium Pack (starting at ₹29) to equip &amp; save them!
                </p>
              </div>
              <button
                type="button"
                onClick={onBuyPremium}
                className="min-h-[44px] px-5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-4 h-4" aria-hidden="true" />
                <span>Buy Premium (From ₹29)</span>
              </button>
            </div>
          )}

          {/* Premium Customization Options */}
          <div className="space-y-5">
            {/* 1. Companion Pet Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" aria-hidden="true" />
                  <span>Companion Pet Slot</span>
                </h3>
                {!isPremium && (
                  <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Premium Only</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {COMPANION_PETS.map((pet) => {
                  const selected = profileDraft.petId === pet.id;
                  const locked = pet.premiumOnly && !isPremium;
                  return (
                    <button
                      key={pet.id}
                      type="button"
                      onClick={() => selectPet(pet.id)}
                      className={`rounded-xl border p-3 text-left flex items-center gap-3 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--cf-surface-alt)] border-amber-400 ring-1 ring-amber-400'
                          : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                      }`}
                    >
                      <div className="shrink-0">
                        <CompanionPetArt petId={pet.id} size="md" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-white truncate">{pet.name}</span>
                          {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{pet.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Profile Banners */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-white">Profile Banner Theme</h3>
                {!isPremium && (
                  <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Premium Only</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {PROFILE_BANNERS.map((banner) => {
                  const selected = profileDraft.bannerId === banner.id;
                  const locked = banner.premiumOnly && !isPremium;
                  return (
                    <button
                      key={banner.id}
                      type="button"
                      onClick={() => selectBanner(banner.id)}
                      className={`min-h-[54px] rounded-xl bg-gradient-to-br ${banner.gradientClass} border p-3 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-amber-400 ring-1 ring-amber-400'
                          : `${banner.borderClass} hover:border-white/35`
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-white truncate">{banner.name}</span>
                        {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />}
                      </div>
                      <span className={`text-[10px] ${banner.accentTextClass}`}>
                        {banner.premiumOnly ? 'Premium Style' : 'Standard Free'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Avatar Frames */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-white">Avatar Frame &amp; Glow</h3>
                {!isPremium && (
                  <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Premium Only</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {PROFILE_FRAMES.map((frame) => {
                  const selected = profileDraft.frameId === frame.id;
                  const locked = frame.premiumOnly && !isPremium;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => selectFrame(frame.id)}
                      className={`rounded-xl border p-2.5 flex flex-col items-center gap-2 text-center transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--cf-surface-alt)] border-amber-400 ring-1 ring-amber-400'
                          : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl ${frame.ringClass} ${frame.glowClass}`} />
                      <span className="text-[11px] font-semibold text-white inline-flex items-center gap-1">
                        <span className="truncate">{frame.name}</span>
                        {locked && <Lock className="w-2.5 h-2.5 text-amber-300 shrink-0" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Duelist Title & Custom Bio */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="profile-title-select" className="text-xs font-bold text-white">
                    Duelist Title
                  </label>
                  {!isPremium && (
                    <span className="text-[10px] font-semibold text-amber-300">Premium Titles Locked</span>
                  )}
                </div>
                <select
                  id="profile-title-select"
                  value={profileDraft.title}
                  onChange={(e) => setProfileDraft((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  {PROFILE_TITLES.map((t) => (
                    <option key={t.label} value={t.label}>
                      {t.label}
                      {t.premiumOnly && !isPremium ? ' (Premium)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="profile-bio-input" className="text-xs font-bold text-white">
                    Custom Profile Bio
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {profileDraft.bio.length}/120
                  </span>
                </div>
                <input
                  id="profile-bio-input"
                  type="text"
                  maxLength={120}
                  value={profileDraft.bio}
                  onChange={(e) => setProfileDraft((prev) => ({ ...prev, bio: e.target.value }))}
                  placeholder={isPremium ? 'Write your custom duelist motto...' : 'Preview motto (Premium to save)...'}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* 5. Featured Favorite Card Showcase */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-white">Pin Favorite Showcase Card</h3>
                <div className="flex items-center gap-2">
                  {profileDraft.showcaseCardId && (
                    <button
                      type="button"
                      onClick={() =>
                        setProfileDraft((prev) => ({ ...prev, showcaseCardId: '' }))
                      }
                      className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      Clear Showcase
                    </button>
                  )}
                  {!isPremium && (
                    <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>Premium Only</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={cardSearch}
                  onChange={(e) => setCardSearch(e.target.value)}
                  placeholder="Search cards you own to feature on your profile..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border-strong)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[140px] overflow-y-auto pr-0.5">
                {ownedCards.map((c) => {
                  const active = profileDraft.showcaseCardId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setProfileDraft((prev) => ({
                          ...prev,
                          showcaseCardId: prev.showcaseCardId === c.id ? '' : c.id,
                        }))
                      }
                      className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--cf-surface-alt)] border-amber-400'
                          : 'bg-[var(--cf-surface-deep)] border-[var(--cf-border)] hover:border-white/25'
                      }`}
                    >
                      <p className="text-xs font-bold text-white truncate">{c.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {c.element} · {c.rarity}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Save Footer */}
          <div className="pt-3 border-t border-[var(--cf-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs">
              {savedBanner ? (
                <span className="text-emerald-300 font-semibold inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Profile saved!</span>
                </span>
              ) : draftUsesLockedPremium ? (
                <span className="text-amber-300 font-semibold">
                  Name saves free · Premium styles require Buy Premium to save.
                </span>
              ) : (
                <span className="text-slate-400">Changes update your Profile across Crownfall.</span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {!isPremium && (
                <button
                  type="button"
                  onClick={onBuyPremium}
                  className="min-h-[42px] px-4 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/45 text-fuchsia-200 text-xs font-bold hover:bg-fuchsia-500/30 cursor-pointer whitespace-nowrap"
                >
                  Unlock Premium
                </button>
              )}
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[var(--cf-primary)] text-[var(--cf-primary-text)] text-xs font-bold hover:bg-[var(--cf-primary-hover)] cursor-pointer whitespace-nowrap"
              >
                {isPremium ? 'Save Profile' : 'Save Display Name'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
