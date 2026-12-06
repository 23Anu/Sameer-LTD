import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DEMO_MODE: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),

  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://stfms:stfms_dev_pass@localhost:5432/stfms?schema=public'),
  REDIS_URL: z.string().optional(),

  JWT_SECRET: z.string().min(16).default('dev-jwt-secret-change-in-production-32ch'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-prod-32ch'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
  SIGNED_URL_SECRET: z.string().min(16).default('dev-signed-url-secret-change-prod'),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),

  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().default('stfms-private'),
  S3_ACCESS_KEY: z.string().default('minioadmin'),
  S3_SECRET_KEY: z.string().default('minioadmin'),
  S3_FORCE_PATH_STYLE: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),

  DEFAULT_GEOFENCE_RADIUS_M: z.coerce.number().int().positive().default(100),
  MAX_GPS_ACCURACY_M: z.coerce.number().int().positive().default(50),
  SELFIE_RETENTION_DAYS: z.coerce.number().int().positive().default(180),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}
