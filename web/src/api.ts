import axios from 'axios';

export interface Song {
  _id: number;
  title: string;
  artist: string;
  cover: string;
}

export interface Status {
  votesPerRound: number;
  nextVoteAt: string | null;
}

export interface AdminRow {
  id: number;
  title: string;
  artist: string;
  cover: string;
  count: number;
  firstVotedAt: string;
}

const TOKEN_KEY = 'julebal-voter';
export const http = axios.create({ baseURL: '/api', timeout: 15000 });

async function voterToken(): Promise<string> {
  let token: string | null = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch {}
  if (!token) {
    token = (await http.post<{ token: string }>('/voter')).data.token;
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {}
  }
  return token;
}

async function withVoter<T>(fn: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  try {
    return await fn({ 'X-Voter-Token': await voterToken() });
  } catch (err) {
    // Token rejected (e.g. secret rotated): get a fresh one and retry once
    if (axios.isAxiosError(err) && err.response?.data?.error === 'invalid_voter') {
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {}
      return fn({ 'X-Voter-Token': await voterToken() });
    }
    throw err;
  }
}

export const getStatus = () => withVoter((headers) => http.get<Status>('/status', { headers }).then((r) => r.data));

export const vote = (trackIds: number[]) =>
  withVoter((headers) => http.post<{ nextVoteAt: string }>('/votes', { trackIds }, { headers }).then((r) => r.data));

export const getSongs = (q: string) => http.get<Song[]>('/songs', { params: q ? { q } : {} }).then((r) => r.data);

export const adminLogin = (email: string, password: string) => http.post('/admin/login', { email, password });
export const adminLogout = () => http.post('/admin/logout');
export const adminVotes = () => http.get<AdminRow[]>('/admin/votes').then((r) => r.data);
export const adminBlocked = () => http.get<Omit<AdminRow, 'count' | 'firstVotedAt'>[]>('/admin/blocked').then((r) => r.data);
export const adminClear = () => http.delete('/admin/votes');
export const adminRemove = (id: number) => http.delete(`/admin/songs/${id}`);
export const adminBlock = (id: number) => http.put(`/admin/blocked/${id}`);
export const adminUnblock = (id: number) => http.delete(`/admin/blocked/${id}`);

export function errorCode(err: unknown): string | undefined {
  return axios.isAxiosError(err) ? err.response?.data?.error : undefined;
}
