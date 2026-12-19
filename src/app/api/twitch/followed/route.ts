import { NextRequest, NextResponse } from 'next/server';
import type { LiveStreamInfo } from '@/types/stream';
import {
  TWITCH_HELIX_BASE,
  clearTwitchAuthCookies,
  fetchTwitchCurrentUser,
  formatTwitchThumbnail,
  isTwitchOAuthConfigured,
  resolveValidTwitchAuth,
  setTwitchAuthCookies,
} from '@/lib/twitch-oauth';

interface HelixStreamItem {
  user_login?: string;
  user_name?: string;
  title?: string;
  game_name?: string;
  viewer_count?: number;
  thumbnail_url?: string;
}

export async function GET(request: NextRequest) {
  if (!isTwitchOAuthConfigured()) {
    return NextResponse.json(
      { streams: [] as LiveStreamInfo[], error: 'Twitch OAuth is not configured.' },
      { status: 503 }
    );
  }

  const auth = await resolveValidTwitchAuth(request);
  if (!auth) {
    return NextResponse.json(
      { streams: [] as LiveStreamInfo[], error: 'Not authenticated with Twitch.' },
      { status: 401 }
    );
  }

  let user = auth.user;
  if (!user) {
    user =
      (await fetchTwitchCurrentUser(auth.accessToken, auth.clientId)) ??
      undefined;
  }

  if (!user) {
    const res = NextResponse.json(
      { streams: [] as LiveStreamInfo[], error: 'Could not resolve Twitch user.' },
      { status: 401 }
    );
    clearTwitchAuthCookies(res);
    return res;
  }

  try {
    const helixRes = await fetch(
      `${TWITCH_HELIX_BASE}/streams/followed?user_id=${encodeURIComponent(user.id)}&first=50`,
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

    if (helixRes.status === 401) {
      const res = NextResponse.json(
        { streams: [] as LiveStreamInfo[], error: 'Twitch session expired.' },
        { status: 401 }
      );
      clearTwitchAuthCookies(res);
      return res;
    }

    if (!helixRes.ok) {
      return NextResponse.json(
        { streams: [] as LiveStreamInfo[] },
        { status: 502 }
      );
    }

    const json = (await helixRes.json().catch(() => null)) as {
      data?: HelixStreamItem[];
    } | null;

    const streams: LiveStreamInfo[] = (Array.isArray(json?.data) ? json.data : [])
      .filter((item): item is HelixStreamItem & { user_login: string } =>
        Boolean(typeof item.user_login === 'string' && item.user_login)
      )
      .map((item) => ({
        platform: 'twitch' as const,
        channel: item.user_login.toLowerCase(),
        displayName: item.user_name || item.user_login,
        title: item.title || '',
        category: item.game_name || '',
        viewerCount: Number(item.viewer_count) || 0,
        ...(formatTwitchThumbnail(item.thumbnail_url)
          ? { thumbnailUrl: formatTwitchThumbnail(item.thumbnail_url) }
          : {}),
        isLive: true,
        isFollowed: true,
      }));

    const response = NextResponse.json({ streams });
    if (auth.refreshedTokens) {
      setTwitchAuthCookies(response, auth.refreshedTokens, user);
    }
    return response;
  } catch {
    return NextResponse.json({ streams: [] as LiveStreamInfo[] });
  }
}
