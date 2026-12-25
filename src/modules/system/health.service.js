import mongoose from 'mongoose';
import { pingRedis } from '../../infrastructure/redis/clients.js';

async function checkMongo() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return { status: 'down', replicaSet: false };
  }

  await mongoose.connection.db.admin().command({ ping: 1 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });

  return {
    status: 'up',
    replicaSet: Boolean(hello.setName),
  };
}

async function checkRedis(client) {
  if (!client || client.status !== 'ready') {
    return 'down';
  }

  await pingRedis(client);
  return 'up';
}

export async function getLiveness() {
  return {
    status: 'live',
  };
}

export async function getReadiness(redisClients) {
  const checks = {
    mongodb: 'down',
    replicaSet: 'down',
    redisCache: 'down',
    redisQueue: 'down',
    redisSecurity: 'down',
  };

  try {
    const mongo = await checkMongo();
    checks.mongodb = mongo.status;
    checks.replicaSet = mongo.replicaSet ? 'up' : 'down';
  } catch {
    checks.mongodb = 'down';
    checks.replicaSet = 'down';
  }

  try {
    checks.redisCache = await checkRedis(redisClients?.cache);
  } catch {
    checks.redisCache = 'down';
  }

  try {
    checks.redisQueue = await checkRedis(redisClients?.queue);
  } catch {
    checks.redisQueue = 'down';
  }

  try {
    checks.redisSecurity = await checkRedis(redisClients?.security);
  } catch {
    checks.redisSecurity = 'down';
  }

  const ready = Object.values(checks).every((value) => value === 'up');

  return {
    status: ready ? 'ready' : 'not_ready',
    checks,
  };
}
