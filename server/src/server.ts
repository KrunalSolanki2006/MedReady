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

  const server = app.listen(env.PORT, () => {
    logger.info('MedRelay server listening', {
      port: env.PORT,
      environment: env.NODE_ENV,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info('Shutdown signal received', { signal });
    server.close(async () => {
      await disconnectDatabase().catch(() => undefined);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrap();
