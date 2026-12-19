import React, { useState } from 'react';
import { X, Smartphone, Copy, Check } from 'lucide-react';

interface DiscordGuideModalProps {
  open: boolean;
  inDiscord: boolean;
  onClose: () => void;
}

export const DiscordGuideModal: React.FC<DiscordGuideModalProps> = ({
  open,
  inDiscord,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = () => {
    if (!originUrl) return;
    navigator.clipboard?.writeText(originUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Launch on Discord at zero cost"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                style={{ fontFamily: 'var(--font-display)' }}
                className="text-lg font-bold text-white"
              >
                Launch as a Discord Activity
              </h2>
              <p className="text-xs text-slate-400">
                {inDiscord
                  ? 'Running inside Discord Activity'
                  : 'Discord Embedded App SDK & WebSocket Ready'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--cf-surface-alt)] text-slate-200 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {originUrl && (
          <div className="rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Current App Origin
              </p>
              <p className="text-xs font-mono text-sky-300 truncate">{originUrl}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[34px] px-2.5 rounded-lg bg-[var(--cf-surface-alt)] border border-[var(--cf-border)] text-xs font-semibold text-white hover:bg-[var(--cf-surface-hover)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy URL</span>
                </>
              )}
            </button>
          </div>
        )}

        <ol className="space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed list-decimal list-inside">
          <li>
            <strong className="text-white">Publish the app</strong> to get your permanent public
            HTTPS URL (or deploy via GitHub to Render/Koyeb running{' '}
            <code className="text-sky-300">npm start</code> on port 3000).
          </li>
          <li>
            Open <strong className="text-white">discord.com/developers/applications</strong>, create
            an application, and turn on <strong className="text-white">Activities</strong>.
          </li>
          <li>
            Under <strong className="text-white">URL Mappings</strong>, map root{' '}
            <code className="text-sky-300">/</code> to your published HTTPS URL (without{' '}
            <code className="text-slate-400">https://</code>).
          </li>
          <li>
            Enable <strong className="text-white">Developer Mode</strong> in Discord
            (Settings → Advanced) and launch Crownfall from the Activities shelf in any voice
            channel or DM!
          </li>
        </ol>
      </div>
    </div>
  );
};
