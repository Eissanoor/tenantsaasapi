import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { startTestRuntime } from '../fixtures/runtime.js';
import { createApp } from '../../src/app.js';

describe('health routes', () => {
  let runtime;

  beforeAll(async () => {
    runtime = await startTestRuntime();
  });

  afterAll(async () => {
    await runtime?.stop();
  });

  it('returns liveness without checking secrets', async () => {
    const response = await request(runtime.app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('live');
    expect(response.body.requestId).toBeTruthy();
    expect(JSON.stringify(response.body)).not.toMatch(/mongodb:\/\//i);
  });

  it('allows CORS from any origin', async () => {
    const response = await request(runtime.app)
      .get('/health/live')
      .set('Origin', 'https://any-frontend.example');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('https://any-frontend.example');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows CORS preflight from any origin', async () => {
    const response = await request(runtime.app)
      .options('/api/v1/auth/login')
      .set('Origin', 'https://another-app.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('https://another-app.example');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('returns readiness when dependencies are available', async () => {
    const response = await request(runtime.app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('ready');
    expect(response.body.data.checks.replicaSet).toBe('up');
  });

  it('returns 503 from readiness when MongoDB is unavailable', async () => {
    await mongoose.disconnect();

    const response = await request(runtime.app).get('/health/ready');
    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(response.body.error.details.mongodb).toBe('down');

    const live = await request(runtime.app).get('/health/live');
    expect(live.status).toBe(200);

    await mongoose.connect(runtime.config.MONGODB_URI, { autoIndex: false });
  });

  it('does not bind a production port for HTTP assertions', async () => {
    const app = createApp({
      config: runtime.config,
      logger: runtime.logger,
      redisClients: runtime.redisClients,
    });
    const response = await request(app).get('/api/v1');
    expect(response.status).toBe(200);
    expect(response.body.data.prefix).toBe('/api/v1');
  });
});
