import nodemailer from 'nodemailer';
import { unavailableError } from '../../core/errors/AppError.js';

function createTransport(config) {
  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth:
      config.SMTP_USER && config.SMTP_PASS
        ? {
            user: config.SMTP_USER,
            pass: config.SMTP_PASS,
          }
        : undefined,
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function passwordResetEmail({ name, otp, expiresInMinutes }) {
  const safeName = name || 'there';

  return {
    subject: 'Your tenantSaaS password reset code',
    text: [
      `Hello ${safeName},`,
      '',
      `Your password reset code is ${otp}.`,
      `This code expires in ${expiresInMinutes} minutes.`,
      '',
      'If you did not request a password reset, you can ignore this email.',
    ].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;background:#f6f7fb;padding:24px;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;border:1px solid #e6e8ef;">
          <p style="margin:0 0 8px;color:#5b6475;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;">tenantSaaS</p>
          <h1 style="margin:0 0 16px;font-size:22px;color:#111827;">Password reset code</h1>
          <p style="margin:0 0 20px;color:#374151;line-height:1.5;">Hello ${safeName}, use this one-time code to set a new password.</p>
          <p style="margin:0 0 20px;font-size:32px;letter-spacing:0.28em;font-weight:700;color:#111827;">${otp}</p>
          <p style="margin:0;color:#6b7280;font-size:14px;line-height:1.5;">This code expires in ${expiresInMinutes} minutes. If you did not request a password reset, you can ignore this email.</p>
        </div>
      </div>
    `.trim(),
  };
}

function detailRow(label, value) {
  if (!value) {
    return '';
  }

  return `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #eef1f6;color:#6b7280;font-size:13px;width:38%;">${escapeHtml(label)}</td>
      <td style="padding:10px 0;border-bottom:1px solid #eef1f6;color:#111827;font-size:14px;font-weight:600;">${escapeHtml(value)}</td>
    </tr>
  `;
}

export function buildTenantWelcomeEmail({
  ownerName,
  ownerEmail,
  ownerPhone,
  temporaryPassword,
  existingAccount,
  tenantName,
  tenantCode,
  tenantSlug,
  tenantStatus,
  businessTypeName,
  branchName,
  branchCode,
  moduleNames,
  loginUrl,
}) {
  const safeName = ownerName || 'there';
  const modules = (moduleNames || []).filter(Boolean).join(', ') || 'Default modules';
  const passwordLine = existingAccount
    ? 'Sign in with the password already on this account.'
    : `Temporary password: ${temporaryPassword}`;

  const text = [
    `Hello ${safeName},`,
    '',
    `Your business workspace ${tenantName} is ready on tenantSaaS.`,
    '',
    'Sign-in details',
    `Email: ${ownerEmail}`,
    passwordLine,
    ownerPhone ? `Phone: ${ownerPhone}` : null,
    '',
    'Business details',
    `Business name: ${tenantName}`,
    `Business code: ${tenantCode}`,
    `Workspace slug: ${tenantSlug}`,
    `Status: ${tenantStatus}`,
    businessTypeName ? `Business type: ${businessTypeName}` : null,
    `Main branch: ${branchName} (${branchCode})`,
    `Modules: ${modules}`,
    loginUrl ? `Sign in: ${loginUrl}` : null,
    '',
    existingAccount
      ? 'Use your existing tenantSaaS password. If you did not expect this email, contact your platform administrator.'
      : 'This password is temporary. Sign in and change it after your first login. Do not share these details.',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const credentialsHtml = existingAccount
    ? `<p style="margin:0;color:#374151;line-height:1.6;">This email already has a tenantSaaS account. Sign in with your existing password to open the new workspace.</p>`
    : `
        <p style="margin:0 0 8px;color:#5b6475;font-size:12px;letter-spacing:0.04em;text-transform:uppercase;">Temporary password</p>
        <p style="margin:0;font-family:Consolas,Monaco,monospace;font-size:22px;letter-spacing:0.08em;font-weight:700;color:#111827;">${escapeHtml(temporaryPassword)}</p>
        <p style="margin:12px 0 0;color:#6b7280;font-size:13px;line-height:1.5;">Change this password after you sign in. Do not share it.</p>
      `;

  const html = `
    <div style="font-family:Arial,sans-serif;background:#f4f6fb;padding:28px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6e8ef;">
        <div style="background:#111827;padding:28px 32px;">
          <p style="margin:0 0 8px;color:#93c5fd;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">tenantSaaS</p>
          <h1 style="margin:0;font-size:24px;line-height:1.3;color:#ffffff;">Your business workspace is ready</h1>
        </div>
        <div style="padding:32px;">
          <p style="margin:0 0 16px;color:#374151;line-height:1.6;">Hello ${escapeHtml(safeName)}, <strong>${escapeHtml(tenantName)}</strong> has been created and your owner account is ready.</p>
          <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:0 0 24px;">
            <p style="margin:0 0 8px;color:#5b6475;font-size:12px;letter-spacing:0.04em;text-transform:uppercase;">Sign-in email</p>
            <p style="margin:0 0 16px;font-size:16px;font-weight:700;color:#111827;">${escapeHtml(ownerEmail)}</p>
            ${credentialsHtml}
          </div>
          <p style="margin:0 0 12px;color:#111827;font-size:15px;font-weight:700;">Business details</p>
          <table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
            ${detailRow('Business name', tenantName)}
            ${detailRow('Business code', tenantCode)}
            ${detailRow('Workspace slug', tenantSlug)}
            ${detailRow('Status', tenantStatus)}
            ${detailRow('Business type', businessTypeName)}
            ${detailRow('Owner phone', ownerPhone)}
            ${detailRow('Main branch', `${branchName} (${branchCode})`)}
            ${detailRow('Modules', modules)}
          </table>
          ${
            loginUrl
              ? `<p style="margin:0 0 24px;"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-size:14px;font-weight:700;">Open tenantSaaS</a></p>`
              : ''
          }
          <p style="margin:0;color:#6b7280;font-size:13px;line-height:1.6;">Keep this email private. If you did not expect a new workspace, contact your platform administrator.</p>
        </div>
      </div>
    </div>
  `.trim();

  return {
    subject: existingAccount
      ? `${tenantName} is ready on tenantSaaS`
      : `Your ${tenantName} login details for tenantSaaS`,
    text,
    html,
  };
}

async function deliverMail({ config, logger, to, message, previewEvent, sentEvent, failedEvent, failMessage }) {
  if (!config.smtpConfigured) {
    if (config.isProduction) {
      throw unavailableError('Email delivery is not configured');
    }

    logger?.info({ event: previewEvent, to }, 'SMTP is not configured; email was not sent');
    return { delivered: false };
  }

  try {
    await createTransport(config).sendMail({
      from: config.SMTP_FROM,
      to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    logger?.info({ event: sentEvent, to }, 'email delivered');
    return { delivered: true };
  } catch (error) {
    logger?.error({ event: failedEvent, to, err: { message: error.message } }, failMessage);
    throw unavailableError(failMessage);
  }
}

export async function sendPasswordResetOtp({ config, logger, to, name, otp, expiresInMinutes }) {
  const message = passwordResetEmail({ name, otp, expiresInMinutes });
  return deliverMail({
    config,
    logger,
    to,
    message,
    previewEvent: 'auth.password_reset.otp_preview',
    sentEvent: 'auth.password_reset.otp_sent',
    failedEvent: 'auth.password_reset.otp_failed',
    failMessage: 'Unable to send the password reset email',
  });
}

export async function sendTenantWelcomeEmail({ config, logger, to, ...details }) {
  const message = buildTenantWelcomeEmail(details);
  return deliverMail({
    config,
    logger,
    to,
    message,
    previewEvent: 'platform.tenants.welcome_preview',
    sentEvent: 'platform.tenants.welcome_sent',
    failedEvent: 'platform.tenants.welcome_failed',
    failMessage: 'Unable to send the tenant welcome email',
  });
}

export function buildMemberInviteEmail({
  memberName,
  memberEmail,
  temporaryPassword,
  existingAccount,
  tenantName,
  tenantCode,
  roleName,
  roleCode,
  allBranches,
  branchNames,
  loginUrl,
}) {
  const safeName = memberName || 'there';
  const branches = allBranches
    ? 'All branches'
    : (branchNames || []).filter(Boolean).join(', ') || 'Assigned branches';
  const passwordLine = existingAccount
    ? 'Sign in with the password already on this account.'
    : `Temporary password: ${temporaryPassword}`;

  const text = [
    `Hello ${safeName},`,
    '',
    `You have been added to ${tenantName} on tenantSaaS.`,
    '',
    'Sign-in details',
    `Username: ${memberEmail}`,
    `Email: ${memberEmail}`,
    passwordLine,
    '',
    'Access details',
    `Business name: ${tenantName}`,
    tenantCode ? `Business code: ${tenantCode}` : null,
    `Role: ${roleName}${roleCode ? ` (${roleCode})` : ''}`,
    `Branch: ${branches}`,
    loginUrl ? `Sign in: ${loginUrl}` : null,
    '',
    existingAccount
      ? 'Use your existing tenantSaaS password. If you did not expect this email, contact your business administrator.'
      : 'This password is temporary. Sign in and change it after your first login. Do not share these details.',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const credentialsHtml = existingAccount
    ? `<p style="margin:0;color:#374151;line-height:1.6;">This email already has a tenantSaaS account. Sign in with your existing password to open this workspace.</p>`
    : `
        <p style="margin:0 0 8px;color:#5b6475;font-size:12px;letter-spacing:0.04em;text-transform:uppercase;">Temporary password</p>
        <p style="margin:0;font-family:Consolas,Monaco,monospace;font-size:22px;letter-spacing:0.08em;font-weight:700;color:#111827;">${escapeHtml(temporaryPassword)}</p>
        <p style="margin:12px 0 0;color:#6b7280;font-size:13px;line-height:1.5;">Change this password after you sign in. Do not share it.</p>
      `;

  const html = `
    <div style="font-family:Arial,sans-serif;background:#f4f6fb;padding:28px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6e8ef;">
        <div style="background:#111827;padding:28px 32px;">
          <p style="margin:0 0 8px;color:#93c5fd;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">tenantSaaS</p>
          <h1 style="margin:0;font-size:24px;line-height:1.3;color:#ffffff;">You have been added to ${escapeHtml(tenantName)}</h1>
        </div>
        <div style="padding:32px;">
          <p style="margin:0 0 16px;color:#374151;line-height:1.6;">Hello ${escapeHtml(safeName)}, your staff account is ready. Use the details below to sign in.</p>
          <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:0 0 24px;">
            <p style="margin:0 0 8px;color:#5b6475;font-size:12px;letter-spacing:0.04em;text-transform:uppercase;">Username</p>
            <p style="margin:0 0 16px;font-size:16px;font-weight:700;color:#111827;">${escapeHtml(memberEmail)}</p>
            ${credentialsHtml}
          </div>
          <p style="margin:0 0 12px;color:#111827;font-size:15px;font-weight:700;">Access details</p>
          <table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
            ${detailRow('Business name', tenantName)}
            ${detailRow('Business code', tenantCode)}
            ${detailRow('Role', roleCode ? `${roleName} (${roleCode})` : roleName)}
            ${detailRow('Branch', branches)}
          </table>
          ${
            loginUrl
              ? `<p style="margin:0 0 24px;"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-size:14px;font-weight:700;">Open tenantSaaS</a></p>`
              : ''
          }
          <p style="margin:0;color:#6b7280;font-size:13px;line-height:1.6;">Keep this email private. If you did not expect this invitation, contact your business administrator.</p>
        </div>
      </div>
    </div>
  `.trim();

  return {
    subject: existingAccount
      ? `You have been added to ${tenantName}`
      : `Your ${tenantName} login details for tenantSaaS`,
    text,
    html,
  };
}

export async function sendMemberInviteEmail({ config, logger, to, ...details }) {
  const message = buildMemberInviteEmail(details);
  return deliverMail({
    config,
    logger,
    to,
    message,
    previewEvent: 'tenant.memberships.invite_preview',
    sentEvent: 'tenant.memberships.invite_sent',
    failedEvent: 'tenant.memberships.invite_failed',
    failMessage: 'Unable to send the member invitation email',
  });
}
