// Official Crownfall Support Discord server controller for GitHub Actions (zero separate host).
// Strictly locked to OFFICIAL_DISCORD_GUILD_ID. Uses Node.js 20+ built-in fetch (no extra packages).

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DEFAULT_APP_URL =
  'https://ais-pre-jp5zzzotbgzp2zhcim54le-1012668984730.asia-northeast1.run.app';

const PRIVACY_URL = 'https://lisahere0110-max.github.io/Crownfalloffical/docs/privacy.html';
const TERMS_URL = 'https://lisahere0110-max.github.io/Crownfalloffical/docs/terms.html';
const GITHUB_URL = 'https://github.com/lisahere0110-max/Crownfalloffical';

const CHANNEL_HINTS = {
  announces: ['announces', 'announcements', 'announce'],
  latestUpdates: ['latest-updates', 'latestupdates', 'updates'],
  changelog: ['changelog', 'patch-notes', 'changes'],
  gameInfo: ['game-info', 'gameinfo', 'about'],
  officialLinks: ['official-links', 'officiallinks', 'links'],
  rules: ['rules', 'server-rules'],
  features: ['features'],
  upcomingFeatures: ['upcoming-features', 'upcomingfeatures', 'upcoming'],
  gameStatus: ['game-status', 'gamestatus', 'status'],
  developmentRoadmap: ['development-roadmap', 'roadmap'],
  premiumAnnouncements: ['premium-announcements', 'premiumannouncements'],
  premiumBenefits: ['premium-benefits', 'premiumbenefits', 'benefits'],
  premiumPlans: ['premium-plans', 'premiumplans', 'plans'],
  premiumSupport: ['premium-support', 'premiumsupport'],
  premiumMembers: ['premium-members', 'premiummembers', 'members'],
};

const PANEL_TEMPLATES = {
  gameInfo: {
    marker: 'panel:gameInfo',
    title: 'Welcome to Crownfall',
    description:
      'Crownfall is a collectible 3-lane tactical card battler built for Discord Activities and mobile touch play. Collect cards, evolve units mid-battle, open elemental booster packs, join Guild Wars, and duel friends live.',
    color: 0xf59e0b,
    fields: [
      {
        name: 'Core Gameplay',
        value: '3 lanes, Energy growth (2 to 6), Stage 1 & EX evolutions, 20-element advantages.',
        inline: false,
      },
      { name: 'Modes', value: 'Solo AI Bots, Live PvP Room Codes, and 24h Guild Wars.', inline: true },
      { name: 'Progression', value: 'Booster packs, card upgrades (Lv. 1–5), quests, and Guilds.', inline: true },
    ],
  },
  officialLinks: {
    marker: 'panel:officialLinks',
    title: 'Crownfall Official Links',
    description: 'Use only the verified links below for Crownfall legal pages and updates.',
    color: 0x38bdf8,
    fields: [
      { name: 'Privacy Policy', value: `[Read Privacy Policy](${PRIVACY_URL})`, inline: true },
      { name: 'Terms of Service', value: `[Read Terms of Service](${TERMS_URL})`, inline: true },
      { name: 'GitHub Repository', value: `[View Official Repo](${GITHUB_URL})`, inline: false },
    ],
  },
  rules: {
    marker: 'panel:rules',
    title: 'Crownfall Support Server Rules',
    description: 'Please follow these rules to keep our community friendly, fair, and safe.',
    color: 0x10b981,
    fields: [
      { name: '1. Be Respectful', value: 'No harassment, hate speech, personal attacks, or spam.', inline: false },
      { name: '2. Keep It Safe', value: 'Never share passwords, tokens, or payment info publicly.', inline: false },
      { name: '3. Fair Play', value: 'Exploits, win-trading, or staff impersonation are prohibited.', inline: false },
      { name: '4. Discord Terms', value: 'Follow Discord Terms of Service and Community Guidelines.', inline: false },
    ],
  },
  features: {
    marker: 'panel:features',
    title: 'Crownfall Features',
    description: 'Everything playable right now inside Crownfall.',
    color: 0xf59e0b,
    fields: [
      { name: 'Battle & PvP', value: 'Fast 3-lane battles with Solo AI and live PvP room codes.', inline: true },
      { name: 'Pack Opening', value: '8 elemental booster series with pity protection and foil tilt.', inline: true },
      { name: 'Guilds & Wars', value: 'Create or join Guilds, donate funds, and wager in Guild Wars.', inline: false },
      { name: 'Playable Guide', value: 'Name setup, starter ace picker, and interactive starter tasks.', inline: false },
    ],
  },
  upcomingFeatures: {
    marker: 'panel:upcomingFeatures',
    title: 'Upcoming Features',
    description: 'Planned features currently being designed and tested by the Crownfall team.',
    color: 0xa78bfa,
    fields: [
      { name: 'Seasonal Card Drops', value: 'New themed card series and limited-time events.', inline: false },
      { name: 'Deeper Guild Tools', value: 'Expanded Guild rankings and war history highlights.', inline: false },
      { name: 'Balance & Polish', value: 'Ongoing tuning and UI improvements from player feedback.', inline: false },
    ],
  },
  developmentRoadmap: {
    marker: 'panel:developmentRoadmap',
    title: 'Crownfall Development Roadmap',
    description: 'Our phased plan for growing Crownfall with community feedback.',
    color: 0x38bdf8,
    fields: [
      { name: 'Phase 1 · Live', value: 'Core 3-lane battler, packs, binder, live PvP, and legal docs.', inline: false },
      { name: 'Phase 2 · Active', value: 'Guild War wagers, handcrafted fonts, playable guide, and Discord sync.', inline: false },
      { name: 'Phase 3 · Planned', value: 'Ranked seasonal ladders, new expansions, and tournaments.', inline: false },
    ],
  },
  premiumBenefits: {
    marker: 'panel:premiumBenefits',
    title: 'Crownfall Premium Benefits',
    description: 'Supporters unlock exclusive cosmetic identity upgrades across Crownfall.',
    color: 0xe879f9,
    fields: [
      { name: 'Profile Cosmetics', value: 'Custom titles, banners, animated frames, and companion pets.', inline: false },
      { name: 'Pinned Showcase Card', value: 'Feature your favorite card on your Home Hub and PvP profile.', inline: false },
      { name: 'Official Recognition', value: 'Shoutout inside #premium-members when activated.', inline: false },
    ],
  },
  premiumPlans: {
    marker: 'panel:premiumPlans',
    title: 'Crownfall Premium Plans',
    description: 'Premium is activated directly by the Crownfall team via your permanent Player UID.',
    color: 0xfbbf24,
    fields: [
      { name: 'How to Request', value: 'Open **Support → Buy Premium** inside Crownfall with your UID.', inline: false },
      { name: 'Safety Reminder', value: 'Staff will never ask for your password or Discord login token.', inline: false },
    ],
  },
  premiumSupport: {
    marker: 'panel:premiumSupport',
    title: 'Premium Support',
    description: 'Need help with Premium status, UID lookup, or cosmetic perks?',
    color: 0x38bdf8,
    fields: [
      { name: 'In-App Ticket', value: 'Open **Support** inside Crownfall and include your Player UID.', inline: true },
      { name: 'Review', value: 'Staff reply directly via the Crownfall Moderation Console.', inline: true },
    ],
  },
};

function cleanSecret(val) {
  return String(val ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

function isSnowflake(val) {
  return /^\d{17,20}$/.test(val);
}

const SMALL_CAPS_MAP = {
  'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ꜰ': 'f', 'ғ': 'f', 'ɢ': 'g',
  'ʜ': 'h', 'ɪ': 'i', 'ı': 'i', 'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n',
  'ᴏ': 'o', 'ᴘ': 'p', 'ǫ': 'q', 'ꞯ': 'q', 'ʀ': 'r', 'ꜱ': 's', 'ᴛ': 't', 'ᴜ': 'u',
  'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z', 'ℓ': 'l', 'ƒ': 'f',
  'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'n', 'ο': 'o', 'ρ': 'p', 'τ': 't',
  'υ': 'u', 'χ': 'x',
  'а': 'a', 'е': 'e', 'і': 'i', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x',
};

function normalizeChannelName(raw) {
  const folded = String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  let mapped = '';
  for (const ch of folded) {
    mapped += SMALL_CAPS_MAP[ch] ?? ch;
  }
  return mapped
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const token = cleanSecret(process.env.DISCORD_BOT_TOKEN);
const officialGuildId = cleanSecret(process.env.OFFICIAL_DISCORD_GUILD_ID);
const action = cleanSecret(process.env.ACTION || 'status').toLowerCase();
const appUrl = cleanSecret(process.env.CROWNFALL_APP_URL) || DEFAULT_APP_URL;

if (!token) {
  console.error('Missing DISCORD_BOT_TOKEN secret in GitHub repository settings.');
  process.exit(1);
}
if (!isSnowflake(officialGuildId)) {
  console.error('Missing or invalid OFFICIAL_DISCORD_GUILD_ID secret (expected 17–20 digits).');
  process.exit(1);
}

async function discordFetch(endpoint, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${DISCORD_API_BASE}${endpoint}`, {
      method: options.method || 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bot ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    let data = undefined;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!res.ok) {
      const message =
        data && typeof data === 'object' && typeof data.message === 'string'
          ? data.message
          : `HTTP ${res.status}`;
      throw new Error(`Discord API error on ${endpoint}: ${message}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function getBotUserId() {
  const me = await discordFetch('/users/@me');
  return me.id;
}

async function getOfficialChannelsMap() {
  const list = await discordFetch(`/guilds/${officialGuildId}/channels`);
  const allChannels = Array.isArray(list) ? list : [];
  const textChannels = allChannels.filter(
    (ch) => (ch.type === 0 || ch.type === 5) && (!ch.guild_id || ch.guild_id === officialGuildId) && isSnowflake(ch.id)
  );
  console.log(
    `Discord API returned ${allChannels.length} total channels (${textChannels.length} text/announcement).`
  );

  // Match more specific multi-word keys before short single-word keys.
  const entries = Object.entries(CHANNEL_HINTS).sort(
    (a, b) => b[1][0].length - a[1][0].length
  );
  const usedIds = new Set();
  const map = {};

  for (const [key, hints] of entries) {
    const hit = textChannels.find((ch) => {
      if (usedIds.has(ch.id)) return false;
      const norm = normalizeChannelName(ch.name);
      return hints.some((h) => norm === h || norm.endsWith(`-${h}`) || norm.endsWith(h));
    });
    if (hit) {
      map[key] = hit;
      usedIds.add(hit.id);
    }
  }

  for (const [key, hints] of entries) {
    if (map[key]) continue;
    const hit = textChannels.find((ch) => {
      if (usedIds.has(ch.id)) return false;
      const norm = normalizeChannelName(ch.name);
      const compactNorm = norm.replace(/-/g, '');
      return hints.some((h) => {
        const compactHint = h.replace(/-/g, '');
        return norm.includes(h) || (compactHint.length >= 5 && compactNorm.includes(compactHint));
      });
    });
    if (hit) {
      map[key] = hit;
      usedIds.add(hit.id);
    }
  }

  if (Object.keys(map).length === 0) {
    const preview = textChannels
      .slice(0, 30)
      .map((ch) => `"${ch.name}" -> "${normalizeChannelName(ch.name)}"`)
      .join(', ');
    console.log(
      textChannels.length > 0
        ? `Text channels seen (0 matched): ${preview}`
        : `No text/announcement channels returned. Types seen: ${[...new Set(allChannels.map((c) => c.type))].join(', ') || 'none'}`
    );
  }
  return map;
}

async function upsertEmbedByMarker(channelId, botUserId, marker, embed) {
  const recent = await discordFetch(`/channels/${channelId}/messages?limit=30`);
  const existing = (Array.isArray(recent) ? recent : []).find(
    (m) =>
      m.author?.id === botUserId &&
      Array.isArray(m.embeds) &&
      m.embeds.some((e) => typeof e.footer?.text === 'string' && e.footer.text.includes(marker))
  );
  if (existing?.id) {
    await discordFetch(`/channels/${channelId}/messages/${existing.id}`, {
      method: 'PATCH',
      body: { embeds: [embed] },
    });
    return 'edited';
  }
  await discordFetch(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: { embeds: [embed] },
  });
  return 'posted';
}

async function checkAppLiveStatus() {
  const safeBase = appUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const liveRes = await fetch(`${safeBase}/api/live-state`, { signal: controller.signal });
    if (liveRes.ok) {
      const data = await liveRes.json();
      const maint = Boolean(data?.gameConfig?.maintenanceMode);
      return {
        online: !maint,
        maintenance: maint,
        note: maint
          ? String(data?.gameConfig?.maintenanceMessage || 'Scheduled maintenance in progress.')
          : 'Crownfall services are online and responding normally.',
        players: typeof data?.onlineCount === 'number' ? data.onlineCount : null,
      };
    }
  } catch {
    // Fall back to simple HTTP reachability check
  } finally {
    clearTimeout(timer);
  }
  return {
    online: false,
    maintenance: false,
    note: 'Live backend endpoint did not respond during this scheduled check.',
    players: null,
  };
}

async function runStatus(channels, botUserId) {
  const ch = channels.gameStatus;
  if (!ch) {
    throw new Error('Could not find #game-status inside your official server.');
  }
  const health = await checkAppLiveStatus();
  const label = health.maintenance
    ? 'Maintenance Mode'
    : health.online
      ? 'Online & Operational'
      : 'Checking / Offline';
  const color = health.maintenance ? 0xf43f5e : health.online ? 0x10b981 : 0xf59e0b;
  const fields = [{ name: 'Server Health', value: label, inline: true }];
  if (health.players !== null) {
    fields.push({ name: 'Online Players', value: String(health.players), inline: true });
  }
  fields.push({ name: 'Privacy & Terms', value: `[Privacy](${PRIVACY_URL}) · [Terms](${TERMS_URL})`, inline: false });

  const mode = await upsertEmbedByMarker(ch.id, botUserId, 'cf:live-status', {
    title: `Crownfall Live Status — ${label}`,
    description: health.note.slice(0, 400),
    color,
    fields,
    footer: { text: 'Crownfall Official Server · cf:live-status' },
    timestamp: new Date().toISOString(),
  });
  console.log(`Live status ${mode} in #${ch.name}`);
}

async function runPanels(channels, botUserId) {
  let synced = 0;
  for (const [key, tpl] of Object.entries(PANEL_TEMPLATES)) {
    const ch = channels[key];
    if (!ch) {
      console.log(`Skipped ${key}: matching channel not found in official server.`);
      continue;
    }
    const mode = await upsertEmbedByMarker(ch.id, botUserId, tpl.marker, {
      title: tpl.title,
      description: tpl.description,
      color: tpl.color,
      fields: tpl.fields,
      footer: { text: `Crownfall Official Server · ${tpl.marker}` },
      timestamp: new Date().toISOString(),
    });
    synced += 1;
    console.log(`Panel ${key} ${mode} in #${ch.name}`);
  }
  console.log(`Synced ${synced} official panels.`);
  if (synced === 0) {
    throw new Error(
      '0 matching channels were found for panels. Check the "Text channels seen" line above.'
    );
  }
}

async function runAnnouncement(channels) {
  const targetKey = cleanSecret(process.env.ANNOUNCE_CHANNEL || 'announces');
  const allowedKeys = ['announces', 'latestUpdates', 'changelog', 'premiumAnnouncements'];
  if (!allowedKeys.includes(targetKey)) {
    throw new Error(`Invalid target channel "${targetKey}".`);
  }
  const ch = channels[targetKey];
  if (!ch) {
    throw new Error(`Could not find channel "${targetKey}" inside your official server.`);
  }
  const title = cleanSecret(process.env.ANNOUNCE_TITLE).slice(0, 200);
  const version = cleanSecret(process.env.ANNOUNCE_VERSION).slice(0, 40);
  const message = String(process.env.ANNOUNCE_MESSAGE || '').trim().slice(0, 3500);
  if (!title || !message) {
    throw new Error('Title and message are required for announcement action.');
  }
  const color =
    targetKey === 'changelog'
      ? 0x10b981
      : targetKey === 'premiumAnnouncements'
        ? 0xe879f9
        : targetKey === 'latestUpdates'
          ? 0x38bdf8
          : 0xf59e0b;
  await discordFetch(`/channels/${ch.id}/messages`, {
    method: 'POST',
    body: {
      embeds: [
        {
          title: version ? `${title} · ${version}` : title,
          description: message,
          color,
          footer: { text: `Crownfall Support · #${ch.name}` },
          timestamp: new Date().toISOString(),
        },
      ],
    },
  });
  console.log(`Posted announcement to #${ch.name}`);
}

async function runPremium(channels) {
  const ch = channels.premiumMembers;
  if (!ch) {
    throw new Error('Could not find #premium-members inside your official server.');
  }
  const playerName = cleanSecret(process.env.PLAYER_NAME).slice(0, 60);
  const playerUid = cleanSecret(process.env.PLAYER_UID).slice(0, 32) || 'Verified Member';
  if (!playerName) {
    throw new Error('player_name is required for the premium action.');
  }
  await discordFetch(`/channels/${ch.id}/messages`, {
    method: 'POST',
    body: {
      embeds: [
        {
          title: 'New Crownfall Premium Member',
          description: `Welcome **${playerName}** to **Crownfall Premium**. Thank you for supporting Crownfall.`,
          color: 0xe879f9,
          fields: [
            { name: 'Player Name', value: playerName, inline: true },
            { name: 'Crownfall UID', value: playerUid, inline: true },
          ],
          footer: { text: 'Crownfall Official Server' },
          timestamp: new Date().toISOString(),
        },
      ],
    },
  });
  console.log(`Posted Premium shoutout for ${playerName} in #${ch.name}`);
}

async function main() {
  const botUserId = await getBotUserId();
  const channels = await getOfficialChannelsMap();
  console.log(`Verified official server (${officialGuildId}) — found ${Object.keys(channels).length} channels.`);

  if (action === 'status') {
    await runStatus(channels, botUserId);
  } else if (action === 'panels') {
    await runPanels(channels, botUserId);
  } else if (action === 'announcement') {
    await runAnnouncement(channels);
  } else if (action === 'premium') {
    await runPremium(channels);
  } else {
    throw new Error(`Unknown action "${action}".`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
