import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createSessionMiddleware } from './config/session.js';
import { csrfProtectionMiddleware } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { sanitizeRequestMiddleware } from './middleware/sanitize.js';
import { healthRouter } from './routes/health.routes.js';
import { v1Router } from './routes/v1/index.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(
    rateLimit({
      windowMs: 60_000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests; please retry shortly',
        },
      },
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(sanitizeRequestMiddleware);
  app.use(requestIdMiddleware);
  app.use(createSessionMiddleware());

  app.use('/health', healthRouter);
  app.use('/api/v1', csrfProtectionMiddleware, v1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
