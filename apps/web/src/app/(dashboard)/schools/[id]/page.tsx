'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorBanner, PreviewBadge, StatusChip } from '@/components/StatusChip';
import { apiFetch } from '@/lib/api';
import { formatInrNumber } from '@/lib/format';

interface SchoolOverviewResponse {
  school: {
    id: string;
    name: string;
    branchId: string;
    branchName: string;
    city: string;
    contactPerson: string;
    phone: string;
    address: string;
  };
  routes: Array<{
    id: string;
    name: string;
    pickupTime: string;
    dropTime: string;
    bus: { id: string; regNo: string; status: string } | null;
    staff: Array<{ id: string; name: string; role: string; phone: string }>;
  }>;
  buses: Array<{
    id: string;
    regNo: string;
    model: string;
    capacity: number;
    status: string;
    odometerKm: number;
    routeNames: string[];
  }>;
  staff: Array<{
    id: string;
    name: string;
    role: string;
    phone: string;
    busRegNo: string | null;
    routeName: string;
  }>;
}

type SchoolTab = 'overview' | 'routes' | 'buses' | 'staff' | 'fees';

export default function SchoolDetailPage() {
  const params = useParams<{ id: string }>();
  const t = useTranslations('school');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');

  const [data, setData] = useState<SchoolOverviewResponse | null>(null);
  const [tab, setTab] = useState<SchoolTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!params.id) return;
    setLoading(true);
    setError(null);
    apiFetch<SchoolOverviewResponse>(`/schools/${params.id}/overview`)
      .then((res) => setData(res))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [params.id]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-[13px]">
        <Link
          href="/schools"
          className="inline-flex items-center gap-1 text-primary font-medium hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('breadcrumb')}</span>
        </Link>
        {data ? <span className="text-muted">/ {data.school.name}</span> : null}
      </div>

      <ErrorBanner error={error} />

      {loading ? (
        <div className="card-surface p-6 text-[13px] text-muted">{tCommon('loading')}</div>
      ) : data ? (
        <>
          <div className="card-surface p-5 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-[26px] leading-[34px] font-semibold text-text">
                {data.school.name}
              </h1>
              <p className="text-[13px] text-muted">
                {data.school.branchName} · {data.school.address}
              </p>
              <p className="text-[12px] text-muted">
                {t('contact')}: {data.school.contactPerson} ({data.school.phone})
              </p>
            </div>

            <div className="flex items-center gap-6">
              <div>
                <div className="text-[12px] text-muted">{t('routesCount')}</div>
                <div className="text-[22px] font-semibold text-text">{data.routes.length}</div>
              </div>
              <div>
                <div className="text-[12px] text-muted">{t('busesCount')}</div>
                <div className="text-[22px] font-semibold text-text">{data.buses.length}</div>
              </div>
              <div>
                <div className="text-[12px] text-muted">{t('staffCount')}</div>
                <div className="text-[22px] font-semibold text-text">{data.staff.length}</div>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: 'overview', label: t('tabOverview') },
                { id: 'routes', label: t('tabRoutes') },
                { id: 'buses', label: t('tabBuses') },
                { id: 'staff', label: t('tabStaff') },
                { id: 'fees', label: t('tabStudentsFees'), preview: true },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-control text-[13px] font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-primary-soft text-primary font-semibold'
                    : 'bg-surface border border-border text-text hover:bg-bg'
                }`}
              >
                <span>{item.label}</span>
                {'preview' in item && item.preview ? <PreviewBadge /> : null}
              </button>
            ))}
          </div>

          {/* Tab Body */}
          {tab === 'overview' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="card-surface p-4 space-y-3">
                <h2 className="text-[16px] font-semibold text-text">{t('tabRoutes')}</h2>
                <div className="space-y-2 text-[13px]">
                  {data.routes.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-control border border-border bg-bg flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-text">{r.name}</div>
                        <div className="text-[12px] text-muted">
                          {t('pickup')} {r.pickupTime} · {t('drop')} {r.dropTime}
                        </div>
                      </div>
                      <span className="text-[12px] font-medium text-primary">
                        {r.bus?.regNo ?? '--'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card-surface p-4 space-y-3">
                <h2 className="text-[16px] font-semibold text-text">{t('tabStaff')}</h2>
                <div className="space-y-2 text-[13px]">
                  {data.staff.map((st) => (
                    <div
                      key={st.id}
                      className="p-3 rounded-control border border-border bg-bg flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-text">{st.name}</div>
                        <div className="text-[12px] text-muted">
                          {tRoles(st.role)} · {st.routeName}
                        </div>
                      </div>
                      <span className="text-[12px] text-muted">{st.phone}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'routes' ? (
            <div className="card-surface overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border text-[12px] text-muted">
                  <tr>
                    <th className="p-3.5">{t('route')}</th>
                    <th className="p-3.5">{t('pickup')}</th>
                    <th className="p-3.5">{t('drop')}</th>
                    <th className="p-3.5">{t('busReg')}</th>
                    <th className="p-3.5">{t('tabStaff')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.routes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-muted">
                        {t('noRoutes')}
                      </td>
                    </tr>
                  ) : (
                    data.routes.map((r) => (
                      <tr key={r.id} className="border-b border-border last:border-b-0">
                        <td className="p-3.5 font-medium text-text">{r.name}</td>
                        <td className="p-3.5 text-muted">{r.pickupTime}</td>
                        <td className="p-3.5 text-muted">{r.dropTime}</td>
                        <td className="p-3.5 font-medium">{r.bus?.regNo ?? '--'}</td>
                        <td className="p-3.5 text-muted">
                          {r.staff.map((s) => s.name).join(', ') || '--'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === 'buses' ? (
            <div className="card-surface overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border text-[12px] text-muted">
                  <tr>
                    <th className="p-3.5">{t('busReg')}</th>
                    <th className="p-3.5">{t('capacity')}</th>
                    <th className="p-3.5">{t('odometer')}</th>
                    <th className="p-3.5">{t('route')}</th>
                    <th className="p-3.5">{t('tabOverview')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.buses.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-muted">
                        {t('noBuses')}
                      </td>
                    </tr>
                  ) : (
                    data.buses.map((b) => (
                      <tr key={b.id} className="border-b border-border last:border-b-0">
                        <td className="p-3.5 font-medium text-text">
                          {b.regNo} <span className="text-[12px] text-muted">({b.model})</span>
                        </td>
                        <td className="p-3.5">{b.capacity}</td>
                        <td className="p-3.5">{formatInrNumber(b.odometerKm)} km</td>
                        <td className="p-3.5 text-muted">{b.routeNames.join(', ')}</td>
                        <td className="p-3.5">
                          <StatusChip status={b.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === 'staff' ? (
            <div className="card-surface overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border text-[12px] text-muted">
                  <tr>
                    <th className="p-3.5">{t('tabStaff')}</th>
                    <th className="p-3.5">{t('role')}</th>
                    <th className="p-3.5">{t('phone')}</th>
                    <th className="p-3.5">{t('busReg')}</th>
                    <th className="p-3.5">{t('route')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.staff.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-muted">
                        {t('noStaff')}
                      </td>
                    </tr>
                  ) : (
                    data.staff.map((st) => (
                      <tr key={st.id} className="border-b border-border last:border-b-0">
                        <td className="p-3.5 font-medium text-text">{st.name}</td>
                        <td className="p-3.5">{tRoles(st.role)}</td>
                        <td className="p-3.5 text-muted">{st.phone}</td>
                        <td className="p-3.5">{st.busRegNo ?? '--'}</td>
                        <td className="p-3.5 text-muted">{st.routeName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === 'fees' ? (
            <div className="card-surface p-6 space-y-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-text">{t('tabStudentsFees')}</h2>
                <PreviewBadge />
              </div>
              <p className="text-[13px] text-muted">{tCommon('illustrativeNote')}</p>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
