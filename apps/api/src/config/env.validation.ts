import { z } from 'zod';

const DEV_DEFAULTS = {
  DATABASE_URL: 'postgresql://stfms:stfms_dev_pass@localhost:5432/stfms?schema=public',
  JWT_SECRET: 'dev-jwt-secret-change-in-production-32ch',
  JWT_REFRESH_SECRET: 'dev-refresh-secret-change-in-prod-32ch',
  SIGNED_URL_SECRET: 'dev-signed-url-secret-change-prod',
};

const booleanFlag = (defaultValue: boolean) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === '') {
        return defaultValue ? 'true' : 'false';
      }
      if (typeof val === 'boolean') {
        return val ? 'true' : 'false';
      }
      return val;
    },
    z.enum(['true', 'false']).transform((v) => v === 'true'),
  );

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    TRUST_PROXY: z.coerce.number().int().min(0).default(1),
    APP_TIMEZONE: z.string().default('Asia/Kolkata'),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    DEMO_MODE: booleanFlag(true),

    DATABASE_URL: z.string().optional(),
    REDIS_URL: z.string().optional(),

    JWT_SECRET: z.string().optional(),
    JWT_REFRESH_SECRET: z.string().optional(),
    JWT_ACCESS_TTL: z.string().default('15m'),
    JWT_REFRESH_TTL: z.string().default('7d'),
    OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
    SIGNED_URL_SECRET: z.string().optional(),
    SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),

    S3_ENDPOINT: z.string().default('http://localhost:9000'),
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: z.string().default('stfms-private'),
    S3_ACCESS_KEY: z.string().default('minioadmin'),
    S3_SECRET_KEY: z.string().default('minioadmin'),
    S3_FORCE_PATH_STYLE: booleanFlag(true),

    DEFAULT_GEOFENCE_RADIUS_M: z.coerce.number().int().positive().default(100),
    MAX_GPS_ACCURACY_M: z.coerce.number().int().positive().default(50),
    SELFIE_RETENTION_DAYS: z.coerce.number().int().positive().default(180),
  })
  .superRefine((data, ctx) => {
    const isProd = data.NODE_ENV === 'production';

    if (isProd) {
      if (!data.DATABASE_URL || data.DATABASE_URL.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in production',
        });
      }
      if (!data.JWT_SECRET || data.JWT_SECRET.length < 32 || data.JWT_SECRET === DEV_DEFAULTS.JWT_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters and not a dev default in production',
        });
      }
      if (
        !data.JWT_REFRESH_SECRET ||
        data.JWT_REFRESH_SECRET.length < 32 ||
        data.JWT_REFRESH_SECRET === DEV_DEFAULTS.JWT_REFRESH_SECRET
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message:
            'JWT_REFRESH_SECRET must be at least 32 characters and not a dev default in production',
        });
      }
      if (
        !data.SIGNED_URL_SECRET ||
        data.SIGNED_URL_SECRET.length < 16 ||
        data.SIGNED_URL_SECRET === DEV_DEFAULTS.SIGNED_URL_SECRET
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SIGNED_URL_SECRET'],
          message:
            'SIGNED_URL_SECRET must be at least 16 characters and not a dev default in production',
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    DATABASE_URL: data.DATABASE_URL || DEV_DEFAULTS.DATABASE_URL,
    JWT_SECRET: data.JWT_SECRET || DEV_DEFAULTS.JWT_SECRET,
    JWT_REFRESH_SECRET: data.JWT_REFRESH_SECRET || DEV_DEFAULTS.JWT_REFRESH_SECRET,
    SIGNED_URL_SECRET: data.SIGNED_URL_SECRET || DEV_DEFAULTS.SIGNED_URL_SECRET,
  }));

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

export function assertDemoModeEnabled(demoMode: boolean): void {
  if (!demoMode) {
    throw new Error('DEMO_LOGIN_DISABLED: Demo login is impossible when DEMO_MODE=false');
  }
}
