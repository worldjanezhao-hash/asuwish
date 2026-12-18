const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname, '../wish-extension',name),'utf8');
const trigger = {addListener() {}};
function load(initial = {}) {
  const db = structuredClone(initial);
  let listen, release;
  const chrome = {
    alarms:{onAlarm:trigger},
    runtime:{id:'test',onInstalled:trigger,onStartup:trigger,
      onMessage:{addListener:fn=>listen=fn},getURL:()=> 'chrome-extension://test/'},
    storage:{local:{
      get:async keys=>structuredClone(Object.fromEntries([keys].flat().filter(k=>k in db).map(k=>[k,db[k]]))),
      set:async obj=>Object.assign(db,structuredClone(obj))
    }},
    tabs:{query:async()=>[{id:1,url:'https://www.goofish.com/item?id=555'}]},
    scripting:{executeScript:async()=>[{result:{scopeFound:true,title:'fixture',price:'99',itemId:'555'}}]}
  };
  const ctx=vm.createContext({
    chrome,URL,crypto:{randomUUID},
    setTimeout:(callback,ms)=>{assert.equal(ms,2500);release=callback;},
    importScripts:(...files)=>files.forEach(file=>vm.runInContext(source(file),ctx,{filename:file}))
  });
  vm.runInContext(source('background.js'),ctx);
  // Real IndexedDB is exercised in the browser. Mock its completion here.
  ctx.ensureBackup=async()=>{};
  const send=(type, params={})=>new Promise((resolve,reject)=>{
    const sender={id:'test',tab:{},url:'http://localhost:8765/'};
    listen(structuredClone({type,...params}),sender,r=>r.ok?resolve(structuredClone(r.data||r)):reject(Error(r.error)));
  });
  async function add(name) {
    await send('createWish',{wish:{name,initial:0,goal:10000,weekly:1000,style:'cd'}});
    return db.wish.id;
  }
  const write=(wishId,amount,extra={})=>send('recordEntry',{wishId,amount,note:'',operationId:randomUUID(),...extra});
  return {db,ctx,send,add,write,resume:()=>release()};
}

test('两个页面并发存入 10 和 20 元，两笔都保留，书架与账本一致',async()=>{
  const {add,write,db}=load();
  const id=await add('A');
  await Promise.all([write(id,1000),write(id,2000)]);
  assert.equal(db.entries.reduce((n,r)=>n+r.amount,0),3000);
  assert.equal(new Set(db.entries.map(e=>e.id)).size,2);
  assert.deepEqual(db.entries,db.wishes[0].entries);
});

test('其他页面切换后，旧弹窗只写入打开时的心愿',async()=>{
  const {add,send,write,db}=load();
  const a=await add('A'),b=await add('B');
  await write(b,900);
  await send('switchWish',{id:a});
  await write(b,1000);
  assert.equal(db.wish.id,a);
  assert.deepEqual(db.entries,[]);
  await send('switchWish',{id:b});
  assert.deepEqual(db.entries.map(e=>e.amount),[900,1000]);
});

test('同一请求重复发送只记一次，旧版整表写入被拒绝',async()=>{
  const {add,send,write,db}=load();
  const id=await add('A'), operationId=randomUUID();
  await Promise.all([write(id,1000,{operationId}),write(id,1000,{operationId})]);
  await assert.rejects(write(id,2000,{operationId}),/已处理/);
  await assert.rejects(send('writeEntries',{entries:[]}),/旧版/);
  await assert.rejects(send('writeWish',{wish:{}}),/旧版/);
  assert.deepEqual(db.entries.map(e=>e.amount),[1000]);
});

test('两次并发取出不得透支，失败后队列仍可用',async()=>{
  const {add,write,db}=load();
  const id=await add('A');
  await write(id,1000);
  const results=await Promise.allSettled([write(id,-800),write(id,-800)]);
  assert.equal(results.filter(r=>r.status==='rejected').length,1);
  await write(id,100);
  assert.equal(db.entries.reduce((n,r)=>n+r.amount,0),300);
});

test('旧账本读取无副作用，更正保留日期，冲突时阻止覆盖',async()=>{
  const at='2026-01-01T00:00:00.000Z';
  const initial={wish:{name:'old',initial:0,goal:10000,weekly:100},entries:[{amount:10,at,note:''}],
    wishes:[{id:'original',entries:[]}]};
  const {db,send,write}=load(initial);
  const {entries}=await send('readState');
  assert.deepEqual(db,initial);
  const edit={entryId:entries[0].id,revision:0,operationId:randomUUID()};
  await write('original',20,edit);
  await write('original',20,edit);
  await assert.rejects(write('original',45,{...edit,operationId:randomUUID()}),/变更/);
  assert.equal(db.entries[0].at,at);
  assert.equal(db.entries[0].amount,20);
  assert.equal(db.entries[0].revision,1);
});

test('未知心愿、已完成、非法金额与超过容量的创建均被拒绝',async()=>{
  const {add,send,write}=load();
  const id=await add('A');
  await assert.rejects(write('gone',1),/找不到/);
  for (const n of [0,Infinity,0.1]) await assert.rejects(write(id,n),/无效/);
  await write(id,1000);
  await send('completeWish',{wishId:id,spent:950,date:'2025-01-01'});
  await assert.rejects(write(id,20),/已完成/);
  await send('reopenWish',{wishId:id});
  await add('B'); await add('C');
  await assert.rejects(add('D'),/最多/);
});

test('价格请求暂停时，读取与记账都能独立完成', {timeout:2000},async()=>{
  const {add,send,write,resume,db}=load();
  const id=await add('A');
  await send('addItem',{url:'https://www.goofish.com/item?id=555',targetPrice:0});
  const run=send('runNow');
  await new Promise(r=>setImmediate(r));
  assert.equal(db.observations,undefined);
  await write(id,1000);
  assert.equal((await send('readState')).entries[0].amount,1000);
  resume();
  assert.equal((await run).success,1);
  assert.equal(db.observations.length,1);
  assert.equal(db.entries.length,1);
});

test('替换商品与存款同时发生，两个操作都保留',async()=>{
  const {add,send,write,db}=load();
  const wishId=await add('A');
  await send('linkProduct',{wishId,itemId:'555'});
  await Promise.all([write(wishId,20),send('addItem',{url:'https://www.goofish.com/item?id=666',replaceItemId:'555',targetPrice:0})]);
  assert.equal(db.wish.itemId,'666');
  assert.deepEqual(db.wishes[0].entries,db.entries);
  assert.equal(db.entries[0].amount,20);
});

test('备份失败时禁止首次写入，仍可读取原数据',async()=>{
  const {add,ctx,send,db}=load();
  ctx.ensureBackup=async()=>{throw Error('备份失败')};
  await assert.rejects(add('A'),/备份失败/);
  assert.deepEqual(db,{});
  assert.deepEqual((await send('readState')).wishes,[]);
});

test('监测链接自定义名称独立于自动标题、价格历史和心愿关联',async()=>{
  const {send,add,db,resume}=load();
  const url='https://www.goofish.com/item?id=555';
  const wishId=await add('礼物');
  await send('addItem',{url,targetPrice:70,customName:'  圣诞套装  '});
  await send('linkProduct',{wishId,itemId:'555'});
  await send('addItem',{url,targetPrice:75,customName:''});
  assert.equal(db.watchItems.length,1);
  assert.equal(db.watchItems[0].customName,'圣诞套装');
  const checking=send('runNow');
  await new Promise(resolve=>setImmediate(resolve));
  const rename=send('renameItem',{itemId:'555',customName:'小卡 A'});
  resume();
  await Promise.all([checking,rename]);
  const data=await send('readState');
  assert.equal(data.watchItems[0].customName,'小卡 A');
  assert.equal(data.watchItems[0].lastResult.title,'fixture');
  assert.equal(data.watchItems[0].targetPrice,75);
  assert.equal(data.wish.itemId,'555');
  assert.equal(data.observations[0].price,99);
  await send('renameItem',{itemId:'555',customName:'  '});
  const {customName,...original}=data.watchItems[0];
  assert.deepEqual(db.watchItems,[original]);
  assert.deepEqual(db.observations,data.observations);
});

test('旧监测链接可以直接改名，拒绝不存在的商品和非法名称',async()=>{
  const {send,db}=load({watchItems:[{itemId:'777',targetPrice:70,lastResult:{ok:false,error:'网络异常'}}]});
  await send('renameItem',{itemId:'777',customName:'备用商品'});
  await assert.rejects(send('renameItem',{itemId:'888',customName:'测试'}),/找不到/);
  for (const customName of [123,'a'.repeat(41),'a\nb']) {
    await assert.rejects(send('renameItem',{itemId:'777',customName}),/名称/);
  }
  assert.equal(db.watchItems[0].customName,'备用商品');
  assert.equal(db.watchItems[0].lastResult.error,'网络异常');
});
