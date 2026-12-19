import { NextResponse } from 'next/server';
import {
  clearTwitchAuthCookies,
  clearTwitchOAuthTempCookies,
} from '@/lib/twitch-oauth';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  clearTwitchAuthCookies(response);
  clearTwitchOAuthTempCookies(response);
  return response;
}
