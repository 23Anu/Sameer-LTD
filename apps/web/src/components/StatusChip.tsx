'use client';

import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api';

type ChipTone = 'success' | 'warning' | 'danger' | 'neutral';

const STATUS_TONE: Record<string, ChipTone> = {
  APPROVED: 'success',
  PRESENT: 'success',
  ACTIVE: 'success',
  PAID: 'success',
  PENDING: 'warning',
  LATE: 'warning',
  HALF_DAY: 'warning',
  MAINTENANCE: 'warning',
  REJECTED: 'danger',
  ABSENT: 'danger',
  RETIRED: 'danger',
  LEAVE_PAID: 'neutral',
  LEAVE_UNPAID: 'neutral',
  WEEKLY_OFF: 'neutral',
};

const TONE_CLASS: Record<ChipTone, string> = {
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  neutral: 'bg-neutral-chip-bg text-neutral-chip',
};

export function StatusChip({ status }: { status: string }) {
  const t = useTranslations('status');
  const tone = STATUS_TONE[status] ?? 'neutral';
  const label = t.has(status) ? t(status) : status;

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium ${TONE_CLASS[tone]}`}
    >
      {label}
    </span>
  );
}

export function PreviewBadge({ title }: { title?: string }) {
  const t = useTranslations('common');
  return (
    <span
      title={title ?? t('illustrativeNote')}
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-chip-bg text-neutral-chip border border-border"
    >
      {t('previewBadge')}
    </span>
  );
}

const KNOWN_ERROR_CODES = new Set([
  'INVALID_CREDENTIALS',
  'FORBIDDEN_BRANCH',
  'SELF_APPROVAL_FORBIDDEN',
  'FUTURE_DATE_NOT_ALLOWED',
  'REJECT_REASON_REQUIRED',
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'NETWORK_ERROR',
]);

export function ErrorBanner({ error }: { error: unknown }) {
  const t = useTranslations('errors');
  if (!error) return null;

  let code = 'UNKNOWN_ERROR';
  if (error instanceof ApiError && KNOWN_ERROR_CODES.has(error.code)) {
    code = error.code;
  }

  return (
    <div
      role="alert"
      className="rounded-control bg-danger-bg text-danger px-3.5 py-2.5 text-[13px] font-medium border border-border"
    >
      {t(code)}
    </div>
  );
}
