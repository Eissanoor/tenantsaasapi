import { describe, expect, it } from 'vitest';
import { hashRequest, readCursor, signCursor } from '../../src/utils/hash.js';
import { parseListQuery } from '../../src/core/query/pagination.js';
import { redactAuditValue } from '../../src/modules/reliability/audit.service.js';
import { requireTenantId } from '../../src/core/repository/scopedQuery.js';

describe('phase 3 reliability helpers', () => {
  it('hashes equivalent objects the same way regardless of key order', () => {
    expect(hashRequest({ b: 2, a: 1 })).toBe(hashRequest({ a: 1, b: 2 }));
    expect(hashRequest({ a: 1 })).not.toBe(hashRequest({ a: 2 }));
  });

  it('signs and reads pagination cursors', () => {
    const secret = 'test-access-token-secret-value-32chars';
    const cursor = signCursor({ scopeKey: 't1', sortField: 'name', sortValue: 'A', id: '1' }, secret);
    expect(readCursor(cursor, secret)).toMatchObject({ scopeKey: 't1', id: '1' });
    expect(readCursor(`${cursor}x`, secret)).toBeNull();
  });

  it('rejects unbounded or unsafe list queries', () => {
    expect(() => parseListQuery({ limit: 1000 }, { allowedSorts: ['name'] })).toThrow(/Check the submitted fields/);
    expect(() => parseListQuery({ sort: 'passwordHash' }, { allowedSorts: ['name'] })).toThrow(
      /Check the submitted fields/,
    );
    expect(() => parseListQuery({ $where: '1' }, { allowedSorts: ['name'] })).toThrow(/Check the submitted fields/);
  });

  it('redacts secrets from audit snapshots', () => {
    expect(
      redactAuditValue({
        email: 'owner@example.com',
        invitationToken: 'raw-token',
        nested: { password: 'secret' },
      }),
    ).toEqual({
      email: 'owner@example.com',
      invitationToken: '[Redacted]',
      nested: { password: '[Redacted]' },
    });
  });

  it('requires tenant scope for repository access', () => {
    expect(() => requireTenantId(null)).toThrow(/Tenant context/);
  });
});
