'use client';

import React from 'react';
import { ExternalLink, MessageSquare, X } from 'lucide-react';
import type { StreamChannel } from '@/types/stream';
import { getChatEmbedUrl, getChatPopoutUrl } from '@/lib/stream-utils';
import { KickChatComposer } from './KickChatComposer';

export interface ChatSidebarProps {
  streams: StreamChannel[];
  activeChatId: string | null;
  isOpen: boolean;
  parentHost: string;
  onSelectChat: (id: string) => void;
  onClose: () => void;
}

export function ChatSidebar({
  streams,
  activeChatId,
  isOpen,
  parentHost,
  onSelectChat,
  onClose,
}: ChatSidebarProps) {
  const activeStream =
    streams.find((s) => s.id === activeChatId) ?? streams[0] ?? null;
  const effectiveActiveId = activeStream?.id ?? null;

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Sidebar — kept mounted when closed so chat iframes do not reload */}
      <aside
        aria-label="Panel de chat"
        aria-hidden={!isOpen}
        className={
          isOpen
            ? 'fixed inset-y-0 right-0 z-40 flex h-full w-[min(100vw,360px)] flex-col border-l border-zinc-800/80 bg-zinc-950 shadow-2xl md:static md:inset-auto md:z-auto md:w-[340px] md:shrink-0 md:shadow-none'
            : 'hidden'
        }
      >
        {/* Sidebar Header */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-zinc-950/95 px-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-zinc-400" />
            <span className="text-xs font-semibold tracking-wide text-zinc-200 uppercase">
              Chat en directo
            </span>
            {streams.length > 0 && (
              <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                {streams.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {activeStream && (
              <a
                href={getChatPopoutUrl(activeStream)}
                target="_blank"
                rel="noopener noreferrer"
                title={`Abrir chat de ${activeStream.channel} en ventana`}
                aria-label="Abrir chat en ventana"
                className="flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Ventana</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Cerrar chat"
              aria-label="Cerrar chat"
              className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Horizontal Scrollable Stream Chat Tabs */}
        {streams.length > 0 && (
          <div
            role="tablist"
            aria-label="Canales de chat"
            className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-zinc-800/80 bg-zinc-900/50 px-2 py-1.5"
          >
            {streams.map((stream) => {
              const isActive = stream.id === effectiveActiveId;
              const isKick = stream.platform === 'kick';

              return (
                <button
                  key={stream.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectChat(stream.id)}
                  title={`${stream.channel} (${isKick ? 'Kick' : 'Twitch'})`}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? isKick
                        ? 'border-[#53FC18]/50 bg-[#53FC18]/15 text-white'
                        : 'border-[#9146FF]/60 bg-[#9146FF]/20 text-white'
                      : 'border-transparent bg-transparent text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-200'
                  }`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isKick
                        ? 'bg-[#53FC18] shadow-[0_0_6px_rgba(83,252,24,0.7)]'
                        : 'bg-[#9146FF] shadow-[0_0_6px_rgba(145,70,255,0.8)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="max-w-[110px] truncate">{stream.channel}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Chat Content Area */}
        <div className="relative flex-1 min-h-0 bg-zinc-950">
          {streams.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/80 text-zinc-500">
                <MessageSquare className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-200">
                  Sin chats activos
                </p>
                <p className="text-xs leading-relaxed text-zinc-500">
                  Añade un canal de Kick o Twitch para ver y cambiar entre sus
                  chats en directo aquí.
                </p>
              </div>
            </div>
          ) : !parentHost ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-700 border-t-zinc-300" />
              <p className="text-xs text-zinc-500">Cargando chat...</p>
            </div>
          ) : (
            /* Keep all chat iframes mounted keyed by stream.id and toggle visibility with CSS */
            streams.map((stream) => {
              const isActive = stream.id === effectiveActiveId;
              return (
                <div
                  key={stream.id}
                  role="tabpanel"
                  aria-label={`Chat de ${stream.channel}`}
                  className={isActive ? 'block h-full w-full' : 'hidden'}
                >
                  <iframe
                    src={getChatEmbedUrl(stream, parentHost)}
                    title={`Chat de ${stream.channel} (${stream.platform})`}
                    className="h-full w-full border-0 bg-zinc-950"
                    loading="eager"
                  />
                </div>
              );
            })
          )}
        </div>

        {/* Native Kick Chat Composer — shown only when the active chat tab is Kick */}
        {activeStream?.platform === 'kick' && (
          <KickChatComposer channel={activeStream.channel} />
        )}
      </aside>
    </>
  );
}
