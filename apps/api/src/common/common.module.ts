import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FACE_VERIFICATION_SERVICE } from './interfaces/face-verification.service.interface';
import { MESSAGE_PROVIDER } from './interfaces/message.provider.interface';
import { STORAGE_SERVICE } from './interfaces/storage.service.interface';
import { LocalDiskStorageService } from './providers/local-disk-storage.service';
import { S3StorageService } from './providers/s3-storage.service';
import { StubFaceVerificationService } from './providers/stub-face-verification.service';
import { StubMessageProvider } from './providers/stub-message.provider';

@Global()
@Module({
  providers: [
    LocalDiskStorageService,
    S3StorageService,
    {
      provide: STORAGE_SERVICE,
      inject: [ConfigService, LocalDiskStorageService, S3StorageService],
      useFactory: (
        configService: ConfigService,
        localStorage: LocalDiskStorageService,
        s3Storage: S3StorageService,
      ) => {
        const driver = configService.get<string>('STORAGE_DRIVER', 'local');
        return driver === 's3' ? s3Storage : localStorage;
      },
    },
    { provide: FACE_VERIFICATION_SERVICE, useClass: StubFaceVerificationService },
    { provide: MESSAGE_PROVIDER, useClass: StubMessageProvider },
  ],
  exports: [STORAGE_SERVICE, FACE_VERIFICATION_SERVICE, MESSAGE_PROVIDER],
})
export class CommonModule {}
