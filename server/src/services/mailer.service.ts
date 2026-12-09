import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

function createTransport() {
  if (!env.SMTP_HOST || !env.SMTP_PORT) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth:
      env.SMTP_USER && env.SMTP_PASSWORD
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
  });
}

export async function sendInvitationEmail(params: {
  to: string;
  fullName: string;
  inviteUrl: string;
  expiresHours: number;
}): Promise<{ delivered: boolean; mode: 'smtp' | 'log_only' }> {
  const transporter = createTransport();
  if (!transporter) {
    logger.info('SMTP not configured; invitation email logged for local development only', {
      to: params.to,
      expiresHours: params.expiresHours,
      ...(env.NODE_ENV !== 'production' ? { inviteUrl: params.inviteUrl } : {}),
    });
    return { delivered: false, mode: 'log_only' };
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: params.to,
    subject: 'You are invited to MedRelay',
    text: `Hello ${params.fullName},\n\nYou have been invited to join MedRelay.\nAccept your invitation within ${params.expiresHours} hours: ${params.inviteUrl}\n`,
  });

  return { delivered: true, mode: 'smtp' };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<{ delivered: boolean; mode: 'smtp' | 'log_only' }> {
  const transporter = createTransport();
  if (!transporter) {
    logger.info('SMTP not configured; password reset email suppressed in logs in production', {
      to: params.to,
      expiresMinutes: params.expiresMinutes,
      ...(env.NODE_ENV === 'development' ? { resetUrl: params.resetUrl } : {}),
    });
    return { delivered: false, mode: 'log_only' };
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: params.to,
    subject: 'MedRelay Password Reset Request',
    text: `A password reset was requested for your MedRelay account.\nReset your password within ${params.expiresMinutes} minutes: ${params.resetUrl}\n\nIf you did not request this, ignore this email.`,
  });

  return { delivered: true, mode: 'smtp' };
}
