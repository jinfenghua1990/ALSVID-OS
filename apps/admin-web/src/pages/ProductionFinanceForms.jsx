import React, { useRef, useState } from 'react';
import { api } from '../api.js';
import { uuidv7 } from '../uuidv7.js';

const today = () => new Date().toISOString().slice(0, 10);

// 生产订单付款/发票登记：复用既有接口与幂等 id，累计超额由后端拦截。
export default function ProductionFinanceForms({ orderId, finance, user, onChanged }) {
  const [pay, setPay] = useState({ paidOn: today(), payerType: '对公', payerAccount: '', payee: '', amount: '', voucherType: '', note: '' });
  const [inv, setInv] = useState({ status: '已开票', issuedOn: today(), invoiceNumber: '', amount: '', note: '' });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const ids = useRef({});
  if (user?.role !== 'admin') return <p className="hint">付款与发票登记仅管理员可操作。</p>;
  const submit = async (kind) => {
    if (busy) return;
    const form = kind === 'pay' ? pay : inv;
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(form.amount).trim()) || Number(form.amount) <= 0) { setError('金额须为大于 0 的数字（最多两位小数）'); return; }
    if (kind === 'pay' && !form.payee.trim()) { setError('请填写收款方'); return; }
    if (kind === 'inv' && !form.invoiceNumber.trim()) { setError('请填写发票号码'); return; }
    if (!window.confirm(kind === 'pay'
      ? `登记付款 ${finance?.currency || ''} ${Number(form.amount).toFixed(2)} 给「${form.payee}」？累计付款超过采购总额将被拦截。`
      : `登记发票 ${form.invoiceNumber}，金额 ${finance?.currency || ''} ${Number(form.amount).toFixed(2)}？累计开票超过采购总额将被拦截。`)) return;
    setBusy(kind); setError(''); setNotice('');
    ids.current[kind] = ids.current[kind] || uuidv7();
    try {
      if (kind === 'pay') await api.createProductionPayment(orderId, { id: ids.current[kind], ...form });
      else await api.createProductionInvoice(orderId, { id: ids.current[kind], ...form });
      ids.current[kind] = '';
      setNotice(kind === 'pay' ? '付款已登记，汇总已刷新。' : '发票已登记，汇总已刷新。');
      if (kind === 'pay') setPay({ ...pay, amount: '', note: '' }); else setInv({ ...inv, invoiceNumber: '', amount: '', note: '' });
      await onChanged?.();
    } catch (e) { setError(e.message || '登记失败'); }
    finally { setBusy(''); }
  };
  return <div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {notice && <p className="hint" role="status">{notice}</p>}
    <div className="form-grid mt12">
      <label>付款日期<input type="date" value={pay.paidOn} onChange={e => setPay({ ...pay, paidOn: e.target.value })} /></label>
      <label>付款主体<select value={pay.payerType} onChange={e => setPay({ ...pay, payerType: e.target.value })}><option>对公</option><option>个人</option></select></label>
      <label>收款方 *<input maxLength={120} value={pay.payee} onChange={e => setPay({ ...pay, payee: e.target.value })} /></label>
      <label>付款金额 *<input type="number" min="0.01" step="0.01" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></label>
      <label>凭证类型<select value={pay.voucherType} onChange={e => setPay({ ...pay, voucherType: e.target.value })}><option value="">无</option><option>银行回单</option><option>银行流水</option><option>转账截图</option></select></label>
      <div><button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => submit('pay')}>{busy === 'pay' ? '登记中…' : '登记付款'}</button></div>
      <label>开票日期<input type="date" value={inv.issuedOn} onChange={e => setInv({ ...inv, issuedOn: e.target.value })} /></label>
      <label>发票号码 *<input maxLength={120} value={inv.invoiceNumber} onChange={e => setInv({ ...inv, invoiceNumber: e.target.value })} /></label>
      <label>发票金额 *<input type="number" min="0.01" step="0.01" value={inv.amount} onChange={e => setInv({ ...inv, amount: e.target.value })} /></label>
      <div><button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => submit('inv')}>{busy === 'inv' ? '登记中…' : '登记发票'}</button></div>
    </div>
    {(finance?.payments?.length > 0 || finance?.invoices?.length > 0) && <div className="mt12">
      {(finance.payments || []).map(p => <p key={p.id} className="hint">付款 {p.paidOn} · {finance.currency} {p.amount} · {p.payee} · {p.status}</p>)}
      {(finance.invoices || []).map(i => <p key={i.id} className="hint">发票 {i.invoiceNumber || '—'} · {i.issuedOn || '—'} · {finance.currency} {i.amount} · {i.status}</p>)}
    </div>}
  </div>;
}
