'use client';

import { Bus, ChevronRight, School, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAdminContext } from '@/components/AdminContext';
import { ErrorBanner, PreviewBadge } from '@/components/StatusChip';
import { apiFetch } from '@/lib/api';
import { formatInrNumber } from '@/lib/format';
import { getPreviewSchoolDue } from '@/lib/preview-data';

interface SchoolListItem {
  id: string;
  name: string;
  branchId: string;
  branchName: string;
  contactPerson: string;
  phone: string;
  busCount: number;
  routeCount: number;
  staffCount: number;
}

export default function SchoolsListPage() {
  const t = useTranslations('dashboard');
  const tCommon = useTranslations('common');
  const { selectedBranchId, searchQuery } = useAdminContext();

  const [schools, setSchools] = useState<SchoolListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    setLoading(true);
    const qs = selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : '';
    apiFetch<SchoolListItem[]>(`/schools${qs}`)
      .then((res) => setSchools(res))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [selectedBranchId]);

  const filtered = schools.filter((s) =>
    !searchQuery.trim()
      ? true
      : s.name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <School className="w-6 h-6 text-primary" />
        <h1 className="text-[26px] leading-[34px] font-semibold text-text">
          {t('schoolsHeading', { count: filtered.length })}
        </h1>
      </div>

      <ErrorBanner error={error} />

      {loading ? (
        <div className="card-surface p-6 text-[13px] text-muted">{tCommon('loading')}</div>
      ) : filtered.length === 0 ? (
        <div className="card-surface p-6 text-[13px] text-muted">{t('noSchools')}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => (
            <Link
              key={s.id}
              href={`/schools/${s.id}`}
              className="card-surface p-4 flex items-center justify-between gap-3 hover:border-primary transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[16px] font-semibold text-text truncate">{s.name}</span>
                  <span className="text-[12px] text-muted">{s.branchName}</span>
                </div>
                <div className="flex items-center gap-3 flex-wrap text-[12px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Bus className="w-3.5 h-3.5" />
                    {t('busCount', { count: s.busCount })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {t('staffCount', { count: s.staffCount })}
                  </span>
                  <span className="inline-flex items-center gap-1 text-neutral-chip">
                    {t('duePreview', { amount: formatInrNumber(getPreviewSchoolDue(s.name)) })}
                    <PreviewBadge />
                  </span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
