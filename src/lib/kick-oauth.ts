import crypto from 'crypto';
import type { NextRequest, NextResponse } from 'next/server';
import type { LiveStreamInfo } from '@/types/stream';

export const KICK_AUTHORIZE_URL = 'https://id.kick.com/oauth/authorize';
export const KICK_TOKEN_URL = 'https://id.kick.com/oauth/token';
export const KICK_API_BASE = 'https://api.kick.com/public/v1';
export const KICK_SCOPES = 'user:read channel:read chat:write';

export const COOKIE_OAUTH_STATE = 'kick_oauth_state';
export const COOKIE_OAUTH_VERIFIER = 'kick_oauth_verifier';
export const COOKIE_OAUTH_RETURN_TO = 'kick_oauth_return_to';

export const COOKIE_ACCESS_TOKEN = 'kick_access_token';
export const COOKIE_REFRESH_TOKEN = 'kick_refresh_token';
export const COOKIE_EXPIRES_AT = 'kick_expires_at';
export const COOKIE_USER = 'kick_user';

const OAUTH_TEMP_MAX_AGE = 60 * 10; // 10 minutes
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const EXPIRY_BUFFER_MS = 60 * 1000; // 1 minute buffer before refreshing

export interface KickUser {
  user_id: number;
  name: string;
  profile_picture?: string;
}

export interface KickSession {
  configured: boolean;
  authenticated: boolean;
  user?: KickUser;
}

export interface KickTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

export function isKickOAuthConfigured(): boolean {
  return Boolean(
    process.env.KICK_CLIENT_ID?.trim() && process.env.KICK_CLIENT_SECRET?.trim()
  );
}

export function getKickClientConfig(requestOrigin: string): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} | null {
  const clientId = process.env.KICK_CLIENT_ID?.trim();
  const clientSecret = process.env.KICK_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }
  const redirectUri =
    process.env.KICK_REDIRECT_URI?.trim() ||
    `${requestOrigin}/api/auth/kick/callback`;
  return { clientId, clientSecret, redirectUri };
}

/**
 * Allows only relative internal paths starting with `/` (never `//` or backslashes)
 * to prevent open redirect vulnerabilities.
 */
export function sanitizeReturnTo(raw: string | null): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return '/';
  }
  return trimmed;
}

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function generateOAuthState(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function baseCookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    ...(maxAge !== undefined ? { maxAge } : {}),
  };
}

export function setOAuthTempCookies(
  response: NextResponse,
  params: { state: string; codeVerifier: string; returnTo: string }
): void {
  const opts = baseCookieOptions(OAUTH_TEMP_MAX_AGE);
  response.cookies.set(COOKIE_OAUTH_STATE, params.state, opts);
  response.cookies.set(COOKIE_OAUTH_VERIFIER, params.codeVerifier, opts);
  response.cookies.set(COOKIE_OAUTH_RETURN_TO, params.returnTo, opts);
}

export function clearOAuthTempCookies(response: NextResponse): void {
  const opts = baseCookieOptions(0);
  response.cookies.set(COOKIE_OAUTH_STATE, '', opts);
  response.cookies.set(COOKIE_OAUTH_VERIFIER, '', opts);
  response.cookies.set(COOKIE_OAUTH_RETURN_TO, '', opts);
}

export function setAuthCookies(
  response: NextResponse,
  tokens: KickTokenResponse,
  user?: KickUser
): void {
  const expiresInSec =
    typeof tokens.expires_in === 'number' && tokens.expires_in > 0
      ? tokens.expires_in
      : 3600;
  const expiresAtMs = Date.now() + expiresInSec * 1000;

  response.cookies.set(
    COOKIE_ACCESS_TOKEN,
    tokens.access_token,
    baseCookieOptions(Math.max(expiresInSec, 60))
  );
  response.cookies.set(
    COOKIE_EXPIRES_AT,
    String(expiresAtMs),
    baseCookieOptions(SESSION_MAX_AGE)
  );

  if (tokens.refresh_token) {
    response.cookies.set(
      COOKIE_REFRESH_TOKEN,
      tokens.refresh_token,
      baseCookieOptions(SESSION_MAX_AGE)
    );
  }

  if (user) {
    response.cookies.set(
      COOKIE_USER,
      JSON.stringify(user),
      baseCookieOptions(SESSION_MAX_AGE)
    );
  }
}

export function clearAuthCookies(response: NextResponse): void {
  const opts = baseCookieOptions(0);
  response.cookies.set(COOKIE_ACCESS_TOKEN, '', opts);
  response.cookies.set(COOKIE_REFRESH_TOKEN, '', opts);
  response.cookies.set(COOKIE_EXPIRES_AT, '', opts);
  response.cookies.set(COOKIE_USER, '', opts);
}

export function parseUserCookie(raw: string | undefined): KickUser | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<KickUser>;
    if (typeof parsed.user_id === 'number' && typeof parsed.name === 'string') {
      return {
        user_id: parsed.user_id,
        name: parsed.name,
        ...(typeof parsed.profile_picture === 'string' && parsed.profile_picture
          ? { profile_picture: parsed.profile_picture }
          : {}),
      };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<KickTokenResponse> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: params.codeVerifier,
  });

  const res = await fetch(KICK_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Kick token exchange failed (${res.status}): ${errorText}`);
  }

  const data = (await res.json()) as KickTokenResponse;
  if (!data.access_token) {
    throw new Error('Kick token response missing access_token');
  }
  return data;
}

export async function refreshKickTokens(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<KickTokenResponse> {
  const body = new URLSearchParams({
    refresh_token: params.refreshToken,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: 'refresh_token',
  });

  const res = await fetch(KICK_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Kick token refresh failed (${res.status}): ${errorText}`);
  }

  const data = (await res.json()) as KickTokenResponse;
  if (!data.access_token) {
    throw new Error('Kick refresh response missing access_token');
  }
  return data;
}

export async function fetchKickCurrentUser(
  accessToken: string
): Promise<KickUser | null> {
  const res = await fetch(`${KICK_API_BASE}/users`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    return null;
  }

  const json = (await res.json().catch(() => null)) as {
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  } | null;

  const entry = Array.isArray(json?.data)
    ? json.data[0]
    : json?.data && typeof json.data === 'object'
      ? json.data
      : null;

  if (!entry) return null;

  const userId = Number(entry.user_id);
  const name = typeof entry.name === 'string' ? entry.name : '';
  if (!Number.isFinite(userId) || !name) {
    return null;
  }

  const profilePicture =
    typeof entry.profile_picture === 'string' && entry.profile_picture
      ? entry.profile_picture
      : undefined;

  return {
    user_id: userId,
    name,
    ...(profilePicture ? { profile_picture: profilePicture } : {}),
  };
}

export interface ResolvedKickAuth {
  accessToken: string;
  user?: KickUser;
  refreshedTokens?: KickTokenResponse;
  refreshedUser?: KickUser;
}

/**
 * Resolves a valid Kick access token from request cookies, automatically
 * refreshing via `refresh_token` if expired and OAuth is configured.
 */
export async function resolveValidKickAuth(
  request: NextRequest
): Promise<ResolvedKickAuth | null> {
  const accessToken = request.cookies.get(COOKIE_ACCESS_TOKEN)?.value;
  const refreshToken = request.cookies.get(COOKIE_REFRESH_TOKEN)?.value;
  const expiresAtRaw = request.cookies.get(COOKIE_EXPIRES_AT)?.value;
  const cachedUser = parseUserCookie(request.cookies.get(COOKIE_USER)?.value);

  const expiresAt = expiresAtRaw ? Number(expiresAtRaw) : 0;
  const isExpired =
    !accessToken || !expiresAt || Date.now() + EXPIRY_BUFFER_MS >= expiresAt;

  if (!isExpired && accessToken) {
    return {
      accessToken,
      user: cachedUser,
    };
  }

  if (!refreshToken) {
    return null;
  }

  const config = getKickClientConfig(request.nextUrl.origin);
  if (!config) {
    return null;
  }

  try {
    const refreshedTokens = await refreshKickTokens({
      refreshToken,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
    });

    const user =
      cachedUser ?? (await fetchKickCurrentUser(refreshedTokens.access_token)) ?? undefined;

    return {
      accessToken: refreshedTokens.access_token,
      user,
      refreshedTokens,
      refreshedUser: user,
    };
  } catch {
    return null;
  }
}

interface CachedKickAppToken {
  accessToken: string;
  expiresAt: number;
}

interface CachedKickLivestreams {
  streams: LiveStreamInfo[];
  expiresAt: number;
}

const KICK_APP_TOKEN_BUFFER_MS = 5 * 60 * 1000; // 5 minutes
const KICK_TOP_LIVESTREAMS_TTL_MS = 45 * 1000; // 45 seconds

let cachedKickAppToken: CachedKickAppToken | null = null;
let cachedTopKickLivestreams: CachedKickLivestreams | null = null;

/**
 * Fetches and caches an in-memory Kick App Access Token (`client_credentials`).
 */
export async function getKickAppToken(): Promise<string | null> {
  const clientId = process.env.KICK_CLIENT_ID?.trim();
  const clientSecret = process.env.KICK_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }

  if (
    cachedKickAppToken &&
    Date.now() + KICK_APP_TOKEN_BUFFER_MS < cachedKickAppToken.expiresAt
  ) {
    return cachedKickAppToken.accessToken;
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    });

    const res = await fetch(KICK_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      cache: 'no-store',
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json().catch(() => null)) as KickTokenResponse | null;
    if (!data?.access_token) {
      return null;
    }

    const expiresInSec =
      typeof data.expires_in === 'number' && data.expires_in > 0
        ? data.expires_in
        : 3600;

    cachedKickAppToken = {
      accessToken: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
    };

    return data.access_token;
  } catch {
    return null;
  }
}

/**
 * Returns the best available Kick Bearer token: prefers a valid user session
 * token from cookies and falls back to the cached Kick App Access Token.
 */
export async function getBestKickToken(
  request?: NextRequest
): Promise<string | null> {
  if (request) {
    const userAuth = await resolveValidKickAuth(request);
    if (userAuth?.accessToken) {
      return userAuth.accessToken;
    }
  }
  return getKickAppToken();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function mapKickChannelRecord(entry: Record<string, unknown>): LiveStreamInfo | null {
  const streamObj = asRecord(entry.stream);
  const categoryObj = asRecord(entry.category);
  const userObj = asRecord(entry.user);

  const slugRaw =
    (typeof entry.slug === 'string' && entry.slug) ||
    (typeof userObj?.username === 'string' && userObj.username) ||
    '';
  const channel = slugRaw.trim().toLowerCase();
  if (!channel) return null;

  const displayName =
    (typeof userObj?.username === 'string' && userObj.username) ||
    (typeof entry.slug === 'string' && entry.slug) ||
    channel;

  const isLive = Boolean(streamObj?.is_live);
  const title =
    (typeof entry.stream_title === 'string' && entry.stream_title) ||
    (typeof streamObj?.title === 'string' && streamObj.title) ||
    '';
  const category =
    (typeof categoryObj?.name === 'string' && categoryObj.name) || '';
  const viewerCount = Number(streamObj?.viewer_count) || 0;

  const thumbnailUrl =
    (typeof streamObj?.thumbnail === 'string' && streamObj.thumbnail) ||
    (typeof entry.banner_picture === 'string' && entry.banner_picture) ||
    undefined;

  const avatarUrl =
    (typeof userObj?.profile_picture === 'string' && userObj.profile_picture) ||
    (typeof entry.profile_picture === 'string' && entry.profile_picture) ||
    undefined;

  return {
    platform: 'kick',
    channel,
    displayName,
    title,
    category,
    viewerCount,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    isLive,
  };
}

function mapKickLivestreamRecord(
  entry: Record<string, unknown>
): LiveStreamInfo | null {
  const categoryObj = asRecord(entry.category);
  const channelObj = asRecord(entry.channel);
  const userObj = asRecord(entry.user);

  const slugRaw =
    (typeof entry.slug === 'string' && entry.slug) ||
    (typeof channelObj?.slug === 'string' && channelObj.slug) ||
    (typeof userObj?.username === 'string' && userObj.username) ||
    '';
  const channel = slugRaw.trim().toLowerCase();
  if (!channel) return null;

  const displayName =
    (typeof userObj?.username === 'string' && userObj.username) ||
    (typeof entry.slug === 'string' && entry.slug) ||
    channel;

  const title =
    (typeof entry.stream_title === 'string' && entry.stream_title) ||
    (typeof entry.session_title === 'string' && entry.session_title) ||
    '';
  const category =
    (typeof categoryObj?.name === 'string' && categoryObj.name) || '';
  const viewerCount = Number(entry.viewer_count) || 0;

  const thumbnailUrl =
    (typeof entry.thumbnail === 'string' && entry.thumbnail) ||
    (typeof asRecord(entry.thumbnail)?.url === 'string' &&
      (asRecord(entry.thumbnail)?.url as string)) ||
    undefined;

  const avatarUrl =
    (typeof userObj?.profile_picture === 'string' && userObj.profile_picture) ||
    (typeof entry.profile_picture === 'string' && entry.profile_picture) ||
    undefined;

  return {
    platform: 'kick',
    channel,
    displayName,
    title,
    category,
    viewerCount,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    isLive: true,
  };
}

/**
 * Fetches Kick channel details and live status for a list of slugs via
 * `GET https://api.kick.com/public/v1/channels`.
 */
export async function fetchKickChannelsBySlugs(
  slugs: string[],
  token: string
): Promise<LiveStreamInfo[]> {
  const uniqueSlugs = Array.from(
    new Set(
      slugs
        .map((s) => s.trim().replace(/^@+/, '').toLowerCase())
        .filter((s) => /^[a-z0-9_-]{1,50}$/.test(s))
    )
  ).slice(0, 50);

  if (uniqueSlugs.length === 0 || !token) {
    return [];
  }

  try {
    const params = new URLSearchParams();
    for (const slug of uniqueSlugs) {
      params.append('slug', slug);
    }

    const res = await fetch(`${KICK_API_BASE}/channels?${params.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return [];
    }

    const json = (await res.json().catch(() => null)) as {
      data?: unknown;
    } | null;

    const rows = Array.isArray(json?.data)
      ? json.data
      : json?.data && typeof json.data === 'object'
        ? [json.data]
        : [];

    const results: LiveStreamInfo[] = [];
    for (const row of rows) {
      const rec = asRecord(row);
      if (!rec) continue;
      const mapped = mapKickChannelRecord(rec);
      if (mapped) {
        results.push(mapped);
      }
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Fetches and caches (45s TTL) top live Kick streams via
 * `GET https://api.kick.com/public/v1/livestreams?limit=100&sort=viewer_count`.
 */
export async function fetchTopKickLivestreams(
  token: string
): Promise<LiveStreamInfo[]> {
  if (!token) {
    return [];
  }

  if (
    cachedTopKickLivestreams &&
    Date.now() < cachedTopKickLivestreams.expiresAt
  ) {
    return cachedTopKickLivestreams.streams;
  }

  try {
    const res = await fetch(
      `${KICK_API_BASE}/livestreams?limit=100&sort=viewer_count`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      return [];
    }

    const json = (await res.json().catch(() => null)) as {
      data?: unknown;
    } | null;

    const rows = Array.isArray(json?.data) ? json.data : [];
    const streams: LiveStreamInfo[] = [];
    for (const row of rows) {
      const rec = asRecord(row);
      if (!rec) continue;
      const mapped = mapKickLivestreamRecord(rec);
      if (mapped) {
        streams.push(mapped);
      }
    }

    cachedTopKickLivestreams = {
      streams,
      expiresAt: Date.now() + KICK_TOP_LIVESTREAMS_TTL_MS,
    };

    return streams;
  } catch {
    return [];
  }
}
