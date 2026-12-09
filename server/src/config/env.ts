import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/medrelay'),

  SESSION_SECRET: z.string().min(16).optional(),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(168).default(8),
  INVITATION_EXPIRY_HOURS: z.coerce.number().int().min(1).max(168).default(48),
  RESET_TOKEN_EXPIRY_MINUTES: z.coerce.number().int().min(5).max(240).default(30),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default('no-reply@medrelay.local'),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(12000),

  SERPAPI_API_KEY: z.string().optional(),
  SERPAPI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),

  GOOGLE_MAPS_API_KEY: z.string().optional(),
  ROUTES_API_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),

  GCP_PROJECT_ID: z.string().optional(),
  ENABLE_CLOUD_LOGGING: z
    .string()
    .transform((val) => val === 'true')
    .default('false'),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production' && !parsed.data.SESSION_SECRET) {
  console.error('SESSION_SECRET must be explicitly set in production');
  process.exit(1);
}

const runtimeSessionSecret =
  parsed.data.SESSION_SECRET ?? crypto.randomBytes(32).toString('hex');

export const env = {
  ...parsed.data,
  SESSION_SECRET: runtimeSessionSecret,
};

export function getIntegrationStatus() {
  return {
    mongodbConfigured: Boolean(env.MONGODB_URI),
    sessionAuthConfigured: true,
    smtpConfigured: Boolean(env.SMTP_HOST && env.SMTP_PORT),
    geminiConfigured: Boolean(env.GEMINI_API_KEY),
    serpApiConfigured: Boolean(env.SERPAPI_API_KEY),
    googleMapsRoutesConfigured: Boolean(env.GOOGLE_MAPS_API_KEY),
    cloudLoggingEnabled: env.ENABLE_CLOUD_LOGGING,
  };
}
