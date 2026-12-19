'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  Share2,
  Check,
  Trash2,
  MessageSquare,
  LayoutGrid,
  Columns2,
  Grid2x2,
  LayoutPanelLeft,
  Maximize2,
  AlertCircle,
} from 'lucide-react';
import type { LayoutMode, Platform, StreamChannel } from '@/types/stream';
import { parseStreamInput } from '@/lib/stream-utils';

export interface TopBarProps {
  streams: StreamChannel[];
  layout: LayoutMode;
  isChatOpen: boolean;
  onAddStream: (stream: StreamChannel) => void;
  onChangeLayout: (layout: LayoutMode) => void;
  onToggleChat: () => void;
  onClearAll: () => void;
  onCopyShareUrl: () => Promise<boolean>;
}

const LAYOUT_OPTIONS: {
  mode: LayoutMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { mode: 'auto', label: 'Cuadrícula automática', icon: LayoutGrid },
  { mode: 'grid-2', label: '2 columnas', icon: Columns2 },
  { mode: 'grid-4', label: 'Cuadrícula 2×2', icon: Grid2x2 },
  { mode: 'focus', label: 'Modo enfoque', icon: LayoutPanelLeft },
  { mode: 'single', label: 'Vista única', icon: Maximize2 },
];

export function TopBar({
  streams,
  layout,
  isChatOpen,
  onAddStream,
  onChangeLayout,
  onToggleChat,
  onClearAll,
  onCopyShareUrl,
}: TopBarProps) {
  const [platform, setPlatform] = useState<Platform>('kick');
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const showError = (msg: string) => {
    setError(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setError(null), 3500);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) {
      showError('Ingresa un canal o URL');
      return;
    }

    const parsed = parseStreamInput(trimmed, platform);
    if (!parsed) {
      showError('Canal o URL no válido');
      return;
    }

    if (streams.some((s) => s.id === parsed.id)) {
      showError(`${parsed.channel} ya está activo`);
      return;
    }

    onAddStream(parsed);
    setInput('');
    setError(null);
  };

  const handleShare = async () => {
    try {
      const ok = await onCopyShareUrl();
      if (ok) {
        setCopied(true);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Clipboard failure is handled gracefully without crashing
    }
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
      <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-1.5">
        {/* Left: MultiKT Logo / Wordmark */}
        <div className="flex shrink-0 items-center gap-2 select-none">
          <svg
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-7 w-7 shrink-0 rounded-lg shadow-[0_0_12px_rgba(0,0,0,0.6)]"
            aria-hidden="true"
          >
            <rect
              x="0.75"
              y="0.75"
              width="30.5"
              height="30.5"
              rx="7.25"
              fill="#09090b"
              stroke="#27272a"
              strokeWidth="1.5"
            />
            {/* Left Kick green split-screen pane */}
            <rect x="4.5" y="6.5" width="10.25" height="19" rx="2.5" fill="#53FC18" />
            <path d="M8.25 13L12.25 16L8.25 19V13Z" fill="#09090b" />
            {/* Right Twitch purple split-screen pane */}
            <rect x="17.25" y="6.5" width="10.25" height="19" rx="2.5" fill="#9146FF" />
            <path d="M20.75 13L24.75 16L20.75 19V13Z" fill="#ffffff" />
          </svg>
          <span className="text-base font-bold tracking-tight text-zinc-100">
            Multi
            <span className="text-[#53FC18]">K</span>
            <span className="text-[#9146FF]">T</span>
          </span>
        </div>

        {/* Center: Quick-Add Stream Form */}
        <div className="relative order-3 w-full min-w-0 md:order-2 md:w-auto md:flex-1 md:max-w-lg">
          <form
            onSubmit={handleSubmit}
            className={`flex h-9 w-full items-center gap-1 rounded-lg border bg-zinc-900/90 p-1 transition-colors ${
              error
                ? 'border-red-500/70 focus-within:border-red-400'
                : 'border-zinc-800 focus-within:border-zinc-600'
            }`}
            noValidate
          >
            {/* Platform Pill Toggle */}
            <div
              className="flex shrink-0 items-center rounded-md bg-zinc-950/90 p-0.5"
              role="group"
              aria-label="Plataforma por defecto"
            >
              <button
                type="button"
                onClick={() => setPlatform('kick')}
                className={`rounded px-2 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  platform === 'kick'
                    ? 'bg-[#53FC18]/20 text-[#53FC18] shadow-[inset_0_0_0_1px_rgba(83,252,24,0.45)]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                aria-pressed={platform === 'kick'}
                title="Seleccionar Kick"
              >
                Kick
              </button>
              <button
                type="button"
                onClick={() => setPlatform('twitch')}
                className={`rounded px-2 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  platform === 'twitch'
                    ? 'bg-[#9146FF]/25 text-[#c49bff] shadow-[inset_0_0_0_1px_rgba(145,70,255,0.5)]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                aria-pressed={platform === 'twitch'}
                title="Seleccionar Twitch"
              >
                Twitch
              </button>
            </div>

            {/* Channel / URL Input */}
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Añadir canal o URL..."
              aria-label="Añadir canal o URL de Kick o Twitch"
              aria-invalid={Boolean(error)}
              className="min-w-0 flex-1 bg-transparent px-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none sm:text-sm"
            />

            {/* Submit Button */}
            <button
              type="submit"
              className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                platform === 'kick'
                  ? 'bg-[#53FC18] text-zinc-950 hover:bg-[#66ff33]'
                  : 'bg-[#9146FF] text-white hover:bg-[#a366ff]'
              }`}
              title="Añadir stream"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Añadir</span>
            </button>
          </form>

          {/* Subtle Inline Validation Feedback */}
          {error && (
            <div
              role="alert"
              className="absolute left-0 top-full mt-1.5 z-40 flex items-center gap-1.5 rounded-md border border-red-500/40 bg-zinc-950/95 px-2.5 py-1 text-xs text-red-400 shadow-lg backdrop-blur-md"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Right: Layout Controls, Share, Clear, Chat Toggle */}
        <div className="order-2 flex shrink-0 items-center gap-1.5 md:order-3">
          {/* Layout Mode Switcher */}
          <div
            className="flex items-center rounded-lg border border-zinc-800/90 bg-zinc-900/80 p-0.5"
            role="group"
            aria-label="Modo de diseño"
          >
            {LAYOUT_OPTIONS.map(({ mode, label, icon: Icon }) => {
              const active = layout === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeLayout(mode)}
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-zinc-700/90 text-white shadow-sm'
                      : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          {/* Share URL Button */}
          <button
            type="button"
            onClick={handleShare}
            title={copied ? '¡Enlace copiado!' : 'Compartir enlace'}
            aria-label={copied ? '¡Enlace copiado!' : 'Compartir enlace'}
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              copied
                ? 'border-[#53FC18]/50 bg-[#53FC18]/15 text-[#53FC18]'
                : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline">¡Copiado!</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline">Compartir</span>
              </>
            )}
          </button>

          {/* Clear All Button */}
          {streams.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Limpiar todos los streams"
              aria-label="Limpiar todos los streams"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Limpiar</span>
            </button>
          )}

          {/* Chat Sidebar Toggle Button */}
          <button
            type="button"
            onClick={onToggleChat}
            title={isChatOpen ? 'Ocultar chat' : 'Mostrar chat'}
            aria-label={isChatOpen ? 'Ocultar chat' : 'Mostrar chat'}
            aria-pressed={isChatOpen}
            className={`relative flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              isChatOpen
                ? 'border-[#9146FF]/60 bg-[#9146FF]/20 text-zinc-100'
                : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Chat</span>
            {streams.length > 0 && (
              <span
                className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ${
                  isChatOpen
                    ? 'bg-[#9146FF] text-white'
                    : 'bg-zinc-700 text-zinc-200'
                }`}
              >
                {streams.length}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
