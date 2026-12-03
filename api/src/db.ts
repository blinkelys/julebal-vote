import { MongoClient, type Collection } from 'mongodb';
import { config } from './config.js';

export interface Track {
  _id: number;
  title: string;
  artist: string;
  cover: string;
  blocked?: boolean;
}

export interface Vote {
  voterId: string;
  trackId: number;
  ip: string;
  createdAt: Date;
}

export interface Voter {
  _id: string;
  lastRoundAt: Date;
}

const client = new MongoClient(config.mongoUrl);

export let tracks: Collection<Track>;
export let votes: Collection<Vote>;
export let voters: Collection<Voter>;

export async function connect(): Promise<void> {
  await client.connect();
  const db = client.db();
  tracks = db.collection<Track>('tracks');
  votes = db.collection<Vote>('votes');
  voters = db.collection<Voter>('voters');
  // Voters may vote for the same song again: drop the old unique index
  await votes.dropIndex('voterId_1_trackId_1').catch(() => {});
  await votes.createIndex({ voterId: 1 });
  await votes.createIndex({ ip: 1, createdAt: -1 });
  await votes.createIndex({ trackId: 1, createdAt: 1 });
  await tracks.createIndex({ blocked: 1 });
}

export async function ping(): Promise<void> {
  await client.db().command({ ping: 1 });
}
