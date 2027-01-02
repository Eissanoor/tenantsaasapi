import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { RedisMemoryServer } from 'redis-memory-server';
import { loadEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { connectDatabase, disconnectDatabase } from '../../src/infrastructure/database/connection.js';
import { ensureIndexes } from '../../src/infrastructure/database/indexes.js';
import { connectRedis, disconnectRedis } from '../../src/infrastructure/redis/clients.js';
import { createApp } from '../../src/app.js';

export async function startTestDependencies() {
  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const redisCache = await RedisMemoryServer.create();
  const redisQueue = await RedisMemoryServer.create();
  const redisSecurity = await RedisMemoryServer.create();

  const env = {
    ...process.env,
    NODE_ENV: 'test',
    MONGODB_URI: mongo.getUri('tenant_saas_test'),
    REDIS_CACHE_URL: `redis://${await redisCache.getHost()}:${await redisCache.getPort()}`,
    REDIS_QUEUE_URL: `redis://${await redisQueue.getHost()}:${await redisQueue.getPort()}`,
    REDIS_SECURITY_URL: `redis://${await redisSecurity.getHost()}:${await redisSecurity.getPort()}`,
    LOG_LEVEL: 'silent',
  };

  return {
    mongo,
    env,
    servers: { redisCache, redisQueue, redisSecurity },
    async stop() {
      await Promise.all([redisCache.stop(), redisQueue.stop(), redisSecurity.stop()]);
      await mongo.stop();
    },
  };
}

export async function startTestRuntime() {
  const deps = await startTestDependencies();
  const config = loadEnv(deps.env, { loadFile: false });
  const logger = createLogger(config);
  await connectDatabase(config.MONGODB_URI, logger);
  await ensureIndexes();
  const redisClients = await connectRedis(config, logger);
  const app = createApp({ config, logger, redisClients });

  return {
    ...deps,
    app,
    config,
    logger,
    redisClients,
    cache: app.locals.cache,
    realtime: app.locals.realtime,
    async stop() {
      await disconnectRedis(redisClients, logger);
      await disconnectDatabase(logger);
      await deps.stop();
    },
  };
}
