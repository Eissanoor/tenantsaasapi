import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startTestRuntime } from '../fixtures/runtime.js';

describe('errors, correlation and docs', () => {
  let runtime;

  beforeAll(async () => {
    runtime = await startTestRuntime();
  });

  afterAll(async () => {
    await runtime?.stop();
  });

  it('returns a safe 404 envelope with a request id', async () => {
    const response = await request(runtime.app)
      .get('/missing-route')
      .set('x-request-id', 'req-example-01');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /missing-route was not found',
      },
      requestId: 'req-example-01',
    });
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('serves OpenAPI JSON and Scalar docs', async () => {
    const spec = await request(runtime.app).get('/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toMatch(/^3\./);
    expect(spec.body.paths['/health/live']).toBeTruthy();
    expect(spec.body.paths['/health/ready']).toBeTruthy();

    const docs = await request(runtime.app).get('/docs');
    expect(docs.status).toBe(200);
    expect(docs.text).toMatch(/scalar|api reference|tenantSaaS/i);
  });
});
