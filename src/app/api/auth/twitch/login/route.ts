import { NextRequest, NextResponse } from 'next/server';
import {
  TWITCH_AUTHORIZE_URL,
  TWITCH_SCOPES,
  generateTwitchOAuthState,
  getTwitchClientConfig,
  sanitizeReturnTo,
  setTwitchOAuthTempCookies,
} from '@/lib/twitch-oauth';

export async function GET(request: NextRequest) {
  const returnTo = sanitizeReturnTo(request.nextUrl.searchParams.get('returnTo'));
  const config = getTwitchClientConfig(request.nextUrl.origin);

  if (!config) {
    return NextResponse.json(
      { error: 'Twitch OAuth is not configured on this server.' },
      { status: 503 }
    );
  }

  const state = generateTwitchOAuthState();

  const authorizeUrl = new URL(TWITCH_AUTHORIZE_URL);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('client_id', config.clientId);
  authorizeUrl.searchParams.set('redirect_uri', config.redirectUri);
  authorizeUrl.searchParams.set('scope', TWITCH_SCOPES);
  authorizeUrl.searchParams.set('state', state);

  const response = NextResponse.redirect(authorizeUrl.toString());
  setTwitchOAuthTempCookies(response, { state, returnTo });
  return response;
}
