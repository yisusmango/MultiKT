'use client';

import React, { useState, useEffect, useRef, useMemo, useId } from 'react';
import { Plus, AlertCircle, Loader2, Search, Radio } from 'lucide-react';
import type {
  Platform,
  StreamChannel,
  SearchChannelResult,
} from '@/types/stream';
import { parseStreamInput } from '@/lib/stream-utils';

export interface ChannelSearchInputProps {
  defaultPlatform: Platform;
  onPlatformChange?: (platform: Platform) => void;
  onAddStream: (stream: StreamChannel) => void;
  knownChannels?: StreamChannel[];
  variant?: 'topbar' | 'hero';
  placeholder?: string;
}

interface DropdownOption {
  key: string;
  platform: Platform;
  channel: string;
  displayName: string;
  isLive: boolean;
  viewerCount?: number;
  category?: string;
  title?: string;
  avatarUrl?: string;
  isKnown?: boolean;
  isQuickAdd?: boolean;
}

function formatViewerCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

function isUrlOrMultiInput(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.includes('http://') ||
    lower.includes('https://') ||
    lower.includes('kick.com/') ||
    lower.includes('twitch.tv/') ||
    lower.includes(',')
  );
}

function extractSearchTarget(
  raw: string,
  fallbackPlatform: Platform
): { platform: Platform; query: string } {
  const trimmed = raw.trim();
  const prefixMatch = trimmed.match(/^(kick|twitch)\s*:\s*(.*)$/i);
  if (prefixMatch?.[1]) {
    return {
      platform: prefixMatch[1].toLowerCase() as Platform,
      query: (prefixMatch[2] ?? '').trim(),
    };
  }
  return { platform: fallbackPlatform, query: trimmed };
}

function ChannelAvatar({
  avatarUrl,
  displayName,
  platform,
}: {
  avatarUrl?: string;
  displayName: string;
  platform: Platform;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (displayName.trim()[0] ?? '?').toUpperCase();
  const isKick = platform === 'kick';

  if (avatarUrl && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt=""
        onError={() => setImgFailed(true)}
        className="h-8 w-8 shrink-0 rounded-full border border-zinc-800 bg-zinc-900 object-cover"
      />
    );
  }

  return (
    <div
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
        isKick
          ? 'border-[#53FC18]/35 bg-[#53FC18]/15 text-[#53FC18]'
          : 'border-[#9146FF]/40 bg-[#9146FF]/20 text-[#c49bff]'
      }`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}

export function ChannelSearchInput({
  defaultPlatform,
  onPlatformChange,
  onAddStream,
  knownChannels = [],
  variant = 'topbar',
  placeholder,
}: ChannelSearchInputProps) {
  const [platform, setPlatform] = useState<Platform>(defaultPlatform);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [apiResults, setApiResults] = useState<SearchChannelResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPlatform(defaultPlatform);
  }, [defaultPlatform]);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const trimmed = input.trim();
  const shouldSearch = trimmed.length > 0 && !isUrlOrMultiInput(trimmed);
  const { platform: searchPlatform, query: searchQuery } = useMemo(
    () => extractSearchTarget(trimmed, platform),
    [trimmed, platform]
  );

  // Debounced live API search
  useEffect(() => {
    if (!shouldSearch || searchQuery.length < 2) {
      setApiResults([]);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?platform=${encodeURIComponent(searchPlatform)}&q=${encodeURIComponent(searchQuery)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setApiResults([]);
          return;
        }
        const data = (await res.json()) as { results?: SearchChannelResult[] };
        setApiResults(Array.isArray(data.results) ? data.results : []);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setApiResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [shouldSearch, searchPlatform, searchQuery]);

  // Combine immediate knownChannels filter + API results + bottom quick-add row
  const options = useMemo<DropdownOption[]>(() => {
    if (!shouldSearch || !searchQuery) return [];

    const lowerQuery = searchQuery.toLowerCase();
    const map = new Map<string, DropdownOption>();

    // 1. Add API results first (richest live metadata)
    for (const r of apiResults) {
      const normalizedChannel = r.channel.toLowerCase();
      const key = `${r.platform}:${normalizedChannel}`;
      map.set(key, {
        key,
        platform: r.platform,
        channel: normalizedChannel,
        displayName: r.displayName || r.channel,
        isLive: r.isLive,
        viewerCount: r.viewerCount,
        category: r.category,
        title: r.title,
        avatarUrl: r.avatarUrl,
      });
    }

    // 2. Merge matching knownChannels (favorites/recents) immediately
    for (const ch of knownChannels) {
      if (!ch.channel.toLowerCase().includes(lowerQuery)) continue;
      // Show matching known channels for current platform (or any if exact prefix wasn't used)
      const key = `${ch.platform}:${ch.channel.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.isKnown = true;
      } else if (ch.platform === searchPlatform) {
        map.set(key, {
          key,
          platform: ch.platform,
          channel: ch.channel.toLowerCase(),
          displayName: ch.channel,
          isLive: false,
          isKnown: true,
        });
      }
    }

    const list = Array.from(map.values()).sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      const aExact = a.channel === lowerQuery ? 1 : 0;
      const bExact = b.channel === lowerQuery ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return (b.viewerCount ?? 0) - (a.viewerCount ?? 0);
    });

    // 3. Bottom quick-action row if exact parsed input isn't already top result
    const parsedDirect = parseStreamInput(trimmed, platform);
    if (parsedDirect) {
      const top = list[0];
      const isAlreadyTop =
        top &&
        top.platform === parsedDirect.platform &&
        top.channel === parsedDirect.channel.toLowerCase();
      if (!isAlreadyTop) {
        list.push({
          key: `quick:${parsedDirect.id}`,
          platform: parsedDirect.platform,
          channel: parsedDirect.channel.toLowerCase(),
          displayName: parsedDirect.channel,
          isLive: false,
          isQuickAdd: true,
        });
      }
    }

    return list;
  }, [shouldSearch, searchQuery, apiResults, knownChannels, searchPlatform, trimmed, platform]);

  // Reset highlight when option list changes
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [options.length, searchQuery, searchPlatform]);

  const showError = (msg: string) => {
    setError(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setError(null), 3500);
  };

  const handlePlatformSelect = (next: Platform) => {
    setPlatform(next);
    onPlatformChange?.(next);
  };

  const selectOption = (opt: DropdownOption) => {
    const channel = opt.channel.toLowerCase();
    onAddStream({
      id: `${opt.platform}:${channel}`,
      platform: opt.platform,
      channel,
    });
    setInput('');
    setError(null);
    setIsOpen(false);
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  const submitRawInput = () => {
    if (!trimmed) {
      showError('Ingresa un canal o URL');
      return;
    }

    // Support comma-separated multi-channel paste/submit (e.g. kick:xqc, twitch:ibai)
    const parts = trimmed
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const parsedStreams: StreamChannel[] = [];
    const seen = new Set<string>();

    for (const part of parts) {
      const parsed = parseStreamInput(part, platform);
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        parsedStreams.push(parsed);
      }
    }

    if (parsedStreams.length === 0) {
      showError('Canal o URL no válido');
      return;
    }

    for (const stream of parsedStreams) {
      onAddStream(stream);
    }

    setInput('');
    setError(null);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isOpen && highlightedIndex >= 0 && options[highlightedIndex]) {
      selectOption(options[highlightedIndex]);
      return;
    }
    submitRawInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || options.length === 0) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev <= 0 ? options.length - 1 : prev - 1
      );
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const isHero = variant === 'hero';
  const showDropdown = isOpen && shouldSearch && (options.length > 0 || isLoading);
  const resolvedPlaceholder =
    placeholder ??
    (isHero
      ? 'Canal o URL (ej. westcol, twitch:ibai)'
      : 'Añadir canal o URL...');

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <form
        onSubmit={handleSubmit}
        noValidate
        className={`flex w-full items-center border bg-zinc-900/90 transition-colors ${
          isHero
            ? 'min-h-[48px] gap-1.5 rounded-xl p-1.5 shadow-xl'
            : 'h-9 gap-1 rounded-lg p-1'
        } ${
          error
            ? 'border-red-500/70 focus-within:border-red-400'
            : 'border-zinc-800 focus-within:border-zinc-600'
        }`}
      >
        {/* Platform Pill Toggle */}
        <div
          className={`flex shrink-0 items-center bg-zinc-950/90 p-0.5 ${
            isHero ? 'rounded-lg' : 'rounded-md'
          }`}
          role="group"
          aria-label="Plataforma por defecto"
        >
          <button
            type="button"
            onClick={() => handlePlatformSelect('kick')}
            className={`font-semibold transition-all cursor-pointer ${
              isHero ? 'rounded-md px-2.5 py-1.5 text-xs' : 'rounded px-2 py-1 text-xs'
            } ${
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
            onClick={() => handlePlatformSelect('twitch')}
            className={`font-semibold transition-all cursor-pointer ${
              isHero ? 'rounded-md px-2.5 py-1.5 text-xs' : 'rounded px-2 py-1 text-xs'
            } ${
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
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setIsOpen(true);
            if (error) setError(null);
          }}
          onFocus={() => {
            if (trimmed.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-controls={listboxId}
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          aria-label="Buscar o añadir canal o URL de Kick o Twitch"
          aria-invalid={Boolean(error)}
          className={`min-w-0 flex-1 bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none ${
            isHero ? 'px-2.5 text-sm' : 'px-2 text-xs sm:text-sm'
          }`}
        />

        {/* Submit Button */}
        <button
          type="submit"
          className={`flex shrink-0 items-center gap-1 font-semibold transition-colors cursor-pointer ${
            isHero
              ? 'h-9 rounded-lg px-3.5 text-xs sm:text-sm'
              : 'h-7 rounded-md px-2.5 text-xs'
          } ${
            platform === 'kick'
              ? 'bg-[#53FC18] text-zinc-950 hover:bg-[#66ff33]'
              : 'bg-[#9146FF] text-white hover:bg-[#a366ff]'
          }`}
          title="Añadir stream"
        >
          <Plus className={isHero ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
          {isHero ? (
            <span>Añadir stream</span>
          ) : (
            <span className="hidden sm:inline">Añadir</span>
          )}
        </button>
      </form>

      {/* Autocomplete Dropdown */}
      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Sugerencias de canales"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/95 shadow-2xl backdrop-blur-md"
        >
          {isLoading && (
            <div className="flex items-center gap-2 border-b border-zinc-800/80 px-3 py-1.5 text-[11px] text-zinc-400">
              <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
              <span>
                Buscando en {searchPlatform === 'kick' ? 'Kick' : 'Twitch'}...
              </span>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto py-1">
            {options.map((opt, idx) => {
              const isHighlighted = idx === highlightedIndex;
              const isKick = opt.platform === 'kick';

              if (opt.isQuickAdd) {
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectOption(opt);
                    }}
                    className={`flex w-full items-center gap-2.5 border-t border-zinc-800/80 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-zinc-800/90 text-white'
                        : 'text-zinc-300 hover:bg-zinc-900'
                    }`}
                  >
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                        isKick
                          ? 'bg-[#53FC18]/15 text-[#53FC18]'
                          : 'bg-[#9146FF]/20 text-[#c49bff]'
                      }`}
                    >
                      <Search className="h-3.5 w-3.5" />
                    </div>
                    <span className="min-w-0 flex-1 truncate">
                      Añadir{' '}
                      <span className="font-semibold text-white">
                        &ldquo;{opt.displayName}&rdquo;
                      </span>{' '}
                      en{' '}
                      <span
                        className={
                          isKick
                            ? 'font-semibold text-[#53FC18]'
                            : 'font-semibold text-[#c49bff]'
                        }
                      >
                        {isKick ? 'Kick' : 'Twitch'}
                      </span>
                    </span>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  </button>
                );
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(opt);
                  }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                    isHighlighted ? 'bg-zinc-800/90' : 'hover:bg-zinc-900/90'
                  }`}
                >
                  <ChannelAvatar
                    avatarUrl={opt.avatarUrl}
                    displayName={opt.displayName}
                    platform={opt.platform}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-zinc-100 sm:text-sm">
                        {opt.displayName}
                      </span>
                      {opt.displayName.toLowerCase() !== opt.channel && (
                        <span className="truncate text-[11px] text-zinc-500">
                          @{opt.channel}
                        </span>
                      )}
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isKick ? 'bg-[#53FC18]' : 'bg-[#9146FF]'
                        }`}
                        aria-hidden="true"
                      />
                    </div>

                    {(opt.category || opt.title) && (
                      <p className="truncate text-[11px] text-zinc-400">
                        {opt.category}
                        {opt.category && opt.title ? ' · ' : ''}
                        {opt.title}
                      </p>
                    )}
                    {!opt.category && !opt.title && opt.isKnown && (
                      <p className="text-[11px] text-zinc-500">
                        Guardado · {isKick ? 'Kick' : 'Twitch'}
                      </p>
                    )}
                  </div>

                  {opt.isLive ? (
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="inline-flex items-center gap-1 rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                        <Radio className="h-2.5 w-2.5" />
                        EN VIVO
                      </span>
                      {typeof opt.viewerCount === 'number' &&
                        opt.viewerCount > 0 && (
                          <span className="text-[10px] font-medium text-zinc-400">
                            {formatViewerCount(opt.viewerCount)}
                          </span>
                        )}
                    </div>
                  ) : (
                    <span className="shrink-0 text-[10px] font-medium text-zinc-500">
                      {isKick ? 'Kick' : 'Twitch'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtle Inline Validation Feedback */}
      {error && (
        <div
          role="alert"
          className="absolute left-0 top-full z-40 mt-1.5 flex items-center gap-1.5 rounded-md border border-red-500/40 bg-zinc-950/95 px-2.5 py-1 text-xs text-red-400 shadow-lg backdrop-blur-md"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
