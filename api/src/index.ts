import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { MongoServerError } from 'mongodb';
import { config } from './config.js';
import { connect, ping, tracks, voters, votes, type Track } from './db.js';
import * as deezer from './deezer.js';
import { issue, newVoterToken, safeEqual, verify } from './tokens.js';

const app = express();
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

const cooldownMs = config.cooldownMinutes * 60 * 1000;
const ADMIN_COOKIE = 'jb_admin';
const ADMIN_TTL_MS = 12 * 60 * 60 * 1000;

const limiter = (windowMin: number, limit: number) =>
  rateLimit({ windowMs: windowMin * 60 * 1000, limit, standardHeaders: 'draft-8', legacyHeaders: false });

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

function voterId(req: Request): string | null {
  return verify<{ v: string }>(req.get('x-voter-token'))?.v ?? null;
}

async function nextVoteAt(id: string): Promise<Date | null> {
  const voter = await voters.findOne({ _id: id });
  if (!voter) return null;
  const next = new Date(voter.lastRoundAt.getTime() + cooldownMs);
  return next > new Date() ? next : null;
}

app.get('/api/health', wrap(async (_req, res) => {
  await ping();
  res.json({ ok: true });
}));

app.use('/api', limiter(1, 120));

app.post('/api/voter', limiter(60, 30), (_req, res) => {
  res.json({ token: newVoterToken() });
});

app.get('/api/status', wrap(async (req, res) => {
  const id = voterId(req);
  if (!id) return res.status(401).json({ error: 'invalid_voter' });
  const mine = await votes.find({ voterId: id }, { projection: { trackId: 1 } }).toArray();
  res.json({
    votesPerRound: config.votesPerRound,
    nextVoteAt: await nextVoteAt(id),
    votedTrackIds: mine.map((v) => v.trackId),
  });
}));

async function blockedIds(): Promise<number[]> {
  return tracks.distinct('_id', { blocked: true });
}

app.get('/api/songs', limiter(1, 30), wrap(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const list = q ? await deezer.search(q) : await deezer.chart();
  const blocked = new Set(await blockedIds());
  res.json(list.filter((t) => !blocked.has(t._id)));
}));

app.post('/api/votes', limiter(10, 20), wrap(async (req, res) => {
  const id = voterId(req);
  if (!id) return res.status(401).json({ error: 'invalid_voter' });

  const raw: unknown = req.body?.trackIds;
  if (!Array.isArray(raw) || !raw.every((n) => Number.isSafeInteger(n) && n > 0)) {
    return res.status(400).json({ error: 'invalid_tracks' });
  }
  const ids = [...new Set(raw as number[])];
  if (ids.length === 0 || ids.length !== raw.length || ids.length > config.votesPerRound) {
    return res.status(400).json({ error: 'invalid_tracks' });
  }

  if (await nextVoteAt(id)) return res.status(429).json({ error: 'cooldown' });
  if (await votes.findOne({ voterId: id, trackId: { $in: ids } })) {
    return res.status(409).json({ error: 'already_voted' });
  }

  // Verify every track against Deezer so nobody can invent songs
  const found: Track[] = [];
  for (const trackId of ids) {
    const t = (await tracks.findOne({ _id: trackId })) ?? (await deezer.track(trackId));
    if (!t) return res.status(400).json({ error: 'unknown_track' });
    if (t.blocked) return res.status(400).json({ error: 'blocked_track' });
    found.push({ _id: t._id, title: t.title, artist: t.artist, cover: t.cover });
  }

  // Claim the round atomically: the upsert fails on duplicate _id while the cooldown runs
  const now = new Date();
  try {
    await voters.updateOne(
      { _id: id, lastRoundAt: { $lte: new Date(now.getTime() - cooldownMs) } },
      { $set: { lastRoundAt: now } },
      { upsert: true },
    );
  } catch (err) {
    if (err instanceof MongoServerError && err.code === 11000) {
      return res.status(429).json({ error: 'cooldown' });
    }
    throw err;
  }

  await tracks.bulkWrite(
    found.map((t) => ({ updateOne: { filter: { _id: t._id }, update: { $set: t }, upsert: true } })),
  );
  try {
    await votes.insertMany(
      ids.map((trackId) => ({ voterId: id, trackId, ip: req.ip ?? '', createdAt: now })),
      { ordered: false },
    );
  } catch (err) {
    if (!(err instanceof MongoServerError && err.code === 11000)) throw err;
  }
  res.status(201).json({ nextVoteAt: new Date(now.getTime() + cooldownMs) });
}));

// Admin

function isAdmin(req: Request): boolean {
  const t = verify<{ admin: boolean; exp: number }>(req.cookies?.[ADMIN_COOKIE]);
  return !!t?.admin && t.exp > Date.now();
}

app.post('/api/admin/login', limiter(15, 10), (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const ok = safeEqual(email, config.adminEmail) && safeEqual(password, config.adminPassword);
  if (!ok) return res.status(401).json({ error: 'invalid_login' });
  res.cookie(ADMIN_COOKIE, issue({ admin: true, exp: Date.now() + ADMIN_TTL_MS }), {
    httpOnly: true,
    secure: config.production,
    sameSite: 'strict',
    path: '/api/admin',
    maxAge: ADMIN_TTL_MS,
  });
  res.json({ ok: true });
});

app.post('/api/admin/logout', (_req, res) => {
  res.clearCookie(ADMIN_COOKIE, { path: '/api/admin' });
  res.json({ ok: true });
});

// Everything under /api/admin below login/logout needs the admin cookie
app.use('/api/admin', (req, res, next) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'unauthorized' });
  next();
});

function trackParam(req: Request): number | null {
  const id = Number(req.params.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

app.get('/api/admin/votes', wrap(async (_req, res) => {
  const rows = await votes
    .aggregate([
      { $group: { _id: '$trackId', count: { $sum: 1 }, firstVotedAt: { $min: '$createdAt' } } },
      { $sort: { firstVotedAt: 1, _id: 1 } },
      { $lookup: { from: 'tracks', localField: '_id', foreignField: '_id', as: 'track' } },
      { $unwind: '$track' },
      { $match: { 'track.blocked': { $ne: true } } },
      {
        $project: {
          _id: 0,
          id: '$_id',
          count: 1,
          firstVotedAt: 1,
          title: '$track.title',
          artist: '$track.artist',
          cover: '$track.cover',
        },
      },
    ])
    .toArray();
  res.json(rows);
}));

// Remove: delete all votes for a song. People may vote for it again.
app.delete('/api/admin/songs/:id', wrap(async (req, res) => {
  const id = trackParam(req);
  if (!id) return res.status(400).json({ error: 'invalid_track' });
  const { deletedCount } = await votes.deleteMany({ trackId: id });
  res.json({ deleted: deletedCount });
}));

// Block: delete its votes, hide it from the song list and refuse new votes
app.put('/api/admin/blocked/:id', wrap(async (req, res) => {
  const id = trackParam(req);
  if (!id) return res.status(400).json({ error: 'invalid_track' });
  if (!(await tracks.findOne({ _id: id }))) {
    const t = await deezer.track(id);
    if (!t) return res.status(404).json({ error: 'unknown_track' });
    await tracks.insertOne(t);
  }
  await tracks.updateOne({ _id: id }, { $set: { blocked: true } });
  const { deletedCount } = await votes.deleteMany({ trackId: id });
  res.json({ deleted: deletedCount });
}));

app.delete('/api/admin/blocked/:id', wrap(async (req, res) => {
  const id = trackParam(req);
  if (!id) return res.status(400).json({ error: 'invalid_track' });
  await tracks.updateOne({ _id: id }, { $unset: { blocked: '' } });
  res.json({ ok: true });
}));

app.get('/api/admin/blocked', wrap(async (_req, res) => {
  const rows = await tracks.find({ blocked: true }).sort({ title: 1 }).toArray();
  res.json(rows.map((t) => ({ id: t._id, title: t.title, artist: t.artist, cover: t.cover })));
}));

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'not_found' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'server_error' });
});

await connect();
app.listen(config.port, () => console.log(`API on :${config.port}`));
