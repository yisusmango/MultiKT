'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Send,
  LogOut,
  Info,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface KickUser {
  user_id: number;
  name: string;
  profile_picture?: string;
}

interface KickSessionResponse {
  configured: boolean;
  authenticated: boolean;
  user?: KickUser;
}

export interface KickChatComposerProps {
  channel: string;
}

export function KickChatComposer({ channel }: KickChatComposerProps) {
  const [session, setSession] = useState<KickSessionResponse | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [showSetupTip, setShowSetupTip] = useState(false);

  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/kick/session', {
        cache: 'no-store',
      });
      if (!res.ok) {
        setSession({ configured: false, authenticated: false });
        return;
      }
      const data = (await res.json()) as KickSessionResponse;
      setSession(data);
    } catch {
      setSession({ configured: false, authenticated: false });
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    void fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    setError(null);
  }, [channel]);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const showTransientError = (msg: string) => {
    setError(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setError(null), 5000);
  };

  const handleLogin = () => {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/api/auth/kick/login?returnTo=${encodeURIComponent(returnTo)}`;
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setError(null);
    try {
      await fetch('/api/auth/kick/logout', { method: 'POST' });
      setSession((prev) => ({
        configured: prev?.configured ?? true,
        authenticated: false,
      }));
    } catch {
      showTransientError('No se pudo desconectar la cuenta.');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const content = message.trim();
    if (!content || sending) return;

    setSending(true);
    setError(null);

    try {
      const res = await fetch('/api/kick/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, content }),
      });

      const data = (await res.json().catch(() => null)) as
        | { ok: true; message_id?: string }
        | { ok: false; error?: string }
        | null;

      if (!res.ok || !data || !data.ok) {
        if (res.status === 401) {
          showTransientError('Tu sesión de Kick expiró. Vuelve a conectarte.');
          void fetchSession();
          return;
        }
        const errMsg =
          (data && 'error' in data && data.error) ||
          'No se pudo enviar el mensaje.';
        showTransientError(errMsg);
        return;
      }

      setMessage('');
    } catch {
      showTransientError('Error de conexión al enviar el mensaje.');
    } finally {
      setSending(false);
    }
  };

  if (loadingSession) {
    return (
      <div className="shrink-0 border-t border-zinc-800 bg-[#0f0f13] p-2.5">
        <div className="flex h-8 items-center justify-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Comprobando sesión de Kick...</span>
        </div>
      </div>
    );
  }

  // State 1: Kick OAuth not configured
  if (!session?.configured) {
    return (
      <div className="shrink-0 border-t border-zinc-800 bg-[#0f0f13] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[#53FC18]"
              aria-hidden="true"
            />
            <span className="truncate text-xs font-medium text-zinc-200">
              Chatea directo en Kick
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowSetupTip((prev) => !prev)}
            aria-expanded={showSetupTip}
            className="flex shrink-0 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900/90 px-2 py-1 text-[11px] font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200 cursor-pointer"
          >
            <Info className="h-3 w-3" />
            <span>Configurar</span>
            {showSetupTip ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>

        {showSetupTip && (
          <div className="mt-2 rounded-md border border-zinc-800/90 bg-zinc-950/90 p-2 text-[11px] leading-relaxed text-zinc-400">
            Añade{' '}
            <code className="rounded bg-zinc-800/80 px-1 py-0.5 text-[10px] text-[#53FC18]">
              KICK_CLIENT_ID
            </code>{' '}
            y{' '}
            <code className="rounded bg-zinc-800/80 px-1 py-0.5 text-[10px] text-[#53FC18]">
              KICK_CLIENT_SECRET
            </code>{' '}
            en{' '}
            <code className="rounded bg-zinc-800/80 px-1 py-0.5 text-[10px] text-zinc-200">
              .env.local
            </code>{' '}
            con callback{' '}
            <code className="break-all rounded bg-zinc-800/80 px-1 py-0.5 text-[10px] text-zinc-300">
              http://localhost:3000/api/auth/kick/callback
            </code>
            .
          </div>
        )}
      </div>
    );
  }

  // State 2: Configured but not authenticated
  if (!session.authenticated || !session.user) {
    return (
      <div className="shrink-0 border-t border-zinc-800 bg-[#0f0f13] p-2.5">
        <button
          type="button"
          onClick={handleLogin}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#53FC18] px-3 text-xs font-bold text-zinc-950 transition-colors hover:bg-[#66ff33] cursor-pointer"
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-zinc-950"
            aria-hidden="true"
          />
          <span>Conectar cuenta de Kick para chatear</span>
        </button>
      </div>
    );
  }

  // State 3: Authenticated — Native Kick Chat Composer
  return (
    <div className="shrink-0 border-t border-zinc-800 bg-[#0f0f13] p-2.5">
      {/* Compact Connected User Row */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[#53FC18] shadow-[0_0_6px_rgba(83,252,24,0.75)]"
            aria-hidden="true"
          />
          <span className="truncate text-[11px] font-medium text-zinc-300">
            {session.user.name}
          </span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          title="Desconectar cuenta de Kick"
          aria-label="Desconectar"
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3 w-3" />
          <span>Desconectar</span>
        </button>
      </div>

      {/* Message Input Row */}
      <form onSubmit={handleSend} className="flex items-center gap-1.5">
        <input
          type="text"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (error) setError(null);
          }}
          maxLength={500}
          disabled={sending}
          placeholder={`Enviar mensaje a ${channel}...`}
          aria-label={`Enviar mensaje a ${channel}`}
          className="h-8 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#53FC18]/60 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={sending || !message.trim()}
          title="Enviar mensaje"
          aria-label="Enviar mensaje"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#53FC18] text-zinc-950 transition-colors hover:bg-[#66ff33] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 cursor-pointer"
        >
          {sending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
        </button>
      </form>

      {/* Subtle Error Feedback */}
      {error && (
        <div
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-red-400"
        >
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
