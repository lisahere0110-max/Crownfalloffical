import { DiscordSDK } from '@discord/embedded-app-sdk';

export interface DiscordEnvironment {
  inDiscord: boolean;
  instanceId: string | null;
  channelId: string | null;
  discordUserId: string | null;
}

export async function initDiscordActivity(): Promise<DiscordEnvironment> {
  if (typeof window === 'undefined') {
    return { inDiscord: false, instanceId: null, channelId: null, discordUserId: null };
  }

  const params = new URLSearchParams(window.location.search);
  const frameId = params.get('frame_id');
  const paramUserId = params.get('user_id');
  const hostMatch = window.location.hostname.match(/^(\d+)\.discordsays\.com$/i);
  const clientId =
    (import.meta.env.VITE_DISCORD_CLIENT_ID as string | undefined) ||
    params.get('client_id') ||
    hostMatch?.[1];

  if (!frameId) {
    return {
      inDiscord: false,
      instanceId: null,
      channelId: null,
      discordUserId: paramUserId,
    };
  }

  try {
    const sdk = new DiscordSDK(clientId || 'standalone-preview');
    await sdk.ready();
    return {
      inDiscord: true,
      instanceId: sdk.instanceId ?? null,
      channelId: sdk.channelId ?? null,
      discordUserId: paramUserId,
    };
  } catch {
    return {
      inDiscord: Boolean(frameId),
      instanceId: params.get('instance_id'),
      channelId: params.get('channel_id'),
      discordUserId: paramUserId,
    };
  }
}
