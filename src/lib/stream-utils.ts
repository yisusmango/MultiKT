import type { Platform, StreamChannel } from '@/types/stream';

const CHANNEL_PATTERN = /^[a-zA-Z0-9_-]{1,50}$/;

function sanitizeChannel(raw: string): string | null {
  const cleaned = raw.trim().replace(/^@+/, '').replace(/\/+$/, '');
  if (!cleaned || !CHANNEL_PATTERN.test(cleaned)) {
    return null;
  }
  return cleaned.toLowerCase();
}

function createStreamChannel(platform: Platform, rawChannel: string): StreamChannel | null {
  const channel = sanitizeChannel(rawChannel);
  if (!channel) {
    return null;
  }
  return {
    id: `${platform}:${channel}`,
    platform,
    channel,
  };
}

/**
 * Parses a user-entered stream reference into a normalized StreamChannel.
 * Supports:
 * - Full or partial URLs: `kick.com/user`, `https://twitch.tv/user`, `player.kick.com/user`, `player.twitch.tv/?channel=user`
 * - Platform-prefixed tokens: `kick:user`, `twitch:user`
 * - Plain channel names: `user` (uses `defaultPlatform`, defaulting to `'twitch'`)
 */
export function parseStreamInput(
  input: string,
  defaultPlatform: Platform = 'twitch'
): StreamChannel | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  // Match Kick URLs: kick.com/<channel>, www.kick.com/<channel>, player.kick.com/<channel>
  const kickUrlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.|player\.)?kick\.com\/([^/?#\s]+)/i
  );
  if (kickUrlMatch?.[1]) {
    return createStreamChannel('kick', kickUrlMatch[1]);
  }

  // Match Twitch player URLs: player.twitch.tv/?channel=<channel>
  const twitchPlayerMatch = trimmed.match(
    /^(?:https?:\/\/)?player\.twitch\.tv\/\?[^#\s]*\bchannel=([^&#\s]+)/i
  );
  if (twitchPlayerMatch?.[1]) {
    return createStreamChannel('twitch', decodeURIComponent(twitchPlayerMatch[1]));
  }

  // Match Twitch URLs: twitch.tv/<channel>, twitch.tv/popout/<channel>/chat, twitch.tv/embed/<channel>/chat
  const twitchUrlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/(?:(?:popout|embed)\/)?([^/?#\s]+)/i
  );
  if (twitchUrlMatch?.[1]) {
    return createStreamChannel('twitch', twitchUrlMatch[1]);
  }

  // Match explicit platform prefix: kick:<channel> or twitch:<channel>
  const prefixMatch = trimmed.match(/^(kick|twitch)\s*:\s*(.+)$/i);
  if (prefixMatch?.[1] && prefixMatch[2]) {
    const platform = prefixMatch[1].toLowerCase() as Platform;
    return createStreamChannel(platform, prefixMatch[2]);
  }

  // Fallback to plain username using defaultPlatform
  return createStreamChannel(defaultPlatform, trimmed);
}

/**
 * Builds the iframe player embed URL for a Kick or Twitch stream.
 */
export function getPlayerEmbedUrl(stream: StreamChannel, parentHost: string): string {
  const encodedChannel = encodeURIComponent(stream.channel);
  if (stream.platform === 'kick') {
    return `https://player.kick.com/${encodedChannel}?autoplay=true&muted=true`;
  }
  const encodedParent = encodeURIComponent(parentHost);
  return `https://player.twitch.tv/?channel=${encodedChannel}&parent=${encodedParent}&muted=true&autoplay=true`;
}

/**
 * Builds the iframe chat embed URL for a Kick or Twitch stream.
 */
export function getChatEmbedUrl(stream: StreamChannel, parentHost: string): string {
  const encodedChannel = encodeURIComponent(stream.channel);
  if (stream.platform === 'kick') {
    return `https://kick.com/popout/${encodedChannel}/chat`;
  }
  const encodedParent = encodeURIComponent(parentHost);
  return `https://www.twitch.tv/embed/${encodedChannel}/chat?parent=${encodedParent}&darkpopout`;
}

/**
 * Builds the popout chat URL for opening a channel's live chat in a standalone window.
 */
export function getChatPopoutUrl(stream: StreamChannel): string {
  const encodedChannel = encodeURIComponent(stream.channel);
  if (stream.platform === 'kick') {
    return `https://kick.com/popout/${encodedChannel}/chat`;
  }
  return `https://www.twitch.tv/popout/${encodedChannel}/chat?darkpopout`;
}

/**
 * Serializes a list of streams into a compact comma-separated query value (`platform:channel`).
 */
export function serializeStreams(streams: StreamChannel[]): string {
  return streams
    .map((stream) => `${stream.platform}:${stream.channel.toLowerCase()}`)
    .join(',');
}

/**
 * Deserializes a comma-separated query parameter into deduplicated, valid StreamChannel entries.
 */
export function deserializeStreams(param: string | null): StreamChannel[] {
  if (!param) {
    return [];
  }

  const seen = new Set<string>();
  const result: StreamChannel[] = [];

  for (const rawEntry of param.split(',')) {
    const parsed = parseStreamInput(rawEntry);
    if (parsed && !seen.has(parsed.id)) {
      seen.add(parsed.id);
      result.push(parsed);
    }
  }

  return result;
}

/**
 * Returns the external web URL for opening a channel directly on Kick or Twitch.
 */
export function getExternalChannelUrl(stream: StreamChannel): string {
  const encodedChannel = encodeURIComponent(stream.channel);
  if (stream.platform === 'kick') {
    return `https://kick.com/${encodedChannel}`;
  }
  return `https://twitch.tv/${encodedChannel}`;
}
