import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { connectDatabase, disconnectDatabase } from '../src/infrastructure/database/connection.js';
import { ensureIndexes } from '../src/infrastructure/database/indexes.js';
import { seedPlatformAdmin } from '../src/modules/tenants/platform.service.js';

async function main() {
  const config = loadEnv();
  const logger = createLogger(config);
  const email = process.env.PLATFORM_ADMIN_EMAIL;
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  const name = process.env.PLATFORM_ADMIN_NAME || 'Platform Admin';

  if (!email || !password) {
    throw new Error('PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD are required');
  }

  if (password.length < 10) {
    throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 10 characters');
  }

  if (config.isProduction && /replace-with-|changeme|password123|admin123/i.test(password)) {
    throw new Error('Refusing to seed a placeholder platform admin password in production');
  }

  await connectDatabase(config.MONGODB_URI, logger);
  await ensureIndexes();
  const result = await seedPlatformAdmin({ email, password, name });
  logger.info(
    {
      created: result.created,
      userId: String(result.user._id),
    },
    result.created ? 'platform admin created' : 'platform admin already exists',
  );
  await disconnectDatabase(logger);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
