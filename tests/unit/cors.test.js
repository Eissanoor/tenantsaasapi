import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';

const config = loadEnv(process.env, { loadFile: false });
const logger = createLogger(config);
const app = createApp({ config, logger, redisClients: {} });

describe('CORS', () => {
  it('allows requests from any origin', async () => {
    const response = await request(app)
      .get('/health/live')
      .set('Origin', 'https://any-frontend.example');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('https://any-frontend.example');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows preflight from any origin', async () => {
    const response = await request(app)
      .options('/api/v1/auth/login')
      .set('Origin', 'https://another-app.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('https://another-app.example');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });
});
