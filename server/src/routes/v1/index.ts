import { Router } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { auditRouter } from './audit.routes.js';
import { authRouter } from './auth.routes.js';
import { consumptionRouter } from './consumption.routes.js';
import { facilitiesRouter } from './facilities.routes.js';
import {
  dashboardRouter,
  decisionsRouter,
  expiryRouter,
  forecastsRouter,
  procurementRouter,
  redistributionRouter,
} from './intelligence.routes.js';
import { inventoryRouter } from './inventory.routes.js';
import { integrationsRouter } from './integrations.routes.js';
import { medicinesRouter } from './medicines.routes.js';
import { transfersRouter } from './transfers.routes.js';
import { usersRouter } from './users.routes.js';

export const v1Router = Router();

v1Router.get('/status', (_req, res) => {
  sendSuccess(res, {
    apiVersion: 'v1',
    stage: 'intelligence_engine',
    modules: [
      { key: 'auth', path: '/api/v1/auth', status: 'active' },
      { key: 'dashboard', path: '/api/v1/dashboard', status: 'active' },
      { key: 'facilities', path: '/api/v1/facilities', status: 'active' },
      { key: 'medicines', path: '/api/v1/medicines', status: 'active' },
      { key: 'inventory', path: '/api/v1/inventory', status: 'active' },
      { key: 'consumption', path: '/api/v1/consumption', status: 'active' },
      { key: 'forecasts', path: '/api/v1/forecasts', status: 'active' },
      { key: 'expiry', path: '/api/v1/expiry', status: 'active' },
      { key: 'redistribution', path: '/api/v1/redistribution', status: 'active' },
      { key: 'transfers', path: '/api/v1/transfers', status: 'active' },
      { key: 'procurement', path: '/api/v1/procurement', status: 'active' },
      { key: 'decisions', path: '/api/v1/decisions', status: 'active' },
      { key: 'audit', path: '/api/v1/audit', status: 'active' },
      { key: 'integrations', path: '/api/v1/integrations', status: 'active' },
      { key: 'users', path: '/api/v1/users', status: 'active' },
    ],
  });
});

v1Router.use('/auth', authRouter);
v1Router.use('/dashboard', dashboardRouter);
v1Router.use('/facilities', facilitiesRouter);
v1Router.use('/medicines', medicinesRouter);
v1Router.use('/inventory', inventoryRouter);
v1Router.use('/consumption', consumptionRouter);
v1Router.use('/forecasts', forecastsRouter);
v1Router.use('/expiry', expiryRouter);
v1Router.use('/redistribution', redistributionRouter);
v1Router.use('/transfers', transfersRouter);
v1Router.use('/procurement', procurementRouter);
v1Router.use('/decisions', decisionsRouter);
v1Router.use('/audit', auditRouter);
v1Router.use('/integrations', integrationsRouter);
v1Router.use('/users', usersRouter);
