import { Router } from 'express';
import { createHealthController } from './health.controller.js';

export function createHealthRouter(redisClients) {
  const router = Router();
  const controller = createHealthController(redisClients);

  router.get('/live', controller.live);
  router.get('/ready', controller.ready);

  return router;
}
