import { NextRequest, NextResponse } from 'next/server';
import {
  KICK_AUTHORIZE_URL,
  KICK_SCOPES,
  generateOAuthState,
  generatePkcePair,
  getKickClientConfig,
  sanitizeReturnTo,
  setOAuthTempCookies,
} from '@/lib/kick-oauth';

export async function GET(request: NextRequest) {
  const returnTo = sanitizeReturnTo(request.nextUrl.searchParams.get('returnTo'));
  const config = getKickClientConfig(request.nextUrl.origin);

  if (!config) {
    return NextResponse.json(
      { error: 'Kick OAuth is not configured on this server.' },
      { status: 503 }
    );
  }

  const state = generateOAuthState();
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const authorizeUrl = new URL(KICK_AUTHORIZE_URL);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('client_id', config.clientId);
  authorizeUrl.searchParams.set('redirect_uri', config.redirectUri);
  authorizeUrl.searchParams.set('scope', KICK_SCOPES);
  authorizeUrl.searchParams.set('state', state);
  authorizeUrl.searchParams.set('code_challenge', codeChallenge);
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');

  const response = NextResponse.redirect(authorizeUrl.toString());
  setOAuthTempCookies(response, { state, codeVerifier, returnTo });
  return response;
}
