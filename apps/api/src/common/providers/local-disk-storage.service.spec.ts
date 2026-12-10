import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { LocalDiskStorageService } from './local-disk-storage.service';

describe('LocalDiskStorageService', () => {
  let tmpDir: string;
  let service: LocalDiskStorageService;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'stfms-storage-'));
    const config = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'LOCAL_UPLOAD_DIR') return tmpDir;
        if (key === 'SIGNED_URL_SECRET') return 'test-signed-url-secret-123456';
        if (key === 'SIGNED_URL_TTL_SECONDS') return 300;
        return fallback;
      }),
    } as unknown as ConfigService;

    service = new LocalDiskStorageService(config);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('uploads private file, generates signed URL, and verifies via timingSafeEqual', async () => {
    const payload = Buffer.from('fake-jpeg-bytes');
    const { key } = await service.uploadPrivateObject({
      key: 'selfies/2026-12-11/user1-in.jpg',
      body: payload,
      contentType: 'image/jpeg',
    });

    const signedUrl = await service.getSignedUrl(key, 60);
    const parsed = new URL(`http://localhost${signedUrl}`);
    const exp = parsed.searchParams.get('exp')!;
    const sig = parsed.searchParams.get('sig')!;

    const readBack = await service.readLocalObject(key, exp, sig);
    expect(readBack.buffer.equals(payload)).toBe(true);
    expect(readBack.contentType).toBe('image/jpeg');
  });

  it('rejects path traversal in keys', () => {
    expect(() => service.resolveSafePath('../etc/passwd')).toThrow(ForbiddenException);
    expect(() => service.resolveSafePath('selfies/../../secret.txt')).toThrow(ForbiddenException);
    expect(() => service.resolveSafePath('/abs/path/file.jpg')).toThrow(ForbiddenException);
    expect(() => service.resolveSafePath('selfies\\win\\file.jpg')).toThrow(ForbiddenException);
  });

  it('rejects tampered signature and expired URL', async () => {
    const key = 'selfies/2026-12-11/u1.jpg';
    const signedUrl = await service.getSignedUrl(key, 60);
    const parsed = new URL(`http://localhost${signedUrl}`);
    const exp = parsed.searchParams.get('exp')!;
    const sig = parsed.searchParams.get('sig')!;

    const tamperedSig = (sig.startsWith('a') ? 'b' : 'a') + sig.slice(1);
    expect(() => service.verifySignedParams(key, exp, tamperedSig)).toThrow(ForbiddenException);

    const expiredExp = String(Math.floor(Date.now() / 1000) - 10);
    expect(() => service.verifySignedParams(key, expiredExp, sig)).toThrow(ForbiddenException);
  });
});
