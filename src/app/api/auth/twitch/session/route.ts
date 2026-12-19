import { NextRequest, NextResponse } from 'next/server';
import type { PlatformSessionState } from '@/types/stream';
import {
  COOKIE_TWITCH_REFRESH_TOKEN,
  clearTwitchAuthCookies,
  fetchTwitchCurrentUser,
  isTwitchOAuthConfigured,
  resolveValidTwitchAuth,
  setTwitchAuthCookies,
} from '@/lib/twitch-oauth';

export async function GET(request: NextRequest) {
  const configured = isTwitchOAuthConfigured();

  if (!configured) {
    const body: PlatformSessionState = {
      configured: false,
      authenticated: false,
    };
    return NextResponse.json(body);
  }

  const auth = await resolveValidTwitchAuth(request);

  if (!auth) {
    const body: PlatformSessionState = {
      configured: true,
      authenticated: false,
    };
    const response = NextResponse.json(body);
    if (request.cookies.get(COOKIE_TWITCH_REFRESH_TOKEN)?.value) {
      clearTwitchAuthCookies(response);
    }
    return response;
  }

  let user = auth.user;
  if (!user) {
    user =
      (await fetchTwitchCurrentUser(auth.accessToken, auth.clientId)) ??
      undefined;
  }

  const body: PlatformSessionState = {
    configured: true,
    authenticated: true,
    ...(user ? { user } : {}),
  };

  const response = NextResponse.json(body);
  if (auth.refreshedTokens) {
    setTwitchAuthCookies(response, auth.refreshedTokens, user);
  }
  return response;
}
