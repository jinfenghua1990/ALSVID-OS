// UNIT_TEST_NO_DATABASE
const test=require('node:test');const assert=require('node:assert');
const {aiDraft,feishuConfig,foldConversations}=require('../support-desk');
const {foldEntries}=require('../tech-support');
const {toCsv}=require('../finance-reports');
test('AI草稿不编价格',()=>{
 const d=aiDraft('A1多少钱?');assert.equal(d.intent,'price');assert.match(d.draft,/待填/);
 const de=aiDraft('Wie viel kostet das? Preis bitte');assert.equal(de.lang,'de');
});
test('飞书配置只报状态不露凭据',()=>{
 const c=feishuConfig({FEISHU_WEBHOOK_URL:'https://secret.example/x'});
 assert.equal(c.webhook,true);assert.equal(JSON.stringify(c).includes('secret'),false);
});
test('会话折叠',()=>{
 const ev=[{action:'support.conv.create',after_json:{id:'abc12345-x',source:'visitor',text:'hi'},created_at:'2026-12-31'},
 {action:'support.conv.reply',after_json:{id:'abc12345-x',from:'agent',text:'报价 [待填]'},created_at:'2026-12-31'},
 {action:'support.conv.status',after_json:{id:'abc12345-x',status:'closed'},created_at:'2026-12-31'}];
 const [c]=foldConversations(ev);assert.equal(c.status,'closed');assert.equal(c.messages.length,2);assert.equal(c.shortId,'abc12345');
});
test('技术条目折叠与CSV转义',()=>{
 const rows=foldEntries([{action:'tech.entry.save',actor:'a',after_json:{id:'1',model:'A1',title:'手册'},created_at:'x'},
 {action:'tech.entry.delete',after_json:{id:'1'},created_at:'y'}]);
 assert.equal(rows.length,0);
 assert.match(toCsv([{a:'x"y'}],[['a','A']]),/"x""y"/);
});
