'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {planUpdate,CORES}=require('../project-hub');
const row={stage:0,revision:0,blocker:'',paused:false,kind:'software'};
test('sequential advancement requires evidence; no jump or stale write',()=>{
 assert.throws(()=>planUpdate(row,{revision:0,stage:2,evidence:'test'},'admin'),/跳级/);
 assert.throws(()=>planUpdate(row,{revision:1,stage:1,evidence:'test'},'admin'),/刷新/);
 assert.throws(()=>planUpdate(row,{revision:0,stage:1,evidence:' '},'admin'),/证据/);
 assert.equal(planUpdate(row,{revision:0,stage:1,evidence:'approved spec'},'admin').stage,1);
});
test('blocked or paused cannot advance; production vs business evidence',()=>{
 assert.throws(()=>planUpdate({...row,blocker:'missing'},{revision:0,stage:1,evidence:'test'},'admin'),/阻断/);
 assert.throws(()=>planUpdate({...row,paused:true},{revision:0,stage:1,evidence:'test'},'admin'),/暂缓/);
 assert.throws(()=>planUpdate({...row,stage:3},{revision:0,stage:4,evidence:'test',environment:'business'},'admin'),/环境/);
 assert.equal(planUpdate({...row,stage:3},{revision:0,stage:4,evidence:'verified URL and SHA',environment:'production'},'admin').entry.environment,'production');
 assert.equal(planUpdate({...row,stage:3,kind:'business'},{revision:0,stage:4,evidence:'official evidence',environment:'business'},'admin').stage,4);
 assert.throws(()=>planUpdate({...row,stage:4},{revision:0,stage:0},'admin'),/证据/);
});
test('six P0 groups',()=>assert.equal(CORES.length,6));

test('accepted issue cannot remain accepted with new blocker or pause',()=>{
 const accepted={...row,stage:4};
 assert.throws(()=>planUpdate(accepted,{revision:0,blocker:'regression'},'admin'),/回退/);
 assert.throws(()=>planUpdate(accepted,{revision:0,paused:true,evidence:'hold'},'admin'),/回退/);
 assert.equal(planUpdate(accepted,{revision:0,stage:3,blocker:'regression',evidence:'production regression'},'admin').stage,3);
});
