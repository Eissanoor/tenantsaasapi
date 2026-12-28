import { describe, expect, it } from 'vitest';
import { buildTenantWelcomeEmail } from '../../src/modules/auth/mail.service.js';
import { createTemporaryPassword } from '../../src/utils/crypto.js';

describe('tenant welcome email', () => {
  it('includes the temporary password and business details for a new owner', () => {
    const temporaryPassword = createTemporaryPassword();
    const message = buildTenantWelcomeEmail({
      ownerName: 'Amina <script>',
      ownerEmail: 'amina@example.com',
      ownerPhone: '03001234567',
      temporaryPassword,
      existingAccount: false,
      tenantName: 'Noor Batteries',
      tenantCode: 'noor-batteries',
      tenantSlug: 'noor-batteries',
      tenantStatus: 'active',
      businessTypeName: 'Battery Shop',
      branchName: 'Main Branch',
      branchCode: 'main',
      moduleNames: ['Sales', 'Inventory'],
      loginUrl: 'http://localhost:5173',
    });

    expect(message.subject).toContain('Noor Batteries');
    expect(message.text).toContain(temporaryPassword);
    expect(message.text).toContain('noor-batteries');
    expect(message.text).toContain('Battery Shop');
    expect(message.html).toContain(temporaryPassword);
    expect(message.html).toContain('Amina &lt;script&gt;');
    expect(message.html).not.toContain('<script>');
    expect(message.html).toContain('Sales, Inventory');
  });

  it('tells an existing owner to use the current password', () => {
    const message = buildTenantWelcomeEmail({
      ownerName: 'Owner A',
      ownerEmail: 'owner-a@tenantsaas.test',
      existingAccount: true,
      tenantName: 'Tenant C',
      tenantCode: 'tenant-c',
      tenantSlug: 'tenant-c',
      tenantStatus: 'active',
      branchName: 'Main Branch',
      branchCode: 'main',
      moduleNames: [],
    });

    expect(message.text).toContain('existing tenantSaaS password');
    expect(message.text).not.toContain('Temporary password:');
    expect(message.html).toContain('existing password');
  });
});
