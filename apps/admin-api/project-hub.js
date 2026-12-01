'use strict';
// Project Hub: explicit evidence recording, not automatic verification.
const CORES = [["INF-P0","01","生产服务器",["INF-01","INF-02","INF-03","INF-04","INF-05","INF-06","INF-08"],"HTTPS 公网、API 与 Neon 连通，容器异常自动重启"],["AST-P0","02","存储发布管线",["AST-01","AST-02","AST-03","AST-06","AST-07","AST-09"],"审核后 5 分钟内转 WebP 并发布 R2，NAS 备份恢复实测"],["PRD-P0","04","SKU 与数据字典",["PRD-03","PRD-04","WEB-04","SCM-09"],"内部 ID 不变、SKU 唯一、SEO Slug 独立；配置、价格、库存真实联动"],["VIS-P0","03","核心车型素材",["VIS-05","VIS-06","VIS-07","VIS-08","VIS-09","VIS-10"],"实车结构与 LOGO 核对，核心透明图及特写达到约定 4K 交付"],["WEB-P0","05","首页与商品详情",["WEB-01","WEB-02","WEB-04","WEB-05","WEB-09","WEB-10"],"PC/移动及德语实测，真实 EUR 算价与配置切换"],["CMS-P0","13","装修发布回滚",["CMS-01","CMS-02","CMS-03","CMS-08","CMS-09","CMS-11","CMS-12"],"生产域名发布目标 30 秒内生效，回滚及缓存刷新实测"]];
function failure(message,statusCode=400){return Object.assign(new Error(message),{statusCode});}
function bounded(value,max,label,required=false){
 if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw failure(label+'无效');
 return value.trim();
}
function planUpdate(row,body,actor){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['revision','stage','blocker','evidence','environment','paused'].includes(k)))throw failure('请求字段无效');
 if(!Number.isInteger(body.revision)||body.revision!==row.revision)throw failure('记录已更新，请刷新后重试',409);
 const stage=body.stage===undefined?row.stage:body.stage;
 if(!Number.isInteger(stage)||stage<0||stage>4||stage>row.stage+1)throw failure('状态不可跳级');
 const blocker=body.blocker===undefined?row.blocker:bounded(body.blocker,1000,'阻断原因');
 if(body.paused!==undefined&&typeof body.paused!=='boolean')throw failure('暂缓状态无效');
 const paused=body.paused??row.paused;
 if(stage===4&&(paused||blocker))throw failure('已验收事项出现阻断或暂缓时，须回退状态并记录原因');
 const changed=stage!==row.stage||paused!==row.paused;
 if(stage>row.stage&&(paused||blocker))throw failure('存在阻断或暂缓，不能推进');
 const environment=body.environment;
 if(stage>row.stage&&stage===4&&environment!==(row.kind==='software'?'production':'business'))throw failure('须确认对应正式验收环境');
 const evidence=changed?bounded(body.evidence,4000,'验收证据或变更原因',true):'';
 const entry=changed?{from:row.stage,to:stage,paused,environment:stage>row.stage&&stage===4?environment:null,note:evidence,actor}:null;
 return {stage,blocker,paused,entry};
}
function registerProjectHubRoutes(app,pool){
 const guard=(req,reply)=>['admin','viewer'].includes(req.user?.role)?true:(reply.code(403).send({error:'仅内部账号可查看'}),false);
 app.get('/api/project-hub',async(req,reply)=>{
  if(!guard(req,reply))return;
  if(!pool)return reply.code(503).send({error:'项目管理数据库不可用'});
  const {rows}=await pool.query('SELECT * FROM project_hub_issues ORDER BY module_id,issue_code');
  return {issues:rows,cores:CORES};
 });
 app.patch('/api/project-hub/:code',{bodyLimit:16384},async(req,reply)=>{
  if(req.user?.role!=='admin')return reply.code(403).send({error:'仅管理员可修改'});
  if(!pool)return reply.code(503).send({error:'项目管理数据库不可用'});
  const {rows}=await pool.query('SELECT * FROM project_hub_issues WHERE issue_code=$1',[req.params.code]);
  if(!rows.length)return reply.code(404).send({error:'事项不存在'});
  let next;
  try{next=planUpdate(rows[0],req.body,req.user.username||String(req.user.id));}catch(e){return reply.code(e.statusCode||400).send({error:e.message});}
  const result=await pool.query(`UPDATE project_hub_issues SET stage=$1,blocker=$2,paused=$3,
   evidence=CASE WHEN $4::jsonb IS NULL THEN evidence ELSE evidence || jsonb_build_array($4::jsonb || jsonb_build_object('recorded_at',now())) END,
   last_verified_at=CASE WHEN $1=4 AND stage<>4 THEN now() WHEN $1<4 THEN NULL ELSE last_verified_at END,
   revision=revision+1,updated_at=now() WHERE issue_code=$5 AND revision=$6 RETURNING *`,
   [next.stage,next.blocker,next.paused,next.entry?JSON.stringify(next.entry):null,req.params.code,req.body.revision]);
  if(!result.rowCount)return reply.code(409).send({error:'记录已更新，请刷新后重试'});
  return result.rows[0];
 });
 if(pool)app.addHook('onClose',async()=>{await pool.end();});
}
module.exports={registerProjectHubRoutes,planUpdate,CORES};
