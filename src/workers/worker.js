import { pathToFileURL } from 'node:url';
import { loadEnv } from '../config/env.js';
import { createLogger } from '../config/logger.js';
import { connectDatabase, disconnectDatabase } from '../infrastructure/database/connection.js';
import { connectRedis, disconnectRedis } from '../infrastructure/redis/clients.js';
import { processOutboxBatch } from '../modules/reliability/outbox.service.js';
import { createCacheManager } from '../core/cache/cacheManager.js';

const POLL_MS = 1000;

export async function startWorker({ envSource } = {}) {
  const config = loadEnv(envSource);
  const logger = createLogger(config);

  await connectDatabase(config.MONGODB_URI, logger);
  const redisClients = await connectRedis(config, logger);
  const cache = createCacheManager({ redis: redisClients.cache, logger });

  let running = true;
  logger.info('outbox worker started');

  const loop = (async () => {
    while (running) {
      try {
        const result = await processOutboxBatch({ limit: 10, cache });
        if (result.claimed) {
          logger.info({ claimed: result.claimed }, 'processed outbox batch');
        }
      } catch (error) {
        logger.error({ err: { message: error.message } }, 'outbox batch failed');
      }

      await new Promise((resolve) => {
        setTimeout(resolve, POLL_MS);
      });
    }
  })();

  async function stop() {
    running = false;
    await loop;
    await disconnectRedis(redisClients, logger);
    await disconnectDatabase(logger);
  }

  return { config, logger, redisClients, stop };
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  startWorker()
    .then(({ logger, stop }) => {
      const shutdown = (signal) => {
        stop()
          .then(() => {
            logger.info({ signal }, 'worker stopped');
            process.exit(0);
          })
          .catch((error) => {
            logger.error({ err: { message: error.message } }, 'worker shutdown failed');
            process.exit(1);
          });
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
}
