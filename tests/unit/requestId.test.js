import { describe, expect, it } from 'vitest';
import { requestId } from '../../src/middleware/requestId.js';

function createMockReq(headerValue) {
  return {
    requestId: undefined,
    get(name) {
      return name === 'x-request-id' ? headerValue : undefined;
    },
  };
}

function createMockRes() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
  };
}

describe('requestId middleware', () => {
  it('reuses a valid incoming request id', () => {
    const req = createMockReq('req-valid-id');
    const res = createMockRes();
    requestId(req, res, () => {});
    expect(req.requestId).toBe('req-valid-id');
    expect(res.headers['x-request-id']).toBe('req-valid-id');
  });

  it('generates a request id when the incoming value is unsafe', () => {
    const req = createMockReq('bad id');
    const res = createMockRes();
    requestId(req, res, () => {});
    expect(req.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
