import { Global, Module } from '@nestjs/common';
import { FACE_VERIFICATION_SERVICE } from './interfaces/face-verification.service.interface';
import { MESSAGE_PROVIDER } from './interfaces/message.provider.interface';
import { STORAGE_SERVICE } from './interfaces/storage.service.interface';
import { S3StorageService } from './providers/s3-storage.service';
import { StubFaceVerificationService } from './providers/stub-face-verification.service';
import { StubMessageProvider } from './providers/stub-message.provider';

@Global()
@Module({
  providers: [
    { provide: STORAGE_SERVICE, useClass: S3StorageService },
    { provide: FACE_VERIFICATION_SERVICE, useClass: StubFaceVerificationService },
    { provide: MESSAGE_PROVIDER, useClass: StubMessageProvider },
  ],
  exports: [STORAGE_SERVICE, FACE_VERIFICATION_SERVICE, MESSAGE_PROVIDER],
})
export class CommonModule {}
