import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { loadConfig } from './config.js';
import { initDatabase } from './db.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerLlmProxyRoutes } from './routes/llm-proxy.js';
import { registerAssetRoutes } from './routes/assets.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerBootstrapRoutes } from './routes/bootstrap.js';
import { registerMediaProxyRoutes } from './routes/media-proxy.js';
import { registerSignalRoutes } from './signal-hub.js';

async function main() {
  const config = loadConfig();
  const pool = await initDatabase(config);

  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL || 'info' },
    bodyLimit: 64 * 1024 * 1024,
  });

  await app.register(cors, { origin: true, credentials: true });
  await app.register(multipart, { limits: { fileSize: 120 * 1024 * 1024 } });

  app.get('/health', async () => {
    await pool.query('SELECT 1');
    return {
      status: 'ok',
      service: 'hanton-hub-api',
      database: 'postgresql',
      version: '1.0.0',
      time: new Date().toISOString(),
    };
  });

  registerAuthRoutes(app, pool, config);
  registerLlmProxyRoutes(app, pool, config);
  registerAssetRoutes(app, pool, config);
  registerAdminRoutes(app, pool, config);
  registerBootstrapRoutes(app, pool, config);
  registerMediaProxyRoutes(app, pool, config);
  registerSignalRoutes(app, pool, config);

  if (fs.existsSync(config.webDistDir)) {
    await app.register(fastifyStatic, {
      root: config.webDistDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler((req, reply) => {
      if (
        req.url.startsWith('/api/') ||
        req.url.startsWith('/llm/') ||
        req.url.startsWith('/mcp/') ||
        req.url.startsWith('/internal/')
      ) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: `Route ${req.url} not found` });
      }
      const indexPath = path.join(config.webDistDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        return reply.type('text/html; charset=utf-8').send(fs.createReadStream(indexPath));
      }
      return reply.code(404).send({ error: 'WEB_NOT_BUILT' });
    });
  }

  const shutdown = async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Hanton AI Hub API (PostgreSQL 16) running at http://${config.host}:${config.port}`);
}

main().catch((err) => {
  console.error('Failed to start Hanton Hub API:', err);
  process.exit(1);
});
