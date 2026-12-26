import Redis from 'ioredis';

function createClient(url, name, logger) {
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
    connectionName: `tenantsaas-${name}`,
  });

  client.on('error', (error) => {
    logger.error({ err: { message: error.message }, client: name }, 'redis client error');
  });

  return client;
}

export async function connectRedis(config, logger) {
  const clients = {
    cache: createClient(config.REDIS_CACHE_URL, 'cache', logger),
    queue: createClient(config.REDIS_QUEUE_URL, 'queue', logger),
    security: createClient(config.REDIS_SECURITY_URL, 'security', logger),
  };

  try {
    await Promise.all(Object.values(clients).map((client) => client.connect()));
  } catch (error) {
    await Promise.all(
      Object.values(clients).map(async (client) => {
        client.disconnect();
      }),
    );
    const hint =
      process.env.VERCEL === '1'
        ? 'Set REDIS_CACHE_URL, REDIS_QUEUE_URL, and REDIS_SECURITY_URL, or REDIS_URL, to a hosted Redis instance in the Vercel project environment variables.'
        : 'Start Redis with docker compose up -d or npm run deps:local, then retry.';

    throw new Error(`Redis is unavailable (${error.message}). ${hint}`, { cause: error });
  }

  logger.info('redis clients connected');
  return clients;
}

export async function disconnectRedis(clients, logger) {
  if (!clients) {
    return;
  }

  await Promise.all(
    Object.values(clients).map(async (client) => {
      if (client.status !== 'end') {
        await client.quit();
      }
    }),
  );

  logger.info('redis clients disconnected');
}

export async function pingRedis(client) {
  const result = await client.ping();
  return result === 'PONG';
}
