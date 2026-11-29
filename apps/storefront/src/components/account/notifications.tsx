'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/lib/alsvid-api';
import { formatDateTime } from '@/lib/format';
import { COMMON } from '@/lib/account-text';
import { apiJson, postJson } from './account-api';

type Notification = {
  id: string;
  eventType: string;
  referenceId: string;
  previousStatus: string | null;
  currentStatus: string;
  createdAt: string;
  readAt: string | null;
};
type Page = { items: Notification[]; hasMore: boolean; unreadCount: number };
const copy: Record<Locale, Record<string, string>> = {
  de: { title: 'Mitteilungen', empty: 'Keine Mitteilungen vorhanden.', markRead: 'Als gelesen markieren', markAll: 'Alle als gelesen markieren', more: 'Weitere laden', order_submitted: 'Bestellanfrage eingegangen', order_claimed: 'Gastbestellung Ihrem Konto zugeordnet', order_status: 'Bestellstatus aktualisiert', vehicle_request_submitted: 'Fahrzeugzuordnung beantragt', vehicle_request_status: 'Fahrzeugzuordnung aktualisiert', service_request_submitted: 'Serviceanfrage eingegangen', service_request_status: 'Serviceanfrage aktualisiert', store_appointment_submitted: 'Termin angefragt', store_appointment_claimed: 'Gasttermin Ihrem Konto zugeordnet', store_appointment_status: 'Terminstatus aktualisiert', pending: 'Ausstehend', confirmed: 'Bestätigt', cancelled: 'Storniert', completed: 'Abgeschlossen', approved: 'Genehmigt', rejected: 'Abgelehnt', revoked: 'Widerrufen', submitted: 'Eingegangen', accepted: 'Angenommen', declined: 'Abgelehnt' },
  en: { title: 'Notifications', empty: 'There are no notifications.', markRead: 'Mark as read', markAll: 'Mark all as read', more: 'Load more', order_submitted: 'Order request received', order_claimed: 'Guest order linked to your account', order_status: 'Order status updated', vehicle_request_submitted: 'Vehicle access requested', vehicle_request_status: 'Vehicle access updated', service_request_submitted: 'Service request received', service_request_status: 'Service request updated', store_appointment_submitted: 'Appointment requested', store_appointment_claimed: 'Guest appointment linked to your account', store_appointment_status: 'Appointment status updated', pending: 'Pending', confirmed: 'Confirmed', cancelled: 'Cancelled', completed: 'Completed', approved: 'Approved', rejected: 'Rejected', revoked: 'Revoked', submitted: 'Received', accepted: 'Accepted', declined: 'Declined' },
  zh: { title: '消息通知', empty: '暂无消息通知。', markRead: '标记已读', markAll: '全部标记已读', more: '加载更多', order_submitted: '已收到订购申请', order_claimed: '访客订单已关联到账户', order_status: '订单状态已更新', vehicle_request_submitted: '已提交车辆授权申请', vehicle_request_status: '车辆授权状态已更新', service_request_submitted: '已收到服务申请', service_request_status: '服务申请状态已更新', store_appointment_submitted: '已提交预约申请', store_appointment_claimed: '访客预约已关联到账户', store_appointment_status: '预约状态已更新', pending: '待审核', confirmed: '已确认', cancelled: '已取消', completed: '已完成', approved: '已通过', rejected: '已拒绝', revoked: '已撤销', submitted: '已收到', accepted: '已受理', declined: '已拒绝' },
};
const hrefFor = (locale: Locale, eventType: string) => `/${locale}/account/${eventType.startsWith('order_') ? 'orders' : eventType.startsWith('vehicle_') ? 'vehicles' : eventType.startsWith('store_appointment_') ? 'test-rides' : 'service'}`;

export function NotificationsPanel({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failedLoad, setFailedLoad] = useState<{ page: number; append: boolean } | null>(null);
  const loadVersion = useRef(0);

  const load = useCallback(async (target: number, append = false) => {
    const version = ++loadVersion.current;
    setBusy(true); setError(''); setFailedLoad(null);
    if (!append) { setItems([]); setUnreadCount(0); setHasMore(false); setLoading(true); }
    try {
      const result = await apiJson<Page>(`/api/portal/consumer/notifications?page=${target}`);
      if (version !== loadVersion.current) return;
      setItems((current) => append ? [...current, ...result.items] : result.items);
      setUnreadCount(result.unreadCount); setHasMore(result.hasMore); setPage(target);
    } catch {
      if (version !== loadVersion.current) return;
      setError(COMMON.requestFailed[locale]); setFailedLoad({ page: target, append });
    }
    finally {
      if (version === loadVersion.current) { setLoading(false); setBusy(false); }
    }
  }, [locale]);
  useEffect(() => {
    void load(1);
    return () => { loadVersion.current++; };
  }, [load]);

  const markRead = async (id: string) => {
    if (busy) return;
    setBusy(true); setError(''); setFailedLoad(null);
    try {
      await apiJson(`/api/portal/consumer/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
      setItems((current) => current.map((item) => item.id === id ? { ...item, readAt: item.readAt || new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch { setError(COMMON.requestFailed[locale]); }
    finally { setBusy(false); }
  };
  const markAll = async () => {
    if (busy || unreadCount === 0) return;
    setBusy(true); setError(''); setFailedLoad(null);
    try {
      await postJson('/api/portal/consumer/notifications/read-all', {});
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => item.readAt ? item : { ...item, readAt: now })); setUnreadCount(0);
    } catch { setError(COMMON.requestFailed[locale]); }
    finally { setBusy(false); }
  };

  if (loading) return <p className="account-muted" role="status">{COMMON.loading[locale]}</p>;
  return <>
    <header className="account-section-head"><div><h2>{t.title}</h2><p className="account-muted">{unreadCount}</p></div>
      <button className="account-ghost" type="button" disabled={busy || unreadCount === 0} onClick={() => void markAll()}>{t.markAll}</button>
    </header>
    {error && <p className="account-error" role="alert">{error} {failedLoad && <button className="account-ghost" type="button" disabled={busy} onClick={() => void load(failedLoad.page, failedLoad.append)}>{COMMON.retry[locale]}</button>}</p>}
    {!items.length && !error && <p className="account-muted">{t.empty}</p>}
    <section className="account-links" aria-label={t.title}>
      {items.map((item) => <article className="account-link" key={item.id}>
        <Link href={hrefFor(locale, item.eventType)}>
          <h2>{t[item.eventType] || item.eventType}</h2>
          <p>{item.previousStatus ? `${t[item.previousStatus] || item.previousStatus} → ` : ''}{t[item.currentStatus] || item.currentStatus}</p>
          <small>{formatDateTime(item.createdAt, locale)}</small>
        </Link>
        {!item.readAt && <button className="account-ghost" type="button" disabled={busy} onClick={() => void markRead(item.id)}>{t.markRead}</button>}
      </article>)}
    </section>
    {hasMore && <button className="account-ghost" type="button" disabled={busy} onClick={() => void load(page + 1, true)}>{t.more}</button>}
  </>;
}
