import { describe, expect, it } from 'vitest';
import { buildMemberInviteEmail, buildTenantWelcomeEmail } from '../../src/modules/auth/mail.service.js';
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

describe('member invite email', () => {
  it('includes username, temporary password, role, and branch details', () => {
    const temporaryPassword = createTemporaryPassword();
    const message = buildMemberInviteEmail({
      memberName: 'Cashier <script>',
      memberEmail: 'cashier@example.com',
      temporaryPassword,
      existingAccount: false,
      tenantName: 'Noor Batteries',
      tenantCode: 'noor-batteries',
      roleName: 'Cashier',
      roleCode: 'cashier',
      allBranches: false,
      branchNames: ['Main Branch (main)'],
      loginUrl: 'http://localhost:5173',
    });

    expect(message.subject).toContain('Noor Batteries');
    expect(message.text).toContain('Username: cashier@example.com');
    expect(message.text).toContain(temporaryPassword);
    expect(message.text).toContain('Role: Cashier (cashier)');
    expect(message.text).toContain('Branch: Main Branch (main)');
    expect(message.html).toContain(temporaryPassword);
    expect(message.html).toContain('Cashier &lt;script&gt;');
    expect(message.html).not.toContain('<script>');
  });

  it('tells an existing member to use the current password', () => {
    const message = buildMemberInviteEmail({
      memberName: 'Cashier A',
      memberEmail: 'cashier-a@tenantsaas.test',
      existingAccount: true,
      tenantName: 'Tenant A',
      tenantCode: 'tenant-a',
      roleName: 'Cashier',
      roleCode: 'cashier',
      allBranches: true,
      branchNames: [],
    });

    expect(message.text).toContain('existing tenantSaaS password');
    expect(message.text).toContain('Branch: All branches');
    expect(message.text).not.toContain('Temporary password:');
    expect(message.html).toContain('existing password');
  });
});
