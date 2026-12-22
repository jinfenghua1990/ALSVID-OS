'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '@/lib/alsvid-api';
import { formatDateTime } from '@/lib/format';
import { COMMON } from '@/lib/account-text';
import { apiJson, postJson } from './account-api';

type Appointment = {
  id: string; purpose: 'test_ride' | 'store_visit'; status: 'pending' | 'confirmed' | 'cancelled' | 'completed'; version: number;
  startsAt: string; endsAt: string; locationName: string; city: string; country: string; address: string; model: string; createdAt: string;
};

const COPY: Record<Locale, Record<string, string>> = {
  de: { title: 'Meine Probefahrten', empty: 'Noch keine verknüpften Termine.', claimTitle: 'Termin mit Buchungsnachweis verknüpfen', claimHelp: 'Geben Sie Buchungsnummer und Nachweis ein. Die Buchungs-E-Mail muss mit der bestätigten E-Mail-Adresse Ihres Kontos übereinstimmen.', id: 'Buchungsnummer', token: 'Buchungsnachweis', claim: 'Verknüpfen', claimed: 'Termin wurde Ihrem Konto hinzugefügt.', cancel: 'Termin stornieren', confirmCancel: 'Möchten Sie diesen Termin stornieren?', testRide: 'Probefahrt', storeVisit: 'Besuch', pending: 'Ausstehend', confirmed: 'Bestätigt', cancelled: 'Storniert', completed: 'Abgeschlossen', requestError: 'Die Anfrage konnte nicht abgeschlossen werden.' },
  en: { title: 'My test rides', empty: 'There are no linked appointments yet.', claimTitle: 'Link an appointment with its booking credential', claimHelp: 'Enter the booking reference and credential. The booking email must match your account’s verified email address.', id: 'Booking reference', token: 'Booking credential', claim: 'Link appointment', claimed: 'The appointment was added to your account.', cancel: 'Cancel appointment', confirmCancel: 'Cancel this appointment?', testRide: 'Test ride', storeVisit: 'Store visit', pending: 'Pending', confirmed: 'Confirmed', cancelled: 'Cancelled', completed: 'Completed', requestError: 'The request could not be completed.' },
  zh: { title: '我的试骑预约', empty: '暂无关联到此账户的预约。', claimTitle: '通过预约凭证关联预约', claimHelp: '填写预约编号和凭证。预约邮箱必须与账户已验证邮箱一致。', id: '预约编号', token: '预约凭证', claim: '关联预约', claimed: '预约已关联到账户。', cancel: '取消预约', confirmCancel: '确定取消此预约吗？', testRide: '试骑', storeVisit: '到店咨询', pending: '待确认', confirmed: '已确认', cancelled: '已取消', completed: '已完成', requestError: '暂时无法完成请求。' },
};

export function TestRideAppointments({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const [items, setItems] = useState<Appointment[]>([]);
  const [form, setForm] = useState({ id: '', token: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await apiJson<{ data: Appointment[] }>('/api/portal/consumer/store-appointments');
      setItems(result.data);
    } catch { setError(t.requestError); }
    finally { setLoading(false); }
  }, [t.requestError]);
  useEffect(() => { void load(); }, [load]);

  const claim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await postJson('/api/portal/consumer/store-appointments/claim', { id: form.id.trim(), token: form.token.trim() });
      setForm({ id: '', token: '' }); setNotice(t.claimed); await load();
    } catch { setError(t.requestError); }
    finally { setBusy(false); }
  };

  const cancel = async (item: Appointment) => {
    if (busy || !window.confirm(t.confirmCancel)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await postJson(`/api/portal/consumer/store-appointments/${encodeURIComponent(item.id)}/cancel`, { version: item.version });
      await load();
    } catch { setError(t.requestError); }
    finally { setBusy(false); }
  };

  if (loading) return <p className="account-muted" role="status">{COMMON.loading[locale]}</p>;
  return <>
    <header className="account-section-head"><div><h2>{t.title}</h2><p className="account-muted">{items.length}</p></div></header>
    {error && <p className="account-error" role="alert">{error}</p>}
    {notice && <p className="account-success" role="status">{notice}</p>}
    {!items.length && <p className="account-muted">{t.empty}</p>}
    <section className="account-links" aria-label={t.title}>
      {items.map(item => <article className="account-link" key={item.id}>
        <h3>{item.purpose === 'test_ride' ? t.testRide : t.storeVisit} · {t[item.status]}</h3>
        <p>{item.locationName} · {[item.city, item.country].filter(Boolean).join(', ')}</p>
        <p>{formatDateTime(item.startsAt, locale)} – {formatDateTime(item.endsAt, locale)}</p>
        {item.model && <p>{item.model}</p>}
        {['pending', 'confirmed'].includes(item.status) && <button type="button" className="account-ghost" disabled={busy} onClick={() => void cancel(item)}>{t.cancel}</button>}
      </article>)}
    </section>
    <section className="account-panel">
      <h2>{t.claimTitle}</h2>
      <p className="account-muted">{t.claimHelp}</p>
      <form className="account-form" onSubmit={claim}>
        <label>{t.id}<input required autoComplete="off" maxLength={36} value={form.id} onChange={event => setForm(current => ({ ...current, id: event.target.value }))} /></label>
        <label>{t.token}<input required autoComplete="off" maxLength={64} value={form.token} onChange={event => setForm(current => ({ ...current, token: event.target.value }))} /></label>
        <button className="button" type="submit" disabled={busy || !form.id.trim() || !form.token.trim()}>{t.claim}</button>
      </form>
    </section>
  </>;
}
