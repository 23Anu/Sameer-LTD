import { Injectable } from '@nestjs/common';
import {
  FaceVerificationResult,
  FaceVerificationService,
} from '../interfaces/face-verification.service.interface';

@Injectable()
export class StubFaceVerificationService implements FaceVerificationService {
  async verify(_selfieKey: string, _referenceKey?: string | null): Promise<FaceVerificationResult> {
    return {
      status: 'SKIPPED',
      provider: 'demo-stub',
    };
  }
}
