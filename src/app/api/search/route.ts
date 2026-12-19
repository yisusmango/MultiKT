import { NextRequest, NextResponse } from 'next/server';
import type { SearchChannelResult } from '@/types/stream';
import {
  fetchKickChannelsBySlugs,
  fetchTopKickLivestreams,
  getBestKickToken,
} from '@/lib/kick-oauth';
import { TWITCH_HELIX_BASE, getBestTwitchToken } from '@/lib/twitch-oauth';

const MAX_RESULTS = 8;
const SLUG_PATTERN = /^[a-z0-9_-]{1,50}$/;

interface HelixSearchChannelRow {
  broadcaster_login?: string;
  display_name?: string;
  is_live?: boolean;
  title?: string;
  game_name?: string;
  thumbnail_url?: string;
}

async function searchTwitchChannels(
  query: string,
  request: NextRequest
): Promise<SearchChannelResult[]> {
  const auth = await getBestTwitchToken(request);
  if (!auth) return [];

  try {
    const res = await fetch(
      `${TWITCH_HELIX_BASE}/search/channels?query=${encodeURIComponent(query)}&first=${MAX_RESULTS}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Client-Id': auth.clientId,
          Accept: 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!res.ok) return [];

    const json = (await res.json().catch(() => null)) as {
      data?: HelixSearchChannelRow[];
    } | null;

    const results: SearchChannelResult[] = (
      Array.isArray(json?.data) ? json.data : []
    )
      .filter((row): row is HelixSearchChannelRow & { broadcaster_login: string } =>
        Boolean(typeof row.broadcaster_login === 'string' && row.broadcaster_login)
      )
      .map((row) => ({
        platform: 'twitch' as const,
        channel: row.broadcaster_login.toLowerCase(),
        displayName: row.display_name || row.broadcaster_login,
        isLive: Boolean(row.is_live),
        ...(row.title ? { title: row.title } : {}),
        ...(row.game_name ? { category: row.game_name } : {}),
        ...(row.thumbnail_url ? { avatarUrl: row.thumbnail_url } : {}),
      }));

    return results.sort((a, b) => Number(b.isLive) - Number(a.isLive));
  } catch {
    return [];
  }
}

async function searchKickChannels(
  query: string,
  request: NextRequest
): Promise<SearchChannelResult[]> {
  const token = await getBestKickToken(request);
  if (!token) return [];

  const lowerQ = query.toLowerCase();
  const slugCandidate = lowerQ.replace(/^@+/, '');

  const [exactMatches, topLivestreams] = await Promise.all([
    SLUG_PATTERN.test(slugCandidate)
      ? fetchKickChannelsBySlugs([slugCandidate], token)
      : Promise.resolve([]),
    fetchTopKickLivestreams(token),
  ]);

  const byChannel = new Map<string, SearchChannelResult>();

  const upsert = (item: SearchChannelResult) => {
    const existing = byChannel.get(item.channel);
    if (!existing) {
      byChannel.set(item.channel, item);
      return;
    }
    byChannel.set(item.channel, {
      ...existing,
      ...item,
      isLive: existing.isLive || item.isLive,
      viewerCount: Math.max(existing.viewerCount ?? 0, item.viewerCount ?? 0) || undefined,
      avatarUrl: existing.avatarUrl || item.avatarUrl,
      title: existing.title || item.title,
      category: existing.category || item.category,
    });
  };

  for (const ch of exactMatches) {
    upsert({
      platform: 'kick',
      channel: ch.channel,
      displayName: ch.displayName,
      isLive: ch.isLive,
      ...(ch.title ? { title: ch.title } : {}),
      ...(ch.category ? { category: ch.category } : {}),
      ...(ch.isLive ? { viewerCount: ch.viewerCount } : {}),
      ...(ch.avatarUrl ? { avatarUrl: ch.avatarUrl } : {}),
    });
  }

  for (const stream of topLivestreams) {
    const matches =
      stream.channel.toLowerCase().includes(lowerQ) ||
      stream.displayName.toLowerCase().includes(lowerQ) ||
      stream.title.toLowerCase().includes(lowerQ);

    if (matches) {
      upsert({
        platform: 'kick',
        channel: stream.channel,
        displayName: stream.displayName,
        isLive: true,
        ...(stream.title ? { title: stream.title } : {}),
        ...(stream.category ? { category: stream.category } : {}),
        viewerCount: stream.viewerCount,
        ...(stream.avatarUrl ? { avatarUrl: stream.avatarUrl } : {}),
      });
    }
  }

  return Array.from(byChannel.values())
    .sort((a, b) => {
      if (a.isLive !== b.isLive) {
        return Number(b.isLive) - Number(a.isLive);
      }
      return (b.viewerCount ?? 0) - (a.viewerCount ?? 0);
    })
    .slice(0, MAX_RESULTS);
}

export async function GET(request: NextRequest) {
  const platform = request.nextUrl.searchParams.get('platform');
  const rawQuery = request.nextUrl.searchParams.get('q') ?? '';
  const query = rawQuery.trim().slice(0, 50);

  if (query.length < 2 || (platform !== 'kick' && platform !== 'twitch')) {
    return NextResponse.json({ results: [] as SearchChannelResult[] });
  }

  const results =
    platform === 'twitch'
      ? await searchTwitchChannels(query, request)
      : await searchKickChannels(query, request);

  return NextResponse.json({ results });
}
