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

export async function sendPasswordResetOtp({ config, logger, to, name, otp, expiresInMinutes }) {
  if (!config.smtpConfigured) {
    if (config.isProduction) {
      throw unavailableError('Email delivery is not configured');
    }

    logger.info({ event: 'auth.password_reset.otp_preview', to }, 'SMTP is not configured; OTP was not emailed');
    return { delivered: false };
  }

  const message = passwordResetEmail({ name, otp, expiresInMinutes });

  try {
    await createTransport(config).sendMail({
      from: config.SMTP_FROM,
      to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    logger.info({ event: 'auth.password_reset.otp_sent', to }, 'password reset OTP emailed');
    return { delivered: true };
  } catch (error) {
    logger.error(
      { event: 'auth.password_reset.otp_failed', to, err: { message: error.message } },
      'password reset OTP email failed',
    );
    throw unavailableError('Unable to send the password reset email');
  }
}
