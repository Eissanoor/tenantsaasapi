import { describe, expect, it } from 'vitest';
import {
  createOpaqueToken,
  createOtpCode,
  createTemporaryPassword,
  decryptSecret,
  encryptSecret,
  hashToken,
  normalizeEmail,
} from '../../src/utils/crypto.js';

describe('crypto helpers', () => {
  it('normalizes email addresses', () => {
    expect(normalizeEmail('  Owner@Example.COM ')).toBe('owner@example.com');
  });

  it('hashes tokens with a pepper and never returns the raw token', () => {
    const token = createOpaqueToken();
    const hashed = hashToken(token, 'pepper-value-that-is-long-enough');
    expect(hashed).not.toBe(token);
    expect(hashed).toHaveLength(64);
  });

  it('creates a 6-digit OTP', () => {
    expect(createOtpCode()).toMatch(/^\d{6}$/);
  });

  it('creates a temporary password with mixed character classes', () => {
    const password = createTemporaryPassword();
    expect(password).toHaveLength(14);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[!@#$%]/);
  });

  it('round-trips encrypted MFA secrets', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const encrypted = encryptSecret(secret, 'pepper-value-that-is-long-enough');
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, 'pepper-value-that-is-long-enough')).toBe(secret);
  });
});
