import { describe, expect, it } from 'vitest';
import { startTestDependencies } from '../fixtures/runtime.js';
import { startServer } from '../../src/server.js';

describe('server lifecycle', () => {
  it('starts and stops without leaving the process hanging', async () => {
    const deps = await startTestDependencies();

    const started = await startServer({
      envSource: {
        ...deps.env,
        PORT: '5055',
      },
    });

    expect(started.server.listening).toBe(true);
    await started.stop('test');
    expect(started.server.listening).toBe(false);

    await deps.stop();
  });
});
