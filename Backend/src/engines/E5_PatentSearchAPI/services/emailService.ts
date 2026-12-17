import nodemailer from 'nodemailer';
import { env, isSmtpConfigured } from '../../../shared/config/env';
import { logger } from '../../../shared/utils/logger';

// Reusable singleton mail transporter
let cachedTransporter: nodemailer.Transporter | null = null;

const getTransporter = (): nodemailer.Transporter | null => {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE, // true for port 465, false for 587
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASSWORD,
      },
      tls: {
        // Do not fail on valid self-signed or proxy certificates in development
        rejectUnauthorized: env.NODE_ENV === 'production',
      },
    });
  }

  return cachedTransporter;
};

/**
 * Validates the SMTP configuration at backend startup.
 * Logs safe diagnostic status without printing passwords or credentials.
 */
export const verifySmtpConnection = async (): Promise<{
  configured: boolean;
  verified: boolean;
  message: string;
}> => {
  if (!isSmtpConfigured()) {
    const msg = `SMTP is not configured (SMTP_USER or SMTP_PASSWORD missing in .env). Outbound emails will not be dispatched to real inboxes.`;
    logger.warn(`[SMTP Diagnostic] ${msg}`);
    return { configured: false, verified: false, message: msg };
  }

  const transporter = getTransporter();
  if (!transporter) {
    const msg = 'Failed to initialize SMTP transporter.';
    logger.error(`[SMTP Diagnostic] ${msg}`);
    return { configured: false, verified: false, message: msg };
  }

  try {
    await transporter.verify();
    const msg = `Gmail/SMTP service connected and verified successfully (${env.SMTP_HOST}:${env.SMTP_PORT}).`;
    logger.info(`[SMTP Diagnostic] ${msg}`);
    return { configured: true, verified: true, message: msg };
  } catch (err: any) {
    const msg = `SMTP connection verification failed (${env.SMTP_HOST}:${env.SMTP_PORT}): ${err.message || 'Unknown network error'}`;
    logger.warn(`[SMTP Diagnostic] ${msg}`);
    return { configured: true, verified: false, message: msg };
  }
};

/**
 * Shared responsive HTML wrapper consistent with PatentFind branding.
 */
const wrapEmail = (content: string, preheaderText = 'PatentFind Platform Notification'): string => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>PatentFind</title>
  <!--[if mso]>
  <style type="text/css">
    table {border-collapse:collapse;border-spacing:0;margin:0;}
    div, td {padding:0;}
    div {margin:0 !important;}
  </style>
  <![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#F5F8FD;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#142746;">
  <div style="display:none;font-size:1px;color:#F5F8FD;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">
    ${preheaderText}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5F8FD;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFFFFF;border-radius:16px;border:1px solid #DCE5F1;overflow:hidden;max-width:100%;box-shadow:0 4px 12px rgba(11,31,70,0.06);">
          <!-- Header -->
          <tr>
            <td style="background-color:#07162E;background:linear-gradient(135deg, #07162E 0%, #0B1F46 100%);padding:32px 40px;text-align:center;">
              <span style="font-size:30px;font-weight:800;color:#36A8F5;letter-spacing:-0.5px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
                Patent<span style="color:#FFFFFF;">Find</span>
              </span>
              <p style="color:#A9B8CC;font-size:12px;margin:6px 0 0;letter-spacing:0.5px;text-transform:uppercase;">Search &bull; Discover &bull; Innovate</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;font-size:15px;line-height:1.6;color:#142746;">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color:#F8FAFD;padding:24px 40px;text-align:center;border-top:1px solid #E2E8F0;">
              <p style="color:#64748B;font-size:12px;margin:0;line-height:1.5;">
                &copy; ${new Date().getFullYear()} <strong>PatentFind</strong>. All rights reserved.<br>
                A unified platform for patent discovery, intelligence and analysis.
              </p>
              <p style="color:#94A3B8;font-size:11px;margin:8px 0 0;">
                If you did not initiate this request, no action is needed; your account remains secure.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

/**
 * Sends an email with safety checks and descriptive error messages.
 */
const sendEmail = async (options: { to: string; subject: string; html: string }): Promise<void> => {
  const transporter = getTransporter();

  if (!transporter) {
    const errorMsg = 'SMTP email service is not configured (SMTP_USER or SMTP_PASSWORD missing in .env). Outbound email delivery is disabled.';
    logger.warn(`[Email Skipped] ${errorMsg} - Intended recipient: ${options.to}, Subject: "${options.subject}"`);
    throw new Error(errorMsg);
  }

  try {
    const info = await transporter.sendMail({
      from: env.SMTP_FROM,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });
    logger.info(`[Email Dispatched] Subject: "${options.subject}", To: ${options.to}, MessageId: ${info.messageId}`);
  } catch (error: any) {
    logger.error(`[Email Delivery Failure] To: ${options.to}, Subject: "${options.subject}", Error: ${error.message}`);
    throw new Error(`Email delivery failed: ${error.message}`);
  }
};

/**
 * 1. Account Email Verification
 */
export const sendVerificationEmail = async (email: string, name: string, token: string): Promise<void> => {
  const verificationUrl = `${env.FRONTEND_URL}/verify-email?token=${token}`;
  const html = wrapEmail(`
    <h2 style="color:#0B1F46;margin:0 0 12px;font-size:22px;font-weight:700;">Verify Your Email Address</h2>
    <p style="color:#475569;margin:0 0 20px;">
      Hello <strong>${name}</strong>,
    </p>
    <p style="color:#475569;margin:0 0 24px;line-height:1.6;">
      Thank you for registering on PatentFind. To activate your account and access our patent intelligence platform, please verify that this is your email address.
    </p>

    <div style="text-align:center;margin:32px 0;">
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${verificationUrl}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="16%" strokecolor="#1266D5" fillcolor="#1266D5">
        <w:anchorlock/>
        <center style="color:#ffffff;font-family:sans-serif;font-size:16px;font-weight:bold;">Verify Email Address</center>
      </v:roundrect>
      <![endif]-->
      <a href="${verificationUrl}" target="_blank" style="background-color:#1266D5;background:linear-gradient(135deg, #1266D5 0%, #0F55B8 100%);color:#FFFFFF;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block;box-shadow:0 4px 10px rgba(18,102,213,0.25);">
        Verify Email Address
      </a>
    </div>

    <div style="background-color:#EFF6FF;border-left:4px solid #1266D5;padding:14px 16px;border-radius:6px;margin:28px 0 20px;">
      <p style="color:#1E40AF;font-size:13px;margin:0;line-height:1.5;">
        <strong>Notice:</strong> This verification link is valid for <strong>24 hours</strong> and can only be used once.
      </p>
    </div>

    <p style="color:#64748B;font-size:13px;margin:24px 0 8px;">
      If the button above does not work, copy and paste this link into your web browser:
    </p>
    <p style="word-break:break-all;font-size:12px;color:#1266D5;background-color:#F8FAFD;padding:10px 14px;border-radius:8px;border:1px solid #E2E8F0;font-family:monospace;margin:0;">
      ${verificationUrl}
    </p>
  `, 'Activate your PatentFind account');

  await sendEmail({ to: email, subject: 'Verify your PatentFind email address', html });
};

/**
 * 2. Resend Email Verification
 */
export const sendResendVerificationEmail = async (email: string, name: string, token: string): Promise<void> => {
  const verificationUrl = `${env.FRONTEND_URL}/verify-email?token=${token}`;
  const html = wrapEmail(`
    <h2 style="color:#0B1F46;margin:0 0 12px;font-size:22px;font-weight:700;">New Account Verification Link</h2>
    <p style="color:#475569;margin:0 0 20px;">
      Hello <strong>${name}</strong>,
    </p>
    <p style="color:#475569;margin:0 0 24px;line-height:1.6;">
      We received a request to resend the verification link for your PatentFind account. Any previously issued verification links have been superseded.
    </p>

    <div style="text-align:center;margin:32px 0;">
      <a href="${verificationUrl}" target="_blank" style="background-color:#1266D5;background:linear-gradient(135deg, #1266D5 0%, #0F55B8 100%);color:#FFFFFF;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block;box-shadow:0 4px 10px rgba(18,102,213,0.25);">
        Verify Email Address
      </a>
    </div>

    <div style="background-color:#EFF6FF;border-left:4px solid #1266D5;padding:14px 16px;border-radius:6px;margin:28px 0 20px;">
      <p style="color:#1E40AF;font-size:13px;margin:0;line-height:1.5;">
        This new link will expire in <strong>24 hours</strong>.
      </p>
    </div>

    <p style="color:#64748B;font-size:13px;margin:24px 0 8px;">
      Alternative URL:
    </p>
    <p style="word-break:break-all;font-size:12px;color:#1266D5;background-color:#F8FAFD;padding:10px 14px;border-radius:8px;border:1px solid #E2E8F0;font-family:monospace;margin:0;">
      ${verificationUrl}
    </p>
  `, 'Your requested PatentFind verification link');

  await sendEmail({ to: email, subject: 'New verification link for your PatentFind account', html });
};

/**
 * 3. Password Reset
 */
export const sendPasswordResetEmail = async (email: string, name: string, token: string): Promise<void> => {
  const resetUrl = `${env.FRONTEND_URL}/reset-password/${token}`;
  const html = wrapEmail(`
    <h2 style="color:#0B1F46;margin:0 0 12px;font-size:22px;font-weight:700;">Reset Your Password</h2>
    <p style="color:#475569;margin:0 0 20px;">
      Hello <strong>${name}</strong>,
    </p>
    <p style="color:#475569;margin:0 0 24px;line-height:1.6;">
      We received a request to reset the password for your PatentFind account. Click the button below to choose a new password.
    </p>

    <div style="text-align:center;margin:32px 0;">
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${resetUrl}" style="height:48px;v-text-anchor:middle;width:220px;" arcsize="16%" strokecolor="#1266D5" fillcolor="#1266D5">
        <w:anchorlock/>
        <center style="color:#ffffff;font-family:sans-serif;font-size:16px;font-weight:bold;">Reset Password</center>
      </v:roundrect>
      <![endif]-->
      <a href="${resetUrl}" target="_blank" style="background-color:#1266D5;background:linear-gradient(135deg, #1266D5 0%, #0F55B8 100%);color:#FFFFFF;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block;box-shadow:0 4px 10px rgba(18,102,213,0.25);">
        Reset Password
      </a>
    </div>

    <div style="background-color:#FFFBEB;border-left:4px solid #F59E0B;padding:14px 16px;border-radius:6px;margin:28px 0 20px;">
      <p style="color:#92400E;font-size:13px;margin:0;line-height:1.5;">
        <strong>Security Notice:</strong> This password reset link expires in <strong>30 minutes</strong> and is strictly single-use.
      </p>
    </div>

    <p style="color:#64748B;font-size:13px;line-height:1.6;">
      If you did not request a password reset, you can safely disregard this email. Your existing password has not been altered, and your account remains secure.
    </p>

    <p style="color:#64748B;font-size:13px;margin:24px 0 8px;">
      If the button above does not work, copy and paste this link into your browser:
    </p>
    <p style="word-break:break-all;font-size:12px;color:#1266D5;background-color:#F8FAFD;padding:10px 14px;border-radius:8px;border:1px solid #E2E8F0;font-family:monospace;margin:0;">
      ${resetUrl}
    </p>
  `, 'Reset your PatentFind password');

  await sendEmail({ to: email, subject: 'Reset your PatentFind password', html });
};

/**
 * 4. Password Changed Notification
 */
export const sendPasswordChangedEmail = async (email: string, name: string): Promise<void> => {
  const html = wrapEmail(`
    <h2 style="color:#0B1F46;margin:0 0 12px;font-size:22px;font-weight:700;">Password Changed Successfully</h2>
    <p style="color:#475569;margin:0 0 20px;">
      Hello <strong>${name}</strong>,
    </p>
    <p style="color:#475569;margin:0 0 24px;line-height:1.6;">
      This email confirms that the password for your PatentFind account has been updated successfully.
    </p>

    <div style="background-color:#F0FDF4;border:1px solid #BBF7D0;border-left:4px solid #168653;border-radius:8px;padding:16px;margin:20px 0;">
      <p style="color:#166534;margin:0;font-weight:600;font-size:14px;">
        &#10003; Your password was successfully updated and existing sessions were terminated.
      </p>
    </div>

    <p style="color:#64748B;font-size:13px;line-height:1.6;">
      If you did not authorize this change, please contact our security team immediately at <strong>support@patentfind.com</strong> to secure your account.
    </p>
  `, 'Your PatentFind password has been updated');

  await sendEmail({ to: email, subject: 'Your PatentFind password has been changed', html });
};

/**
 * 5. Welcome & Registration Confirmation
 */
export const sendRegistrationConfirmationEmail = async (email: string, name: string, role: string): Promise<void> => {
  const html = wrapEmail(`
    <h2 style="color:#0B1F46;margin:0 0 12px;font-size:22px;font-weight:700;">Welcome to PatentFind!</h2>
    <p style="color:#475569;margin:0 0 20px;">
      Hello <strong>${name}</strong>,
    </p>
    <p style="color:#475569;margin:0 0 16px;line-height:1.6;">
      Your PatentFind account has been registered with the <strong>${role}</strong> role.
    </p>
    <p style="color:#475569;margin:0 0 20px;line-height:1.6;">
      A separate email with a verification link has been sent to activate your account. Once verified, you will have complete access to search, discover and analyze patent specifications worldwide.
    </p>
  `, 'Welcome to PatentFind');

  await sendEmail({ to: email, subject: 'Welcome to PatentFind — Account Created', html });
};
