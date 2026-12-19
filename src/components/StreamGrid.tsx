'use client';

import type { CSSProperties } from 'react';
import type { LayoutMode, StreamChannel } from '@/types/stream';
import { StreamCard } from './StreamCard';

export interface StreamGridProps {
  streams: StreamChannel[];
  layout: LayoutMode;
  focusedId: string | null;
  parentHost: string;
  favoriteIds?: Set<string>;
  onRemove: (id: string) => void;
  onFocus: (id: string) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
  onOpenChat: (id: string) => void;
  onToggleFavorite?: (stream: StreamChannel) => void;
}

function getAutoGridClasses(count: number): string {
  if (count <= 1) {
    return 'grid-cols-1 grid-rows-1';
  }
  if (count === 2) {
    return 'grid-cols-1 md:grid-cols-2 md:grid-rows-1';
  }
  if (count <= 4) {
    return 'grid-cols-1 sm:grid-cols-2 sm:grid-rows-2';
  }
  if (count <= 6) {
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2';
  }
  if (count <= 9) {
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-3';
  }
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 auto-rows-[minmax(220px,1fr)] overflow-y-auto';
}

function getContainerLayout(
  layout: LayoutMode,
  count: number
): { className: string; style?: CSSProperties } {
  if (count <= 1 || layout === 'single') {
    return { className: 'grid-cols-1 grid-rows-1' };
  }

  switch (layout) {
    case 'grid-2':
      if (count <= 2) {
        return { className: 'grid-cols-1 md:grid-cols-2 md:grid-rows-1' };
      }
      if (count <= 4) {
        return { className: 'grid-cols-1 md:grid-cols-2 md:grid-rows-2' };
      }
      return {
        className:
          'grid-cols-1 md:grid-cols-2 auto-rows-[minmax(280px,1fr)] overflow-y-auto',
      };

    case 'grid-4':
      if (count <= 4) {
        return { className: 'grid-cols-1 sm:grid-cols-2 sm:grid-rows-2' };
      }
      return {
        className:
          'grid-cols-1 sm:grid-cols-2 auto-rows-[minmax(240px,1fr)] overflow-y-auto',
      };

    case 'focus': {
      const secondaryCount = count - 1;
      const isScrollableStrip = secondaryCount > 4;
      const rowTrack = isScrollableStrip
        ? 'lg:grid-rows-[repeat(var(--focus-rows),minmax(150px,1fr))] overflow-y-auto'
        : 'lg:grid-rows-[repeat(var(--focus-rows),minmax(0,1fr))]';

      return {
        className: `grid-cols-2 lg:grid-cols-4 ${rowTrack}`,
        style: {
          '--focus-rows': secondaryCount,
        } as CSSProperties,
      };
    }

    case 'auto':
    default:
      return { className: getAutoGridClasses(count) };
  }
}

export function StreamGrid({
  streams,
  layout,
  focusedId,
  parentHost,
  favoriteIds,
  onRemove,
  onFocus,
  onMove,
  onOpenChat,
  onToggleFavorite,
}: StreamGridProps) {
  if (streams.length === 0) {
    return null;
  }

  const effectiveFocusedId =
    focusedId && streams.some((s) => s.id === focusedId)
      ? focusedId
      : streams[0].id;

  const { className: gridLayoutClass, style: gridStyle } = getContainerLayout(
    layout,
    streams.length
  );

  return (
    <div
      style={gridStyle}
      className={`grid h-full w-full min-h-0 gap-1.5 p-1.5 ${gridLayoutClass}`}
    >
      {/* Flat keyed list keeps every iframe mounted across layout/focus/chat switches */}
      {streams.map((stream, index) => {
        const isFocused = stream.id === effectiveFocusedId;

        let itemClass = '';
        if (layout === 'single') {
          itemClass = isFocused ? 'col-span-1 row-span-1 block' : 'hidden';
        } else if (layout === 'focus' && streams.length > 1) {
          itemClass = isFocused
            ? 'col-span-full order-first min-h-[52vh] lg:order-none lg:min-h-0 lg:col-start-1 lg:col-end-4 lg:row-start-1 lg:row-end-[-1]'
            : 'min-h-[160px] lg:min-h-0';
        }

        return (
          <StreamCard
            key={stream.id}
            stream={stream}
            index={index}
            total={streams.length}
            isFocused={isFocused && (layout === 'focus' || layout === 'single' || focusedId === stream.id)}
            isFavorite={favoriteIds?.has(stream.id) ?? false}
            parentHost={parentHost}
            className={itemClass}
            onRemove={onRemove}
            onFocus={onFocus}
            onMove={onMove}
            onOpenChat={onOpenChat}
            onToggleFavorite={onToggleFavorite}
          />
        );
      })}
    </div>
  );
}
