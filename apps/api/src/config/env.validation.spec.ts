import { assertDemoModeEnabled, validateEnv } from './env.validation';

describe('env.validation', () => {
  it('parses DEMO_MODE="false" as false and undefined as true', () => {
    const disabled = validateEnv({ NODE_ENV: 'test', DEMO_MODE: 'false' });
    expect(disabled.DEMO_MODE).toBe(false);
    expect(() => assertDemoModeEnabled(disabled.DEMO_MODE)).toThrow('DEMO_LOGIN_DISABLED');

    const defaulted = validateEnv({ NODE_ENV: 'test' });
    expect(defaulted.DEMO_MODE).toBe(true);
    expect(() => assertDemoModeEnabled(defaulted.DEMO_MODE)).not.toThrow();
  });

  it('rejects invalid DEMO_MODE string', () => {
    expect(() => validateEnv({ NODE_ENV: 'test', DEMO_MODE: 'maybe' })).toThrow(
      'Invalid environment configuration',
    );
  });

  it('fails on boot in production when required secrets or DATABASE_URL are missing', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL.*JWT_SECRET.*JWT_REFRESH_SECRET.*SIGNED_URL_SECRET/,
    );
  });

  it('passes in production when strong secrets and DATABASE_URL are provided', () => {
    const prod = validateEnv({
      NODE_ENV: 'production',
      DEMO_MODE: 'false',
      DATABASE_URL: 'postgresql://prod_user:strong@db.example.com:5432/stfms?sslmode=require',
      JWT_SECRET: 'prod-jwt-secret-with-more-than-32-characters',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-characters',
      SIGNED_URL_SECRET: 'prod-signed-url-secret-16ch',
    });
    expect(prod.NODE_ENV).toBe('production');
    expect(prod.DEMO_MODE).toBe(false);
  });
});
