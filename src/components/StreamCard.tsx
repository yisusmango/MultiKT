'use client';

import type { CSSProperties } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  MessageSquare,
  Minimize2,
  Tv,
  X,
} from 'lucide-react';
import type { StreamChannel } from '@/types/stream';
import { getExternalChannelUrl, getPlayerEmbedUrl } from '@/lib/stream-utils';

export interface StreamCardProps {
  stream: StreamChannel;
  index: number;
  total: number;
  isFocused: boolean;
  parentHost: string;
  className?: string;
  style?: CSSProperties;
  onRemove: (id: string) => void;
  onFocus: (id: string) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
  onOpenChat: (id: string) => void;
}

export function StreamCard({
  stream,
  index,
  total,
  isFocused,
  parentHost,
  className = '',
  style,
  onRemove,
  onFocus,
  onMove,
  onOpenChat,
}: StreamCardProps) {
  const isKick = stream.platform === 'kick';
  const platformLabel = isKick ? 'Kick' : 'Twitch';
  const embedUrl = parentHost ? getPlayerEmbedUrl(stream, parentHost) : '';
  const externalUrl = getExternalChannelUrl(stream);

  const canMoveLeft = index > 0;
  const canMoveRight = index < total - 1;

  const focusBorderClass = isFocused
    ? isKick
      ? 'border-[#53FC18]/60 ring-1 ring-[#53FC18]/30'
      : 'border-[#9146FF]/60 ring-1 ring-[#9146FF]/30'
    : 'border-zinc-800/80 hover:border-zinc-700/80';

  return (
    <div
      style={style}
      className={`group relative h-full w-full min-h-0 min-w-0 overflow-hidden rounded-md border bg-[#09090b] transition-colors ${focusBorderClass} ${className}`}
    >
      {/* Top hover overlay bar — never blocks video controls when idle */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/90 via-black/65 to-transparent px-2.5 pt-2 pb-5 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
        {/* Platform badge + channel name */}
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
              isKick
                ? 'border border-[#53FC18]/35 bg-[#53FC18]/15 text-[#53FC18]'
                : 'border border-[#9146FF]/40 bg-[#9146FF]/20 text-[#c49bff]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isKick ? 'bg-[#53FC18]' : 'bg-[#9146FF]'
              }`}
            />
            {platformLabel}
          </span>
          <span
            className="truncate text-xs font-semibold text-zinc-100 drop-shadow-sm"
            title={stream.channel}
          >
            {stream.channel}
          </span>
        </div>

        {/* Stream actions */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onFocus(stream.id)}
            title={isFocused ? 'Quitar enfoque' : 'Enfocar stream'}
            aria-label={isFocused ? 'Quitar enfoque' : 'Enfocar stream'}
            className={`flex h-7 w-7 items-center justify-center rounded border backdrop-blur-sm transition-colors ${
              isFocused
                ? isKick
                  ? 'border-[#53FC18]/50 bg-[#53FC18]/20 text-[#53FC18]'
                  : 'border-[#9146FF]/50 bg-[#9146FF]/25 text-[#c49bff]'
                : 'border-zinc-700/60 bg-zinc-900/85 text-zinc-300 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            {isFocused ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenChat(stream.id)}
            title="Abrir chat"
            aria-label={`Abrir chat de ${stream.channel}`}
            className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700/60 bg-zinc-900/85 text-zinc-300 backdrop-blur-sm transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <MessageSquare className="h-3.5 w-3.5" />
          </button>

          {total > 1 && (
            <>
              <button
                type="button"
                onClick={() => onMove(index, index - 1)}
                disabled={!canMoveLeft}
                title="Mover a la izquierda"
                aria-label={`Mover ${stream.channel} a la izquierda`}
                className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700/60 bg-zinc-900/85 text-zinc-300 backdrop-blur-sm transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onMove(index, index + 1)}
                disabled={!canMoveRight}
                title="Mover a la derecha"
                aria-label={`Mover ${stream.channel} a la derecha`}
                className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700/60 bg-zinc-900/85 text-zinc-300 backdrop-blur-sm transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={`Abrir en ${platformLabel}`}
            aria-label={`Abrir ${stream.channel} en ${platformLabel}`}
            className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700/60 bg-zinc-900/85 text-zinc-300 backdrop-blur-sm transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => onRemove(stream.id)}
            title="Cerrar stream"
            aria-label={`Cerrar ${stream.channel}`}
            className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700/60 bg-zinc-900/85 text-zinc-300 backdrop-blur-sm transition-colors hover:border-red-500/50 hover:bg-red-500/20 hover:text-red-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Player iframe (only mounted once parentHost is available on client) */}
      {embedUrl ? (
        <iframe
          src={embedUrl}
          title={`${platformLabel} - ${stream.channel}`}
          className="h-full w-full border-0 bg-black"
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#0c0c10] p-4 text-zinc-400">
          <div
            className={`flex h-11 w-11 animate-pulse items-center justify-center rounded-xl border ${
              isKick
                ? 'border-[#53FC18]/30 bg-[#53FC18]/10 text-[#53FC18]'
                : 'border-[#9146FF]/35 bg-[#9146FF]/15 text-[#9146FF]'
            }`}
          >
            <Tv className="h-5 w-5" />
          </div>
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="text-xs font-semibold text-zinc-200">
              {stream.channel}
            </span>
            <span className="text-[11px] text-zinc-500">
              Cargando reproductor de {platformLabel}...
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
