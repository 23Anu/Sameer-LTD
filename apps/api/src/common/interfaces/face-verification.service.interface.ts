export const FACE_VERIFICATION_SERVICE = Symbol('FACE_VERIFICATION_SERVICE');

export type FaceCheckOutcome = 'SKIPPED' | 'PASSED' | 'FAILED';

export interface FaceVerificationResult {
  status: FaceCheckOutcome;
  confidence?: number;
  provider: string;
}

export interface FaceVerificationService {
  verify(selfieKey: string, referenceKey?: string | null): Promise<FaceVerificationResult>;
}
