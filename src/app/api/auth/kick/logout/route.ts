import { NextResponse } from 'next/server';
import { clearAuthCookies, clearOAuthTempCookies } from '@/lib/kick-oauth';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  clearAuthCookies(response);
  clearOAuthTempCookies(response);
  return response;
}
