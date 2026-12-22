import React, { useEffect, useState } from 'react';

const emptyForm = { locationId: '', startsAt: '', endsAt: '', capacity: '1' };
const labels = { pending: '待确认', confirmed: '已确认', cancelled: '已取消', completed: '已完成' };
const dateTime = value => new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZoneName: 'short' }).format(new Date(value));

async function request(path, body) {
  const response = await fetch(path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || '预约操作失败');
  return result.data ?? result;
}

export default function DealerAppointmentsPanel() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const result = await request('/api/portal/dealer/center/store-appointments');
    setData(result);
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);

  const run = async action => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); await load(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const createSlot = async event => {
    event.preventDefault();
    const startsAt = new Date(form.startsAt), endsAt = new Date(form.endsAt);
    if (!form.locationId || !Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime())) {
      setError('请选择授权网点并填写有效的开始和结束时间。');
      return;
    }
    await run(async () => {
      await request('/api/portal/dealer/center/store-appointments/slots', {
        ...form,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        capacity: Number(form.capacity),
        membershipId: data.membershipId,
      });
      setForm(emptyForm);
    });
  };

  const changeStatus = (booking, status) => {
    if (status === 'cancelled' && !window.confirm('确定取消此预约？请先联系客户。')) return;
    void run(() => request(`/api/portal/dealer/center/store-appointments/${encodeURIComponent(booking.id)}/status`, {
      status, version: booking.version, membershipId: data.membershipId,
    }));
  };

  return <section className="card" style={{ marginBottom: 20 }}>
    <h2 id="portal-dealer-appointments">客户试骑预约</h2>
    <p className="hint">仅显示客户同意向所选经销商分享联系方式的预约。时间按当前浏览器时区处理。</p>
    {error && <p role="alert" className="error-text">{error}</p>}
    {!data ? <p>正在读取预约…</p> : <>
      <h3>开放时段</h3>
      {!data.locations.length ? <p>暂无已授权的试骑网点，无法开放时段。</p> : <form onSubmit={createSlot}>
        <fieldset disabled={busy} style={{ border: 0, padding: 0 }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <label>授权网点 <select required value={form.locationId} onChange={e => setForm({ ...form, locationId: e.target.value })}>
              <option value="">请选择</option>{data.locations.map(location => <option key={location.id} value={location.id}>{location.name} · {location.city}</option>)}
            </select></label>
            <label>开始时间 <input type="datetime-local" required value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} /></label>
            <label>结束时间 <input type="datetime-local" required value={form.endsAt} onChange={e => setForm({ ...form, endsAt: e.target.value })} /></label>
            <label>名额 <input type="number" min="1" max="20" required value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })} /></label>
            <button className="btn primary" disabled={busy}>开放时段</button>
          </div>
        </fieldset>
      </form>}
      <table className="table"><thead><tr><th>网点</th><th>时间</th><th>预约 / 容量</th><th>状态</th><th>操作</th></tr></thead><tbody>
        {data.slots.map(slot => <tr key={slot.id}><td>{slot.locationName}</td><td>{dateTime(slot.startsAt)} – {dateTime(slot.endsAt)}</td><td>{slot.booked} / {slot.capacity}</td><td>{slot.active ? '开放' : '已关闭'}</td><td>{slot.active && <button type="button" className="btn small" disabled={busy} onClick={() => void run(() => request(`/api/portal/dealer/center/store-appointments/slots/${encodeURIComponent(slot.id)}/close`, { membershipId: data.membershipId }))}>停止新预约</button>}</td></tr>)}
        {!data.slots.length && <tr><td colSpan="5">暂无时段记录。</td></tr>}
      </tbody></table>
      <h3>客户预约</h3>
      <table className="table"><thead><tr><th>状态</th><th>客户</th><th>预约类型</th><th>网点 / 时间</th><th>车型</th><th>操作</th></tr></thead><tbody>
        {data.bookings.map(booking => <tr key={booking.id}><td>{labels[booking.status] || booking.status}</td><td>{booking.name}<div>{booking.email}</div></td><td>{booking.purpose === 'test_ride' ? '试骑' : '到店咨询'}</td><td>{booking.locationName} · {dateTime(booking.startsAt)}</td><td>{booking.model || '—'}</td><td>{(booking.status === 'pending' ? ['confirmed', 'cancelled'] : booking.status === 'confirmed' ? ['completed', 'cancelled'] : []).map(status => <button key={status} type="button" className="btn small" disabled={busy} onClick={() => changeStatus(booking, status)}>{labels[status]}</button>)}</td></tr>)}
        {!data.bookings.length && <tr><td colSpan="6">暂无客户预约。</td></tr>}
      </tbody></table>
    </>}
  </section>;
}
