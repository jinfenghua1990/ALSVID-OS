'use client';

import { useState } from 'react';
import type { Locale } from '@/lib/alsvid-api';

export function CmsHomeReviewConfirm({ receipt, session, locale, device, draft, parentOrigin }: {
  receipt: string; session: string; locale: Locale; device: 'desktop'|'mobile'; draft: boolean; parentOrigin: string;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const confirm = () => {
    let origin = '';
    try {
      const url = new URL(parentOrigin);
      if (['http:', 'https:'].includes(url.protocol) && url.origin === parentOrigin) origin = url.origin;
    } catch (_) {}
    if (!origin || window.parent === window) return;
    window.parent.postMessage({ type: 'alsvid:cms-home-review-confirm', receipt, session, locale, device }, origin);
    setConfirmed(true);
  };
  return <>
    <meta name="robots" content="noindex,nofollow" />
    <aside style={{ position: 'fixed', zIndex: 10000, inset: 'auto 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 12, background: '#122018', color: '#fff' }}>
      <span>{draft ? '正在核对本次页面草稿' : '正在核对当前正式页面'} · {locale.toUpperCase()} · {device === 'mobile' ? '移动端' : 'PC'}</span>
      <button type="button" onClick={confirm} disabled={confirmed}>{confirmed ? '此项已确认' : '确认此项预览'}</button>
    </aside>
  </>;
}
