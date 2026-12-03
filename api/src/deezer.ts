import type { Track } from './db.js';

interface DeezerTrack {
  id: number;
  title: string;
  artist?: { name: string };
  album?: { cover_medium?: string };
  error?: unknown;
}

const BASE = 'https://api.deezer.com';
const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: Track[] }>();

function toTrack(t: DeezerTrack): Track {
  return {
    _id: t.id,
    title: t.title,
    artist: t.artist?.name ?? '',
    cover: t.album?.cover_medium ?? '',
  };
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  return (await res.json()) as T;
}

async function cached(key: string, path: string): Promise<Track[]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const body = await get<{ data?: DeezerTrack[] }>(path);
  const data = (body.data ?? []).map(toTrack);
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), data });
  return data;
}

export function chart(): Promise<Track[]> {
  return cached('chart', '/chart/0/tracks?limit=100');
}

export function search(q: string): Promise<Track[]> {
  return cached(`s:${q.toLowerCase()}`, `/search/track?limit=30&q=${encodeURIComponent(q)}`);
}

export async function track(id: number): Promise<Track | null> {
  const t = await get<DeezerTrack>(`/track/${id}`);
  return t.error || !t.id ? null : toTrack(t);
}
