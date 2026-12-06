import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z
    .string()
    .default('postgres://postgres:isur123@localhost:5432/digixnusa'),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('dev-only-change-this-jwt-secret'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  CORS_ORIGIN: z.string().default('*'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  UPLOAD_DIR: z.string().default('uploads'),
  PUBLIC_API_URL: z.string().url().default('http://localhost:3000'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(25).default(5),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('DIGIXNUSA <no-reply@digixnusa.local>'),
  WHATSAPP_API_URL: z.string().url().optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  NOTIFICATION_POLL_MS: z.coerce.number().int().min(1000).default(5000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;

if (config.NODE_ENV === 'production' && config.JWT_SECRET.startsWith('dev-')) {
  console.warn('WARNING: JWT_SECRET is still the development default.');
}
