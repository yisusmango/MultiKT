export type Platform = 'kick' | 'twitch';

export type LayoutMode = 'auto' | 'grid-2' | 'grid-4' | 'focus' | 'single';

export interface StreamChannel {
  id: string;
  platform: Platform;
  channel: string;
}

export interface LiveStreamInfo {
  platform: Platform;
  channel: string;
  displayName: string;
  title: string;
  category: string;
  viewerCount: number;
  thumbnailUrl?: string;
  avatarUrl?: string;
  isLive: boolean;
  isFollowed?: boolean;
}

export interface SearchChannelResult {
  platform: Platform;
  channel: string;
  displayName: string;
  isLive: boolean;
  title?: string;
  category?: string;
  viewerCount?: number;
  avatarUrl?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  avatarUrl?: string;
}

export interface PlatformSessionState {
  configured: boolean;
  authenticated: boolean;
  user?: AuthUser;
}
