'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Locale } from '@/lib/alsvid-api';

const languageNames: Record<Locale, string> = { de: 'Deutsch', en: 'English', zh: '中文' };

function LanguageFlag({ locale }: { locale: Locale }) {
  if (locale === 'de') return <svg width="22" height="14" viewBox="0 0 5 3" aria-hidden="true" focusable="false"><path fill="#000" d="M0 0h5v1H0z"/><path fill="#D00" d="M0 1h5v1H0z"/><path fill="#FFCE00" d="M0 2h5v1H0z"/></svg>;
  if (locale === 'en') return <svg width="22" height="14" viewBox="0 0 60 30" aria-hidden="true" focusable="false"><path fill="#012169" d="M0 0h60v30H0z"/><path stroke="#FFF" strokeWidth="6" d="m0 0 60 30m0-30L0 30"/><path stroke="#C8102E" strokeWidth="2" d="M0 0l30 15m30 15L30 15m30-15L30 15M0 30l30-15"/><path stroke="#FFF" strokeWidth="10" d="M30 0v30M0 15h60"/><path stroke="#C8102E" strokeWidth="6" d="M30 0v30M0 15h60"/></svg>;
  return <svg width="22" height="14" viewBox="0 0 30 20" aria-hidden="true" focusable="false">
    <path fill="#DE2910" d="M0 0h30v20H0z"/>
    {[
      [5, 5, 3, 0],
      [10, 2, 1, -20],
      [12, 4, 1, -40],
      [12, 7, 1, -65],
      [10, 9, 1, -85],
    ].map(([x, y, r, angle], i) => (
      <polygon key={i} fill="#FFDE00" points={Array.from({ length: 10 }, (_, j) => {
        const a = ((j * 36 - 90 + angle) * Math.PI) / 180;
        const d = j % 2 ? r * 0.382 : r;
        return (x + d * Math.cos(a)).toFixed(4) + ',' + (y + d * Math.sin(a)).toFixed(4);
      }).join(' ')}/>
    ))}
  </svg>;
}

export function LocaleSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname() || '/' + locale;
  return <details className="locale-switch locale-switch--flags">
    <summary aria-label={locale === 'zh' ? '切换语言' : locale === 'de' ? 'Sprache wählen' : 'Choose language'}>
      <LanguageFlag locale={locale}/>
      <span className="sr-only">{languageNames[locale]}</span>
    </summary>
    <nav aria-label="Language">
      {(['de', 'en', 'zh'] as Locale[]).map((lang) => {
        const targetPath = /^\/(de|en|zh)(?=\/|$)/.test(pathname)
          ? pathname.replace(/^\/(de|en|zh)(?=\/|$)/, '/' + lang)
          : '/' + lang + (pathname === '/' ? '' : pathname);
        return <Link key={lang} href={targetPath} lang={lang} aria-label={languageNames[lang]} aria-current={lang === locale ? 'page' : undefined} onClick={event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (lang === locale) return;
          window.location.assign(targetPath + window.location.search + window.location.hash);
        }}>
          <LanguageFlag locale={lang}/>
          <span>{languageNames[lang]}</span>
        </Link>;
      })}
    </nav>
  </details>;
}
