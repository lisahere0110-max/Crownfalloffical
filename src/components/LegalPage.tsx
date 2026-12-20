import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, LifeBuoy, Mail } from 'lucide-react';
import {
  getLegalDocument,
  type LegalDocId,
} from '../shared/legal';

interface LegalPageProps {
  docId: LegalDocId;
  onNavigateDoc: (nextDoc: LegalDocId) => void;
  onBackToApp: () => void;
  onOpenSupport: () => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  docId,
  onNavigateDoc,
  onBackToApp,
  onOpenSupport,
}) => {
  const [copied, setCopied] = useState(false);
  const doc = getLegalDocument(docId);
  const otherId: LegalDocId = docId === 'privacy' ? 'terms' : 'privacy';
  const otherDoc = getLegalDocument(otherId);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setCopied(false);
  }, [docId]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(doc.contactEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for restricted clipboard contexts (e.g. sandboxed iframes)
      setCopied(false);
    }
  };

  const mailtoHref = `mailto:${encodeURIComponent(doc.contactEmail)}?subject=${encodeURIComponent(
    `${doc.appName} ${docId === 'privacy' ? 'Privacy / Data Deletion Request' : 'Terms Inquiry'}`
  )}`;

  return (
    <div className="min-h-screen w-full bg-[var(--cf-bg)] text-slate-200 flex flex-col">
      {/* Three-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--cf-border)] bg-[var(--cf-bg-nav)] backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBackToApp();
            }}
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-lg font-bold tracking-wide text-[var(--cf-header-accent)] whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            {doc.appName}
          </a>

          <nav aria-label="Legal Documents" className="flex items-center gap-5 sm:gap-7 text-sm">
            <a
              href="/privacy"
              aria-current={docId === 'privacy' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                onNavigateDoc('privacy');
              }}
              className={`font-semibold whitespace-nowrap shrink-0 transition-colors ${
                docId === 'privacy'
                  ? 'text-[var(--cf-header-accent)] underline underline-offset-4'
                  : 'text-slate-300 hover:text-white hover:underline underline-offset-4'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              aria-current={docId === 'terms' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                onNavigateDoc('terms');
              }}
              className={`font-semibold whitespace-nowrap shrink-0 transition-colors ${
                docId === 'terms'
                  ? 'text-[var(--cf-header-accent)] underline underline-offset-4'
                  : 'text-slate-300 hover:text-white hover:underline underline-offset-4'
              }`}
            >
              Terms of Service
            </a>
          </nav>

          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] hover:border-amber-300/50 text-xs sm:text-sm font-semibold text-slate-100 hover:text-amber-200 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Back to Game</span>
            <span className="sm:hidden">Back</span>
          </button>
        </div>
      </header>

      {/* Main Editorial Reading Canvas */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="pb-8 mb-10 border-b border-[var(--cf-border)] space-y-3">
          <p className="text-xs sm:text-[13px] text-slate-400">
            <span>{doc.subtitle}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>Effective {doc.effectiveDate}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>Last updated {doc.lastUpdated}</span>
          </p>
          <h1
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-50 leading-tight"
          >
            {doc.title}
          </h1>
          <p className="max-w-[68ch] text-sm sm:text-base text-slate-300 leading-relaxed">
            {doc.summary}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-10 lg:gap-12 items-start">
          {/* Document Body */}
          <article className="max-w-[72ch] space-y-8">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                className="pb-8 border-b border-[var(--cf-border)] last:border-b-0 scroll-mt-24 space-y-3"
              >
                <h2
                  id={`${section.id}-heading`}
                  className="text-lg sm:text-xl font-bold text-slate-50"
                >
                  <span
                    className="mr-2 text-sm text-[var(--cf-header-accent)] tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {section.number}.
                  </span>
                  {section.heading}
                </h2>

                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="text-[15px] sm:text-base text-slate-300 leading-relaxed"
                  >
                    {paragraph}
                  </p>
                ))}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-2 text-[15px] sm:text-base text-slate-300 leading-relaxed">
                    {section.bullets.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}

                {section.note && (
                  <p className="mt-3 p-4 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] text-sm text-slate-200 leading-relaxed">
                    {section.note}
                  </p>
                )}
              </section>
            ))}

            {/* Contact & Data Deletion Actions */}
            <div className="p-5 sm:p-6 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] space-y-4">
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-slate-50">
                  Contact &amp; Data Deletion Requests
                </h2>
                <p className="text-sm text-slate-300">
                  Email us directly or open a Support Ticket inside Crownfall with your Discord User ID or Player UID.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={mailtoHref}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--cf-primary)] hover:bg-[var(--cf-primary-hover)] text-[var(--cf-primary-text)] text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>Email Support</span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] hover:border-amber-300/50 text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    {copied ? 'Email Copied' : doc.contactEmail}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--cf-surface-deep)] border border-[var(--cf-border)] hover:border-amber-300/50 text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <LifeBuoy className="w-4 h-4" aria-hidden="true" />
                  <span>Open Support Ticket</span>
                </button>
              </div>
            </div>
          </article>

          {/* Sticky Editorial Section Jump-Rail */}
          <aside
            aria-label="On this page"
            className="order-first lg:order-last lg:sticky lg:top-24 p-5 rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] space-y-4"
          >
            <h3 className="text-xs font-bold tracking-wide text-slate-100">
              On this page
            </h3>
            <ol className="space-y-2 text-[13px]">
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-slate-400 hover:text-[var(--cf-header-accent)] transition-colors flex items-start gap-2 leading-snug"
                  >
                    <span
                      className="text-slate-500 tabular-nums shrink-0"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {section.number}.
                    </span>
                    <span>{section.heading}</span>
                  </a>
                </li>
              ))}
            </ol>

            <div className="pt-3 border-t border-[var(--cf-border)]">
              <a
                href={otherDoc.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateDoc(otherId);
                }}
                className="text-[13px] font-semibold text-[var(--cf-header-accent)] hover:underline underline-offset-4"
              >
                Read {otherDoc.title}
              </a>
            </div>
          </aside>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 border-t border-[var(--cf-border)] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <span>
          {doc.appName}
          <span aria-hidden="true" className="mx-2">·</span>
          Public Legal Documentation
        </span>
        <div className="flex items-center gap-2">
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              onNavigateDoc('privacy');
            }}
            className="hover:text-[var(--cf-header-accent)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            Privacy Policy
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              onNavigateDoc('terms');
            }}
            className="hover:text-[var(--cf-header-accent)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            Terms of Service
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBackToApp();
            }}
            className="hover:text-[var(--cf-header-accent)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            Home
          </a>
        </div>
      </footer>
    </div>
  );
};
