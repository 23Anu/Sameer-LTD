'use client';

import {
  AlertTriangle,
  Bus,
  ChevronRight,
  FileWarning,
  Plus,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAdminContext } from '@/components/AdminContext';
import { ErrorBanner, PreviewBadge } from '@/components/StatusChip';
import { apiFetch } from '@/lib/api';
import { formatInrNumber, formatIstEyebrowDate } from '@/lib/format';
import { getPreviewSchoolDue, PREVIEW_PENDING_FEES_INR } from '@/lib/preview-data';

interface DashboardSummary {
  istDate: string;
  kpis: {
    staffPresentToday: number;
    staffTotal: number;
    pendingVerifications: number;
    leavesToday: number;
    docsExpiring30d: number;
  };
  schools: Array<{
    id: string;
    name: string;
    branchId: string;
    branchName: string;
    busCount: number;
    staffCount: number;
  }>;
  documentAlerts: Array<{
    id: string;
    ownerType: 'STAFF' | 'BUS';
    ownerId: string;
    ownerName: string;
    docType: string;
    expiryDate: string;
    daysRemaining: number;
    severity: 'danger' | 'warning' | 'info';
  }>;
}

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { selectedBranchId, searchQuery } = useAdminContext();

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const qs = selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : '';
    apiFetch<DashboardSummary>(`/dashboard/summary${qs}`)
      .then((res) => setData(res))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [selectedBranchId]);

  const filteredSchools = (data?.schools ?? []).filter((s) =>
    !searchQuery.trim()
      ? true
      : s.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        s.branchName.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-[1px] text-primary">
            {formatIstEyebrowDate(locale)}
          </div>
          <h1 className="text-[26px] leading-[34px] font-semibold text-text">{t('title')}</h1>
          <p className="text-[13px] text-muted">{t('subtitle')}</p>
        </div>

        <button
          type="button"
          disabled
          title={tCommon('comingSoon')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control border border-border bg-surface text-[13px] font-medium text-muted opacity-80"
        >
          <Plus className="w-4 h-4" />
          <span>{t('addSchool')}</span>
          <PreviewBadge />
        </button>
      </div>

      <ErrorBanner error={error} />

      {/* 5 KPI Cards (112px tall) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card-surface min-h-[112px] p-4 flex flex-col justify-between">
          <span className="text-[12px] font-medium text-muted">{t('kpiStaffPresent')}</span>
          <span className="text-[25px] leading-[30px] font-semibold text-text tabular-nums">
            {loading || !data
              ? '--'
              : `${data.kpis.staffPresentToday}/${data.kpis.staffTotal}`}
          </span>
        </div>

        <Link
          href="/attendance"
          className="card-surface min-h-[112px] p-4 flex flex-col justify-between hover:border-primary transition-colors"
        >
          <span className="text-[12px] font-medium text-muted">{t('kpiPendingVerify')}</span>
          <span className="text-[25px] leading-[30px] font-semibold text-warning tabular-nums">
            {loading || !data ? '--' : formatInrNumber(data.kpis.pendingVerifications)}
          </span>
        </Link>

        <Link
          href="/leaves"
          className="card-surface min-h-[112px] p-4 flex flex-col justify-between hover:border-primary transition-colors"
        >
          <span className="text-[12px] font-medium text-muted">{t('kpiLeavesToday')}</span>
          <span className="text-[25px] leading-[30px] font-semibold text-text tabular-nums">
            {loading || !data ? '--' : formatInrNumber(data.kpis.leavesToday)}
          </span>
        </Link>

        <div
          title={tCommon('illustrativeNote')}
          className="card-surface min-h-[112px] p-4 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-muted">{t('kpiPendingFees')}</span>
            <PreviewBadge />
          </div>
          <span className="text-[25px] leading-[30px] font-semibold text-text tabular-nums">
            ₹{formatInrNumber(PREVIEW_PENDING_FEES_INR)}
          </span>
        </div>

        <div className="card-surface min-h-[112px] p-4 flex flex-col justify-between">
          <span className="text-[12px] font-medium text-muted">{t('kpiDocsExpiring')}</span>
          <span className="text-[25px] leading-[30px] font-semibold text-danger tabular-nums">
            {loading || !data ? '--' : formatInrNumber(data.kpis.docsExpiring30d)}
          </span>
        </div>
      </div>

      {/* Main 2 Columns: Schools Grid + 344px Document Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_344px] gap-6 items-start">
        {/* Schools Grid (2 columns of 79px+ clickable cards) */}
        <section className="space-y-3">
          <h2 className="text-[18px] leading-[24px] font-semibold text-text">
            {t('schoolsHeading', { count: filteredSchools.length })}
          </h2>

          {loading ? (
            <div className="card-surface p-6 text-[13px] text-muted">{tCommon('loading')}</div>
          ) : filteredSchools.length === 0 ? (
            <div className="card-surface p-6 text-[13px] text-muted">{t('noSchools')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredSchools.map((school) => (
                <Link
                  key={school.id}
                  href={`/schools/${school.id}`}
                  className="card-surface min-h-[79px] p-4 flex items-center justify-between gap-3 hover:border-primary transition-colors"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[16px] leading-[22px] font-semibold text-text truncate">
                        {school.name}
                      </span>
                      <span className="text-[12px] text-muted">{school.branchName}</span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap text-[12px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Bus className="w-3.5 h-3.5" />
                        {t('busCount', { count: school.busCount })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {t('staffCount', { count: school.staffCount })}
                      </span>
                      <span
                        title={tCommon('illustrativeNote')}
                        className="inline-flex items-center gap-1 text-neutral-chip"
                      >
                        {t('duePreview', {
                          amount: formatInrNumber(getPreviewSchoolDue(school.name)),
                        })}
                        <PreviewBadge />
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Document Alerts (344px) */}
        <section className="card-surface p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] leading-[24px] font-semibold text-text">
              {t('alertsHeading')}
            </h2>
          </div>

          {loading ? (
            <div className="text-[13px] text-muted py-2">{tCommon('loading')}</div>
          ) : (data?.documentAlerts ?? []).length === 0 ? (
            <div className="text-[13px] text-muted py-2">{t('noAlerts')}</div>
          ) : (
            <div className="space-y-2.5">
              {data?.documentAlerts.map((alert) => {
                const isDanger = alert.severity === 'danger';
                const isWarning = alert.severity === 'warning';
                const badgeClass = isDanger
                  ? 'bg-danger-bg text-danger'
                  : isWarning
                  ? 'bg-warning-bg text-warning'
                  : 'bg-neutral-chip-bg text-neutral-chip';

                const daysLabel =
                  alert.daysRemaining < 0
                    ? tCommon('overdueByDays', { days: Math.abs(alert.daysRemaining) })
                    : alert.daysRemaining === 0
                    ? tCommon('today')
                    : tCommon('inDays', { days: alert.daysRemaining });

                return (
                  <div
                    key={alert.id}
                    className="p-3 rounded-control border border-border bg-bg flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-tile bg-primary-soft text-primary flex items-center justify-center shrink-0">
                        {isDanger ? (
                          <AlertTriangle className="w-4 h-4 text-danger" />
                        ) : (
                          <FileWarning className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-text truncate">
                          {alert.docType}
                        </div>
                        <div className="text-[12px] text-muted truncate">{alert.ownerName}</div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-full text-[12px] font-medium ${badgeClass}`}
                    >
                      {daysLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
