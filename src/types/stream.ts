export type Platform = 'kick' | 'twitch';

export type LayoutMode = 'auto' | 'grid-2' | 'grid-4' | 'focus' | 'single';

export interface StreamChannel {
  id: string;
  platform: Platform;
  channel: string;
}
