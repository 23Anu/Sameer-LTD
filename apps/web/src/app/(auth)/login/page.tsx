'use client';

import { ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ErrorBanner, PreviewBadge } from '@/components/StatusChip';
import { apiFetch, AuthPayload, setStoredAuth } from '@/lib/api';

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE !== 'false';

export default function LoginPage() {
  const t = useTranslations('login');
  const tCommon = useTranslations('common');
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function routeAfterLogin(payload: AuthPayload) {
    setStoredAuth(payload);
    if (payload.user.role === 'SUPERVISOR') {
      router.push('/attendance');
    } else if (payload.user.role === 'DRIVER') {
      router.push('/staff');
    } else {
      router.push('/');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = await apiFetch<AuthPayload>('/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email, password }),
      });
      routeAfterLogin(payload);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(role: 'MAIN_ADMIN' | 'BRANCH_ADMIN' | 'SUPERVISOR' | 'DRIVER') {
    setError(null);
    setLoading(true);
    try {
      const payload = await apiFetch<AuthPayload>('/auth/demo-login', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ role, deviceId: 'web-demo-browser' }),
      });
      if (role === 'DRIVER') {
        setStoredAuth(payload);
        router.push('/staff');
      } else {
        routeAfterLogin(payload);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-[440px] space-y-4">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>

        <div className="card-surface p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1px] text-primary">
              <ShieldCheck className="w-4 h-4" />
              <span>{t('eyebrow')}</span>
            </div>
            <h1 className="text-[24px] leading-[32px] font-semibold text-text">{t('title')}</h1>
            <p className="text-[13px] text-muted">{t('subtitle')}</p>
          </div>

          <ErrorBanner error={error} />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-[13px] font-medium text-text">
                {t('emailLabel')}
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('emailPlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-control border border-border bg-surface text-[14px] text-text focus:outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-[13px] font-medium text-text">
                {t('passwordLabel')}
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('passwordPlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-control border border-border bg-surface text-[14px] text-text focus:outline-none focus:border-primary"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-control bg-primary text-surface text-[14px] font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {loading ? tCommon('loading') : t('signInBtn')}
            </button>
          </form>

          {DEMO_MODE ? (
            <div className="pt-4 border-t border-border space-y-2.5">
              <div className="text-[12px] font-medium text-muted">{t('quickDemoTitle')}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('MAIN_ADMIN')}
                  className="px-3 py-2 rounded-control border border-border bg-bg hover:bg-primary-soft hover:text-primary text-[13px] font-medium text-text cursor-pointer text-left"
                >
                  {t('quickMainAdmin')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('BRANCH_ADMIN')}
                  className="px-3 py-2 rounded-control border border-border bg-bg hover:bg-primary-soft hover:text-primary text-[13px] font-medium text-text cursor-pointer text-left"
                >
                  {t('quickBranchAdmin')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('SUPERVISOR')}
                  className="px-3 py-2 rounded-control border border-border bg-bg hover:bg-primary-soft hover:text-primary text-[13px] font-medium text-text cursor-pointer text-left"
                >
                  {t('quickSupervisor')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('DRIVER')}
                  className="px-3 py-2 rounded-control border border-border bg-bg hover:bg-primary-soft hover:text-primary text-[13px] font-medium text-text cursor-pointer flex items-center justify-between gap-1"
                >
                  <span>{t('quickDriver')}</span>
                  <PreviewBadge />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
