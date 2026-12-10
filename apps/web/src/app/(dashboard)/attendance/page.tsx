'use client';

import { Camera, Check, MapPin, Plus, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import React, { useCallback, useEffect, useState } from 'react';
import { useAdminContext } from '@/components/AdminContext';
import { ErrorBanner, StatusChip } from '@/components/StatusChip';
import { apiFetch, resolveApiFileUrl } from '@/lib/api';
import { formatIstDateTime, formatIstTime, formatIstTodayInput } from '@/lib/format';

interface AttendanceRow {
  id: string;
  userId: string;
  date: string;
  checkInAt: string | null;
  checkInLat: number | null;
  checkInLng: number | null;
  checkInDistanceM: number | null;
  checkInSelfieUrl: string | null;
  checkOutAt: string | null;
  deviceId: string | null;
  dayStatus: string;
  verification: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectReason: string | null;
  flags: string[];
  user: {
    id: string;
    name: string;
    role: string;
    phone: string;
    branchId: string;
    branch: { id: string; name: string };
  };
  geofence: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    radiusM: number;
  } | null;
}

interface AttendanceListResponse {
  items: AttendanceRow[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface StaffOption {
  id: string;
  name: string;
  role: string;
}

export default function AttendanceVerifyPage() {
  const t = useTranslations('attendance');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');
  const tStatus = useTranslations('status');
  const locale = useLocale();
  const { selectedBranchId, searchQuery } = useAdminContext();

  const [dateFilter, setDateFilter] = useState<string>(formatIstTodayInput);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  // Modals
  const [previewRow, setPreviewRow] = useState<AttendanceRow | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);

  // Manual form
  const [manualUserId, setManualUserId] = useState('');
  const [manualDate, setManualDate] = useState<string>(formatIstTodayInput);
  const [manualStatus, setManualStatus] = useState('PRESENT');
  const [manualCheckIn, setManualCheckIn] = useState('06:30');
  const [manualCheckOut, setManualCheckOut] = useState('14:30');
  const [manualReason, setManualReason] = useState('');

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (dateFilter) params.set('date', dateFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (selectedBranchId) params.set('branchId', selectedBranchId);
    params.set('limit', '100');

    try {
      const res = await apiFetch<AttendanceListResponse>(`/attendance?${params.toString()}`);
      setRows(res.items);
      setSelectedIds([]);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [dateFilter, statusFilter, selectedBranchId]);

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  async function openManualModal() {
    setManualOpen(true);
    setError(null);
    if (staffOptions.length === 0) {
      try {
        const res = await apiFetch<{ items: StaffOption[] }>('/users?limit=100');
        setStaffOptions(res.items);
        if (res.items.length > 0) setManualUserId(res.items[0].id);
      } catch (err) {
        setError(err);
      }
    }
  }

  async function handleVerifySingle(id: string, status: 'APPROVED' | 'REJECTED', reason?: string) {
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/attendance/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ status, reason }),
      });
      setRejectTargetId(null);
      setRejectReason('');
      await loadAttendance();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkApprove() {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/attendance/bulk-verify', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds, status: 'APPROVED' }),
      });
      await loadAttendance();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/attendance/manual', {
        method: 'POST',
        body: JSON.stringify({
          userId: manualUserId,
          date: manualDate,
          dayStatus: manualStatus,
          checkInTimeIst: manualCheckIn || undefined,
          checkOutTimeIst: manualCheckOut || undefined,
          reason: manualReason,
        }),
      });
      setManualOpen(false);
      setManualReason('');
      await loadAttendance();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const filteredRows = rows.filter((r) =>
    !searchQuery.trim()
      ? true
      : r.user.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        r.user.phone.includes(searchQuery.trim()),
  );

  function toggleId(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] leading-[34px] font-semibold text-text">{t('title')}</h1>
          <p className="text-[13px] text-muted">{t('subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={openManualModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control bg-primary text-surface text-[13px] font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t('addManual')}</span>
        </button>
      </div>

      <ErrorBanner error={error} />

      {/* Filter Bar */}
      <div className="card-surface p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label htmlFor="att-date" className="block text-[12px] font-medium text-muted">
              {t('filterDate')}
            </label>
            <input
              id="att-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 rounded-control border border-border bg-bg text-[13px] text-text"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="att-status" className="block text-[12px] font-medium text-muted">
              {t('filterStatus')}
            </label>
            <select
              id="att-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-control border border-border bg-bg text-[13px] text-text"
            >
              <option value="">{t('statusAll')}</option>
              <option value="PENDING">{tStatus('PENDING')}</option>
              <option value="APPROVED">{tStatus('APPROVED')}</option>
              <option value="REJECTED">{tStatus('REJECTED')}</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0 || submitting}
          onClick={handleBulkApprove}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-control bg-success-bg text-success text-[13px] font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>{t('approveSelected', { count: selectedIds.length })}</span>
        </button>
      </div>

      {/* Table */}
      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="border-b border-border text-[12px] text-muted">
            <tr>
              <th className="p-3.5 w-10">
                <input
                  type="checkbox"
                  checked={
                    filteredRows.length > 0 && selectedIds.length === filteredRows.length
                  }
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? filteredRows.map((r) => r.id) : [])
                  }
                />
              </th>
              <th className="p-3.5">{t('colSelfie')}</th>
              <th className="p-3.5">{t('colStaff')}</th>
              <th className="p-3.5">{t('colTimings')}</th>
              <th className="p-3.5">{t('colDistance')}</th>
              <th className="p-3.5">{t('colFlags')}</th>
              <th className="p-3.5">{t('colStatus')}</th>
              <th className="p-3.5">{t('colActions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-muted">
                  {tCommon('loading')}
                </td>
              </tr>
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-muted">
                  {t('emptyQueue')}
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                const thumbUrl = resolveApiFileUrl(row.checkInSelfieUrl);
                return (
                  <tr key={row.id} className="border-b border-border last:border-b-0">
                    <td className="p-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleId(row.id)}
                      />
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => setPreviewRow(row)}
                        className="w-10 h-10 rounded-tile border border-border bg-primary-soft text-primary flex items-center justify-center overflow-hidden cursor-pointer"
                        title={t('modalTitle')}
                      >
                        {thumbUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumbUrl}
                            alt={row.user.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Camera className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-text">{row.user.name}</div>
                      <div className="text-[12px] text-muted">
                        {tRoles(row.user.role)} · {row.user.branch.name}
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-[12px]">
                      {formatIstTime(row.checkInAt)} / {formatIstTime(row.checkOutAt)}
                    </td>
                    <td className="p-3.5 font-mono text-[12px]">
                      {row.checkInDistanceM !== null ? `${Math.round(row.checkInDistanceM)}m` : '--'}
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1">
                        <StatusChip status={row.dayStatus} />
                        {row.flags.map((f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-warning-bg text-warning"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <StatusChip status={row.verification} />
                      {row.rejectReason ? (
                        <div className="text-[11px] text-danger mt-1 max-w-[180px] truncate">
                          {row.rejectReason}
                        </div>
                      ) : null}
                    </td>
                    <td className="p-3.5 whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleVerifySingle(row.id, 'APPROVED')}
                        className="px-2.5 py-1.5 rounded-control bg-success-bg text-success text-[12px] font-semibold cursor-pointer"
                      >
                        {t('approveBtn')}
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setRejectTargetId(row.id);
                          setRejectReason('');
                        }}
                        className="px-2.5 py-1.5 rounded-control bg-danger-bg text-danger text-[12px] font-semibold cursor-pointer"
                      >
                        {t('rejectBtn')}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Selfie & GPS Enlarge Modal */}
      {previewRow ? (
        <div className="fixed inset-0 z-50 bg-text/40 flex items-center justify-center p-4">
          <div className="card-surface w-full max-w-[520px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-text">{t('modalTitle')}</h2>
              <button
                type="button"
                onClick={() => setPreviewRow(null)}
                className="p-1.5 rounded-control border border-border cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="h-56 rounded-control border border-border bg-bg flex items-center justify-center overflow-hidden">
              {resolveApiFileUrl(previewRow.checkInSelfieUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveApiFileUrl(previewRow.checkInSelfieUrl)!}
                  alt={previewRow.user.name}
                  className="max-h-full object-contain"
                />
              ) : (
                <div className="text-center text-[13px] text-muted space-y-1">
                  <Camera className="w-8 h-8 mx-auto text-muted" />
                  <div>{t('noSelfie')}</div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div className="p-3 rounded-control border border-border bg-bg">
                <div className="text-[12px] text-muted">{t('serverTime')}</div>
                <div className="font-semibold">{formatIstDateTime(previewRow.checkInAt, locale)}</div>
              </div>
              <div className="p-3 rounded-control border border-border bg-bg">
                <div className="text-[12px] text-muted">{t('deviceId')}</div>
                <div className="font-mono text-[12px]">{previewRow.deviceId ?? '--'}</div>
              </div>
              <div className="p-3 rounded-control border border-border bg-bg sm:col-span-2 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] text-muted">{t('gpsPin')}</div>
                  <div className="font-mono text-[12px]">
                    {previewRow.checkInLat ?? '--'}, {previewRow.checkInLng ?? '--'} (
                    {previewRow.geofence?.name ?? '--'})
                  </div>
                </div>
                <MapPin className="w-5 h-5 text-primary shrink-0" />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Reject Reason Modal */}
      {rejectTargetId ? (
        <div className="fixed inset-0 z-50 bg-text/40 flex items-center justify-center p-4">
          <div className="card-surface w-full max-w-[440px] p-5 space-y-4">
            <h2 className="text-[18px] font-semibold text-text">{t('rejectTitle')}</h2>
            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-text">
                {t('rejectReasonLabel')}
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder={t('rejectReasonPlaceholder')}
                className="w-full p-3 rounded-control border border-border bg-surface text-[13px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTargetId(null)}
                className="px-4 py-2 rounded-control border border-border text-[13px] font-medium cursor-pointer"
              >
                {tCommon('cancel')}
              </button>
              <button
                type="button"
                disabled={submitting || rejectReason.trim().length < 2}
                onClick={() => handleVerifySingle(rejectTargetId, 'REJECTED', rejectReason)}
                className="px-4 py-2 rounded-control bg-danger text-surface text-[13px] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {t('confirmReject')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Manual Attendance Modal */}
      {manualOpen ? (
        <div className="fixed inset-0 z-50 bg-text/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleManualSubmit}
            className="card-surface w-full max-w-[480px] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-text">{t('manualTitle')}</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="p-1.5 rounded-control border border-border cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-[13px]">
              <div>
                <label className="block text-[12px] font-medium text-muted mb-1">
                  {t('manualStaffLabel')}
                </label>
                <select
                  required
                  value={manualUserId}
                  onChange={(e) => setManualUserId(e.target.value)}
                  className="w-full px-3 py-2 rounded-control border border-border bg-surface"
                >
                  {staffOptions.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({tRoles(st.role)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-muted mb-1">
                    {t('manualDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-control border border-border bg-surface"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-muted mb-1">
                    {t('manualStatusLabel')}
                  </label>
                  <select
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-control border border-border bg-surface"
                  >
                    <option value="PRESENT">{tStatus('PRESENT')}</option>
                    <option value="LATE">{tStatus('LATE')}</option>
                    <option value="HALF_DAY">{tStatus('HALF_DAY')}</option>
                    <option value="ABSENT">{tStatus('ABSENT')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-muted mb-1">
                    {t('manualCheckInLabel')}
                  </label>
                  <input
                    type="time"
                    value={manualCheckIn}
                    onChange={(e) => setManualCheckIn(e.target.value)}
                    className="w-full px-3 py-2 rounded-control border border-border bg-surface"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-muted mb-1">
                    {t('manualCheckOutLabel')}
                  </label>
                  <input
                    type="time"
                    value={manualCheckOut}
                    onChange={(e) => setManualCheckOut(e.target.value)}
                    className="w-full px-3 py-2 rounded-control border border-border bg-surface"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-muted mb-1">
                  {t('manualReasonLabel')}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder={t('manualReasonPlaceholder')}
                  className="w-full p-3 rounded-control border border-border bg-surface"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-4 py-2 rounded-control border border-border text-[13px] font-medium cursor-pointer"
              >
                {tCommon('cancel')}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-control bg-primary text-surface text-[13px] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {t('manualSubmit')}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
