'use client';

import { MapPin, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import React, { useCallback, useEffect, useState } from 'react';
import { useAdminContext } from '@/components/AdminContext';
import { ErrorBanner, PreviewBadge, StatusChip } from '@/components/StatusChip';
import { apiFetch } from '@/lib/api';

interface GeofenceItem {
  id: string;
  branchId: string;
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
  isActive: boolean;
  branch?: { id: string; name: string };
}

export default function SettingsPage() {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const { selectedBranchId } = useAdminContext();

  const [geofences, setGeofences] = useState<GeofenceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [name, setName] = useState('');
  const [lat, setLat] = useState(18.5204);
  const [lng, setLng] = useState(73.8567);
  const [radiusM, setRadiusM] = useState(100);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadGeofences = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : '';
    try {
      const list = await apiFetch<GeofenceItem[]>(`/geofences${qs}`);
      setGeofences(list);
      if (list.length > 0) {
        const current = list[0];
        setSelectedId(current.id);
        setName(current.name);
        setLat(current.lat);
        setLng(current.lng);
        setRadiusM(current.radiusM);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    void loadGeofences();
  }, [loadGeofences]);

  function selectGeofence(g: GeofenceItem) {
    setSelectedId(g.id);
    setName(g.name);
    setLat(g.lat);
    setLng(g.lng);
    setRadiusM(g.radiusM);
  }

  function startNewGeofence() {
    setSelectedId('');
    setName('');
    setLat(18.5204);
    setLng(73.8567);
    setRadiusM(100);
  }

  function handlePinGridClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    // Map click inside Pune bounding box ~ [18.47..18.58, 73.76..73.95]
    const nextLat = Number((18.58 - relY * 0.11).toFixed(4));
    const nextLng = Number((73.76 + relX * 0.19).toFixed(4));
    setLat(nextLat);
    setLng(nextLng);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (selectedId) {
        await apiFetch(`/geofences/${selectedId}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, lat, lng, radiusM }),
        });
      } else {
        await apiFetch('/geofences', {
          method: 'POST',
          body: JSON.stringify({
            name,
            lat,
            lng,
            radiusM,
            branchId: selectedBranchId || undefined,
          }),
        });
      }
      await loadGeofences();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  // Normalized pin coordinates within Pune grid
  const pinLeftPct = Math.min(95, Math.max(5, ((lng - 73.76) / 0.19) * 100));
  const pinTopPct = Math.min(95, Math.max(5, ((18.58 - lat) / 0.11) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] leading-[34px] font-semibold text-text">{t('title')}</h1>
          <p className="text-[13px] text-muted">{t('subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={startNewGeofence}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control bg-primary text-surface text-[13px] font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t('addGeofence')}</span>
        </button>
      </div>

      <ErrorBanner error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6 items-start">
        {/* Geofence List */}
        <div className="card-surface overflow-x-auto">
          <div className="p-4 border-b border-border text-[16px] font-semibold text-text">
            {t('geofencesTitle')}
          </div>
          {loading ? (
            <div className="p-6 text-[13px] text-muted">{tCommon('loading')}</div>
          ) : geofences.length === 0 ? (
            <div className="p-6 text-[13px] text-muted">{t('noGeofences')}</div>
          ) : (
            <div className="divide-y divide-border">
              {geofences.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => selectGeofence(g)}
                  className={`w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selectedId === g.id ? 'bg-primary-soft' : 'hover:bg-bg'
                  }`}
                >
                  <div>
                    <div className="text-[14px] font-semibold text-text">{g.name}</div>
                    <div className="text-[12px] text-muted font-mono">
                      {g.lat.toFixed(4)}, {g.lng.toFixed(4)} · {g.radiusM} m
                    </div>
                  </div>
                  <StatusChip status={g.isActive ? 'ACTIVE' : 'RETIRED'} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Pin & Radius Editor */}
        <form onSubmit={handleSave} className="card-surface p-5 space-y-4">
          <div className="space-y-1">
            <label className="block text-[12px] font-medium text-muted">{t('nameLabel')}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-control border border-border bg-surface text-[13px]"
            />
          </div>

          {/* Interactive Coordinate Pin Pad */}
          <div className="space-y-1.5">
            <div
              onClick={handlePinGridClick}
              className="relative h-48 rounded-control border border-border bg-bg overflow-hidden cursor-crosshair"
              style={{
                backgroundImage:
                  'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            >
              <div
                style={{ left: `${pinLeftPct}%`, top: `${pinTopPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
              >
                <div
                  style={{
                    width: `${Math.max(28, Math.min(120, radiusM / 2.5))}px`,
                    height: `${Math.max(28, Math.min(120, radiusM / 2.5))}px`,
                  }}
                  className="rounded-full bg-primary-soft/80 border-2 border-primary flex items-center justify-center"
                >
                  <MapPin className="w-5 h-5 text-primary" />
                </div>
              </div>
            </div>
            <p className="text-[12px] text-muted">{t('pinPreviewHint')}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <div>
              <label className="block text-[12px] font-medium text-muted mb-1">
                {t('latLabel')}
              </label>
              <input
                type="number"
                step="0.0001"
                required
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-control border border-border bg-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-muted mb-1">
                {t('lngLabel')}
              </label>
              <input
                type="number"
                step="0.0001"
                required
                value={lng}
                onChange={(e) => setLng(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-control border border-border bg-surface font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[13px]">
              <label className="font-medium text-text">{t('radiusLabel')}</label>
              <span className="font-mono font-semibold text-primary">{radiusM} m</span>
            </div>
            <input
              type="range"
              min={20}
              max={500}
              step={10}
              value={radiusM}
              onChange={(e) => setRadiusM(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-control bg-primary text-surface text-[13px] font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? tCommon('loading') : t('saveGeofence')}
          </button>
        </form>
      </div>

      {/* Policies Defaults (Preview) */}
      <div className="card-surface p-5 space-y-2 text-[13px]">
        <div className="flex items-center gap-2">
          <h2 className="text-[16px] font-semibold text-text">{t('otherPoliciesTitle')}</h2>
          <PreviewBadge />
        </div>
        <ul className="list-disc list-inside text-muted space-y-1">
          <li>{t('defaultShift')}</li>
          <li>{t('defaultLeave')}</li>
          <li>{t('defaultSalary')}</li>
        </ul>
      </div>
    </div>
  );
}
