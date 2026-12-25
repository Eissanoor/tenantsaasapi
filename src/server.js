import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './infrastructure/database/connection.js';
import { ensureIndexes } from './infrastructure/database/indexes.js';
import { connectRedis, disconnectRedis } from './infrastructure/redis/clients.js';

export async function startServer({ envSource, listen = true } = {}) {
  const config = loadEnv(envSource);
  const logger = createLogger(config);

  await connectDatabase(config.MONGODB_URI, logger);
  await ensureIndexes();
  const redisClients = await connectRedis(config, logger);
  const app = createApp({ config, logger, redisClients });

  if (!listen) {
    return {
      app,
      config,
      logger,
      redisClients,
      async stop() {
        await disconnectRedis(redisClients, logger);
        await disconnectDatabase(logger);
      },
    };
  }

  const server = await new Promise((resolve, reject) => {
    const httpServer = app.listen(config.PORT, () => resolve(httpServer));
    httpServer.on('error', reject);
  });

  logger.info({ port: config.PORT }, 'http server started');

  let shuttingDown = false;

  async function stop(signal = 'shutdown') {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    logger.info({ signal }, 'shutting down');

    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });

    await disconnectRedis(redisClients, logger);
    await disconnectDatabase(logger);
  }

  const handleSignal = (signal) => {
    stop(signal)
      .then(() => process.exit(0))
      .catch((error) => {
        logger.error({ err: { message: error.message } }, 'graceful shutdown failed');
        process.exit(1);
      });
  };

  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);

  return { app, config, logger, redisClients, server, stop };
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  startServer().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
