'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Radio, RefreshCw, Star } from 'lucide-react';
import type {
  LiveStreamInfo,
  Platform,
  PlatformSessionState,
  StreamChannel,
} from '@/types/stream';

export interface LiveChannelsSectionProps {
  favorites: StreamChannel[];
  recentChannels: StreamChannel[];
  favoriteIds: Set<string>;
  kickSession: PlatformSessionState;
  twitchSession: PlatformSessionState;
  onAddStream: (stream: StreamChannel) => void;
  onToggleFavorite: (stream: StreamChannel) => void;
}

type PlatformFilter = 'all' | Platform;

function formatViewerCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

export function LiveChannelsSection({
  favorites,
  recentChannels,
  favoriteIds,
  kickSession,
  twitchSession,
  onAddStream,
  onToggleFavorite,
}: LiveChannelsSectionProps) {
  const [liveStreams, setLiveStreams] = useState<LiveStreamInfo[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasFetched, setHasFetched] = useState<boolean>(false);
  const [filter, setFilter] = useState<PlatformFilter>('all');
  const [failedThumbnails, setFailedThumbnails] = useState<Set<string>>(() => new Set());
  const [returnTo, setReturnTo] = useState<string>('/');

  useEffect(() => {
    setReturnTo(`${window.location.pathname}${window.location.search}` || '/');
  }, []);

  const { kickSlugs, twitchSlugs } = useMemo(() => {
    const kickSet = new Set<string>();
    const twitchSet = new Set<string>();
    for (const ch of [...favorites, ...recentChannels]) {
      const slug = ch.channel.toLowerCase();
      if (ch.platform === 'kick') {
        kickSet.add(slug);
      } else {
        twitchSet.add(slug);
      }
    }
    return {
      kickSlugs: Array.from(kickSet).sort().join(','),
      twitchSlugs: Array.from(twitchSet).sort().join(','),
    };
  }, [favorites, recentChannels]);

  const hasChannelsToCheck = kickSlugs.length > 0 || twitchSlugs.length > 0;
  const anyPlatformConfiguredOrAuth =
    kickSession.configured ||
    kickSession.authenticated ||
    twitchSession.configured ||
    twitchSession.authenticated;

  const canQueryLive =
    twitchSession.authenticated || (hasChannelsToCheck && anyPlatformConfiguredOrAuth);

  const fetchLiveData = useCallback(
    async (signal?: AbortSignal) => {
      if (!canQueryLive) {
        setLiveStreams([]);
        setIsLoading(false);
        setHasFetched(false);
        return;
      }

      setIsLoading(true);
      try {
        const requests: Promise<LiveStreamInfo[]>[] = [];

        if (twitchSession.authenticated) {
          requests.push(
            fetch('/api/twitch/followed', { signal })
              .then(async (res) => {
                if (!res.ok) return [];
                const data = (await res.json()) as { streams?: LiveStreamInfo[] };
                return Array.isArray(data.streams) ? data.streams : [];
              })
              .catch(() => [])
          );
        }

        if (hasChannelsToCheck && anyPlatformConfiguredOrAuth) {
          const params = new URLSearchParams();
          if (kickSlugs) params.set('kick', kickSlugs);
          if (twitchSlugs) params.set('twitch', twitchSlugs);
          requests.push(
            fetch(`/api/live?${params.toString()}`, { signal })
              .then(async (res) => {
                if (!res.ok) return [];
                const data = (await res.json()) as { streams?: LiveStreamInfo[] };
                return Array.isArray(data.streams) ? data.streams : [];
              })
              .catch(() => [])
          );
        }

        const results = await Promise.all(requests);
        if (signal?.aborted) return;

        const merged = new Map<string, LiveStreamInfo>();
        for (const list of results) {
          for (const item of list) {
            if (!item || !item.isLive) continue;
            const key = `${item.platform}:${item.channel.toLowerCase()}`;
            const existing = merged.get(key);
            if (!existing) {
              merged.set(key, item);
            } else {
              merged.set(key, {
                ...existing,
                ...item,
                isFollowed: Boolean(existing.isFollowed || item.isFollowed),
                thumbnailUrl: item.thumbnailUrl || existing.thumbnailUrl,
                avatarUrl: item.avatarUrl || existing.avatarUrl,
                viewerCount: Math.max(existing.viewerCount, item.viewerCount),
              });
            }
          }
        }

        const sorted = Array.from(merged.values()).sort(
          (a, b) => b.viewerCount - a.viewerCount
        );
        setLiveStreams(sorted);
        setHasFetched(true);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [
      canQueryLive,
      twitchSession.authenticated,
      hasChannelsToCheck,
      anyPlatformConfiguredOrAuth,
      kickSlugs,
      twitchSlugs,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchLiveData(controller.signal);
    return () => controller.abort();
  }, [fetchLiveData]);

  const filteredStreams = useMemo(() => {
    if (filter === 'all') return liveStreams;
    return liveStreams.filter((s) => s.platform === filter);
  }, [liveStreams, filter]);

  const showKickConnect = kickSession.configured && !kickSession.authenticated;
  const showTwitchConnect = twitchSession.configured && !twitchSession.authenticated;

  // If neither platform is configured/connected AND there's nothing to check or show, keep landing clean
  if (!canQueryLive && !showKickConnect && !showTwitchConnect) {
    return null;
  }

  return (
    <section className="mt-9 w-full max-w-4xl">
      {/* Header row */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            {liveStreams.length > 0 && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                liveStreams.length > 0 ? 'bg-rose-500' : 'bg-zinc-600'
              }`}
            />
          </span>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            En vivo ahora
          </h2>
          {liveStreams.length > 0 && (
            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-400">
              {liveStreams.length}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Platform filter pills (show when we can query live streams) */}
          {canQueryLive && (
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950/90 p-0.5 text-[11px] font-medium">
              {(['all', 'kick', 'twitch'] as const).map((tab) => {
                const isActive = filter === tab;
                const label = tab === 'all' ? 'Todos' : tab === 'kick' ? 'Kick' : 'Twitch';
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      isActive
                        ? tab === 'kick'
                          ? 'bg-[#53FC18]/15 text-[#53FC18]'
                          : tab === 'twitch'
                            ? 'bg-[#9146FF]/20 text-[#b785ff]'
                            : 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact connect pills if configured & not authenticated */}
          {showTwitchConnect && (
            <a
              href={`/api/auth/twitch/login?returnTo=${encodeURIComponent(returnTo)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#9146FF]/35 bg-[#9146FF]/15 px-2.5 py-1 text-[11px] font-semibold text-[#c59cff] transition-colors hover:bg-[#9146FF]/25 hover:text-white"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#9146FF]" />
              Conectar Twitch
            </a>
          )}
          {showKickConnect && (
            <a
              href={`/api/auth/kick/login?returnTo=${encodeURIComponent(returnTo)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#53FC18]/30 bg-[#53FC18]/10 px-2.5 py-1 text-[11px] font-semibold text-[#53FC18] transition-colors hover:bg-[#53FC18]/20"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#53FC18]" />
              Conectar Kick
            </a>
          )}

          {/* Refresh button */}
          {canQueryLive && (
            <button
              type="button"
              onClick={() => void fetchLiveData()}
              disabled={isLoading}
              title="Actualizar canales en vivo"
              aria-label="Actualizar canales en vivo"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {!canQueryLive ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0f0f13]/70 px-4 py-3 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-zinc-500" />
            <span>
              Conecta tu cuenta de Twitch o Kick para ver tus canales seguidos y favoritos en vivo
              aquí.
            </span>
          </div>
        </div>
      ) : isLoading && !hasFetched ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-zinc-800/80 bg-[#0f0f13]/80"
            >
              <div className="aspect-video animate-pulse bg-zinc-900" />
              <div className="space-y-2 p-3">
                <div className="h-3.5 w-2/5 animate-pulse rounded bg-zinc-800" />
                <div className="h-3 w-4/5 animate-pulse rounded bg-zinc-800/70" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredStreams.length === 0 ? (
        <div className="rounded-xl border border-zinc-800/70 bg-[#0f0f13]/60 px-4 py-5 text-center text-xs text-zinc-500">
          {liveStreams.length === 0
            ? 'Ninguno de tus canales favoritos o seguidos está en vivo en este momento.'
            : `No hay canales de ${filter === 'kick' ? 'Kick' : 'Twitch'} en vivo en este momento.`}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStreams.map((item) => {
            const channelSlug = item.channel.toLowerCase();
            const streamId = `${item.platform}:${channelSlug}`;
            const isFav = favoriteIds.has(streamId);
            const hasValidThumb = Boolean(item.thumbnailUrl) && !failedThumbnails.has(streamId);

            return (
              <div
                key={streamId}
                role="button"
                tabIndex={0}
                onClick={() =>
                  onAddStream({
                    id: streamId,
                    platform: item.platform,
                    channel: channelSlug,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onAddStream({
                      id: streamId,
                      platform: item.platform,
                      channel: channelSlug,
                    });
                  }
                }}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-zinc-800/90 bg-[#0f0f13]/90 text-left transition-all hover:border-zinc-700 hover:bg-zinc-900/95 focus:outline-none focus:ring-2 focus:ring-zinc-600"
              >
                {/* 16:9 Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
                  {hasValidThumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnailUrl}
                      alt={`${item.displayName} en vivo`}
                      loading="lazy"
                      onError={() =>
                        setFailedThumbnails((prev) => {
                          const next = new Set(prev);
                          next.add(streamId);
                          return next;
                        })
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${
                        item.platform === 'kick'
                          ? 'from-[#53FC18]/20 via-zinc-950 to-zinc-900'
                          : 'from-[#9146FF]/25 via-zinc-950 to-zinc-900'
                      }`}
                    >
                      <span
                        className={`text-2xl font-bold uppercase tracking-wider opacity-40 ${
                          item.platform === 'kick' ? 'text-[#53FC18]' : 'text-[#9146FF]'
                        }`}
                      >
                        {item.displayName.slice(0, 2)}
                      </span>
                    </div>
                  )}

                  {/* Top overlay: EN VIVO + viewers on left, platform badge on right */}
                  <div className="pointer-events-none absolute inset-x-2 top-2 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm">
                      <span className="rounded bg-rose-600 px-1 py-[1px] text-[9px] font-bold tracking-wide text-white">
                        EN VIVO
                      </span>
                      <span className="inline-flex items-center gap-1 text-zinc-200">
                        <Eye className="h-2.5 w-2.5 text-zinc-400" />
                        {formatViewerCount(item.viewerCount)}
                      </span>
                    </div>

                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm ${
                        item.platform === 'kick'
                          ? 'bg-[#53FC18]/20 text-[#53FC18] ring-1 ring-[#53FC18]/40'
                          : 'bg-[#9146FF]/25 text-[#c9a3ff] ring-1 ring-[#9146FF]/45'
                      }`}
                    >
                      {item.platform}
                    </span>
                  </div>
                </div>

                {/* Card footer */}
                <div className="flex items-start justify-between gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-zinc-100 group-hover:text-white">
                        {item.displayName || item.channel}
                      </span>
                      {item.isFollowed && (
                        <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-zinc-400">
                          Seguido
                        </span>
                      )}
                    </div>
                    {item.title && (
                      <p className="mt-0.5 truncate text-xs text-zinc-400" title={item.title}>
                        {item.title}
                      </p>
                    )}
                    {item.category && (
                      <p className="mt-1 truncate text-[11px] font-medium text-zinc-500">
                        {item.category}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite({
                        id: streamId,
                        platform: item.platform,
                        channel: channelSlug,
                      });
                    }}
                    title={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                    aria-label={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                    className={`shrink-0 rounded-lg p-1.5 transition-colors hover:bg-zinc-800 ${
                      isFav ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400' : ''}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
