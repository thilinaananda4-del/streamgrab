export interface DownloadLink {
  quality: string;
  url: string;
  size?: string;
  type: 'video' | 'audio' | 'unknown';
}

export interface VideoMetadata {
  id: string;
  title: string;
  thumbnailUrl: string;
  duration?: string;
  platform: 'facebook' | 'tiktok' | 'unknown';
  originalUrl: string;
  downloadLinks: DownloadLink[];
  fetchedAt: number;
}

export type Platform = 'facebook' | 'tiktok' | 'unknown';
