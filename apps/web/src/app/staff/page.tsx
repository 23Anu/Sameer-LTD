'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { PreviewBadge } from '@/components/StatusChip';

export default function StaffPwaPlaceholderPage() {
  const tCommon = useTranslations('common');
  const tLogin = useTranslations('login');

  return (
    <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[390px] card-surface p-6 space-y-4">
        <div className="flex items-center justify-between">
          <PreviewBadge />
          <LanguageSwitcher />
        </div>
        <h1 className="text-[20px] font-semibold text-text">{tLogin('quickDriver')}</h1>
        <p className="text-[14px] text-muted">{tCommon('comingSoon')} (D3)</p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center w-full min-h-[56px] rounded-control bg-primary text-surface text-[14px] font-semibold"
        >
          {tCommon('back')}
        </Link>
      </div>
    </div>
  );
}
