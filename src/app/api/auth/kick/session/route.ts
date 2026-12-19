import { NextRequest, NextResponse } from 'next/server';
import {
  COOKIE_REFRESH_TOKEN,
  clearAuthCookies,
  fetchKickCurrentUser,
  isKickOAuthConfigured,
  resolveValidKickAuth,
  setAuthCookies,
  type KickSession,
} from '@/lib/kick-oauth';

export async function GET(request: NextRequest) {
  const configured = isKickOAuthConfigured();

  if (!configured) {
    const body: KickSession = {
      configured: false,
      authenticated: false,
    };
    return NextResponse.json(body);
  }

  const auth = await resolveValidKickAuth(request);

  if (!auth) {
    const body: KickSession = {
      configured: true,
      authenticated: false,
    };
    const response = NextResponse.json(body);
    if (request.cookies.get(COOKIE_REFRESH_TOKEN)?.value) {
      clearAuthCookies(response);
    }
    return response;
  }

  let user = auth.user;
  if (!user) {
    user = (await fetchKickCurrentUser(auth.accessToken)) ?? undefined;
  }

  const body: KickSession = {
    configured: true,
    authenticated: true,
    ...(user ? { user } : {}),
  };

  const response = NextResponse.json(body);
  if (auth.refreshedTokens) {
    setAuthCookies(response, auth.refreshedTokens, user);
  }
  return response;
}
