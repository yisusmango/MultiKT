import { NextRequest, NextResponse } from 'next/server';
import {
  COOKIE_OAUTH_RETURN_TO,
  COOKIE_OAUTH_STATE,
  COOKIE_OAUTH_VERIFIER,
  clearOAuthTempCookies,
  exchangeCodeForTokens,
  fetchKickCurrentUser,
  getKickClientConfig,
  sanitizeReturnTo,
  setAuthCookies,
} from '@/lib/kick-oauth';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const oauthError = searchParams.get('error');

  const storedState = request.cookies.get(COOKIE_OAUTH_STATE)?.value;
  const codeVerifier = request.cookies.get(COOKIE_OAUTH_VERIFIER)?.value;
  const returnTo = sanitizeReturnTo(
    request.cookies.get(COOKIE_OAUTH_RETURN_TO)?.value ?? null
  );

  const redirectWithError = (reason: string) => {
    const target = new URL(returnTo, origin);
    target.searchParams.set('kick_auth_error', reason);
    const res = NextResponse.redirect(target.toString());
    clearOAuthTempCookies(res);
    return res;
  };

  if (oauthError) {
    return redirectWithError(oauthError);
  }

  if (!code || !state || !storedState || !codeVerifier || state !== storedState) {
    return redirectWithError('invalid_state');
  }

  const config = getKickClientConfig(origin);
  if (!config) {
    return redirectWithError('not_configured');
  }

  try {
    const tokens = await exchangeCodeForTokens({
      code,
      codeVerifier,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: config.redirectUri,
    });

    const user = (await fetchKickCurrentUser(tokens.access_token)) ?? undefined;

    const targetUrl = new URL(returnTo, origin);
    const response = NextResponse.redirect(targetUrl.toString());
    clearOAuthTempCookies(response);
    setAuthCookies(response, tokens, user);
    return response;
  } catch {
    return redirectWithError('token_exchange_failed');
  }
}
