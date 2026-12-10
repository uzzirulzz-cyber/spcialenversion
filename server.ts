import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { nodeApi } from './server/nodeApi.js';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: { paths: ['req.headers.cookie', 'req.headers.authorization', '*.pin'], censor: '[REDACTED]' },
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const startedAt = Date.now();

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  // Health check answers before the API adapter so it reports on this process.
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'LeadPulse21 WhatsApp Edition',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      node: process.version,
      timestamp: new Date().toISOString(),
    });
  });

  // API routes
  app.use('/api', nodeApi);

  // Vite middleware for dev / static for prod. The dev toolchain is imported
  // lazily so a production install (npm ci --omit=dev) never needs vite.
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logger.info({ port: PORT, environment: process.env.NODE_ENV || 'development' }, 'LeadPulse21 server listening');
  });
}

startServer().catch((err) => {
  logger.error({ err }, 'Fatal server startup error');
  process.exit(1);
});
