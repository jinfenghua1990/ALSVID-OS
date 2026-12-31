'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { Locale, PublicTestRideSlot } from '@/lib/alsvid-api';
import { uuidv7 } from '@/lib/uuid';
import { preferredTestRideSlot } from '@/lib/test-ride-slot';

const COPY = {
  zh: {
    eyebrow: '试骑预约', title: '选择可预约的门店与时段', lede: '时段按你的浏览器时区显示。预约提交后，门店授权经销商会收到你的联系资料以安排试骑。', empty: '目前没有开放的试骑时段。门店发布可预约时间后，这里会显示。', slotsUnavailable: '暂时无法确认可预约时段，请重试刷新。', slotsStale: '时段列表更新失败，以下信息可能已过期；提交时服务器会再次核验。', refreshSlots: '刷新可预约时段', refreshingSlots: '正在刷新时段…', refreshDone: (n: number, time: string) => `已更新：共 ${n} 个可预约时段（${time}）`, refreshFailed: '刷新失败，时段可能已过期，请稍后再试。',
    remaining: '个名额', name: '姓名', email: '电子邮箱', model: '意向车型', anyModel: '尚未确定', consent: '我同意为本次试骑预约处理我的姓名和邮箱，并将这些资料分享给所选门店的授权经销商以联系我安排预约。', privacy: '查看隐私政策', submit: '提交试骑预约', submitting: '正在提交…', retryBooking: '使用同一预约信息重试', checkBooking: '查询预约状态', cancel: '取消预约', cancelling: '正在取消…', booked: '预约已提交，门店将联系你确认安排。', unknown: '暂未收到服务器确认。请查询预约状态，或使用同一预约信息安全重试。', storageWarning: '预约已提交，但此浏览器无法保存凭证；请立即抄下上方编号和凭证。', reference: '预约编号', tokenLabel: '预约凭证', saveCredential: '请保存预约编号和凭证；关闭当前浏览器会话后，需要这两项信息才能查询或取消预约。', findBooking: '查询已有预约', lookup: '查询预约', lookingUp: '正在查询…', lookupFailure: '没有找到预约，请核对编号和凭证。', lookupUnavailable: '暂时无法查询预约状态，请稍后重试。', cancelConfirm: '确定取消这项试骑预约吗？', cancelled: '预约已取消。', completed: '该预约已完成，无法取消。', failure: '预约暂时无法提交，请刷新时段后重试。', cancelFailure: '暂时无法取消预约，请稍后重试。',
  },
  en: {
    eyebrow: 'TEST RIDE', title: 'Choose an available location and time', lede: 'Times are shown in your browser’s time zone. After you submit, the authorized dealer for the selected location will receive your contact details to arrange the test ride.', empty: 'There are no test-ride times available right now. New times will appear here when locations publish them.', slotsUnavailable: 'Available times could not be confirmed. Please refresh and try again.', slotsStale: 'The time list could not be refreshed and may be out of date. The server will recheck availability when you submit.', refreshSlots: 'Refresh available times', refreshingSlots: 'Refreshing times…', refreshDone: (n: number, time: string) => `Updated: ${n} available ${n === 1 ? 'time' : 'times'} · ${time}`, refreshFailed: 'Refresh failed. Times may be out of date; please try again shortly.',
    remaining: 'places left', name: 'Name', email: 'Email address', model: 'Model of interest', anyModel: 'Not sure yet', consent: 'I agree to the processing of my name and email for this test-ride request and to sharing them with the authorized dealer at the selected location so they can contact me to arrange it.', privacy: 'Read the privacy policy', submit: 'Request a test ride', submitting: 'Submitting…', retryBooking: 'Retry with the same request', checkBooking: 'Check request status', cancel: 'Cancel request', cancelling: 'Cancelling…', booked: 'Your request was submitted. The location will contact you to confirm the details.', unknown: 'The server has not confirmed the result. Check the request status or retry safely with the same request details.', storageWarning: 'Your request was submitted, but this browser could not save its credential. Copy the reference and credential above now.', reference: 'Booking reference', tokenLabel: 'Booking credential', saveCredential: 'Save both the booking reference and credential. You will need them to look up or cancel this request after the current browser session ends.', findBooking: 'Look up an existing request', lookup: 'Look up request', lookingUp: 'Looking up…', lookupFailure: 'No request was found. Check the reference and credential.', lookupUnavailable: 'The request status could not be checked. Please try again later.', cancelConfirm: 'Cancel this test-ride request?', cancelled: 'Your request has been cancelled.', completed: 'This request is complete and cannot be cancelled.', failure: 'The request could not be submitted. Refresh the available times and try again.', cancelFailure: 'The request could not be cancelled. Please try again later.',
  },
  de: {
    eyebrow: 'PROBEFAHRT', title: 'Verfügbaren Standort und Termin auswählen', lede: 'Die Zeiten werden in Ihrer Browserzeitzone angezeigt. Nach dem Absenden erhält der autorisierte Händler des ausgewählten Standorts Ihre Kontaktdaten, um die Probefahrt zu vereinbaren.', empty: 'Zurzeit sind keine Probefahrttermine verfügbar. Neue Termine erscheinen hier, sobald Standorte sie veröffentlichen.', slotsUnavailable: 'Verfügbare Termine konnten nicht bestätigt werden. Bitte aktualisieren Sie die Liste und versuchen Sie es erneut.', slotsStale: 'Die Terminliste konnte nicht aktualisiert werden und ist möglicherweise veraltet. Beim Absenden prüft der Server die Verfügbarkeit erneut.', refreshSlots: 'Verfügbare Termine aktualisieren', refreshingSlots: 'Termine werden aktualisiert…', refreshDone: (n: number, time: string) => `Aktualisiert: ${n} ${n === 1 ? 'Termin' : 'Termine'} verfügbar · ${time}`, refreshFailed: 'Aktualisierung fehlgeschlagen. Die Termine sind möglicherweise veraltet; bitte später erneut versuchen.',
    remaining: 'Plätze frei', name: 'Name', email: 'E-Mail-Adresse', model: 'Wunschmodell', anyModel: 'Noch unentschieden', consent: 'Ich stimme der Verarbeitung meines Namens und meiner E-Mail-Adresse für diese Probefahrtanfrage sowie der Weitergabe an den autorisierten Händler des ausgewählten Standorts zu, damit dieser mich zur Terminvereinbarung kontaktieren kann.', privacy: 'Datenschutzhinweise ansehen', submit: 'Probefahrt anfragen', submitting: 'Wird gesendet…', retryBooking: 'Mit derselben Anfrage erneut senden', checkBooking: 'Anfragestatus prüfen', cancel: 'Anfrage stornieren', cancelling: 'Wird storniert…', booked: 'Ihre Anfrage wurde gesendet. Der Standort meldet sich zur Bestätigung.', unknown: 'Der Server hat das Ergebnis noch nicht bestätigt. Prüfen Sie den Status oder senden Sie dieselbe Anfrage sicher erneut.', storageWarning: 'Ihre Anfrage wurde gesendet, aber dieser Browser konnte den Nachweis nicht speichern. Bitte kopieren Sie jetzt Buchungsnummer und Nachweis oben.', reference: 'Buchungsnummer', tokenLabel: 'Buchungsnachweis', saveCredential: 'Bewahren Sie Buchungsnummer und Nachweis auf. Nach Ende der Browsersitzung benötigen Sie beide Angaben, um die Anfrage abzurufen oder zu stornieren.', findBooking: 'Bestehende Anfrage abrufen', lookup: 'Anfrage abrufen', lookingUp: 'Wird gesucht…', lookupFailure: 'Keine Anfrage gefunden. Bitte Nummer und Nachweis prüfen.', lookupUnavailable: 'Der Anfragestatus kann derzeit nicht geprüft werden. Bitte versuchen Sie es später erneut.', cancelConfirm: 'Diese Probefahrtanfrage stornieren?', cancelled: 'Ihre Anfrage wurde storniert.', completed: 'Diese Anfrage ist abgeschlossen und kann nicht storniert werden.', failure: 'Die Anfrage konnte nicht gesendet werden. Bitte aktualisieren Sie die Termine und versuchen Sie es erneut.', cancelFailure: 'Die Anfrage konnte nicht storniert werden. Bitte versuchen Sie es später erneut.',
  },
} as const;

type SavedBooking = { id: string; token: string; slotId: string; locationName: string; startsAt: string; status: 'pending' | 'confirmed'; verified?: boolean };
type BookingRequest = { id: string; slotId: string; purpose: 'test_ride'; name: string; email: string; model: string; locale: Locale; token: string; consent: true; dealerContactConsent: true };
const STORAGE_KEY = 'alsvid-test-ride-booking-v1';
const MODELS = ['A1 Ultra', 'L1 Pro', 'A1', 'L1'];

function readSavedBooking(): SavedBooking | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as SavedBooking;
    return /^[0-9a-f-]{36}$/i.test(value.id) && /^[0-9a-f]{64}$/.test(value.token) && ['pending', 'confirmed'].includes(value.status)
      ? value
      : null;
  } catch {
    return null;
  }
}

function saveBooking(value: SavedBooking): boolean {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function clearBooking(): boolean {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function TestRideBooking({ locale, initialSlots, initialSlotsAvailable, initialLocationId = '', privacyPublished = false }: { locale: Locale; initialSlots: PublicTestRideSlot[]; initialSlotsAvailable: boolean; initialLocationId?: string; privacyPublished?: boolean }) {
  const t = COPY[locale];
  const [slots, setSlots] = useState(initialSlots);
  const [slotsAvailable, setSlotsAvailable] = useState(initialSlotsAvailable);
  const [refreshingSlots, setRefreshingSlots] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [selectedSlot, setSelectedSlot] = useState(preferredTestRideSlot(initialSlots, initialLocationId));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [model, setModel] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [booking, setBooking] = useState<SavedBooking | null>(null);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const pendingRequest = useRef<BookingRequest | null>(null);
  const [lookupId, setLookupId] = useState('');
  const [lookupToken, setLookupToken] = useState('');

  useEffect(() => {
    const saved = readSavedBooking();
    if (saved) {
      setBooking(saved);
      setBookingConfirmed(saved.verified !== false);
      setLookupId(saved.id);
      setLookupToken(saved.token);
    }
    else clearBooking();
  }, []);

  const dateTime = (value: string) => new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : locale === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZoneName: 'short' }).format(new Date(value));
  // manual=true 为用户点刷新按钮：给出成功/失败反馈；预约/取消后的内部刷新不打扰既有提示。
  const refreshSlots = async (manual = false) => {
    if (refreshingSlots) return;
    setRefreshingSlots(true);
    if (manual) setRefreshFeedback(null);
    const fail = () => {
      setSlotsAvailable(false);
      if (manual) setRefreshFeedback({ ok: false, text: t.refreshFailed });
    };
    try {
      const response = await fetch('/api/public/store-appointments/slots', { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
      if (!response.ok) { fail(); return; }
      const result = await response.json() as { data?: PublicTestRideSlot[] };
      if (Array.isArray(result.data)) {
        setSlots(result.data);
        setSelectedSlot((current) => preferredTestRideSlot(result.data!, initialLocationId, current));
        setSlotsAvailable(true);
        if (manual) {
          const time = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : locale === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date());
          setRefreshFeedback({ ok: true, text: t.refreshDone(result.data.length, time) });
        }
      } else {
        fail();
      }
    } catch { fail(); }
    finally { setRefreshingSlots(false); }
  };

  const sendBooking = async (request: BookingRequest) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const selected = slots.find((slot) => slot.id === request.slotId);
    const candidate: SavedBooking = { id: request.id, token: request.token, slotId: request.slotId, locationName: selected?.locationName || '', startsAt: selected?.startsAt || '', status: 'pending', verified: false };
    setBooking(candidate);
    setBookingConfirmed(false);
    saveBooking(candidate);
    setLookupId(request.id);
    setLookupToken(request.token);
    try {
      const response = await fetch('/api/public/store-appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json() as { data?: { id: string; slotId: string; locationName: string; startsAt: string }; error?: string };
      if (!response.ok) {
        if (response.status >= 500) throw new Error(t.unknown);
        pendingRequest.current = null;
        clearBooking();
        setBooking(null);
        setBookingConfirmed(false);
        setError(result.error || t.failure);
        return;
      }
      if (result.data?.id !== request.id) throw new Error(t.unknown);
      const saved: SavedBooking = { ...candidate, locationName: result.data.locationName || candidate.locationName, startsAt: result.data.startsAt || candidate.startsAt, verified: true };
      setBooking(saved);
      setBookingConfirmed(true);
      pendingRequest.current = null;
      setNotice(saveBooking(saved) ? t.booked : t.storageWarning);
      setName('');
      setEmail('');
      setModel('');
      setConsent(false);
      setSlots((current) => current.filter((slot) => slot.id !== request.slotId || slot.remaining > 1));
      try { await refreshSlots(); } catch { /* Booking is already confirmed; keep the confirmation visible. */ }
    } catch {
      setError(t.unknown);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !selectedSlot || !consent) return;
    const request: BookingRequest = { id: uuidv7(), slotId: selectedSlot, purpose: 'test_ride', name: name.trim(), email: email.trim(), model, locale, token: [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join(''), consent: true, dealerContactConsent: true };
    pendingRequest.current = request;
    await sendBooking(request);
  };

  const retryBooking = async () => {
    if (pendingRequest.current) await sendBooking(pendingRequest.current);
  };

  const lookup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/public/store-appointments/lookup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: lookupId.trim(), token: lookupToken.trim() }),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status >= 500) { setError(t.lookupUnavailable); return; }
      if (!response.ok) { setError(t.lookupFailure); return; }
      const result = await response.json() as { data?: { id: string; slotId: string; locationName: string; startsAt: string; status: string }; error?: string };
      if (result.data?.id !== lookupId.trim() || !['pending', 'confirmed', 'cancelled', 'completed'].includes(result.data.status)) { setError(t.lookupFailure); return; }
      if (result.data.status === 'pending' || result.data.status === 'confirmed') {
        const saved: SavedBooking = { id: result.data.id, token: lookupToken.trim(), slotId: result.data.slotId, locationName: result.data.locationName, startsAt: result.data.startsAt, status: result.data.status };
        setBooking(saved);
        setBookingConfirmed(true);
        pendingRequest.current = null;
        if (!saveBooking(saved)) setNotice(t.storageWarning);
      } else {
        if (booking && !bookingConfirmed && booking.id === lookupId.trim()) {
          clearBooking();
          setBooking(null);
          pendingRequest.current = null;
          setBookingConfirmed(false);
        }
        setNotice(result.data.status === 'cancelled' ? t.cancelled : t.completed);
        if (booking?.id === lookupId.trim()) {
          clearBooking();
          setBooking(null);
          setBookingConfirmed(false);
          pendingRequest.current = null;
        }
      }
      setLookupId('');
      setLookupToken('');
    } catch {
      setError(t.lookupUnavailable);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!booking || busy || !window.confirm(t.cancelConfirm)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/public/store-appointments/cancel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: booking.id, token: booking.token }),
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json() as { data?: { id: string; status: string }; error?: string };
      if (!response.ok || result.data?.id !== booking.id || result.data.status !== 'cancelled') throw new Error(t.cancelFailure);
      clearBooking();
      setBooking(null);
      setBookingConfirmed(false);
      setNotice(t.cancelled);
      await refreshSlots();
    } catch {
      setError(t.cancelFailure);
    } finally {
      setBusy(false);
    }
  };

  return <>
    <div className="test-ride-hero"><p className="eyebrow story-eyebrow">ALSVID / {t.eyebrow}</p>
    <h1>{t.title}</h1>
    <p className="lede">{t.lede}</p></div>
    {error && <p className="account-error" role="alert">{error}</p>}
    {notice && <p className="account-success" role="status">{notice}</p>}
    {!slotsAvailable && <p className="account-muted" role="status">{slots.length ? t.slotsStale : t.slotsUnavailable}</p>}
    <p className="tr-refresh-row"><button className="account-ghost tr-refresh" type="button" disabled={refreshingSlots || busy} aria-busy={refreshingSlots} onClick={() => void refreshSlots(true)}>{refreshingSlots ? t.refreshingSlots : t.refreshSlots}</button>{refreshFeedback && <span className={`tr-refresh-feedback ${refreshFeedback.ok ? 'account-success' : 'account-error'}`} role="status" aria-live="polite">{refreshFeedback.text}</span>}</p>
    {booking && <section className="account-panel tr-panel" aria-live="polite">
      <h2>{t.reference}: {booking.id}</h2>
      {booking.locationName && booking.startsAt && <p>{booking.locationName} · {dateTime(booking.startsAt)}</p>}
      <p>{t.tokenLabel}: <code>{booking.token}</code></p>
      <p className="account-muted">{t.saveCredential}</p>
      {!bookingConfirmed && <div className="account-form">
        <button className="button" type="button" disabled={busy || !pendingRequest.current} onClick={() => void retryBooking()}>{t.retryBooking}</button>
        <form className="account-form tr-form" onSubmit={(event) => void lookup(event)}>
          <button className="account-ghost" type="submit" disabled={busy || !lookupId || !lookupToken}>{t.checkBooking}</button>
        </form>
      </div>}
      {bookingConfirmed && <button className="account-ghost" type="button" disabled={busy} onClick={() => void cancel()}>{busy ? t.cancelling : t.cancel}</button>}
    </section>}
    {!slots.length
      ? slotsAvailable ? <p className="empty-state tr-empty">{t.empty}</p> : null
      : <>
        <div className="location-grid" role="radiogroup" aria-label={t.title}>
          {slots.map((slot) => <label className="location-card tr-slot" key={slot.id} style={{ cursor: 'pointer' }}>
            <span style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <input type="radio" name="test-ride-slot" value={slot.id} checked={selectedSlot === slot.id} onChange={() => setSelectedSlot(slot.id)} disabled={Boolean(booking) || busy}/>
              <span><strong>{slot.locationName}</strong><br/>{slot.city}, {slot.country}<br/><time dateTime={slot.startsAt}>{dateTime(slot.startsAt)}</time> – <time dateTime={slot.endsAt}>{dateTime(slot.endsAt)}</time><br/><small>{slot.remaining} {t.remaining}</small><br/><a href={`https://maps.google.com/?q=${encodeURIComponent(`${slot.locationName}, ${slot.address}, ${slot.city}`)}`} target="_blank" rel="noreferrer">{locale === 'zh' ? '地图' : locale === 'de' ? 'Karte' : 'Map'} ↗</a></span>
            </span>
          </label>)}
        </div>
        {!booking && <form className="account-form tr-form" onSubmit={(event) => void submit(event)}>
          <label>{t.name}<input required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)}/></label>
          <label>{t.email}<input required maxLength={254} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)}/></label>
          <label>{t.model}<select value={model} onChange={(event) => setModel(event.target.value)}><option value="">{t.anyModel}</option>{MODELS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}><input required type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)}/><span>{t.consent} {privacyPublished ? <Link href={`/${locale}/legal/datenschutz`}>{t.privacy}</Link> : t.privacy}</span></label>
          <button className="button" type="submit" disabled={busy || !selectedSlot || !consent}>{busy ? t.submitting : t.submit}</button>
        </form>}
      </>}
    {!booking && <section className="account-panel tr-panel">
      <h2>{t.findBooking}</h2>
      <form className="account-form tr-form" onSubmit={(event) => void lookup(event)}>
        <label>{t.reference}<input required autoComplete="off" value={lookupId} onChange={(event) => setLookupId(event.target.value)}/></label>
        <label>{t.tokenLabel}<input required autoComplete="off" value={lookupToken} onChange={(event) => setLookupToken(event.target.value)}/></label>
        <button className="button" type="submit" disabled={busy || !lookupId.trim() || !lookupToken.trim()}>{busy ? t.lookingUp : t.lookup}</button>
      </form>
    </section>}
  </>;
}
