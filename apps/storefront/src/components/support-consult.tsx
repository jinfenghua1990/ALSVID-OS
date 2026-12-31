'use client';

// 客服咨询入口：悬浮胶囊 + 咨询面板（少文字、重交互）。
// 提交走同域代理 POST /api/support/visitor → 8089 客服台建会话 + 推飞书。
// 后端契约：{ name?, contact(必填), subject?, text(必填) } → 201 { data:{ id, shortId } }。
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { Locale } from '@/lib/alsvid-api';
import { LineIcon } from './line-icon';

const copy = {
  de: {
    fab: 'Beratung', title: 'ALSVID Beratung', close: 'Schließen',
    name: 'Name (optional)', contact: 'E-Mail oder Telefon *', message: 'Ihre Frage … *',
    send: 'Senden', sending: 'Senden …', notice: 'Nur für unsere Antwort.',
    needContact: 'Bitte E-Mail oder Telefon angeben.', needMessage: 'Bitte kurz Ihre Frage schreiben.',
    error: 'Senden fehlgeschlagen. Bitte erneut versuchen.', tooMany: 'Zu viele Anfragen. Bitte später erneut versuchen.',
    success: 'Erhalten!', successNote: 'Wir melden uns bei Ihnen.', ticket: 'Nr.', again: 'Neue Nachricht', done: 'Fertig',
  },
  en: {
    fab: 'Chat', title: 'Ask ALSVID', close: 'Close',
    name: 'Name (optional)', contact: 'Email or phone *', message: 'Your question … *',
    send: 'Send', sending: 'Sending …', notice: 'Only used to reply to you.',
    needContact: 'Please add an email or phone number.', needMessage: 'Please write a short question.',
    error: 'Could not send. Please try again.', tooMany: 'Too many requests. Please try again later.',
    success: 'Received!', successNote: 'We will get back to you.', ticket: 'No.', again: 'New message', done: 'Done',
  },
  zh: {
    fab: '咨询', title: '咨询 ALSVID', close: '关闭',
    name: '姓名（可选）', contact: '邮箱或电话 *', message: '想问什么… *',
    send: '发送', sending: '发送中…', notice: '仅用于回复您。',
    needContact: '请留下邮箱或电话。', needMessage: '请简单写一下问题。',
    error: '发送失败，请重试。', tooMany: '咨询过于频繁，请稍后再试。',
    success: '已收到！', successNote: '我们会尽快回复您。', ticket: '编号', again: '再问一条', done: '完成',
  },
} as const;

type Status = 'idle' | 'sending' | 'success' | 'error';

function contactLooksValid(value: string) {
  const v = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return true;
  return v.replace(/[^\d]/g, '').length >= 6 && /^[+()\-.\s\d]+$/.test(v);
}

export function SupportConsult({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [shortId, setShortId] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [invalid, setInvalid] = useState<{ contact?: boolean; message?: boolean }>({});
  const fabRef = useRef<HTMLButtonElement>(null);
  const contactRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  // 换页自动收起，避免面板挡住新页面
  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    (contact ? messageRef.current : contactRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    setOpen(false);
    fabRef.current?.focus();
  }

  function reset() {
    setStatus('idle'); setError(''); setShortId(''); setMessage(''); setInvalid({});
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (status === 'sending') return;
    const badContact = !contactLooksValid(contact);
    const badMessage = !message.trim();
    setInvalid({ contact: badContact, message: badMessage });
    if (badContact || badMessage) {
      setError(badContact ? t.needContact : t.needMessage);
      (badContact ? contactRef.current : messageRef.current)?.focus();
      return;
    }
    setStatus('sending'); setError('');
    try {
      const response = await fetch('/api/support/visitor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          name: name.trim(),
          contact: contact.trim(),
          subject: `${locale.toUpperCase()} · ${pathname || '/'}`,
          text: message.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(response.status === 429 ? 'rate' : 'failed');
      setShortId(String(data?.data?.shortId || ''));
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error && err.message === 'rate' ? t.tooMany : t.error);
    }
  }

  return (
    <div className="support-consult">
      {open && (
        <section className="support-consult__panel" role="dialog" aria-label={t.title}>
          <header className="support-consult__head">
            <span className="support-consult__avatar" aria-hidden="true"><LineIcon name="chat" size={20} /></span>
            <strong>{t.title}</strong>
            <button type="button" className="support-consult__close" onClick={close} aria-label={t.close}>×</button>
          </header>

          {status === 'success' ? (
            <div className="support-consult__success" role="status">
              <span className="support-consult__check" aria-hidden="true"><LineIcon name="check" size={44} /></span>
              <strong>{t.success}</strong>
              <p>{t.successNote}{shortId ? ` ${t.ticket} #${shortId}` : ''}</p>
              <div className="support-consult__actions">
                <button type="button" className="support-consult__ghost" onClick={reset}>{t.again}</button>
                <button type="button" className="support-consult__send" onClick={() => { close(); reset(); }}>{t.done}</button>
              </div>
            </div>
          ) : (
            <form className="support-consult__form" onSubmit={submit} noValidate>
              <input
                value={name} onChange={(e) => setName(e.target.value)}
                placeholder={t.name} aria-label={t.name} autoComplete="name" maxLength={80}
              />
              <input
                ref={contactRef} value={contact}
                onChange={(e) => { setContact(e.target.value); setInvalid((v) => ({ ...v, contact: false })); }}
                placeholder={t.contact} aria-label={t.contact} autoComplete="email" inputMode="email"
                maxLength={160} aria-invalid={invalid.contact || undefined}
              />
              <textarea
                ref={messageRef} value={message}
                onChange={(e) => { setMessage(e.target.value); setInvalid((v) => ({ ...v, message: false })); }}
                placeholder={t.message} aria-label={t.message} rows={4} maxLength={4000}
                aria-invalid={invalid.message || undefined}
              />
              {error && <p className="support-consult__error" role="alert">{error}</p>}
              <button type="submit" className="support-consult__send support-consult__send--full" disabled={status === 'sending'}>
                {status === 'sending' ? t.sending : t.send}
              </button>
              <small className="support-consult__notice">{t.notice}</small>
            </form>
          )}
        </section>
      )}

      {!open && (
        <button
          ref={fabRef} type="button" className="support-consult__fab"
          onClick={() => setOpen(true)} aria-expanded={open} aria-label={t.title}
        >
          <span className="support-consult__dot" aria-hidden="true" />
          <LineIcon name="chat" size={20} />
          <span>{t.fab}</span>
        </button>
      )}
    </div>
  );
}
