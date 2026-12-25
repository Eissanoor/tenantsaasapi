import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import mongoose from 'mongoose';

function toDirectUri(uri) {
  const parsed = new URL(uri);
  parsed.searchParams.delete('replicaSet');
  return parsed.toString();
}

function replicaHostFromUri(uri) {
  const parsed = new URL(uri);
  const host = parsed.hostname || '127.0.0.1';
  const port = parsed.port || '27017';
  return `${host}:${port}`;
}

async function waitForPrimary(admin, logger, attempts = 30) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const hello = await admin.command({ hello: 1 });
      if (hello.isWritablePrimary || hello.ismaster) {
        logger.info({ setName: hello.setName, attempt }, 'replica set primary is ready');
        return hello;
      }
    } catch (error) {
      logger.info({ attempt, message: error.message }, 'waiting for replica set election');
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error('Replica set primary did not become ready in time');
}

async function main() {
  const config = loadEnv();
  const logger = createLogger(config);
  const directUri = toDirectUri(config.MONGODB_URI);

  await mongoose.connect(directUri, {
    serverSelectionTimeoutMS: 5000,
    directConnection: true,
  });

  const admin = mongoose.connection.db.admin();

  try {
    const status = await admin.command({ replSetGetStatus: 1 });
    logger.info({ set: status.set }, 'replica set already initialized');
  } catch (error) {
    if (!/no replset config|not running with --replSet/i.test(error.message)) {
      throw error;
    }

    if (/not running with --replSet/i.test(error.message)) {
      throw new Error(
        'MongoDB is running as a standalone server. Start a replica set with docker compose or npm run deps:local, then retry db:setup.',
        { cause: error },
      );
    }

    const host = replicaHostFromUri(config.MONGODB_URI);
    logger.info({ host }, 'initiating single-node replica set rs0');
    await admin.command({
      replSetInitiate: {
        _id: 'rs0',
        members: [{ _id: 0, host }],
      },
    });
  }

  await waitForPrimary(admin, logger);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.message);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  process.exit(1);
});
