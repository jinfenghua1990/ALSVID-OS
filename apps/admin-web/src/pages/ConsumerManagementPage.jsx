import React, { useEffect, useState } from 'react';
import { portalRequest, requestStatus, serviceStatus } from './PortalPage.jsx';

const statusNames = {
  submitted:'待报价',quoted:'待确认报价',accepted:'已接受报价',allocated:'已配货',partially_paid:'部分付款',paid:'已付款',partially_shipped:'部分发货',shipped:'已发货',delivered:'已签收',declined:'已拒绝',cancelled:'已取消',
  pending:'待确认',confirmed:'已确认',completed:'已完成'
};
const eventNames = {
  order_submitted:'订单申请',order_claimed:'访客订单认领',order_status:'订单状态',store_appointment_status:'预约状态',store_appointment_submitted:'预约提交',store_appointment_claimed:'访客预约认领',
  vehicle_request_submitted:'车辆授权申请',vehicle_request_status:'车辆授权状态',
  service_request_submitted:'售后申请',service_request_status:'售后状态'
};
const methodNames={password:'密码',email_code:'邮箱验证码'};
const time=value=>value?new Date(value).toLocaleString('zh-CN'):'—';
const display=value=>value===null||value===undefined||value===''?'—':value;
const status=value=>statusNames[value]||display(value);
const currency=(minor,code)=>{try{return new Intl.NumberFormat('zh-CN',{style:'currency',currency:/^[A-Z]{3}$/.test(code||'')?code:'EUR'}).format(Number(minor)/100)}catch{return `${code||''} ${(Number(minor)/100).toFixed(2)}`}};
const rowTag=enabled=><span className={'tag '+(enabled?'on':'off')}>{enabled?'启用':'停用'}</span>;

function DetailTable({rows,columns,empty='暂无关联记录',limit}){
  return <div className="table-scroll"><table className="table"><thead><tr>{columns.map(([title])=><th key={title}>{title}</th>)}</tr></thead><tbody>
    {rows.map(row=><tr key={row.id}>{columns.map(([title,render])=><td key={title}>{render(row)}</td>)}</tr>)}
    {!rows.length&&<tr><td colSpan={columns.length} className="hint">{empty}</td></tr>}
  </tbody></table>{rows.length===limit&&<p className="hint">仅显示最近 {limit} 条或前 {limit} 条记录；完整业务数据请到对应业务模块查看。</p>}</div>;
}

const detailTabs=[['overview','基本资料'],['orders','官网订单'],['vehicles','车辆与授权'],['appointments','试骑／到店预约'],['services','售后服务'],['notifications','站内通知'],['communications','邮件与聊天']];

export default function ConsumerManagementPage({user,active=true}){
  const [search,setSearch]=useState(''),[q,setQ]=useState(''),[filter,setFilter]=useState('all'),[page,setPage]=useState(1),[revision,setRevision]=useState(0);
  const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [selected,setSelected]=useState(null),[detail,setDetail]=useState(null),[tab,setTab]=useState('overview'),[detailError,setDetailError]=useState(''),[detailLoading,setDetailLoading]=useState(false);
  const [busy,setBusy]=useState(false),[reset,setReset]=useState(false),[password,setPassword]=useState(''),[message,setMessage]=useState('');
  const refresh=()=>setRevision(n=>n+1);
  useEffect(()=>{
    if(!active||user?.role!=='admin')return;
    let current=true;setLoading(true);setError('');
    const params=new URLSearchParams({page:String(page),q,status:filter});
    portalRequest('/api/consumer-management/accounts?'+params).then(result=>{if(current)setData(result)}).catch(e=>{if(current)setError(e.message)}).finally(()=>{if(current)setLoading(false)});
    return ()=>{current=false};
  },[active,user?.role,page,q,filter,revision]);
  useEffect(()=>{
    if(!active||!selected||user?.role!=='admin')return;
    let current=true;setDetailLoading(true);setDetailError('');
    portalRequest('/api/consumer-management/accounts/'+encodeURIComponent(selected)).then(result=>{if(current)setDetail(result)}).catch(e=>{if(current){setDetail(null);setDetailError(e.message)}}).finally(()=>{if(current)setDetailLoading(false)});
    return ()=>{current=false};
  },[active,user?.role,selected,revision]);
  if(user?.role!=='admin')return <div className="card">仅管理员可查看消费者资料。</div>;
  const open=id=>{setDetail(null);setSelected(id);setTab('overview');setDetailError('');setMessage('');setReset(false);setPassword('')};
  const close=()=>{setSelected(null);setDetail(null);setMessage('');setReset(false);setPassword('')};
  const change=async(fn,success)=>{
    setBusy(true);setDetailError('');setMessage('');
    try{await fn();setMessage(success);setReset(false);setPassword('');refresh()}
    catch(e){setDetailError(e.message)}finally{setBusy(false)}
  };
  const stats=data?.stats,account=detail?.account;
  const totalPages=Math.max(1,Math.ceil((stats?.filtered||0)/(data?.pageSize||50)));
  const collection=detail||{};
  return <div className="page">
    <header className="prod-head"><div><div className="prod-head__eyebrow">B2C CUSTOMERS</div><h2>消费者管理</h2><p className="hint">注册自动建档；订单/车辆/售后按账号关联。</p></div>
      <button type="button" className="btn" onClick={refresh} disabled={loading||busy}>刷新</button></header>
    <div className="padmin-stats">
      {[['官网注册客户',stats?.total],['启用账号',stats?.enabled],['停用账号',stats?stats.total-stats.enabled:null],['最近24小时注册',stats?.newToday]].map(([label,value])=><div className="padmin-stat" key={label}><span>{label}</span><strong>{display(value)}</strong></div>)}
    </div>
    <section className="card">
      <form className="row" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1);refresh()}}>
        <label className="field">搜索<input type="search" value={search} maxLength={254} placeholder="注册邮箱／收件人／电话" onChange={e=>setSearch(e.target.value)}/></label>
        <label className="field">账号状态<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}><option value="all">全部</option><option value="enabled">启用</option><option value="disabled">停用</option></select></label>
        <button className="btn primary" type="submit">查询</button>
        <span className="hint">{stats?('共 '+stats.filtered+' 个结果'):'—'}</span>
      </form>
      {error&&<p className="error-text" role="alert">{error}</p>}
      {loading?<p role="status">正在读取消费者资料…</p>:!error&&<div className="table-scroll"><table className="table">
        <thead><tr>{['注册邮箱','客户名称／电话','国家／城市','注册时间','邮箱验证','最近登录','订单','车辆','预约','售后','状态','操作'].map(text=><th key={text}>{text}</th>)}</tr></thead>
        <tbody>{(data?.items||[]).map(a=><tr key={a.id} onDoubleClick={()=>open(a.id)}>
          <td><strong>{a.email}</strong></td><td><div className="cell-stack"><span>{display(a.name)}</span><small className="hint">{display(a.phone)}</small></div></td>
          <td>{[a.country,a.city].filter(Boolean).join(' / ')||'—'}</td><td>{time(a.registeredAt)}</td>
          <td><span className="tag on">已验证</span></td><td><div className="cell-stack"><span>{a.lastLoginAt?time(a.lastLoginAt):'未记录'}</span><small className="hint">{methodNames[a.lastLoginMethod]||''}</small></div></td>
          <td>{a.orderCount}</td><td>{a.vehicleCount}</td><td>{a.appointmentCount}</td><td>{a.serviceCount}</td><td>{rowTag(a.enabled)}</td><td><button type="button" className="btn small" onClick={()=>open(a.id)}>客户详情</button></td>
        </tr>)}
        {!data?.items?.length&&<tr><td colSpan={12} className="hint">暂无注册消费者</td></tr>}</tbody></table></div>}
      <div className="row"><button type="button" className="btn small" disabled={page===1||loading} onClick={()=>setPage(p=>p-1)}>上一页</button><span className="hint">第 {page} / {totalPages} 页</span><button type="button" className="btn small" disabled={page>=totalPages||loading} onClick={()=>setPage(p=>p+1)}>下一页</button></div>
    </section>
    {selected&&<section className="card">
      <div className="prod-head"><div><h2>{account?.email||'消费者详情'}</h2><p className="hint">客户详情／{detailTabs.find(([id])=>id===tab)?.[1]}</p></div><button type="button" className="btn" disabled={busy} onClick={close}>关闭详情</button></div>
      {detailError&&<p className="error-text" role="alert">{detailError}</p>}{message&&<p className="hint" role="status">{message}</p>}
      {detailLoading?<p role="status">正在读取客户详情…</p>:account&&<>
        <div className="row">{rowTag(account.enabled)}{account.emailVerifiedAt?<span className="tag on">邮箱已验证</span>:<span className="tag off">邮箱未验证</span>}
          <button type="button" className="btn small" disabled={busy} onClick={()=>{if(account.enabled&&!window.confirm('停用后该客户将无法登录，是否继续？'))return;change(()=>portalRequest('/api/portal-management/accounts/'+encodeURIComponent(account.id),'PATCH',{enabled:!account.enabled}),'账号状态已更新')}}>{account.enabled?'停用账号':'启用账号'}</button>
          <button type="button" className="btn small" disabled={busy} onClick={()=>{setReset(!reset);setPassword('')}}>重置密码</button>
        </div>
        {reset&&<form className="row" onSubmit={e=>{e.preventDefault();if(!window.confirm('重置密码将使该客户的现有登录会话失效，确定继续？'))return;change(()=>portalRequest('/api/portal-management/accounts/'+encodeURIComponent(account.id)+'/password','POST',{newPassword:password}),'密码已重置，原有会话已失效。')}}>
          <label className="field">新密码（8–20位，包含字母和数字）<input type="password" minLength={8} maxLength={20} pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,20}" autoComplete="new-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
          <button className="btn primary" disabled={busy}>确认重置</button><button type="button" className="btn" disabled={busy} onClick={()=>{setReset(false);setPassword('')}}>取消</button>
        </form>}
        <nav className="padmin-nav" aria-label="消费者详情">{detailTabs.map(([id,label])=><button key={id} type="button" className={id===tab?'is-active':''} aria-pressed={id===tab} onClick={()=>setTab(id)}>{label}</button>)}</nav>
        {tab==='overview'&&<>
          <div className="table-scroll"><table className="table"><tbody>
            {[['客户编号',account.id],['注册邮箱',account.email],['注册时间',time(account.registeredAt)],['邮箱验证时间',time(account.emailVerifiedAt)],['最近登录',account.lastLoginAt?time(account.lastLoginAt):'未记录'],['登录方式',methodNames[account.lastLoginMethod]||'未记录'],['联系人（来自收货地址）',display(account.name)],['电话（来自收货地址）',display(account.phone)],['国家／城市',[account.country,account.city].filter(Boolean).join(' / ')||'—']].map(([label,value])=><tr key={label}><th>{label}</th><td>{value}</td></tr>)}
          </tbody></table></div><h3>收货／账单地址</h3>
          <DetailTable rows={collection.addresses} limit={detail.detailLimit} columns={[[ '联系人',r=>display(r.name)],['电话',r=>display(r.phone)],['地址',r=>[r.country,r.postalCode,r.region,r.city,r.addressLine1,r.addressLine2].filter(Boolean).join(' ')],['类型',r=>({shipping:'收货',billing:'账单',both:'收货及账单'})[r.addressType]||r.addressType],['默认',r=>r.isDefault?'是':'—']]}/>
        </>}
        {tab==='orders'&&<DetailTable rows={collection.orders} limit={detail.detailLimit} columns={[[ '订单编号',r=>r.id],['状态',r=>status(r.status)],['商品小计（未含运费税费）',r=>currency(r.subtotalMinor,r.currency)],['提交时间',r=>time(r.createdAt)]]}/>}
        {tab==='vehicles'&&<><h3>已授权车辆</h3><DetailTable rows={collection.vehicles} limit={detail.detailLimit} columns={[[ 'VIN',r=>r.vin],['车型',r=>r.model],['生产时间',r=>time(r.producedAt)]]}/><h3>车辆授权申请</h3><DetailTable rows={collection.vehicleRequests} limit={detail.detailLimit} columns={[[ 'VIN',r=>r.vin],['审核状态',r=>requestStatus[r.status]||r.status],['申请时间',r=>time(r.createdAt)],['审核时间',r=>time(r.reviewedAt)]]}/></>}
        {tab==='appointments'&&<DetailTable rows={collection.appointments} limit={detail.detailLimit} columns={[[ '预约类型',r=>r.purpose==='test_ride'?'试骑':'到店'],['门店',r=>r.locationName],['车型',r=>display(r.model)],['语言',r=>r.locale],['状态',r=>status(r.status)],['预约时间',r=>time(r.startsAt)],['提交时间',r=>time(r.createdAt)]]}/>}
        {tab==='services'&&<DetailTable rows={collection.services} limit={detail.detailLimit} columns={[[ 'VIN',r=>r.vin],['问题说明',r=>r.description],['受理状态',r=>serviceStatus[r.status]||r.status],['工单号',r=>display(r.workOrderNo)],['维修状态',r=>display(r.repairStatus)],['客服回复',r=>display(r.replyNote)],['提交时间',r=>time(r.createdAt)]]}/>}
        {tab==='notifications'&&<DetailTable rows={collection.notifications} limit={detail.detailLimit} columns={[[ '通知类型',r=>eventNames[r.eventType]||r.eventType],['关联编号',r=>display(r.referenceId)],['状态',r=>status(r.currentStatus)],['发送时间',r=>time(r.createdAt)],['阅读时间',r=>time(r.readAt)]]}/>}
        {tab==='communications'&&<p className="hint">聊天/邮件未接入，接入后按账号关联。</p>}
      </>}
    </section>}
  </div>;
}
