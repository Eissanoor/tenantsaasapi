import { pathToFileURL } from 'node:url';
import { loadEnv } from '../config/env.js';
import { createLogger } from '../config/logger.js';
import { connectDatabase, disconnectDatabase } from '../infrastructure/database/connection.js';
import { connectRedis, disconnectRedis } from '../infrastructure/redis/clients.js';

export async function startWorker({ envSource } = {}) {
  const config = loadEnv(envSource);
  const logger = createLogger(config);

  await connectDatabase(config.MONGODB_URI, logger);
  const redisClients = await connectRedis(config, logger);

  logger.info('worker foundation started; job processors are added in later phases');

  async function stop() {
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
