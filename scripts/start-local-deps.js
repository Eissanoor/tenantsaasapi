import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { RedisMemoryServer } from 'redis-memory-server';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, '.data');
const MONGO_DIR = path.join(DATA_DIR, 'mongo-rs');
const STATE_FILE = path.join(DATA_DIR, 'local-deps.json');
const MONGOD_CANDIDATES = [
  process.env.MONGOD_PATH,
  'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
  'mongod',
].filter(Boolean);

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port }, () => {
      socket.end();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

async function waitForPort(port, attempts = 40) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (await isPortOpen(port)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Port ${port} did not open in time`);
}

async function resolveMongodPath() {
  for (const candidate of MONGOD_CANDIDATES) {
    if (candidate === 'mongod') {
      return candidate;
    }

    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error('mongod was not found. Install MongoDB or set MONGOD_PATH.');
}

async function startMongo() {
  if (await isPortOpen(27018)) {
    process.stdout.write('MongoDB replica-set port 27018 is already open\n');
    return { port: 27018, started: false };
  }

  await mkdir(MONGO_DIR, { recursive: true });
  const mongodPath = await resolveMongodPath();
  const child = spawn(
    mongodPath,
    ['--port', '27018', '--dbpath', MONGO_DIR, '--replSet', 'rs0', '--bind_ip', '127.0.0.1'],
    {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    },
  );

  child.unref();
  await waitForPort(27018);
  process.stdout.write(`Started local mongod replica set on 27018 (pid ${child.pid})\n`);
  return { port: 27018, pid: child.pid, started: true };
}

async function startRedis(port, name) {
  if (await isPortOpen(port)) {
    process.stdout.write(`Redis ${name} port ${port} is already open\n`);
    return { port, started: false };
  }

  const server = new RedisMemoryServer({
    instance: { port, ip: '127.0.0.1' },
  });
  await server.start();
  process.stdout.write(`Started Redis ${name} on ${port}\n`);
  return { port, started: true, server };
}

async function main() {
  await mkdir(DATA_DIR, { recursive: true });

  const mongo = await startMongo();
  const redisCache = await startRedis(6379, 'cache');
  const redisQueue = await startRedis(6380, 'queue');
  const redisSecurity = await startRedis(6381, 'security');

  await writeFile(
    STATE_FILE,
    `${JSON.stringify(
      {
        mongoPort: mongo.port,
        redis: {
          cache: redisCache.port,
          queue: redisQueue.port,
          security: redisSecurity.port,
        },
        note: 'Redis memory servers stay attached to this process. Keep this command running, or use Docker Compose.',
      },
      null,
      2,
    )}\n`,
  );

  process.stdout.write(
    [
      'Local dependencies are ready.',
      'Use MONGODB_URI=mongodb://127.0.0.1:27018/tenant_saas?replicaSet=rs0',
      'Then run: npm run db:setup',
      'Keep this process open while Redis memory servers are in use.',
      '',
    ].join('\n'),
  );

  const shutdown = async () => {
    await Promise.all(
      [redisCache.server, redisQueue.server, redisSecurity.server]
        .filter(Boolean)
        .map((server) => server.stop()),
    );
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
