'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CatalogProduct, Locale } from '@/lib/alsvid-api';

const copy = {
  de: { save: 'Merken', saved: 'Gespeichert', remove: 'Entfernen', login: 'Anmelden zum Merken', error: 'Speichern derzeit nicht möglich.' },
  en: { save: 'Save', saved: 'Saved', remove: 'Remove', login: 'Sign in to save', error: 'Could not update saved items.' },
  zh: { save: '收藏商品', saved: '已收藏', remove: '取消收藏', login: '登录后收藏', error: '暂时无法更新收藏。' },
} satisfies Record<Locale, Record<string, string>>;

export function FavoriteButton({ product, locale }: { product: CatalogProduct; locale: Locale }) {
  const t = copy[locale];
  const [owner, setOwner] = useState(false);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const auth = await fetch('/api/auth/status', { cache: 'no-store' }).then((response) => response.ok ? response.json() : null);
        if (cancelled || auth?.user?.role !== 'owner') return;
        setOwner(true);
        const response = await fetch(`/api/portal/storefront/favorites?locale=${locale}`, { cache: 'no-store' });
        if (response.ok) {
          const rows = await response.json();
          if (!cancelled) setSaved(Array.isArray(rows) && rows.some((row) => row.productId === product.productId));
        }
      } catch { /* Saving remains available for signed-in users if the initial state cannot load. */ }
      finally { if (!cancelled) setReady(true); }
    };
    void load();
    return () => { cancelled = true; };
  }, [locale, product.productId]);

  const update = async () => {
    if (!owner || busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(saved
        ? `/api/portal/storefront/favorites/${encodeURIComponent(product.productId)}`
        : '/api/portal/storefront/favorites', {
          method: saved ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          ...(saved ? {} : { body: JSON.stringify({ productId: product.productId }) }),
        });
      if (!response.ok) throw new Error('favorite update failed');
      setSaved(!saved);
    } catch { setError(t.error); }
    finally { setBusy(false); }
  };

  if (!ready) return null;
  if (!owner) return <p><Link href={`/${locale}/account?returnTo=${encodeURIComponent(`/${locale}/${product.kind === 'part' ? 'products' : 'e-bikes'}/${product.slug}`)}`}>{t.login}</Link></p>;
  return <div className="favorite-action">
    <button type="button" className="account-ghost" onClick={() => void update()} disabled={busy} aria-pressed={saved}>
      {busy ? '…' : saved ? t.saved : t.save}
    </button>
    {error && <span className="account-error" role="alert">{error}</span>}
  </div>;
}
