import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

async function bootstrap() {
  const app = createApp();

  try {
    await connectDatabase();
  } catch (err) {
    logger.warn('MongoDB unavailable at startup; running in degraded mode until connected', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    logger.info('MedRelay server listening', {
      host: '0.0.0.0',
      port: env.PORT,
      environment: env.NODE_ENV,
    });
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Shutdown signal received', { signal });

    const forceTimer = setTimeout(() => {
      logger.warn('Forced exit after shutdown timeout');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(async () => {
      await disconnectDatabase().catch(() => undefined);
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void bootstrap();
