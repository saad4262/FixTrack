/**
 * Zero-infrastructure dev mode: `npm run dev:memory`.
 *
 * Starts a single-node in-memory MongoDB *replica set* (so multi-document
 * transactions are real), uses REDIS_URL from .env (or the in-process mock when
 * it is empty), seeds the demo
 * workshop and then boots the normal server entrypoint. Data is lost on exit.
 * For anything persistent use Docker (`npm run services:up`) or Atlas.
 */
// Load server/.env first so its REDIS_URL, JWT_SECRET, PORT and TZ are honoured;
// MONGODB_URI is overridden below with the in-memory replica set.
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

if (process.env.NODE_ENV === 'production') {
  console.error('dev:memory is a development tool and refuses to run with NODE_ENV=production.');
  process.exit(1);
}

const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
process.env.MONGODB_URI = replSet.getUri('fixtrack');
process.env.REDIS_URL ||= 'memory://';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  console.warn('[dev:memory] JWT_SECRET not set — using a random one (sessions end when the process restarts).');
}

// Imported only after the environment above is in place (env.ts validates on import).
const { connectDB, disconnectDB } = await import('../config/db.js');
const { seedDatabase } = await import('./seedData.js');
await connectDB();
const summary = await seedDatabase({ reset: true });
await disconnectDB();
console.warn('[dev:memory] Seeded demo workshop:', JSON.stringify(summary.created));

// mongodb-memory-server reaps its mongod child when this process exits; the
// server's own SIGINT/SIGTERM handler performs the graceful shutdown.
await import('../index.js');
