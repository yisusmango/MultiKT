'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Clock,
  Layers,
  Link2,
  MessageSquare,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type {
  LayoutMode,
  Platform,
  PlatformSessionState,
  StreamChannel,
} from '@/types/stream';
import { deserializeStreams, serializeStreams } from '@/lib/stream-utils';
import { TopBar } from '@/components/TopBar';
import { StreamGrid } from '@/components/StreamGrid';
import { ChatSidebar } from '@/components/ChatSidebar';
import { ChannelSearchInput } from '@/components/ChannelSearchInput';
import { LiveChannelsSection } from '@/components/LiveChannelsSection';

const RECENT_STORAGE_KEY = 'multikt_recent_channels';
const FAVORITES_STORAGE_KEY = 'multikt_favorites';
const MAX_RECENT_CHANNELS = 12;

const EMPTY_SESSION: PlatformSessionState = {
  configured: false,
  authenticated: false,
};

const VALID_LAYOUTS: ReadonlySet<LayoutMode> = new Set<LayoutMode>([
  'auto',
  'grid-2',
  'grid-4',
  'focus',
  'single',
]);

function parseLayoutParam(value: string | null): LayoutMode {
  if (value && VALID_LAYOUTS.has(value as LayoutMode)) {
    return value as LayoutMode;
  }
  return 'auto';
}

function isValidStoredChannel(item: unknown): item is StreamChannel {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.channel === 'string' &&
    candidate.channel.length > 0 &&
    (candidate.platform === 'kick' || candidate.platform === 'twitch')
  );
}

interface RawSessionPayload {
  configured?: boolean;
  authenticated?: boolean;
  user?: {
    id?: string | number;
    user_id?: string | number;
    name?: string;
    avatarUrl?: string;
    profile_picture?: string;
  };
}

function normalizeSessionState(data: RawSessionPayload | null | undefined): PlatformSessionState {
  if (!data || typeof data !== 'object') return EMPTY_SESSION;
  const user = data.user
    ? {
        id: String(data.user.user_id ?? data.user.id ?? ''),
        name: data.user.name ?? '',
        avatarUrl: data.user.profile_picture ?? data.user.avatarUrl,
      }
    : undefined;
  return {
    configured: Boolean(data.configured),
    authenticated: Boolean(data.authenticated),
    user,
  };
}

export function MultiViewerApp() {
  const searchParams = useSearchParams();

  const [streams, setStreams] = useState<StreamChannel[]>(() =>
    deserializeStreams(searchParams.get('streams'))
  );
  const [layout, setLayout] = useState<LayoutMode>(() =>
    parseLayoutParam(searchParams.get('layout'))
  );
  const [focusedId, setFocusedId] = useState<string | null>(() => {
    const initial = deserializeStreams(searchParams.get('streams'));
    return initial[0]?.id ?? null;
  });
  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    const initial = deserializeStreams(searchParams.get('streams'));
    return initial[0]?.id ?? null;
  });
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [parentHost, setParentHost] = useState<string>('');
  const [recentChannels, setRecentChannels] = useState<StreamChannel[]>([]);
  const [favorites, setFavorites] = useState<StreamChannel[]>([]);
  const [kickSession, setKickSession] = useState<PlatformSessionState>(EMPTY_SESSION);
  const [twitchSession, setTwitchSession] = useState<PlatformSessionState>(EMPTY_SESSION);

  // Hero default platform state
  const [heroPlatform, setHeroPlatform] = useState<Platform>('kick');

  const hasMountedRef = useRef(false);

  // Detect parentHost safely on client to avoid hydration mismatch
  useEffect(() => {
    setParentHost(window.location.hostname || 'localhost');
  }, []);

  // Load recent channels and favorites from localStorage on client mount
  useEffect(() => {
    try {
      const rawRecent = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (rawRecent) {
        const parsed: unknown = JSON.parse(rawRecent);
        if (Array.isArray(parsed)) {
          setRecentChannels(parsed.filter(isValidStoredChannel).slice(0, MAX_RECENT_CHANNELS));
        }
      }
    } catch {
      // Ignore malformed localStorage data
    }

    try {
      const rawFavorites = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (rawFavorites) {
        const parsed: unknown = JSON.parse(rawFavorites);
        if (Array.isArray(parsed)) {
          setFavorites(parsed.filter(isValidStoredChannel));
        }
      }
    } catch {
      // Ignore malformed localStorage data
    }
  }, []);

  // Fetch Kick & Twitch OAuth session states on mount
  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/auth/kick/session', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as RawSessionPayload;
        setKickSession(normalizeSessionState(data));
      })
      .catch(() => {
        // Ignore network/abort errors
      });

    fetch('/api/auth/twitch/session', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as RawSessionPayload;
        setTwitchSession(normalizeSessionState(data));
      })
      .catch(() => {
        // Ignore network/abort errors
      });

    return () => controller.abort();
  }, []);

  // Sync streams & layout back to URL without triggering Next.js navigation reload
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
    }

    const url = new URL(window.location.href);
    if (streams.length > 0) {
      url.searchParams.set('streams', serializeStreams(streams));
    } else {
      url.searchParams.delete('streams');
    }

    if (layout !== 'auto' && streams.length > 0) {
      url.searchParams.set('layout', layout);
    } else {
      url.searchParams.delete('layout');
    }

    const nextRelativeUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentRelativeUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (nextRelativeUrl !== currentRelativeUrl) {
      window.history.replaceState(null, '', nextRelativeUrl);
    }
  }, [streams, layout]);

  // Keep focusedId and activeChatId consistent with active streams
  useEffect(() => {
    if (streams.length === 0) {
      setFocusedId(null);
      setActiveChatId(null);
      return;
    }

    setFocusedId((prev) =>
      prev && streams.some((s) => s.id === prev) ? prev : streams[0].id
    );
    setActiveChatId((prev) =>
      prev && streams.some((s) => s.id === prev) ? prev : streams[0].id
    );
  }, [streams]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.id)),
    [favorites]
  );

  const knownChannels = useMemo(() => {
    const map = new Map<string, StreamChannel>();
    for (const item of favorites) {
      map.set(item.id, item);
    }
    for (const item of recentChannels) {
      if (!map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  }, [favorites, recentChannels]);

  const handleToggleFavorite = useCallback((stream: StreamChannel) => {
    setFavorites((prev) => {
      const exists = prev.some((f) => f.id === stream.id);
      const next = exists
        ? prev.filter((f) => f.id !== stream.id)
        : [stream, ...prev];
      try {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleLogoutKick = useCallback(async () => {
    try {
      await fetch('/api/auth/kick/logout', { method: 'POST' });
    } catch {
      // Ignore network errors
    } finally {
      setKickSession((prev) => ({
        configured: prev.configured,
        authenticated: false,
      }));
    }
  }, []);

  const handleLogoutTwitch = useCallback(async () => {
    try {
      await fetch('/api/auth/twitch/logout', { method: 'POST' });
    } catch {
      // Ignore network errors
    } finally {
      setTwitchSession((prev) => ({
        configured: prev.configured,
        authenticated: false,
      }));
    }
  }, []);

  const saveRecentChannels = useCallback((incoming: StreamChannel[]) => {
    if (incoming.length === 0) return;
    setRecentChannels((prev) => {
      const map = new Map<string, StreamChannel>();
      for (const item of incoming) {
        map.set(item.id, item);
      }
      for (const item of prev) {
        if (!map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      const next = Array.from(map.values()).slice(0, MAX_RECENT_CHANNELS);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleRemoveRecent = useCallback((id: string) => {
    setRecentChannels((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleClearRecent = useCallback(() => {
    setRecentChannels([]);
    try {
      window.localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleAddStream = useCallback(
    (stream: StreamChannel) => {
      saveRecentChannels([stream]);
      setStreams((prev) => {
        if (prev.some((s) => s.id === stream.id)) {
          return prev;
        }
        if (prev.length === 0) {
          setFocusedId(stream.id);
          setActiveChatId(stream.id);
        }
        return [...prev, stream];
      });
    },
    [saveRecentChannels]
  );

  const handleRemove = useCallback((id: string) => {
    setStreams((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleFocus = useCallback(
    (id: string) => {
      if (focusedId === id && layout === 'focus') {
        setLayout('auto');
        return;
      }
      setFocusedId(id);
      if (layout !== 'single') {
        setLayout('focus');
      }
    },
    [focusedId, layout]
  );

  const handleMove = useCallback((fromIndex: number, toIndex: number) => {
    setStreams((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const handleOpenChat = useCallback((id: string) => {
    setActiveChatId(id);
    setIsChatOpen(true);
  }, []);

  const handleClearAll = useCallback(() => {
    setStreams([]);
    setFocusedId(null);
    setActiveChatId(null);
    setLayout('auto');
  }, []);

  const handleCopyShareUrl = useCallback(async (): Promise<boolean> => {
    const url = new URL(window.location.href);
    if (streams.length > 0) {
      url.searchParams.set('streams', serializeStreams(streams));
    } else {
      url.searchParams.delete('streams');
    }
    if (layout !== 'auto' && streams.length > 0) {
      url.searchParams.set('layout', layout);
    } else {
      url.searchParams.delete('layout');
    }

    const shareUrl = url.toString();

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        return true;
      }
    } catch {
      // Fallback below
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }, [streams, layout]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#09090b] text-zinc-100">
      <TopBar
        streams={streams}
        layout={layout}
        isChatOpen={isChatOpen}
        onAddStream={handleAddStream}
        onChangeLayout={setLayout}
        onToggleChat={() => setIsChatOpen((prev) => !prev)}
        onClearAll={handleClearAll}
        onCopyShareUrl={handleCopyShareUrl}
        kickSession={kickSession}
        twitchSession={twitchSession}
        onLogoutKick={handleLogoutKick}
        onLogoutTwitch={handleLogoutTwitch}
        knownChannels={knownChannels}
      />

      {streams.length === 0 ? (
        <main className="relative flex-1 overflow-y-auto">
          {/* Subtle dual-platform ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[420px] overflow-hidden"
          >
            <div className="absolute -left-24 top-[-120px] h-80 w-80 rounded-full bg-[#53FC18]/10 blur-[120px]" />
            <div className="absolute -right-24 top-[-100px] h-80 w-80 rounded-full bg-[#9146FF]/15 blur-[120px]" />
          </div>

          <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-4 py-10 sm:px-6 sm:py-14">
            {/* Hero badge */}
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3.5 py-1.5 text-xs font-medium text-zinc-300 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#53FC18]" />
              <span>Kick</span>
              <span className="text-zinc-600">+</span>
              <span className="h-2 w-2 rounded-full bg-[#9146FF]" />
              <span>Twitch</span>
              <span className="text-zinc-500">•</span>
              <span className="text-zinc-400">Multistream sin fricción</span>
            </div>

            {/* Hero title */}
            <h1 className="text-center text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Mira{' '}
              <span className="text-[#53FC18]">Kick</span> y{' '}
              <span className="text-[#9146FF]">Twitch</span>{' '}
              en una sola pantalla
            </h1>
            <p className="mt-4 max-w-2xl text-center text-base leading-relaxed text-zinc-400 sm:text-lg">
              Combina todos tus streams favoritos en tiempo real, cambia el diseño sin recargar
              ningún directo y sigue cada chat desde un panel unificado por pestañas.
            </p>

            {/* Quick-add hero search with live autocomplete */}
            <div className="mt-8 w-full max-w-2xl rounded-2xl border border-zinc-800/90 bg-[#0f0f13]/90 p-3 shadow-2xl shadow-black/50 backdrop-blur">
              <ChannelSearchInput
                variant="hero"
                defaultPlatform={heroPlatform}
                onPlatformChange={setHeroPlatform}
                onAddStream={handleAddStream}
                knownChannels={knownChannels}
                placeholder="Canal o URL (ej. westcol, twitch:ibai)"
              />
              <p className="mt-2 px-1 text-xs text-zinc-500">
                Tip: Busca canales en vivo al escribir, pega enlaces completos o varios canales
                separados por comas (ej.{' '}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
                  kick:xqc, twitch:ibai
                </code>
                ).
              </p>
            </div>

            {/* Favorite channels */}
            {favorites.length > 0 && (
              <section className="mt-8 w-full max-w-4xl">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span>Favoritos</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {favorites.map((item) => (
                    <div
                      key={item.id}
                      className="group inline-flex items-center rounded-full border border-amber-500/25 bg-zinc-900/80 text-xs transition-colors hover:border-amber-500/45 hover:bg-zinc-900"
                    >
                      <button
                        type="button"
                        onClick={() => handleAddStream(item)}
                        className="inline-flex items-center gap-2 py-1.5 pl-3 pr-1.5 text-zinc-200 hover:text-white"
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            item.platform === 'kick' ? 'bg-[#53FC18]' : 'bg-[#9146FF]'
                          }`}
                        />
                        <span className="font-medium">{item.channel}</span>
                        <span className="text-[10px] uppercase text-zinc-500">
                          {item.platform}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(item)}
                        title="Quitar de favoritos"
                        aria-label={`Quitar ${item.channel} de favoritos`}
                        className="mr-1 rounded-full p-1 text-amber-400 transition-colors hover:bg-zinc-800"
                      >
                        <Star className="h-3 w-3 fill-amber-400" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Recent channels */}
            {recentChannels.length > 0 && (
              <section className="mt-8 w-full max-w-4xl">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Canales recientes</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="inline-flex items-center gap-1 text-xs text-zinc-500 transition-colors hover:text-zinc-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Limpiar historial
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {recentChannels.map((item) => {
                    const isFav = favoriteIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className="group inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900/75 text-xs transition-colors hover:border-zinc-700 hover:bg-zinc-900"
                      >
                        <button
                          type="button"
                          onClick={() => handleAddStream(item)}
                          className="inline-flex items-center gap-2 py-1.5 pl-3 pr-1.5 text-zinc-200 hover:text-white"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              item.platform === 'kick' ? 'bg-[#53FC18]' : 'bg-[#9146FF]'
                            }`}
                          />
                          <span className="font-medium">{item.channel}</span>
                          <span className="text-[10px] uppercase text-zinc-500">
                            {item.platform}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(item)}
                          title={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                          aria-label={
                            isFav
                              ? `Quitar ${item.channel} de favoritos`
                              : `Guardar ${item.channel} en favoritos`
                          }
                          className={`rounded-full p-1 transition-colors hover:bg-zinc-800 ${
                            isFav ? 'text-amber-400' : 'text-zinc-500 hover:text-amber-300'
                          }`}
                        >
                          <Star className={`h-3 w-3 ${isFav ? 'fill-amber-400' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecent(item.id)}
                          aria-label={`Eliminar ${item.channel} de recientes`}
                          className="mr-1 rounded-full p-1 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Live Channels Section (Followed Twitch + Live Favorites/Recents) */}
            <LiveChannelsSection
              favorites={favorites}
              recentChannels={recentChannels}
              favoriteIds={favoriteIds}
              kickSession={kickSession}
              twitchSession={twitchSession}
              onAddStream={handleAddStream}
              onToggleFavorite={handleToggleFavorite}
            />

            {/* Feature highlights */}
            <section className="mt-10 grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-4">
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#53FC18]/10 text-[#53FC18]">
                  <Layers className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-zinc-100">Sin recargar streams</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Cambia entre cuadrícula automática, 2x2, modo enfoque o pantalla única manteniendo
                  todos los directos activos sin cortes.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-4">
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#9146FF]/15 text-[#b785ff]">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Chat integrado por pestañas
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Abre el panel lateral y alterna al instante entre los chats de Kick y Twitch sin
                  perder el historial ni recargar.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-4">
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800/80 text-zinc-200">
                  <Link2 className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-zinc-100">URLs compartibles</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Tus canales y diseño actual se sincronizan automáticamente en la barra de
                  direcciones para compartir tu multistream en un clic.
                </p>
              </div>
            </section>

            {/* Footer hint */}
            <div className="mt-10 flex items-center gap-2 text-xs text-zinc-600">
              <Tv className="h-3.5 w-3.5" />
              <span>MultiKT — Reproductores oficiales embebidos de Kick y Twitch</span>
            </div>
          </div>
        </main>
      ) : (
        <div className="relative flex flex-1 min-h-0 overflow-hidden">
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden">
            <StreamGrid
              streams={streams}
              layout={layout}
              focusedId={focusedId}
              parentHost={parentHost}
              onRemove={handleRemove}
              onFocus={handleFocus}
              onMove={handleMove}
              onOpenChat={handleOpenChat}
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
            />
          </main>

          <ChatSidebar
            streams={streams}
            activeChatId={activeChatId}
            isOpen={isChatOpen}
            parentHost={parentHost}
            onSelectChat={setActiveChatId}
            onClose={() => setIsChatOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
