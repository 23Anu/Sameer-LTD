import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { StorageService, UploadObjectInput } from '../interfaces/storage.service.interface';

@Injectable()
export class LocalDiskStorageService implements StorageService {
  private readonly baseDir: string;
  private readonly secret: string;
  private readonly defaultTtlSeconds: number;

  constructor(private readonly configService: ConfigService) {
    const uploadDir = this.configService.get<string>('LOCAL_UPLOAD_DIR', './uploads');
    this.baseDir = path.resolve(uploadDir);
    this.secret = this.configService.get<string>('SIGNED_URL_SECRET', '');
    this.defaultTtlSeconds = this.configService.get<number>('SIGNED_URL_TTL_SECONDS', 300);
  }

  /**
   * Validates and resolves a storage key within `baseDir`, rejecting any path traversal.
   */
  resolveSafePath(rawKey: string): { safeKey: string; absolutePath: string } {
    if (!rawKey || typeof rawKey !== 'string') {
      throw new ForbiddenException({
        code: 'INVALID_FILE_KEY',
        message: 'Invalid storage key',
      });
    }
    if (rawKey.includes('\0') || rawKey.includes('\\') || rawKey.startsWith('/')) {
      throw new ForbiddenException({
        code: 'INVALID_FILE_KEY',
        message: 'Path traversal or invalid characters in storage key',
      });
    }

    const segments = rawKey.split('/');
    if (segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
      throw new ForbiddenException({
        code: 'INVALID_FILE_KEY',
        message: 'Path traversal segments are not allowed in storage key',
      });
    }

    const safeKey = segments.join('/');
    const absolutePath = path.resolve(this.baseDir, safeKey);
    const rootWithSep = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;

    if (!absolutePath.startsWith(rootWithSep)) {
      throw new ForbiddenException({
        code: 'INVALID_FILE_KEY',
        message: 'Resolved path escapes storage root',
      });
    }

    return { safeKey, absolutePath };
  }

  async uploadPrivateObject(input: UploadObjectInput): Promise<{ key: string }> {
    const { safeKey, absolutePath } = this.resolveSafePath(input.key);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, input.body);
    return { key: safeKey };
  }

  async getSignedUrl(key: string, ttlSeconds?: number): Promise<string> {
    const { safeKey } = this.resolveSafePath(key);
    const ttl = ttlSeconds ?? this.defaultTtlSeconds;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const sig = this.computeHmac(safeKey, exp);
    return `/api/v1/files/signed?key=${encodeURIComponent(safeKey)}&exp=${exp}&sig=${sig}`;
  }

  async deleteObject(key: string): Promise<void> {
    const { absolutePath } = this.resolveSafePath(key);
    await fs.rm(absolutePath, { force: true });
  }

  verifySignedParams(key: string, expParam: string, sigParam: string): {
    safeKey: string;
    absolutePath: string;
  } {
    const { safeKey, absolutePath } = this.resolveSafePath(key);
    const exp = Number(expParam);
    if (!Number.isInteger(exp) || exp <= 0) {
      throw new ForbiddenException({
        code: 'INVALID_SIGNATURE',
        message: 'Invalid signed URL expiration',
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (exp < nowSec) {
      throw new ForbiddenException({
        code: 'SIGNED_URL_EXPIRED',
        message: 'Signed URL has expired',
      });
    }

    if (!sigParam || !/^[0-9a-f]+$/i.test(sigParam)) {
      throw new ForbiddenException({
        code: 'INVALID_SIGNATURE',
        message: 'Invalid signed URL signature',
      });
    }

    const expectedHex = this.computeHmac(safeKey, exp);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const providedBuf = Buffer.from(sigParam, 'hex');

    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new ForbiddenException({
        code: 'INVALID_SIGNATURE',
        message: 'Invalid signed URL signature',
      });
    }

    return { safeKey, absolutePath };
  }

  async readLocalObject(key: string, expParam: string, sigParam: string): Promise<{
    buffer: Buffer;
    contentType: string;
  }> {
    const { safeKey, absolutePath } = this.verifySignedParams(key, expParam, sigParam);
    try {
      const buffer = await fs.readFile(absolutePath);
      return {
        buffer,
        contentType: this.guessContentType(safeKey),
      };
    } catch {
      throw new NotFoundException({
        code: 'FILE_NOT_FOUND',
        message: 'Requested file does not exist',
      });
    }
  }

  private computeHmac(key: string, exp: number): string {
    return crypto.createHmac('sha256', this.secret).update(`${key}:${exp}`).digest('hex');
  }

  private guessContentType(key: string): string {
    const ext = path.extname(key).toLowerCase();
    switch (ext) {
      case '.jpg':
      case '.jpeg':
        return 'image/jpeg';
      case '.png':
        return 'image/png';
      case '.webp':
        return 'image/webp';
      case '.pdf':
        return 'application/pdf';
      default:
        return 'application/octet-stream';
    }
  }
}
