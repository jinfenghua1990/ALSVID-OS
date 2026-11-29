'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '@/lib/alsvid-api';
import { COMMON, pick } from '@/lib/account-text';
import { apiJson } from './account-api';

type Favorite = { productId: string; kind: 'vehicle' | 'part'; slug: string; title: string; createdAt: string };
const copy = {
  de: { title: 'Merkliste', empty: 'Noch keine gespeicherten Produkte.', remove: 'Entfernen', removeProduct: (title: string) => `${title} entfernen`, retry: 'Erneut versuchen', kind: 'Zubehör' },
  en: { title: 'Saved products', empty: 'You have no saved products yet.', remove: 'Remove', removeProduct: (title: string) => `Remove ${title} from saved products`, retry: 'Try again', kind: 'Accessories' },
  zh: { title: '我的收藏', empty: '还没有收藏商品。', remove: '取消收藏', removeProduct: (title: string) => `取消收藏${title}`, retry: '重试', kind: '配件' },
};

export function FavoritesPanel({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [items, setItems] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try { setItems(await apiJson<Favorite[]>(`/api/portal/storefront/favorites?locale=${locale}`)); }
    catch { setItems([]); setError(COMMON.requestFailed[locale]); }
    finally { setLoading(false); }
  }, [locale]);
  useEffect(() => { void load(); }, [load]);

  const remove = async (productId: string) => {
    if (removing) return;
    setError('');
    setRemoving(true);
    try {
      const response = await fetch(`/api/portal/storefront/favorites/${encodeURIComponent(productId)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('remove failed');
      setItems((current) => current.filter((item) => item.productId !== productId));
    } catch { setError(COMMON.requestFailed[locale]); }
    finally { setRemoving(false); }
  };

  if (loading) return <p className="account-muted" role="status">{COMMON.loading[locale]}</p>;
  return <>
    <h2>{t.title}</h2>
    {error && <p className="account-error" role="alert">{error} {!loading&&<button type="button" className="account-ghost" onClick={() => void load()}>{t.retry}</button>}</p>}
    {!items.length && !error && <p className="account-muted">{t.empty}</p>}
    <section className="account-links" aria-label={t.title}>
      {items.map((item) => {
        const href = `/${locale}/${item.kind === 'part' ? 'products' : 'e-bikes'}/${encodeURIComponent(item.slug)}`;
        return <article className="account-link" key={item.productId}>
          <Link href={href}><h2>{item.title}</h2><p>{item.kind === 'part' ? t.kind : 'ALSVID'}</p></Link>
          <button type="button" className="account-ghost" disabled={removing} aria-label={t.removeProduct(item.title)} onClick={() => void remove(item.productId)}>{t.remove}</button>
        </article>;
      })}
    </section>
  </>;
}
