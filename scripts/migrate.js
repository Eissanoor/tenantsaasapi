import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { connectDatabase, disconnectDatabase } from '../src/infrastructure/database/connection.js';
import { ensureIndexes } from '../src/infrastructure/database/indexes.js';

async function main() {
  const config = loadEnv();
  const logger = createLogger(config);

  await connectDatabase(config.MONGODB_URI, logger);
  await ensureIndexes();
  logger.info('phase 3 indexes ensured');
  await disconnectDatabase(logger);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
