'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Clock,
  Layers,
  Link2,
  MessageSquare,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type { LayoutMode, Platform, StreamChannel } from '@/types/stream';
import {
  deserializeStreams,
  parseStreamInput,
  serializeStreams,
} from '@/lib/stream-utils';
import { TopBar } from '@/components/TopBar';
import { StreamGrid } from '@/components/StreamGrid';
import { ChatSidebar } from '@/components/ChatSidebar';

const RECENT_STORAGE_KEY = 'multikt_recent_channels';
const MAX_RECENT_CHANNELS = 12;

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

interface QuickCombo {
  title: string;
  subtitle: string;
  channels: StreamChannel[];
}

const QUICK_COMBOS: QuickCombo[] = [
  {
    title: 'Combo Hispano',
    subtitle: 'Kick + Twitch en vivo',
    channels: [
      { id: 'kick:westcol', platform: 'kick', channel: 'westcol' },
      { id: 'twitch:ibai', platform: 'twitch', channel: 'ibai' },
    ],
  },
  {
    title: 'Mix Internacional',
    subtitle: 'Lo más visto en ambas plataformas',
    channels: [
      { id: 'kick:xqc', platform: 'kick', channel: 'xqc' },
      { id: 'twitch:kaicenat', platform: 'twitch', channel: 'kaicenat' },
    ],
  },
  {
    title: 'Doble Diversión',
    subtitle: 'Entretenimiento y reacciones',
    channels: [
      { id: 'twitch:elmariana', platform: 'twitch', channel: 'elmariana' },
      { id: 'kick:davooxeneize', platform: 'kick', channel: 'davooxeneize' },
    ],
  },
];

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

  // Hero quick-add form state (empty state)
  const [heroPlatform, setHeroPlatform] = useState<Platform>('kick');
  const [heroInput, setHeroInput] = useState<string>('');
  const [heroError, setHeroError] = useState<string | null>(null);

  const hasMountedRef = useRef(false);

  // Detect parentHost safely on client to avoid hydration mismatch
  useEffect(() => {
    setParentHost(window.location.hostname || 'localhost');
  }, []);

  // Load recent channels from localStorage on client mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(isValidStoredChannel).slice(0, MAX_RECENT_CHANNELS);
        setRecentChannels(valid);
      }
    } catch {
      // Ignore malformed localStorage data
    }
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

  const handleAddMultipleStreams = useCallback(
    (incoming: StreamChannel[]) => {
      if (incoming.length === 0) return;
      saveRecentChannels(incoming);
      setStreams((prev) => {
        const existingIds = new Set(prev.map((s) => s.id));
        const uniqueNew = incoming.filter((s) => !existingIds.has(s.id));
        if (uniqueNew.length === 0) return prev;
        if (prev.length === 0) {
          setFocusedId(uniqueNew[0].id);
          setActiveChatId(uniqueNew[0].id);
        }
        return [...prev, ...uniqueNew];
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

  const handleHeroSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = heroInput.trim();
    if (!raw) {
      setHeroError('Escribe un nombre de canal o pega una URL de Kick o Twitch.');
      return;
    }

    // Allow comma-separated quick entry as well as a single channel/URL
    const parts = raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);

    const parsedStreams: StreamChannel[] = [];
    for (const part of parts) {
      const parsed = parseStreamInput(part, heroPlatform);
      if (parsed) {
        parsedStreams.push(parsed);
      }
    }

    if (parsedStreams.length === 0) {
      setHeroError(
        'Formato no válido. Usa un canal (ej. ibai), kick:canal, twitch:canal o una URL.'
      );
      return;
    }

    handleAddMultipleStreams(parsedStreams);
    setHeroInput('');
    setHeroError(null);
  };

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

            {/* Quick-add hero form */}
            <form
              onSubmit={handleHeroSubmit}
              className="mt-8 w-full max-w-2xl rounded-2xl border border-zinc-800/90 bg-[#0f0f13]/90 p-3 shadow-2xl shadow-black/50 backdrop-blur"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                {/* Platform pill toggle */}
                <div className="inline-flex shrink-0 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setHeroPlatform('kick');
                      setHeroError(null);
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:flex-none ${
                      heroPlatform === 'kick'
                        ? 'bg-[#53FC18]/15 text-[#53FC18] ring-1 ring-[#53FC18]/40'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#53FC18]" />
                    Kick
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHeroPlatform('twitch');
                      setHeroError(null);
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:flex-none ${
                      heroPlatform === 'twitch'
                        ? 'bg-[#9146FF]/20 text-[#b785ff] ring-1 ring-[#9146FF]/45'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#9146FF]" />
                    Twitch
                  </button>
                </div>

                {/* Input */}
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={heroInput}
                    onChange={(e) => {
                      setHeroInput(e.target.value);
                      if (heroError) setHeroError(null);
                    }}
                    placeholder={
                      heroPlatform === 'kick'
                        ? 'Canal o URL (ej. westcol, kick.com/xqc, twitch:ibai)'
                        : 'Canal o URL (ej. ibai, twitch.tv/kaicenat, kick:xqc)'
                    }
                    aria-label="Añadir canal o URL de Kick o Twitch"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
                  />
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white active:scale-[0.99]"
                >
                  <Plus className="h-4 w-4" />
                  Añadir stream
                </button>
              </div>

              {heroError ? (
                <p className="mt-2 px-1 text-xs text-rose-400">{heroError}</p>
              ) : (
                <p className="mt-2 px-1 text-xs text-zinc-500">
                  Tip: Puedes pegar enlaces completos o varios canales separados por comas (ej.{' '}
                  <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
                    kick:xqc, twitch:ibai
                  </code>
                  ).
                </p>
              )}
            </form>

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
                  {recentChannels.map((item) => (
                    <div
                      key={item.id}
                      className="group inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900/75 text-xs transition-colors hover:border-zinc-700 hover:bg-zinc-900"
                    >
                      <button
                        type="button"
                        onClick={() => handleAddStream(item)}
                        className="inline-flex items-center gap-2 py-1.5 pl-3 pr-2 text-zinc-200 hover:text-white"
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
                        onClick={() => handleRemoveRecent(item.id)}
                        aria-label={`Eliminar ${item.channel} de recientes`}
                        className="mr-1 rounded-full p-1 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Quick-start combos */}
            <section className="mt-10 w-full max-w-4xl">
              <div className="mb-3.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 text-[#53FC18]" />
                <span>Inicio rápido — Combos populares</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {QUICK_COMBOS.map((combo) => (
                  <button
                    key={combo.title}
                    type="button"
                    onClick={() => handleAddMultipleStreams(combo.channels)}
                    className="group flex flex-col items-start rounded-xl border border-zinc-800/90 bg-[#0f0f13]/80 p-4 text-left transition-all hover:border-zinc-700 hover:bg-zinc-900/90"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-100 group-hover:text-white">
                        {combo.title}
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800/80 text-zinc-300 transition-colors group-hover:bg-zinc-100 group-hover:text-zinc-950">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">{combo.subtitle}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {combo.channels.map((ch) => (
                        <span
                          key={ch.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] font-medium text-zinc-300"
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              ch.platform === 'kick' ? 'bg-[#53FC18]' : 'bg-[#9146FF]'
                            }`}
                          />
                          {ch.channel}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </section>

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
