import crypto from 'crypto';
import type { NextRequest, NextResponse } from 'next/server';
import type { AuthUser } from '@/types/stream';
import { sanitizeReturnTo } from '@/lib/kick-oauth';

export const TWITCH_AUTHORIZE_URL = 'https://id.twitch.tv/oauth2/authorize';
export const TWITCH_TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
export const TWITCH_HELIX_BASE = 'https://api.twitch.tv/helix';
export const TWITCH_SCOPES = 'user:read:follows';

export const COOKIE_TWITCH_OAUTH_STATE = 'twitch_oauth_state';
export const COOKIE_TWITCH_OAUTH_RETURN_TO = 'twitch_oauth_return_to';

export const COOKIE_TWITCH_ACCESS_TOKEN = 'twitch_access_token';
export const COOKIE_TWITCH_REFRESH_TOKEN = 'twitch_refresh_token';
export const COOKIE_TWITCH_EXPIRES_AT = 'twitch_expires_at';
export const COOKIE_TWITCH_USER = 'twitch_user';

const OAUTH_TEMP_MAX_AGE = 60 * 10; // 10 minutes
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const EXPIRY_BUFFER_MS = 60 * 1000; // 1 minute
const APP_TOKEN_BUFFER_MS = 5 * 60 * 1000; // 5 minutes

export interface TwitchTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string[];
}

interface CachedAppToken {
  accessToken: string;
  expiresAt: number;
}

let cachedTwitchAppToken: CachedAppToken | null = null;

export { sanitizeReturnTo };

export function isTwitchOAuthConfigured(): boolean {
  return Boolean(
    process.env.TWITCH_CLIENT_ID?.trim() &&
      process.env.TWITCH_CLIENT_SECRET?.trim()
  );
}

export function getTwitchClientConfig(requestOrigin?: string): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} | null {
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }
  const redirectUri =
    process.env.TWITCH_REDIRECT_URI?.trim() ||
    `${requestOrigin ?? 'http://localhost:3000'}/api/auth/twitch/callback`;
  return { clientId, clientSecret, redirectUri };
}

export function generateTwitchOAuthState(): string {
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

export function setTwitchOAuthTempCookies(
  response: NextResponse,
  params: { state: string; returnTo: string }
): void {
  const opts = baseCookieOptions(OAUTH_TEMP_MAX_AGE);
  response.cookies.set(COOKIE_TWITCH_OAUTH_STATE, params.state, opts);
  response.cookies.set(COOKIE_TWITCH_OAUTH_RETURN_TO, params.returnTo, opts);
}

export function clearTwitchOAuthTempCookies(response: NextResponse): void {
  const opts = baseCookieOptions(0);
  response.cookies.set(COOKIE_TWITCH_OAUTH_STATE, '', opts);
  response.cookies.set(COOKIE_TWITCH_OAUTH_RETURN_TO, '', opts);
}

export function setTwitchAuthCookies(
  response: NextResponse,
  tokens: TwitchTokenResponse,
  user?: AuthUser
): void {
  const expiresInSec =
    typeof tokens.expires_in === 'number' && tokens.expires_in > 0
      ? tokens.expires_in
      : 3600;
  const expiresAtMs = Date.now() + expiresInSec * 1000;

  response.cookies.set(
    COOKIE_TWITCH_ACCESS_TOKEN,
    tokens.access_token,
    baseCookieOptions(Math.max(expiresInSec, 60))
  );
  response.cookies.set(
    COOKIE_TWITCH_EXPIRES_AT,
    String(expiresAtMs),
    baseCookieOptions(SESSION_MAX_AGE)
  );

  if (tokens.refresh_token) {
    response.cookies.set(
      COOKIE_TWITCH_REFRESH_TOKEN,
      tokens.refresh_token,
      baseCookieOptions(SESSION_MAX_AGE)
    );
  }

  if (user) {
    response.cookies.set(
      COOKIE_TWITCH_USER,
      JSON.stringify(user),
      baseCookieOptions(SESSION_MAX_AGE)
    );
  }
}

export function clearTwitchAuthCookies(response: NextResponse): void {
  const opts = baseCookieOptions(0);
  response.cookies.set(COOKIE_TWITCH_ACCESS_TOKEN, '', opts);
  response.cookies.set(COOKIE_TWITCH_REFRESH_TOKEN, '', opts);
  response.cookies.set(COOKIE_TWITCH_EXPIRES_AT, '', opts);
  response.cookies.set(COOKIE_TWITCH_USER, '', opts);
}

export function parseTwitchUserCookie(
  raw: string | undefined
): AuthUser | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (typeof parsed.id === 'string' && parsed.id && typeof parsed.name === 'string' && parsed.name) {
      return {
        id: parsed.id,
        name: parsed.name,
        ...(typeof parsed.avatarUrl === 'string' && parsed.avatarUrl
          ? { avatarUrl: parsed.avatarUrl }
          : {}),
      };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function exchangeTwitchCodeForTokens(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<TwitchTokenResponse> {
  const body = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    code: params.code,
    grant_type: 'authorization_code',
    redirect_uri: params.redirectUri,
  });

  const res = await fetch(TWITCH_TOKEN_URL, {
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
    throw new Error(`Twitch token exchange failed (${res.status}): ${errorText}`);
  }

  const data = (await res.json()) as TwitchTokenResponse;
  if (!data.access_token) {
    throw new Error('Twitch token response missing access_token');
  }
  return data;
}

export async function refreshTwitchTokens(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<TwitchTokenResponse> {
  const body = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    refresh_token: params.refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch(TWITCH_TOKEN_URL, {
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
    throw new Error(`Twitch token refresh failed (${res.status}): ${errorText}`);
  }

  const data = (await res.json()) as TwitchTokenResponse;
  if (!data.access_token) {
    throw new Error('Twitch refresh response missing access_token');
  }
  return data;
}

export async function fetchTwitchCurrentUser(
  accessToken: string,
  clientId: string
): Promise<AuthUser | null> {
  const res = await fetch(`${TWITCH_HELIX_BASE}/users`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Client-Id': clientId,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    return null;
  }

  const json = (await res.json().catch(() => null)) as {
    data?: Array<Record<string, unknown>>;
  } | null;

  const entry = Array.isArray(json?.data) ? json.data[0] : null;
  if (!entry) return null;

  const id = typeof entry.id === 'string' ? entry.id : '';
  const name =
    (typeof entry.display_name === 'string' && entry.display_name) ||
    (typeof entry.login === 'string' && entry.login) ||
    '';

  if (!id || !name) return null;

  const avatarUrl =
    typeof entry.profile_image_url === 'string' && entry.profile_image_url
      ? entry.profile_image_url
      : undefined;

  return {
    id,
    name,
    ...(avatarUrl ? { avatarUrl } : {}),
  };
}

export interface ResolvedTwitchAuth {
  accessToken: string;
  clientId: string;
  user?: AuthUser;
  refreshedTokens?: TwitchTokenResponse;
  refreshedUser?: AuthUser;
}

export async function resolveValidTwitchAuth(
  request: NextRequest
): Promise<ResolvedTwitchAuth | null> {
  const config = getTwitchClientConfig(request.nextUrl.origin);
  if (!config) {
    return null;
  }

  const accessToken = request.cookies.get(COOKIE_TWITCH_ACCESS_TOKEN)?.value;
  const refreshToken = request.cookies.get(COOKIE_TWITCH_REFRESH_TOKEN)?.value;
  const expiresAtRaw = request.cookies.get(COOKIE_TWITCH_EXPIRES_AT)?.value;
  const cachedUser = parseTwitchUserCookie(
    request.cookies.get(COOKIE_TWITCH_USER)?.value
  );

  const expiresAt = expiresAtRaw ? Number(expiresAtRaw) : 0;
  const isExpired =
    !accessToken || !expiresAt || Date.now() + EXPIRY_BUFFER_MS >= expiresAt;

  if (!isExpired && accessToken) {
    return {
      accessToken,
      clientId: config.clientId,
      user: cachedUser,
    };
  }

  if (!refreshToken) {
    return null;
  }

  try {
    const refreshedTokens = await refreshTwitchTokens({
      refreshToken,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
    });

    const user =
      cachedUser ??
      (await fetchTwitchCurrentUser(
        refreshedTokens.access_token,
        config.clientId
      )) ??
      undefined;

    return {
      accessToken: refreshedTokens.access_token,
      clientId: config.clientId,
      user,
      refreshedTokens,
      refreshedUser: user,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches and caches an in-memory Twitch App Access Token (`client_credentials`)
 * for public Helix requests when the user is not logged into Twitch.
 */
export async function getTwitchAppToken(): Promise<{
  accessToken: string;
  clientId: string;
} | null> {
  const config = getTwitchClientConfig();
  if (!config) {
    return null;
  }

  if (
    cachedTwitchAppToken &&
    Date.now() + APP_TOKEN_BUFFER_MS < cachedTwitchAppToken.expiresAt
  ) {
    return {
      accessToken: cachedTwitchAppToken.accessToken,
      clientId: config.clientId,
    };
  }

  try {
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'client_credentials',
    });

    const res = await fetch(TWITCH_TOKEN_URL, {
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

    const data = (await res.json().catch(() => null)) as TwitchTokenResponse | null;
    if (!data?.access_token) {
      return null;
    }

    const expiresInSec =
      typeof data.expires_in === 'number' && data.expires_in > 0
        ? data.expires_in
        : 3600;

    cachedTwitchAppToken = {
      accessToken: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
    };

    return {
      accessToken: data.access_token,
      clientId: config.clientId,
    };
  } catch {
    return null;
  }
}

export async function getBestTwitchToken(
  request?: NextRequest
): Promise<{ accessToken: string; clientId: string } | null> {
  if (request) {
    const userAuth = await resolveValidTwitchAuth(request);
    if (userAuth) {
      return {
        accessToken: userAuth.accessToken,
        clientId: userAuth.clientId,
      };
    }
  }
  return getTwitchAppToken();
}

export function formatTwitchThumbnail(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url) return undefined;
  return url
    .replace('{width}x{height}', '440x248')
    .replace('%7Bwidth%7Dx%7Bheight%7D', '440x248');
}
