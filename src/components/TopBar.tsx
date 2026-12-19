'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Share2,
  Check,
  Trash2,
  MessageSquare,
  LayoutGrid,
  Columns2,
  Grid2x2,
  LayoutPanelLeft,
  Maximize2,
  User,
  LogIn,
  LogOut,
} from 'lucide-react';
import type {
  LayoutMode,
  Platform,
  StreamChannel,
  PlatformSessionState,
} from '@/types/stream';
import { ChannelSearchInput } from './ChannelSearchInput';

export interface TopBarProps {
  streams: StreamChannel[];
  layout: LayoutMode;
  isChatOpen: boolean;
  onAddStream: (stream: StreamChannel) => void;
  onChangeLayout: (layout: LayoutMode) => void;
  onToggleChat: () => void;
  onClearAll: () => void;
  onCopyShareUrl: () => Promise<boolean>;
  kickSession?: PlatformSessionState;
  twitchSession?: PlatformSessionState;
  onLogoutKick?: () => void;
  onLogoutTwitch?: () => void;
  knownChannels?: StreamChannel[];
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
  kickSession,
  twitchSession,
  onLogoutKick,
  onLogoutTwitch,
  knownChannels,
}: TopBarProps) {
  const [platform, setPlatform] = useState<Platform>('kick');
  const [copied, setCopied] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);

  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accountsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!accountsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        accountsRef.current &&
        !accountsRef.current.contains(e.target as Node)
      ) {
        setAccountsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountsOpen]);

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

  const handleConnect = (target: Platform) => {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/api/auth/${target}/login?returnTo=${encodeURIComponent(returnTo)}`;
  };

  const isKickConnected = Boolean(kickSession?.authenticated);
  const isTwitchConnected = Boolean(twitchSession?.authenticated);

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

        {/* Center: Live Autocomplete Channel Search */}
        <div className="order-3 w-full min-w-0 md:order-2 md:w-auto md:flex-1 md:max-w-lg">
          <ChannelSearchInput
            defaultPlatform={platform}
            onPlatformChange={setPlatform}
            onAddStream={onAddStream}
            knownChannels={knownChannels}
            variant="topbar"
          />
        </div>

        {/* Right: Layout Controls, Accounts, Share, Clear, Chat Toggle */}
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

          {/* Accounts Popover Trigger */}
          <div ref={accountsRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountsOpen((prev) => !prev)}
              title="Cuentas conectadas"
              aria-label="Cuentas conectadas"
              aria-expanded={accountsOpen}
              className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                accountsOpen
                  ? 'border-zinc-600 bg-zinc-800 text-white'
                  : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <User className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Cuentas</span>
              {(isKickConnected || isTwitchConnected) && (
                <span className="flex items-center gap-1" aria-hidden="true">
                  {isKickConnected && (
                    <span className="h-2 w-2 rounded-full bg-[#53FC18] shadow-[0_0_6px_rgba(83,252,24,0.8)]" />
                  )}
                  {isTwitchConnected && (
                    <span className="h-2 w-2 rounded-full bg-[#9146FF] shadow-[0_0_6px_rgba(145,70,255,0.85)]" />
                  )}
                </span>
              )}
            </button>

            {accountsOpen && (
              <div
                role="dialog"
                aria-label="Cuentas de Kick y Twitch"
                className="absolute right-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-zinc-800 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur-md"
              >
                <p className="mb-2.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Cuentas conectadas
                </p>

                <div className="space-y-2">
                  {/* Kick Account Row */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-[#53FC18]"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-zinc-100">
                          Kick
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                        {isKickConnected
                          ? kickSession?.user?.name || 'Conectado'
                          : kickSession?.configured
                            ? 'No conectado'
                            : 'OAuth no configurado'}
                      </p>
                    </div>

                    {isKickConnected ? (
                      <button
                        type="button"
                        onClick={() => {
                          onLogoutKick?.();
                          setAccountsOpen(false);
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Desconectar</span>
                      </button>
                    ) : kickSession?.configured ? (
                      <button
                        type="button"
                        onClick={() => handleConnect('kick')}
                        className="flex shrink-0 items-center gap-1 rounded-md bg-[#53FC18] px-2.5 py-1 text-[11px] font-bold text-zinc-950 transition-colors hover:bg-[#66ff33] cursor-pointer"
                      >
                        <LogIn className="h-3 w-3" />
                        <span>Conectar</span>
                      </button>
                    ) : (
                      <span className="shrink-0 rounded bg-zinc-800/90 px-1.5 py-0.5 text-[10px] text-zinc-500">
                        .env.local
                      </span>
                    )}
                  </div>

                  {/* Twitch Account Row */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-[#9146FF]"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-zinc-100">
                          Twitch
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                        {isTwitchConnected
                          ? twitchSession?.user?.name || 'Conectado'
                          : twitchSession?.configured
                            ? 'No conectado'
                            : 'OAuth no configurado'}
                      </p>
                    </div>

                    {isTwitchConnected ? (
                      <button
                        type="button"
                        onClick={() => {
                          onLogoutTwitch?.();
                          setAccountsOpen(false);
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Desconectar</span>
                      </button>
                    ) : twitchSession?.configured ? (
                      <button
                        type="button"
                        onClick={() => handleConnect('twitch')}
                        className="flex shrink-0 items-center gap-1 rounded-md bg-[#9146FF] px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#a366ff] cursor-pointer"
                      >
                        <LogIn className="h-3 w-3" />
                        <span>Conectar</span>
                      </button>
                    ) : (
                      <span className="shrink-0 rounded bg-zinc-800/90 px-1.5 py-0.5 text-[10px] text-zinc-500">
                        .env.local
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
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
