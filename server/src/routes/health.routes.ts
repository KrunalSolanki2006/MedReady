import { Router } from 'express';
import { isDatabaseConnected } from '../config/database.js';
import { getIntegrationStatus } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  sendSuccess(res, {
    service: 'medrelay-server',
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      connected: isDatabaseConnected(),
    },
    integrations: getIntegrationStatus(),
  });
});

healthRouter.get('/ready', (_req, res) => {
  const dbReady = isDatabaseConnected();
  const statusCode = dbReady ? 200 : 503;
  sendSuccess(
    res,
    {
      ready: dbReady,
      databaseConnected: dbReady,
    },
    statusCode
  );
});
