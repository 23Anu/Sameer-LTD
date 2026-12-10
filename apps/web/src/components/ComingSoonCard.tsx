'use client';

import { useTranslations } from 'next-intl';
import { PreviewBadge } from './StatusChip';

export function ComingSoonPage({
  navKey,
  preview = false,
}: {
  navKey: string;
  preview?: boolean;
}) {
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <h1 className="text-[26px] leading-[34px] font-semibold text-text">{tNav(navKey)}</h1>
        {preview ? <PreviewBadge /> : null}
      </div>
      <div className="card-surface p-6 text-[14px] text-muted">
        {preview ? tCommon('illustrativeNote') : tCommon('comingSoon')}
      </div>
    </div>
  );
}
