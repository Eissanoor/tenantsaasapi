import { Router } from 'express';
import { createHealthRouter } from '../modules/system/health.routes.js';

export function createSystemRouter(redisClients) {
  const router = Router();
  router.use('/health', createHealthRouter(redisClients));
  return router;
}
