export type LegalDocId = 'privacy' | 'terms';

export interface LegalSection {
  id: string;
  number: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  note?: string;
}

export interface LegalDocument {
  id: LegalDocId;
  path: '/privacy' | '/terms';
  title: string;
  subtitle: string;
  summary: string;
  effectiveDate: string;
  lastUpdated: string;
  appName: string;
  contactEmail: string;
  sections: LegalSection[];
}

export const LEGAL_META = {
  appName: 'Crownfall',
  serviceLabel: 'Crownfall Discord Bot & Collectible Card Battler Activity',
  contactEmail: 'lisahere0110@gmail.com',
  effectiveDate: 'December 20, 2026',
  lastUpdated: 'December 20, 2026',
  deletionWindowDays: 30,
  minAge: 13,
} as const;

export const PRIVACY_POLICY_DOC: LegalDocument = {
  id: 'privacy',
  path: '/privacy',
  title: 'Privacy Policy',
  subtitle: `${LEGAL_META.serviceLabel}`,
  summary:
    'This Privacy Policy explains what information Crownfall collects, how we use and store it, when it is shared with service providers, and how any user can request permanent data deletion.',
  effectiveDate: LEGAL_META.effectiveDate,
  lastUpdated: LEGAL_META.lastUpdated,
  appName: LEGAL_META.appName,
  contactEmail: LEGAL_META.contactEmail,
  sections: [
    {
      id: 'information-we-collect',
      number: '01',
      heading: 'Information We Collect',
      paragraphs: [
        'We only collect information required to operate the Crownfall Discord bot, Discord Activity, multiplayer battles, guild systems, and player support. Depending on how you use Crownfall, we may process:',
      ],
      bullets: [
        'Discord Account Identifiers: Your Discord User ID, username, display name, and optional Discord Activity instance identifier.',
        'Server & Command Usage Data: Discord server (guild) IDs where the bot or Activity is used, along with slash command names, timestamps, and basic execution status logs for reliability and abuse prevention.',
        'Gameplay & Guild Records: Your generated Player UID (for example, CF-8K4M9Q), chosen in-game display name, collected cards, deck configurations, virtual coins/shards, quest progress, match outcomes, guild memberships, treasury contributions, war challenges, and war scores.',
        'Support & Moderation Records: Messages, subjects, bug reports, player reports, ban appeals, or optional contact details (such as a Discord tag or email address) you voluntarily submit through the in-app Support Hub or email, plus moderation/admin audit logs when staff review reports or apply enforcement actions.',
      ],
      note: 'Crownfall does not collect private direct messages unrelated to the bot, passwords, Discord account tokens, or payment card numbers.',
    },
    {
      id: 'how-we-use-information',
      number: '02',
      heading: 'How We Use Information',
      paragraphs: [
        'Information collected by Crownfall is used strictly to run, protect, and improve the service:',
      ],
      bullets: [
        'Operate Core Features: Run the Discord bot, launch the Crownfall Activity, execute slash commands, manage card collections, process guild memberships, and run Guild vs Guild wars.',
        'Multiplayer & Live Sync: Match players in real-time duels, broadcast guild war updates, deliver in-game rewards, and sync live game configuration.',
        'Safety & Fair Play: Detect exploits, spam, or rule violations, enforce suspensions or bans, and maintain accountability records for moderation actions.',
        'Support & Deletion Requests: Respond to bug reports, appeals, inquiries, and data access or deletion requests.',
        'Reliability & Maintenance: Monitor error logs and command usage aggregates so we can fix bugs and keep the bot responsive.',
      ],
    },
    {
      id: 'storage-and-retention',
      number: '03',
      heading: 'Whether & Where Information Is Stored',
      paragraphs: [
        'Yes—certain information is stored so your progress, guilds, wars, and support requests persist between sessions. Data is stored across three places depending on its purpose:',
      ],
      bullets: [
        'Your Browser / Device (Local Storage): Personal client preferences, UI settings, and local gameplay save data (such as deck drafts and local progress cache) are stored directly in your browser.',
        'Crownfall Application Server: Active multiplayer rooms, guild rosters, guild treasury/war records, recent match keys, and active moderation/guild application records are stored on the Crownfall backend server.',
        'Cloud Database (Google Firebase Firestore): Live game configuration, card/pack overrides, active bans, player grants, moderation audit logs, submitted support tickets, and guild charter summaries are stored in Google Cloud Firestore.',
      ],
      note: 'We retain data only for as long as needed to provide the service, maintain fair-play records, resolve disputes, or comply with legal obligations. We do NOT sell, rent, or trade personal information to third parties or advertisers.',
    },
    {
      id: 'third-party-services',
      number: '04',
      heading: 'Third-Party Services & Hosting',
      paragraphs: [
        'Crownfall relies on trusted infrastructure providers strictly to deliver the bot and web app. Each provider handles data under its own privacy terms:',
      ],
      bullets: [
        'Discord: Provides bot gateway interactions, slash commands, Activity embedding, and basic Discord user/server identity context.',
        'Google Firebase (Firestore & Authentication): Stores cloud moderation, ticket, and guild summary records and provides administrator Google sign-in.',
        'Hosting Providers: Our web application and backend server run on managed cloud hosting (such as Google Cloud / Render) to serve HTTPS traffic and WebSocket duels.',
      ],
    },
    {
      id: 'data-deletion',
      number: '05',
      heading: 'How to Request Data Deletion',
      paragraphs: [
        `You may request access to, correction of, or permanent deletion of your Crownfall server and cloud records at any time. Once we verify your request, we will process deletion within ${LEGAL_META.deletionWindowDays} days (except where minimal security/abuse logs must briefly remain to enforce active bans or prevent fraud).`,
      ],
      bullets: [
        `Email Request: Send an email to ${LEGAL_META.contactEmail} with the subject "Data Deletion Request — Crownfall" and include your Discord User ID and/or Player UID (shown inside your Profile) so we can locate your records accurately.`,
        'In-App Support Ticket: Open Crownfall, click Support in the footer or mobile bar, and submit a ticket specifying "Data Deletion Request" along with your Discord User ID or Player UID.',
        'Clear Local Device Data: To erase data stored on your own browser or device immediately, clear your browser site storage / cookies for Crownfall.',
      ],
    },
    {
      id: 'security',
      number: '06',
      heading: 'Data Security',
      paragraphs: [
        'We take reasonable technical and organizational measures to protect stored data, including encrypted HTTPS connections, role-restricted Firestore security rules, authenticated administrator endpoints, rate-limiting on support submissions, and audit logging of staff changes.',
        'No online service can guarantee absolute security, so we encourage players never to include passwords, financial credentials, or sensitive personal information in usernames, guild mottos, or support tickets.',
      ],
    },
    {
      id: 'childrens-privacy',
      number: '07',
      heading: "Children's Privacy",
      paragraphs: [
        `Crownfall is intended for users who meet Discord's minimum age requirement (at least ${LEGAL_META.minAge} years old, or the minimum legal age in their jurisdiction). We do not knowingly collect personal information from children below that age. If you believe a child has submitted personal data, please contact us using the details below so we can delete it promptly.`,
      ],
    },
    {
      id: 'changes-and-contact',
      number: '08',
      heading: 'Policy Updates & Contact',
      paragraphs: [
        'We may update this Privacy Policy as Crownfall adds features, adjusts data practices, or meets updated Discord requirements. When changes are made, we will update the "Last Updated" date shown at the top of this page.',
        `For privacy questions, data access, or deletion requests, contact us at ${LEGAL_META.contactEmail} or submit a ticket through the in-app Support Hub.`,
      ],
    },
  ],
};

export const TERMS_OF_SERVICE_DOC: LegalDocument = {
  id: 'terms',
  path: '/terms',
  title: 'Terms of Service',
  subtitle: `${LEGAL_META.serviceLabel}`,
  summary:
    'These Terms of Service govern your access to and use of the Crownfall Discord bot, Discord Activity, and web application. By interacting with Crownfall, you agree to these terms.',
  effectiveDate: LEGAL_META.effectiveDate,
  lastUpdated: LEGAL_META.lastUpdated,
  appName: LEGAL_META.appName,
  contactEmail: LEGAL_META.contactEmail,
  sections: [
    {
      id: 'acceptance-and-eligibility',
      number: '01',
      heading: 'Acceptance of Terms & Eligibility',
      paragraphs: [
        'By inviting, launching, or interacting with the Crownfall Discord bot, Discord Activity, or website, you agree to be bound by these Terms of Service and our Privacy Policy.',
        `You must be at least ${LEGAL_META.minAge} years old (or the minimum age required to use Discord in your country) and must comply with Discord's Terms of Service and Community Guidelines at all times.`,
      ],
    },
    {
      id: 'service-description',
      number: '02',
      heading: 'Use of Crownfall',
      paragraphs: [
        'Crownfall provides a collectible tactical card game, live multiplayer duels, booster pack openings, guild management, guild vs guild wars, and player support tools for personal, non-commercial entertainment.',
        'Server administrators who add the Crownfall bot to a Discord server are responsible for ensuring their members follow these terms and Discord policies when using the bot.',
      ],
    },
    {
      id: 'virtual-items',
      number: '03',
      heading: 'Virtual Cards, Coins & In-Game Items',
      paragraphs: [
        'All digital cards, foils, coins, shards, tokens, guild treasuries, and rankings inside Crownfall are fictional virtual items provided solely for gameplay entertainment:',
      ],
      bullets: [
        'Virtual items have no real-world monetary value and cannot be exchanged, redeemed, or refunded for cash or real-world goods.',
        'Card stats, drop rates, pack costs, event rewards, and guild war rules may be balanced, updated, or retired at any time to keep gameplay fair.',
        'We do not guarantee permanent preservation of any virtual inventory or ranking if a service reset, exploit rollback, or shutdown occurs.',
      ],
    },
    {
      id: 'fair-play-and-conduct',
      number: '04',
      heading: 'Fair Play & Acceptable Use',
      paragraphs: [
        'To keep Crownfall enjoyable and safe for every community, you agree NOT to:',
      ],
      bullets: [
        'Exploit bugs, duplicate rewards, manipulate guild war scoring, or intentionally circumvent card bans or game rules.',
        'Use bots, scripts, macros, scrapers, or unauthorized automation to interact with the bot, APIs, or WebSocket servers.',
        'Attempt to probe, disrupt, overload, reverse engineer, or gain unauthorized access to Crownfall servers, admin panels, or other users’ data.',
        'Submit harassment, hate speech, threats, spam, scams, illegal content, or impersonate staff in player names, guild names, mottos, chat, or support tickets.',
      ],
    },
    {
      id: 'moderation-and-termination',
      number: '05',
      heading: 'Moderation, Suspension & Termination',
      paragraphs: [
        'Crownfall moderators may issue warnings, adjust illegitimate balances, remove offensive guild names/mottos, disband rule-breaking guilds, or temporarily or permanently suspend access to the bot or Activity for violations of these terms or Discord policies.',
        `If you believe a moderation action was made in error, you may submit a Ban Appeal via the in-app Support Hub or email ${LEGAL_META.contactEmail}. You may stop using Crownfall at any time and request data deletion as described in our Privacy Policy.`,
      ],
    },
    {
      id: 'intellectual-property',
      number: '06',
      heading: 'Intellectual Property & User Submissions',
      paragraphs: [
        'All original Crownfall software, card mechanics, interface designs, and branding remain the property of Crownfall and its creators. You may not copy, resell, or redistribute the service without permission.',
        'By creating a player name, guild name, motto, chat message, or support ticket, you grant Crownfall a limited license to display and process that text solely as needed to operate the game and handle support or moderation.',
      ],
    },
    {
      id: 'disclaimers-and-liability',
      number: '07',
      heading: 'Availability, Disclaimers & Liability',
      paragraphs: [
        'Crownfall is provided on an "as is" and "as available" basis without warranties of any kind, whether express or implied. We do not guarantee uninterrupted uptime, error-free operation, or compatibility with every device or network.',
        'To the fullest extent permitted by applicable law, Crownfall and its operators shall not be liable for any indirect, incidental, special, or consequential damages, including loss of virtual items, game progress, or access resulting from outages, updates, or moderation actions.',
      ],
    },
    {
      id: 'changes-and-contact',
      number: '08',
      heading: 'Changes to Terms & Contact',
      paragraphs: [
        'We may revise these Terms of Service from time to time. Continued use of Crownfall after updates are posted on this page constitutes acceptance of the revised terms.',
        `Questions about these Terms of Service can be sent to ${LEGAL_META.contactEmail} or submitted through the in-app Support Hub.`,
      ],
    },
  ],
};

export function getLegalDocument(id: LegalDocId): LegalDocument {
  return id === 'terms' ? TERMS_OF_SERVICE_DOC : PRIVACY_POLICY_DOC;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a standalone, semantic, accessible HTML document for GET /privacy and GET /terms
 * so Discord verification crawlers and non-JS clients receive full HTTP 200 legal prose.
 */
export function renderLegalDocumentHtml(
  id: LegalDocId,
  options?: { staticMode?: boolean }
): string {
  const staticMode = Boolean(options?.staticMode);
  const doc = getLegalDocument(id);
  const otherId: LegalDocId = id === 'privacy' ? 'terms' : 'privacy';
  const otherDoc = getLegalDocument(otherId);
  const privacyHref = staticMode ? './privacy.html' : '/privacy';
  const termsHref = staticMode ? './terms.html' : '/terms';
  const homeHref = staticMode ? './index.html' : '/';
  const otherHref = staticMode ? (otherId === 'privacy' ? './privacy.html' : './terms.html') : otherDoc.path;

  const navLinks = doc.sections
    .map(
      (s) =>
        `<li><a href="#${escapeHtml(s.id)}">${escapeHtml(s.number)}. ${escapeHtml(s.heading)}</a></li>`
    )
    .join('\n');

  const sectionBlocks = doc.sections
    .map((s) => {
      const paras = s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
      const bullets =
        s.bullets && s.bullets.length > 0
          ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('\n')}</ul>`
          : '';
      const note = s.note ? `<p class="note">${escapeHtml(s.note)}</p>` : '';
      return `<section id="${escapeHtml(s.id)}" aria-labelledby="${escapeHtml(s.id)}-heading">
        <h2 id="${escapeHtml(s.id)}-heading"><span class="num">${escapeHtml(s.number)}.</span> ${escapeHtml(s.heading)}</h2>
        ${paras}
        ${bullets}
        ${note}
      </section>`;
    })
    .join('\n');

  const pageTitle = `${doc.title} — ${doc.appName}`;
  const mailtoHref = `mailto:${encodeURIComponent(doc.contactEmail)}?subject=${encodeURIComponent(
    `${doc.appName} ${id === 'privacy' ? 'Privacy / Data Deletion Request' : 'Terms Inquiry'}`
  )}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(doc.summary)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(doc.summary)}" />
  <meta property="og:type" content="website" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Source+Sans+3:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      color-scheme: dark;
      --bg: #0e131d;
      --surface: #151c2a;
      --border: rgba(255, 255, 255, 0.1);
      --text: #e2e8f0;
      --muted: #94a3b8;
      --heading: #f8fafc;
      --accent: #fcd34d;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; background: var(--bg); }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: "Source Sans 3", system-ui, -apple-system, sans-serif;
      font-size: 16px;
      line-height: 1.72;
      letter-spacing: 0.005em;
      -webkit-font-smoothing: antialiased;
    }
    a { color: var(--accent); text-underline-offset: 3px; }
    a:hover { color: #fde68a; }
    header {
      border-bottom: 1px solid var(--border);
      background: rgba(14, 19, 29, 0.94);
    }
    .header-inner {
      max-width: 1080px;
      margin: 0 auto;
      padding: 16px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      flex-wrap: wrap;
    }
    .brand {
      font-family: "Fraunces", Georgia, serif;
      font-size: 1.2rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--heading);
      text-decoration: none;
      white-space: nowrap;
    }
    nav.top-nav {
      display: flex;
      align-items: center;
      gap: 20px;
      font-size: 0.875rem;
    }
    nav.top-nav a {
      color: var(--muted);
      text-decoration: none;
      font-weight: 600;
      white-space: nowrap;
    }
    nav.top-nav a.active,
    nav.top-nav a:hover {
      color: var(--accent);
      text-decoration: underline;
    }
    .back-btn {
      display: inline-flex;
      align-items: center;
      padding: 8px 16px;
      border-radius: 10px;
      border: 1px solid var(--border);
      color: var(--heading);
      text-decoration: none;
      font-size: 0.85rem;
      font-weight: 600;
      white-space: nowrap;
      background: var(--surface);
    }
    .back-btn:hover { border-color: rgba(252, 211, 77, 0.5); color: var(--accent); }
    main {
      max-width: 1080px;
      margin: 0 auto;
      padding: 40px 24px 64px;
    }
    .hero {
      padding-bottom: 28px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 36px;
    }
    .meta {
      font-size: 0.8rem;
      color: var(--muted);
      margin-bottom: 10px;
    }
    h1 {
      font-family: "Fraunces", Georgia, serif;
      font-size: clamp(2rem, 4vw, 2.85rem);
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.12;
      color: var(--heading);
      margin: 0 0 12px;
      text-wrap: balance;
    }
    .lead {
      max-width: 68ch;
      color: #cbd5e1;
      font-size: 1rem;
      margin: 0;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 240px;
      gap: 48px;
      align-items: start;
    }
    article { max-width: 72ch; }
    section {
      padding-bottom: 28px;
      margin-bottom: 28px;
      border-bottom: 1px solid var(--border);
    }
    section:last-of-type { border-bottom: none; }
    h2 {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--heading);
      margin: 0 0 12px;
    }
    h2 .num {
      font-family: "Fraunces", Georgia, serif;
      font-variant-numeric: tabular-nums;
      color: var(--accent);
      font-size: 1.05rem;
      margin-right: 8px;
    }
    p { margin: 0 0 12px; color: #cbd5e1; }
    ul { margin: 8px 0 14px; padding-left: 20px; color: #cbd5e1; }
    li { margin-bottom: 8px; }
    .note {
      margin-top: 14px;
      padding: 14px 16px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      color: #e2e8f0;
      font-size: 0.92rem;
    }
    .contact-bar {
      margin-top: 24px;
      padding: 20px;
      border-radius: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .contact-email {
      font-family: "Source Sans 3", system-ui, -apple-system, sans-serif;
      font-weight: 600;
      font-size: 0.95rem;
      color: var(--accent);
    }
    aside {
      position: sticky;
      top: 24px;
      padding: 18px;
      border-radius: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
    }
    aside h3 {
      margin: 0 0 10px;
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--heading);
    }
    aside ol {
      list-style: none;
      padding: 0;
      margin: 0;
      font-size: 0.82rem;
    }
    aside li { margin-bottom: 6px; }
    aside a { color: var(--muted); text-decoration: none; }
    aside a:hover { color: var(--accent); text-decoration: underline; }
    footer {
      border-top: 1px solid var(--border);
      max-width: 1080px;
      margin: 0 auto;
      padding: 20px 24px 36px;
      font-size: 0.8rem;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
    }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; gap: 28px; }
      aside { position: static; order: -1; }
    }
    @media (prefers-reduced-motion: reduce) {
      html { scroll-behavior: auto; }
    }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <a href="${escapeHtml(homeHref)}" class="brand">${escapeHtml(doc.appName)}</a>
      <nav class="top-nav" aria-label="Legal Documents">
        <a href="${escapeHtml(privacyHref)}"${id === 'privacy' ? ' class="active" aria-current="page"' : ''}>Privacy Policy</a>
        <a href="${escapeHtml(termsHref)}"${id === 'terms' ? ' class="active" aria-current="page"' : ''}>Terms of Service</a>
      </nav>
      <a href="${escapeHtml(homeHref)}" class="back-btn">${staticMode ? 'Legal Home' : 'Back to Game'}</a>
    </div>
  </header>
  <main>
    <div class="hero">
      <div class="meta">${escapeHtml(doc.subtitle)} &middot; Effective ${escapeHtml(doc.effectiveDate)} &middot; Last updated ${escapeHtml(doc.lastUpdated)}</div>
      <h1>${escapeHtml(doc.title)}</h1>
      <p class="lead">${escapeHtml(doc.summary)}</p>
    </div>
    <div class="layout">
      <article>
        ${sectionBlocks}
        <div class="contact-bar">
          <div>
            <div style="font-weight: 700; color: #f8fafc; font-size: 0.95rem;">Contact &amp; Data Deletion</div>
            <div class="contact-email">${escapeHtml(doc.contactEmail)}</div>
          </div>
          <a href="${escapeHtml(mailtoHref)}" class="back-btn">Email Support</a>
        </div>
      </article>
      <aside aria-label="On this page">
        <h3>On this page</h3>
        <ol>${navLinks}</ol>
        <div style="margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border); font-size: 0.82rem;">
          <a href="${escapeHtml(otherHref)}">Read ${escapeHtml(otherDoc.title)}</a>
        </div>
      </aside>
    </div>
  </main>
  <footer>
    <span>${escapeHtml(doc.appName)} &middot; Legal Documentation</span>
    <span>
      <a href="${escapeHtml(privacyHref)}">Privacy Policy</a> &middot;
      <a href="${escapeHtml(termsHref)}">Terms of Service</a> &middot;
      <a href="${escapeHtml(homeHref)}">Home</a>
    </span>
  </footer>
</body>
</html>`;
}
