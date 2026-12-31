'use strict';
const {createHmac,timingSafeEqual,randomBytes}=require('node:crypto');
const locales=['zh','en','de'],devices=['desktop','mobile'],contexts=['home','product','cart'];
const slots=contexts.flatMap(context=>locales.flatMap(locale=>devices.map(device=>({locale,device,context}))));
const matchesSlot=ticket=>slots.some(slot=>slot.locale===ticket.locale&&slot.device===ticket.device&&slot.context===ticket.context);
const secret=()=>String(process.env.ALSVID_PREVIEW_SECRET||'').trim();
function fail(message,statusCode=409){throw Object.assign(new Error(message),{statusCode})}
function signature(body){if(Buffer.byteLength(secret())<32)fail('预览密钥尚未配置',503);return createHmac('sha256',secret()).update('shell-review:'+body).digest('base64url')}
function sign(value){const body=Buffer.from(JSON.stringify(value)).toString('base64url');return body+'.'+signature(body)}
function verify(token,type){
 if(typeof token!=='string'||token.length>4096)fail('预览凭证无效');
 const parts=token.split('.');if(parts.length!==2)fail('预览凭证无效');
 const [body,sig]=parts,a=Buffer.from(sig),b=Buffer.from(signature(body));
 if(a.length!==b.length||!timingSafeEqual(a,b))fail('预览凭证无效');
 let value;try{value=JSON.parse(Buffer.from(body,'base64url').toString())}catch{fail('预览凭证无效')}
 if(value?.type!==type||!Number.isSafeInteger(value.exp)||Date.now()>=value.exp)fail('预览凭证失效，请重新检查');
 return value;
}
function scope(page,actor){
 if(!page||page.pageType!=='shared_module'||!['/site-shell/announcement','/site-shell/header','/site-shell/footer'].includes(page.path)||!['active','disabled'].includes(page.status)||!page.draft?.siteShell||!locales.includes(page.locale)||!Number.isSafeInteger(page.revision)||!actor)fail('该模块没有可发布的公共草稿');
 return {id:page.id,path:page.path,revision:page.revision,sourceLocale:page.locale,actor:String(actor)};
}
function same(a,b){return ['id','path','revision','sourceLocale','actor'].every(k=>a[k]===b[k])}
function start(page,actor){
 const target=scope(page,actor),session=randomBytes(16).toString('hex'),exp=Date.now()+30*60*1000;
 return {session,revision:target.revision,slots:slots.map(slot=>({...slot,token:sign({...target,...slot,session,exp,type:'preview'}),draft:slot.locale===target.sourceLocale}))};
}
function read(token){const value=verify(token,'preview');if(!matchesSlot(value))fail('预览类型无效');return value}
function rendered(ticket,page){
 if(!matchesSlot(ticket)||!same(ticket,scope(page,ticket.actor)))fail('草稿已修改，请重新开始预览');
 return sign({...ticket,type:'rendered'});
}
function requireReviewedRelease(page,actor,input={}){
 if(['/site-shell/announcement','/site-shell/header','/site-shell/footer'].includes(page.path)&&!actor)fail('公共模块须由管理员发布');
 return actor?approve(page,actor,input.session,input.receipts,input.directPublish===true):null;
}
function approve(page,actor,session,receipts,direct=false){
 const target=scope(page,actor);
 if(direct)return{direct:true,slots:[]};
 if(typeof session!=='string'||!Array.isArray(receipts)||receipts.length!==slots.length)fail('必须确认首页、商品详情与购物车的全部十八项预览');
 const seen=new Set();
 for(const token of receipts){const t=verify(token,'rendered');
  if(t.session!==session||!same(t,target)||!matchesSlot(t))fail('预览与当前草稿或账号不匹配');
  seen.add(t.context+':'+t.locale+':'+t.device);
 }
 if(seen.size!==slots.length)fail('每个页面、语言和设备都必须独立确认');
 return {session,slots:[...seen]};
}
module.exports={start,read,rendered,approve,requireReviewedRelease};
