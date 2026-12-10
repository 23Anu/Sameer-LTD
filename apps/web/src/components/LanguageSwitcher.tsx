'use client';

import { useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

const LOCALES = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'mr', label: 'मरा' },
] as const;

export function LanguageSwitcher() {
  const activeLocale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSelect(code: string) {
    document.cookie = `STFMS_LOCALE=${code}; path=/; max-age=31536000; SameSite=Lax`;
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      className="inline-flex items-center rounded-control border border-border bg-surface overflow-hidden"
      aria-label="Language switcher"
    >
      {LOCALES.map((loc, idx) => {
        const isActive = activeLocale === loc.code;
        return (
          <button
            key={loc.code}
            type="button"
            disabled={isPending}
            onClick={() => handleSelect(loc.code)}
            className={`px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
              idx > 0 ? 'border-l border-border' : ''
            } ${
              isActive
                ? 'bg-primary-soft text-primary'
                : 'bg-surface text-muted hover:text-text'
            }`}
          >
            {loc.label}
          </button>
        );
      })}
    </div>
  );
}
