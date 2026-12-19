import { NextRequest, NextResponse } from 'next/server';
import {
  COOKIE_TWITCH_OAUTH_RETURN_TO,
  COOKIE_TWITCH_OAUTH_STATE,
  clearTwitchOAuthTempCookies,
  exchangeTwitchCodeForTokens,
  fetchTwitchCurrentUser,
  getTwitchClientConfig,
  sanitizeReturnTo,
  setTwitchAuthCookies,
} from '@/lib/twitch-oauth';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const oauthError = searchParams.get('error');

  const storedState = request.cookies.get(COOKIE_TWITCH_OAUTH_STATE)?.value;
  const returnTo = sanitizeReturnTo(
    request.cookies.get(COOKIE_TWITCH_OAUTH_RETURN_TO)?.value ?? null
  );

  const redirectWithError = (reason: string) => {
    const target = new URL(returnTo, origin);
    target.searchParams.set('twitch_auth_error', reason);
    const res = NextResponse.redirect(target.toString());
    clearTwitchOAuthTempCookies(res);
    return res;
  };

  if (oauthError) {
    return redirectWithError(oauthError);
  }

  if (!code || !state || !storedState || state !== storedState) {
    return redirectWithError('invalid_state');
  }

  const config = getTwitchClientConfig(origin);
  if (!config) {
    return redirectWithError('not_configured');
  }

  try {
    const tokens = await exchangeTwitchCodeForTokens({
      code,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: config.redirectUri,
    });

    const user =
      (await fetchTwitchCurrentUser(tokens.access_token, config.clientId)) ??
      undefined;

    const targetUrl = new URL(returnTo, origin);
    const response = NextResponse.redirect(targetUrl.toString());
    clearTwitchOAuthTempCookies(response);
    setTwitchAuthCookies(response, tokens, user);
    return response;
  } catch {
    return redirectWithError('token_exchange_failed');
  }
}
