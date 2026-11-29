'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '@/lib/alsvid-api';
import { ApiError, apiJson, postJson, putJson } from './account-api';
import { COMMON } from '@/lib/account-text';

type Address = {
  id: string; label: string; recipientName: string; company: string; vatId: string; phone: string;
  countryCode: string; postalCode: string; region: string; city: string; addressLine1: string;
  addressLine2: string; addressType: 'shipping' | 'billing' | 'both'; isDefault: boolean;
};
type Draft = Omit<Address, 'id'>;
const empty: Draft = { label: '', recipientName: '', company: '', vatId: '', phone: '', countryCode: '', postalCode: '', region: '', city: '', addressLine1: '', addressLine2: '', addressType: 'both', isDefault: false };
const copy = {
  de: { title:'Adressen', add:'Adresse hinzufügen', edit:'Bearbeiten', remove:'Löschen', save:'Adresse speichern', cancel:'Abbrechen', retry:'Erneut versuchen', loading:'Adressen werden geladen…', empty:'Noch keine gespeicherten Adressen.', label:'Bezeichnung', recipient:'Empfänger', company:'Unternehmen', vat:'USt-IdNr. / VAT ID', phone:'Telefon', country:'Ländercode (ISO, z. B. DE)', postal:'Postleitzahl', region:'Bundesland / Region', city:'Stadt', line1:'Straße und Hausnummer', line2:'Adresszusatz', type:'Verwendung', shipping:'Lieferadresse', billing:'Rechnungsadresse', both:'Lieferung und Rechnung', default:'Als Standardadresse festlegen', defaultTag:'Standard', saved:'Adresse gespeichert.', deleted:'Adresse gelöscht.', confirmDelete:'Diese Adresse löschen?', failed:'Die Adresse konnte nicht gespeichert werden.', loadFailed:'Adressen konnten nicht geladen werden.' },
  en: { title:'Addresses', add:'Add address', edit:'Edit', remove:'Delete', save:'Save address', cancel:'Cancel', retry:'Try again', loading:'Loading addresses…', empty:'No saved addresses yet.', label:'Label', recipient:'Recipient', company:'Company', vat:'VAT ID', phone:'Phone', country:'Country code (ISO, e.g. DE)', postal:'Postal code', region:'State / region', city:'City', line1:'Street address', line2:'Address line 2', type:'Use as', shipping:'Shipping address', billing:'Billing address', both:'Shipping and billing', default:'Set as default address', defaultTag:'Default', saved:'Address saved.', deleted:'Address deleted.', confirmDelete:'Delete this address?', failed:'The address could not be saved.', loadFailed:'Addresses could not be loaded.' },
  zh: { title:'收货地址', add:'新增地址', edit:'编辑', remove:'删除', save:'保存地址', cancel:'取消', retry:'重试', loading:'正在读取地址…', empty:'还没有保存的地址。', label:'地址名称', recipient:'收件人', company:'公司', vat:'VAT ID / 税号', phone:'电话', country:'国家代码（ISO，例如 DE）', postal:'邮政编码', region:'州 / 省 / 地区', city:'城市', line1:'街道及门牌号', line2:'地址补充', type:'地址用途', shipping:'收货地址', billing:'账单地址', both:'收货和账单', default:'设为默认地址', defaultTag:'默认', saved:'地址已保存。', deleted:'地址已删除。', confirmDelete:'确定删除此地址吗？', failed:'地址保存失败，请重试。', loadFailed:'地址读取失败，请重试。' },
} satisfies Record<Locale, Record<string, string>>;

const path = '/api/portal/consumer/addresses';

export function AddressesPanel({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [items, setItems] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setItems(await apiJson<Address[]>(path)); }
    catch { setError(t.loadFailed); }
    finally { setLoading(false); }
  }, [t.loadFailed]);
  useEffect(() => { void load(); }, [load]);

  const startNew = () => { setEditing('new'); setDraft({ ...empty }); setError(''); setNotice(''); };
  const startEdit = (item: Address) => {
    const { id, ...value } = item;
    setEditing(id); setDraft(value); setError(''); setNotice('');
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !editing) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (editing === 'new') await postJson(path, draft);
      else await putJson(`${path}/${encodeURIComponent(editing)}`, draft);
      setEditing(null); setNotice(t.saved); await load();
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status < 500 ? cause.message : t.failed);
    } finally { setBusy(false); }
  };
  const remove = async (item: Address) => {
    if (busy || !window.confirm(t.confirmDelete)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiJson(`${path}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setNotice(t.deleted); await load();
    } catch { setError(t.failed); }
    finally { setBusy(false); }
  };
  const textField = (key: Exclude<keyof Draft, 'isDefault' | 'addressType'>, label: string, required = false, maxLength = 240) => (
    <label key={key}>{label}<input autoComplete={key === 'recipientName' ? 'name' : key === 'phone' ? 'tel' : key === 'countryCode' ? 'country' : key === 'postalCode' ? 'postal-code' : key === 'city' ? 'address-level2' : key === 'region' ? 'address-level1' : key === 'addressLine1' ? 'street-address' : 'off'} required={required} maxLength={maxLength} value={draft[key]} onChange={event => setDraft(value => ({ ...value, [key]: event.target.value }))} /></label>
  );

  return <section className="account-panel" aria-labelledby="addresses-title">
    <h2 id="addresses-title">{t.title}</h2>
    {notice && <p className="account-success" role="status">{notice}</p>}
    {error && <p className="account-error" role="alert">{error}{!editing && <button type="button" onClick={() => void load()}>{t.retry}</button>}</p>}
    {loading ? <p className="account-muted" role="status">{t.loading}</p> : <>
      {!editing && <button className="button" type="button" onClick={startNew}>{t.add}</button>}
      {editing && <form className="account-form" onSubmit={save}>
        {textField('label', t.label, false, 80)}
        {textField('recipientName', t.recipient, true, 120)}
        {textField('company', t.company, false, 160)}
        {textField('vatId', t.vat, false, 80)}
        {textField('phone', t.phone, false, 80)}
        {textField('countryCode', t.country, true, 2)}
        {textField('postalCode', t.postal, false, 32)}
        {textField('region', t.region, false, 120)}
        {textField('city', t.city, true, 120)}
        {textField('addressLine1', t.line1, true)}
        {textField('addressLine2', t.line2)}
        <label>{t.type}<select value={draft.addressType} onChange={event => setDraft(value => ({ ...value, addressType: event.target.value as Draft['addressType'] }))}><option value="both">{t.both}</option><option value="shipping">{t.shipping}</option><option value="billing">{t.billing}</option></select></label>
        <label><input type="checkbox" checked={draft.isDefault} onChange={event => setDraft(value => ({ ...value, isDefault: event.target.checked }))} />{t.default}</label>
        <div className="row"><button className="button" type="submit" disabled={busy}>{busy ? COMMON.submitting[locale] : t.save}</button><button className="account-ghost" type="button" disabled={busy} onClick={() => setEditing(null)}>{t.cancel}</button></div>
      </form>}
      {!items.length && !editing && <p className="account-muted">{t.empty}</p>}
      <div className="account-address-list">{items.map(item => <article className="account-address" key={item.id}>
        <div><h3>{item.label || item.recipientName}{item.isDefault && <span className="tag">{t.defaultTag}</span>}</h3><p>{item.recipientName}{item.company ? ` · ${item.company}` : ''}</p>
          <p>{item.addressLine1}{item.addressLine2 ? `, ${item.addressLine2}` : ''}, {item.city}{item.region ? `, ${item.region}` : ''} {item.postalCode} · {item.countryCode}</p>
          {item.phone && <p>{item.phone}</p>}{item.vatId && <p>{item.vatId}</p>}
        </div>
        <div className="row"><button type="button" className="account-ghost" disabled={busy} onClick={() => startEdit(item)}>{t.edit}</button><button type="button" className="account-ghost" disabled={busy} onClick={() => void remove(item)}>{t.remove}</button></div>
      </article>)}</div>
    </>}
  </section>;
}
