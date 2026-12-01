import React,{useEffect,useMemo,useState} from 'react';
import {api} from '../api.js';
import './project-hub.css';
const MODULES=['项目总控','基础设施','素材存储','品牌 VIS','产品研发','官网商城','Admin','采购交付','消费者','经销商','商标公司','财务合规','市场售后','发布验收'];
const stages={software:['待核实','框架定稿','代码完成','本地通过','生产验收'],business:['待核实','方案确认','资料/执行完成','结果核对','业务验收']};
const stamp=v=>v?new Date(v).toLocaleString('zh-CN'):'—';
export default function ProjectHubPage({user}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[module,setModule]=useState('00'),[filter,setFilter]=useState(''),[priority,setPriority]=useState(''),[coreFilter,setCoreFilter]=useState(null),[editing,setEditing]=useState(null),[form,setForm]=useState(null);
 const reload=async()=>{setBusy(true);setError('');try{setData(await api.projectHub());}catch(e){setError(e.message);}finally{setBusy(false);}};
 useEffect(()=>{reload();},[]);
 const issues=data?.issues||[];
 const visible=useMemo(()=>issues.filter(i=>(module==='00'||i.module_id===module)&&(!coreFilter||coreFilter.includes(i.issue_code))&&(!priority||i.priority===priority)&&(!filter||[i.issue_code,i.title,i.blocker].join(' ').toLowerCase().includes(filter.toLowerCase()))),[issues,module,filter,priority,coreFilter]);
 const edit=i=>{setEditing(i);setForm({stage:i.stage,blocker:i.blocker,paused:i.paused,evidence:'',environment:''});setError('');};
 const save=async e=>{e.preventDefault();if(!editing||busy)return;setBusy(true);setError('');try{const updated=await api.updateProjectIssue(editing.issue_code,{...form,revision:editing.revision});setData(d=>({...d,issues:d.issues.map(i=>i.issue_code===updated.issue_code?updated:i)}));setEditing(null);setForm(null);}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <section className="ph"><header className="ph-head"><div><h2>项目管理中心</h2><p className="hint">四级验收 · 证据驱动 · 台账非自动测试报告</p></div><button className="btn" disabled={busy} onClick={reload}>刷新台账</button></header>
 {error&&<p role="alert" className="error-text">{error}</p>}{!data&&<p className="hint">{busy?'加载中…':'尚无可用数据，请检查迁移和连接后刷新'}</p>}
 {data&&<><div className="ph-stats">{[['总事项',issues.length],['P0',issues.filter(i=>i.priority==='P0').length],['已记录验收',issues.filter(i=>i.stage===4).length],['阻断/暂缓',issues.filter(i=>i.blocker||i.paused).length]].map(([k,v])=><div key={k}><strong>{v}</strong><span>{k}</span></div>)}</div>
 {module==='00'&&<div className="ph-core">{data.cores.map(([code,id,title,links,dod])=>{const linked=issues.filter(i=>links.includes(i.issue_code));return <div key={code}><button className="btn" onClick={()=>{setModule('00');setCoreFilter(links);setPriority('');setFilter('');}}>{code} · {title}</button><p>{dod}</p><small>已记录验收 {linked.filter(i=>i.stage===4&&!i.blocker&&!i.paused).length}/{links.length} · {links.join(' / ')}</small></div>;})}</div>}
 <div className="ph-body"><nav aria-label="项目模块">{MODULES.map((name,i)=>{const id=String(i).padStart(2,'0');return <button className={'side__item'+(module===id?' is-active':'')} key={id} onClick={()=>{setModule(id);setCoreFilter(null);setFilter('');setPriority('');}}>{id} · {name}</button>;})}</nav>
 <div className="ph-list"><div className="ph-filters"><input aria-label="搜索事项" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="搜索编号、事项、阻断"/><select aria-label="优先级" value={priority} onChange={e=>setPriority(e.target.value)}><option value="">全部优先级</option>{['P0','P1','P2'].map(p=><option key={p}>{p}</option>)}</select>{coreFilter&&<button className="btn" onClick={()=>setCoreFilter(null)}>清除 P0 聚合筛选</button>}<span className="hint">{visible.length} 项</span></div>
 <div className="ph-scroll"><table><thead><tr>{['编号','事项','优先级','当前状态','阻断','验收标准','最后验收','操作'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{visible.map(i=><tr key={i.issue_code}><td>{i.issue_code}</td><td>{i.title}<small>{i.initial_note}</small></td><td>{i.priority}</td><td>{i.paused?'暂缓 · ':''}{stages[i.kind][i.stage]}</td><td>{i.blocker||'—'}</td><td>{i.dod}</td><td>{stamp(i.last_verified_at)}</td><td><button className="btn" onClick={()=>edit(i)}>{user?.role==='admin'?'编辑':'查看'}</button></td></tr>)}</tbody></table>{!visible.length&&<p className="hint">无匹配事项</p>}</div></div></div>
 {editing&&<div className="ph-edit"><form onSubmit={save}><header className="ph-head"><h3>{editing.issue_code} · {editing.title}</h3><button type="button" className="btn" disabled={busy} onClick={()=>{setEditing(null);setForm(null);}}>关闭</button></header><p>{editing.dod}</p><fieldset disabled={busy||user?.role!=='admin'}>
 <label>状态<select value={form.stage} onChange={e=>setForm(f=>({...f,stage:Number(e.target.value),environment:''}))}>{stages[editing.kind].map((label,i)=><option key={i} value={i} disabled={i>editing.stage+1}>{label}</option>)}</select></label>
 <label>阻断原因<textarea maxLength={1000} value={form.blocker} onChange={e=>setForm(f=>({...f,blocker:e.target.value}))}/></label><label><input type="checkbox" checked={form.paused} onChange={e=>setForm(f=>({...f,paused:e.target.checked}))}/> 暂缓</label>
 <label>验收证据 / 状态变更原因<textarea required={form.stage!==editing.stage||form.paused!==editing.paused} maxLength={4000} value={form.evidence} placeholder="记录实际测试命令、SHA、网址或官方资料及结果；不得编造" onChange={e=>setForm(f=>({...f,evidence:e.target.value}))}/></label>
 {form.stage===4&&editing.stage!==4&&<label><input type="checkbox" required checked={Boolean(form.environment)} onChange={e=>setForm(f=>({...f,environment:e.target.checked?(editing.kind==='software'?'production':'business'):''}))}/> 确认已实际完成{editing.kind==='software'?'公网正式环境':'业务结果'}验收（人工记录，不代表自动核验）</label>}
 {user?.role==='admin'&&<button className="btn" type="submit">保存记录</button>}</fieldset>
 <h4>历史证据</h4>{editing.evidence?.length?editing.evidence.map((e,i)=><p key={i}>{stamp(e.recorded_at)} · {e.actor} · {e.from}→{e.to} · {e.note}</p>):<p className="hint">暂无验收证据</p>}
 </form></div>}</>}
 </section>;
}
