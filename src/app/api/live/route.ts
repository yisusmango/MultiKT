import { NextRequest, NextResponse } from 'next/server';
import type { LiveStreamInfo } from '@/types/stream';
import { fetchKickChannelsBySlugs, getBestKickToken } from '@/lib/kick-oauth';
import {
  TWITCH_HELIX_BASE,
  formatTwitchThumbnail,
  getBestTwitchToken,
} from '@/lib/twitch-oauth';

const CHANNEL_PATTERN = /^[a-z0-9_-]{1,50}$/;

function parseChannelList(param: string | null): string[] {
  if (!param) return [];
  return Array.from(
    new Set(
      param
        .split(',')
        .map((s) => s.trim().replace(/^@+/, '').toLowerCase())
        .filter((s) => CHANNEL_PATTERN.test(s))
    )
  ).slice(0, 50);
}

interface HelixStreamRow {
  user_login?: string;
  user_name?: string;
  title?: string;
  game_name?: string;
  viewer_count?: number;
  thumbnail_url?: string;
}

async function fetchLiveTwitchStreams(
  logins: string[],
  request: NextRequest
): Promise<LiveStreamInfo[]> {
  if (logins.length === 0) return [];

  const auth = await getBestTwitchToken(request);
  if (!auth) return [];

  try {
    const params = new URLSearchParams();
    for (const login of logins) {
      params.append('user_login', login);
    }
    params.set('first', String(Math.min(logins.length, 100)));

    const res = await fetch(`${TWITCH_HELIX_BASE}/streams?${params.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        'Client-Id': auth.clientId,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (!res.ok) return [];

    const json = (await res.json().catch(() => null)) as {
      data?: HelixStreamRow[];
    } | null;

    return (Array.isArray(json?.data) ? json.data : [])
      .filter((row): row is HelixStreamRow & { user_login: string } =>
        Boolean(typeof row.user_login === 'string' && row.user_login)
      )
      .map((row) => ({
        platform: 'twitch' as const,
        channel: row.user_login.toLowerCase(),
        displayName: row.user_name || row.user_login,
        title: row.title || '',
        category: row.game_name || '',
        viewerCount: Number(row.viewer_count) || 0,
        ...(formatTwitchThumbnail(row.thumbnail_url)
          ? { thumbnailUrl: formatTwitchThumbnail(row.thumbnail_url) }
          : {}),
        isLive: true,
      }));
  } catch {
    return [];
  }
}

async function fetchLiveKickStreams(
  slugs: string[],
  request: NextRequest
): Promise<LiveStreamInfo[]> {
  if (slugs.length === 0) return [];

  const token = await getBestKickToken(request);
  if (!token) return [];

  const channels = await fetchKickChannelsBySlugs(slugs, token);
  return channels.filter((ch) => ch.isLive);
}

export async function GET(request: NextRequest) {
  const kickSlugs = parseChannelList(request.nextUrl.searchParams.get('kick'));
  const twitchLogins = parseChannelList(
    request.nextUrl.searchParams.get('twitch')
  );

  const [kickStreams, twitchStreams] = await Promise.all([
    fetchLiveKickStreams(kickSlugs, request),
    fetchLiveTwitchStreams(twitchLogins, request),
  ]);

  const streams = [...kickStreams, ...twitchStreams].sort(
    (a, b) => b.viewerCount - a.viewerCount
  );

  return NextResponse.json({ streams });
}
