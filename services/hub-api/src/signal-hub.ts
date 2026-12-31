import type { ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import type { AssetType, SyncSignalEvent } from '@hanton/shared-types';
import type { HubConfig } from './config.js';
import type { DbPool } from './db.js';
import { getAuth, requireAuth } from './auth-middleware.js';

interface StreamClient {
  userId: string;
  res: ServerResponse;
  heartbeat: NodeJS.Timeout;
}

const clientsByUser = new Map<string, Set<StreamClient>>();
let globalRevision = Date.now();

export function getCurrentSyncRevision(): number {
  return globalRevision;
}

export function getConnectedClientCount(): number {
  let total = 0;
  for (const set of clientsByUser.values()) total += set.size;
  return total;
}

export function publishSyncSignal(opts: {
  targetUserIds: 'all' | string[];
  reason: SyncSignalEvent['reason'];
  assetId?: string;
  assetSlug?: string;
  assetName?: string;
  assetType?: AssetType;
  message: string;
}): { revision: number; notifiedClients: number } {
  globalRevision = Math.max(globalRevision + 1, Date.now());
  const event: SyncSignalEvent = {
    revision: globalRevision,
    reason: opts.reason,
    assetId: opts.assetId,
    assetSlug: opts.assetSlug,
    assetName: opts.assetName,
    assetType: opts.assetType,
    message: opts.message,
    ts: new Date().toISOString(),
  };
  const payload = `event: sync_signal\ndata: ${JSON.stringify(event)}\n\n`;

  let notifiedClients = 0;
  const targets =
    opts.targetUserIds === 'all'
      ? [...clientsByUser.keys()]
      : [...new Set(opts.targetUserIds)];

  for (const uid of targets) {
    const set = clientsByUser.get(uid);
    if (!set) continue;
    for (const client of [...set]) {
      try {
        if (!client.res.writableEnded) {
          client.res.write(payload);
          notifiedClients++;
        }
      } catch {
        clearInterval(client.heartbeat);
        set.delete(client);
      }
    }
    if (set.size === 0) clientsByUser.delete(uid);
  }

  return { revision: globalRevision, notifiedClients };
}

export function computeSignalTargets(
  oldMode: string,
  oldUserIds: string[],
  newMode: string,
  newUserIds: string[],
  extraUserIds: string[] = [],
): 'all' | string[] {
  if (oldMode === 'all' || newMode === 'all') return 'all';
  const combined = new Set<string>(extraUserIds);
  if (oldMode === 'selected') {
    for (const id of oldUserIds) combined.add(id);
  }
  if (newMode === 'selected') {
    for (const id of newUserIds) combined.add(id);
  }
  return [...combined];
}

export function registerSignalRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  app.get('/api/v1/events/stream', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    res.write(
      `event: connected\ndata: ${JSON.stringify({
        userId: auth.user.id,
        revision: globalRevision,
        ts: new Date().toISOString(),
      })}\n\n`,
    );

    const heartbeat = setInterval(() => {
      try {
        if (!res.writableEnded) res.write(': ping\n\n');
      } catch {
        // handled on close
      }
    }, 25_000);

    const entry: StreamClient = { userId: auth.user.id, res, heartbeat };
    let userSet = clientsByUser.get(auth.user.id);
    if (!userSet) {
      userSet = new Set();
      clientsByUser.set(auth.user.id, userSet);
    }
    userSet.add(entry);

    const cleanup = () => {
      clearInterval(heartbeat);
      const set = clientsByUser.get(auth.user.id);
      if (set) {
        set.delete(entry);
        if (set.size === 0) clientsByUser.delete(auth.user.id);
      }
    };

    req.raw.on('close', cleanup);
    req.raw.on('error', cleanup);
  });
}
