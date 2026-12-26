import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { connectDatabase, disconnectDatabase } from '../src/infrastructure/database/connection.js';
import { ensureIndexes } from '../src/infrastructure/database/indexes.js';
import { BusinessType } from '../src/modules/tenants/businessType.model.js';
import { Module } from '../src/modules/tenants/module.model.js';
import { seedPlatformAdmin } from '../src/modules/tenants/platform.service.js';

const MODULES = [
  { name: 'Sales', code: 'sales', permissions: ['sales.read', 'sales.create', 'sales.post', 'sales.return'] },
  {
    name: 'Inventory',
    code: 'inventory',
    permissions: ['inventory.read', 'inventory.transfer', 'inventory.adjust'],
  },
  { name: 'Accounts', code: 'accounts', permissions: ['accounts.read', 'journals.post'] },
];

async function main() {
  const config = loadEnv();
  const logger = createLogger(config);

  if (config.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed scaffolding in production');
  }

  await connectDatabase(config.MONGODB_URI, logger);
  await ensureIndexes();

  const moduleIds = [];
  for (const item of MODULES) {
    const existing = await Module.findOne({ code: item.code });
    const moduleDoc = existing || (await Module.create(item));
    moduleIds.push(moduleDoc._id);
  }

  const existingType = await BusinessType.findOne({ code: 'battery-shop' });
  if (!existingType) {
    await BusinessType.create({
      name: 'Battery Shop',
      code: 'battery-shop',
      description: 'Retail battery sales and service',
      defaultModuleIds: moduleIds,
    });
  }

  const email = process.env.PLATFORM_ADMIN_EMAIL;
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  const name = process.env.PLATFORM_ADMIN_NAME || 'Platform Admin';

  if (!email || !password) {
    throw new Error('PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD are required');
  }

  if (password.length < 10) {
    throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 10 characters');
  }

  const adminResult = await seedPlatformAdmin({ email, password, name });

  logger.info('phase 2 catalogue seed completed');
  logger.info(
    {
      created: adminResult.created,
      userId: String(adminResult.user._id),
      email: adminResult.user.emailNormalized,
    },
    adminResult.created ? 'platform admin created' : 'platform admin already exists',
  );
  await disconnectDatabase(logger);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
