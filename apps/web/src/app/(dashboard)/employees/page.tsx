'use client';

import { Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useAdminContext } from '@/components/AdminContext';
import { ErrorBanner, StatusChip } from '@/components/StatusChip';
import { apiFetch } from '@/lib/api';

interface StaffRow {
  id: string;
  name: string;
  role: string;
  phone: string;
  isActive: boolean;
  branch: { id: string; name: string };
  assignments: Array<{
    bus: { id: string; regNo: string } | null;
    route: { id: string; name: string } | null;
  }>;
}

export default function StaffDirectoryPage() {
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');
  const tSchool = useTranslations('school');
  const { selectedBranchId, searchQuery } = useAdminContext();

  const [items, setItems] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '100' });
    if (selectedBranchId) params.set('branchId', selectedBranchId);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    apiFetch<{ items: StaffRow[] }>(`/users?${params.toString()}`)
      .then((res) => setItems(res.items))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [selectedBranchId, searchQuery]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <Users className="w-6 h-6 text-primary" />
        <h1 className="text-[26px] leading-[34px] font-semibold text-text">{tNav('staff')}</h1>
      </div>

      <ErrorBanner error={error} />

      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="border-b border-border text-[12px] text-muted">
            <tr>
              <th className="p-3.5">{tNav('staff')}</th>
              <th className="p-3.5">{tSchool('role')}</th>
              <th className="p-3.5">{tSchool('phone')}</th>
              <th className="p-3.5">{tSchool('busReg')}</th>
              <th className="p-3.5">{tSchool('route')}</th>
              <th className="p-3.5">{tSchool('tabOverview')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted">
                  {tCommon('loading')}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted">
                  {tCommon('noData')}
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-b-0">
                  <td className="p-3.5 font-semibold text-text">
                    {row.name}
                    <div className="text-[12px] font-normal text-muted">{row.branch.name}</div>
                  </td>
                  <td className="p-3.5">{tRoles(row.role)}</td>
                  <td className="p-3.5 text-muted">{row.phone}</td>
                  <td className="p-3.5">{row.assignments[0]?.bus?.regNo ?? '--'}</td>
                  <td className="p-3.5 text-muted">{row.assignments[0]?.route?.name ?? '--'}</td>
                  <td className="p-3.5">
                    <StatusChip status={row.isActive ? 'ACTIVE' : 'RETIRED'} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
