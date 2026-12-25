import { describe, expect, it } from 'vitest';
import { errorResponse, successResponse } from '../../src/core/response/apiResponse.js';

describe('API response helpers', () => {
  it('builds the success envelope', () => {
    expect(successResponse({ data: [], requestId: 'req-example' })).toEqual({
      success: true,
      data: [],
      requestId: 'req-example',
    });
  });

  it('builds the error envelope', () => {
    expect(
      errorResponse({
        code: 'VALIDATION_ERROR',
        message: 'Check the submitted fields',
        details: [{ field: 'name', message: 'Required' }],
        requestId: 'req-example',
      }),
    ).toEqual({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Check the submitted fields',
        details: [{ field: 'name', message: 'Required' }],
      },
      requestId: 'req-example',
    });
  });
});
