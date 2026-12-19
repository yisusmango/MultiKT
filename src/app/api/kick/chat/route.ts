import { NextRequest, NextResponse } from 'next/server';
import {
  KICK_API_BASE,
  clearAuthCookies,
  isKickOAuthConfigured,
  resolveValidKickAuth,
  setAuthCookies,
} from '@/lib/kick-oauth';

const CHANNEL_SLUG_PATTERN = /^[a-zA-Z0-9_-]{1,50}$/;
const CHANNEL_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const channelIdCache = new Map<string, { id: number; expiresAt: number }>();

function sanitizeSlug(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^@+/, '').replace(/\/+$/, '');
  if (!cleaned || !CHANNEL_SLUG_PATTERN.test(cleaned)) {
    return null;
  }
  return cleaned.toLowerCase();
}

async function resolveBroadcasterUserId(
  slug: string,
  accessToken: string
): Promise<{ id: number } | { error: string; status: number }> {
  const cached = channelIdCache.get(slug);
  if (cached && cached.expiresAt > Date.now()) {
    return { id: cached.id };
  }

  const res = await fetch(
    `${KICK_API_BASE}/channels?slug=${encodeURIComponent(slug)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    }
  );

  if (res.status === 401) {
    return {
      error: 'Tu sesión de Kick expiró. Vuelve a conectar tu cuenta.',
      status: 401,
    };
  }

  if (!res.ok) {
    return {
      error: `No se pudo consultar el canal "${slug}" en Kick (${res.status}).`,
      status: res.status >= 400 && res.status < 600 ? res.status : 502,
    };
  }

  const json = (await res.json().catch(() => null)) as {
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  } | null;

  const entry = Array.isArray(json?.data)
    ? json.data[0]
    : json?.data && typeof json.data === 'object'
      ? json.data
      : null;

  const rawId = entry?.broadcaster_user_id ?? entry?.user_id;
  const broadcasterUserId = Number(rawId);

  if (!Number.isFinite(broadcasterUserId) || broadcasterUserId <= 0) {
    return {
      error: `No se encontró el canal "${slug}" en Kick.`,
      status: 404,
    };
  }

  channelIdCache.set(slug, {
    id: broadcasterUserId,
    expiresAt: Date.now() + CHANNEL_CACHE_TTL_MS,
  });

  return { id: broadcasterUserId };
}

export async function POST(request: NextRequest) {
  if (!isKickOAuthConfigured()) {
    return NextResponse.json(
      { ok: false, error: 'Kick OAuth no está configurado en el servidor.' },
      { status: 503 }
    );
  }

  const auth = await resolveValidKickAuth(request);
  if (!auth) {
    return NextResponse.json(
      { ok: false, error: 'Debes conectar tu cuenta de Kick para chatear.' },
      { status: 401 }
    );
  }

  let body: { channel?: unknown; content?: unknown };
  try {
    body = (await request.json()) as { channel?: unknown; content?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Cuerpo JSON inválido.' },
      { status: 400 }
    );
  }

  const slug = sanitizeSlug(body.channel);
  if (!slug) {
    return NextResponse.json(
      { ok: false, error: 'Nombre de canal de Kick inválido.' },
      { status: 400 }
    );
  }

  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (content.length < 1 || content.length > 500) {
    return NextResponse.json(
      { ok: false, error: 'El mensaje debe tener entre 1 y 500 caracteres.' },
      { status: 400 }
    );
  }

  const resolved = await resolveBroadcasterUserId(slug, auth.accessToken);
  if ('error' in resolved) {
    const errRes = NextResponse.json(
      { ok: false, error: resolved.error },
      { status: resolved.status }
    );
    if (resolved.status === 401) {
      clearAuthCookies(errRes);
    } else if (auth.refreshedTokens) {
      setAuthCookies(errRes, auth.refreshedTokens, auth.refreshedUser);
    }
    return errRes;
  }

  const sendRes = await fetch(`${KICK_API_BASE}/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      broadcaster_user_id: resolved.id,
      content,
      type: 'user',
    }),
    cache: 'no-store',
  });

  const sendJson = (await sendRes.json().catch(() => null)) as {
    data?: { message_id?: string; is_sent?: boolean };
    message_id?: string;
    message?: string;
    error?: string;
  } | null;

  if (!sendRes.ok) {
    const errorMessage =
      sendJson?.message ||
      sendJson?.error ||
      (sendRes.status === 401
        ? 'Tu sesión de Kick expiró. Vuelve a conectar tu cuenta.'
        : sendRes.status === 403
          ? 'No tienes permiso para escribir en este chat (modo seguidores/suscriptores o restringido).'
          : sendRes.status === 429
            ? 'Estás enviando mensajes muy rápido. Espera un momento.'
            : `No se pudo enviar el mensaje a Kick (${sendRes.status}).`);

    const errRes = NextResponse.json(
      { ok: false, error: errorMessage },
      { status: sendRes.status >= 400 && sendRes.status < 600 ? sendRes.status : 502 }
    );
    if (sendRes.status === 401) {
      clearAuthCookies(errRes);
    } else if (auth.refreshedTokens) {
      setAuthCookies(errRes, auth.refreshedTokens, auth.refreshedUser);
    }
    return errRes;
  }

  const messageId = sendJson?.data?.message_id ?? sendJson?.message_id;
  const response = NextResponse.json({
    ok: true,
    ...(typeof messageId === 'string' && messageId ? { message_id: messageId } : {}),
  });

  if (auth.refreshedTokens) {
    setAuthCookies(response, auth.refreshedTokens, auth.refreshedUser);
  }

  return response;
}
