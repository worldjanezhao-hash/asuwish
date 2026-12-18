const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

const wish = {name:'随身听', goal:10000, initial:1000, weekly:500, style:'mp3'};
const create = {type:'createWish', wish};
const connected = {ok:true, protocol:4, canRenameItems:true, data:{wishes:[{name:'扩展心愿'}]}};

function page({db=new Map(), monitor=false, native=false, locks}={}) {
  const messages=[], modes=[], timers=new Map();
  const location = new URL(native ? 'chrome-extension://test/' : 'http://localhost:8765/');
  const window = new EventTarget();
  window.postMessage = message => messages.push(message);
  window.addEventListener('wish-mode', event => modes.push(event.detail.isLocal));
  const localStorage = {
    getItem:key => db.get(key) ?? null,
    setItem:(key, value) => db.set(key, value)
  };
  const chrome = {
    storage:{onChanged:{addListener(){}}},
    runtime:{async sendMessage(message){messages.push(message); return connected;}}
  };
  const ctx = vm.createContext({
    window, location, chrome, CustomEvent, crypto:{randomUUID}, localStorage, navigator:{locks},
    setTimeout(fn, ms){timers.set(fn, ms); return fn;},
    clearTimeout:fn => timers.delete(fn)
  });
  const files = monitor ? [] : ['wish-extension/wishes.js', 'wish-site/local-experience.js'];
  for (const file of [...files, 'wish-site/connection.js']) {
    vm.runInContext(readFileSync(require.resolve('../'+file),'utf8'),ctx,{filename:file});
  }
  const api = vm.runInContext('wishApi',ctx);
  function expire() {
    assert.equal(timers.size,1);
    const [[fn,ms]] = timers;
    timers.delete(fn);
    fn();
    return ms;
  }
  function message(data) {
    window.dispatchEvent(Object.assign(new Event('message'), {data, origin:location.origin, source:window}));
  }
  function reply(response) {
    message({channel:'wish-response',requestId:messages.at(-1).requestId,response});
  }
  function changed(key){
    window.dispatchEvent(Object.assign(new Event('storage'), {key,storageArea:localStorage}));
  }
  async function offline() {
    const read = api.get(null);
    assert.ok(expire() <= 1000);
    const data = await read;
    assert.equal(api.isLocal,true);
    return data;
  }
  return {api, db, messages, modes, localStorage, expire, message, reply, changed, offline};
}

test('首次读写共用一次只读探测，迟到的扩展回复和通知不切换或重复刷新', async () => {
  const {api, messages, modes, expire, reply, message, changed, db} = page();
  let updates=0;
  api.onChanged(()=>updates++);
  const first=api.get(null), save=api.sendMessage(create);
  expire();
  assert.equal((await first).wishes.length,0);
  assert.equal((await save).ok,true);
  reply(connected);
  message({channel:'wish-changed'});
  changed('wish-motion-off');
  assert.equal(updates,0);
  changed([...db.keys()][0]);
  assert.equal(updates,1);
  assert.equal((await api.get('wish')).wish.name,wish.name);
  await assert.rejects(api.sendMessage({type:'runNow'}),/价格监测/);
  await assert.rejects(api.sendMessage({type:'linkProduct'}),/价格监测/);
  assert.deepEqual(messages.map(m=>m.type),['readState']);
  assert.deepEqual(modes,[true]);
});

test('本地心愿可存取、更正、修改、完成、备份，刷新后可恢复', async () => {
  const {api, db, offline}=page();
  await offline();
  await api.sendMessage(create);
  const wishId=(await api.get('wish')).wish.id;
  const entry={type:'recordEntry',wishId,amount:2000,note:'生日',operationId:randomUUID()};
  await api.sendMessage(entry);
  await api.sendMessage(entry);
  const edit={...entry,entryId:entry.operationId,revision:0,amount:1500,operationId:randomUUID()};
  await api.sendMessage(edit);
  await assert.rejects(api.sendMessage({...edit,operationId:randomUUID()}),/已变更/);
  await assert.rejects(api.sendMessage({...entry,operationId:randomUUID(),amount:-2600}),/超过/);
  await api.sendMessage({...entry,operationId:randomUUID(),amount:-500});
  await api.sendMessage({type:'editWish',wishId,fields:{...wish,name:'生日礼物'}});
  await api.sendMessage({type:'completeWish',wishId,date:'2025-01-01',spent:2000,memory:'终于买到'});
  await assert.rejects(api.sendMessage(entry),/已完成/);
  const backup=JSON.parse(JSON.stringify({schemaVersion:3,...await api.get(null)}));
  assert.equal(backup.wish.name,'生日礼物');
  assert.equal(backup.wish.memory,'终于买到');
  assert.deepEqual(backup.entries.map(row=>row.amount),[1500,-500]);
  assert.deepEqual(backup.entries,backup.wishes[0].entries);
  const reload=page({db});
  assert.deepEqual({schemaVersion:3,...structuredClone(await reload.offline())},backup);
  await reload.api.sendMessage({type:'reopenWish',wishId});
  assert.equal((await api.get('wish')).wish.completedAt,undefined);
});

test('多页切换后通过浏览器锁重读账本，旧弹窗只写入原心愿', async () => {
  const db=new Map();
  const locks={request(key,fn){assert.ok(db.has(key)); return fn();}};
  const a=page({db}), b=page({db,locks});
  await Promise.all([a.offline(),b.offline()]);
  await a.api.sendMessage(create);
  const wishId=(await b.api.get('wish')).wish.id;
  await a.api.sendMessage({...create,wish:{...wish,name:'另一份心愿'}});
  await b.api.sendMessage({type:'recordEntry',wishId,amount:300,note:'',operationId:randomUUID()});
  const data=await a.api.get(null);
  assert.equal(data.wish.name,'另一份心愿');
  assert.equal(data.entries.length,0);
  await b.api.sendMessage({type:'switchWish',id:wishId});
  assert.equal((await a.api.get('entries')).entries[0].amount,300);
});

test('扩展优先，扩展写入超时不会重发到本地，扩展内页直接连接', async () => {
  const local=page();
  await local.offline();
  await local.api.sendMessage(create);
  const before=[...local.db];
  const web=page({db:local.db});
  const read=web.api.get(null);
  web.reply(connected);
  assert.equal((await read).wishes[0].name,'扩展心愿');
  assert.equal(web.api.canRenameItems,true);
  assert.deepEqual(web.modes,[false]);
  const write=web.api.sendMessage(create);
  web.expire();
  await assert.rejects(write,/核对记录/);
  assert.equal(web.api.isLocal,false);
  const native=page({native:true,db:local.db});
  assert.equal((await native.api.get(null)).wishes[0].name,'扩展心愿');
  assert.deepEqual(native.modes,[false]);
  assert.deepEqual([...local.db],before);
});

test('扩展保存期间的通知不重复刷新，保存失败则补发其他页的更新', async () => {
  const {api,reply,message}=page();
  let updates=0;
  api.onChanged(()=>updates++);
  const read=api.get(null);
  reply(connected);
  await read;
  const save=api.sendMessage(create);
  message({channel:'wish-changed'});
  reply({ok:true});
  await save;
  assert.equal(updates,0);
  const conflict=api.sendMessage(create);
  message({channel:'wish-changed'});
  reply({ok:false,error:'已变更'});
  await assert.rejects(conflict,/已变更/);
  assert.equal(updates,1);
  message({channel:'wish-changed'});
  assert.equal(updates,2);
});

test('监测页缺少扩展或主页检测到旧版协议时不写入本地', async () => {
  const monitor=page({monitor:true});
  const read=monitor.api.get('settings');
  monitor.expire();
  await assert.rejects(read,/扩展未连接/);
  assert.equal(monitor.api.isLocal,false);
  const old=page();
  const write=old.api.sendMessage(create);
  old.reply({...connected,protocol:3});
  await assert.rejects(write,/重新加载/);
  assert.equal(old.db.size,0);
  assert.deepEqual(old.messages.map(m=>m.type),['readState']);
});

test('存储空间不足或原数据损坏时不覆盖旧记录', async () => {
  const {api,db,offline,localStorage}=page();
  await offline();
  await api.sendMessage(create);
  const [[key,original]]=db;
  localStorage.setItem=()=>{throw new DOMException('full','QuotaExceededError');};
  await assert.rejects(api.sendMessage(create),/空间不足/);
  assert.equal(db.get(key),original);
  db.set(key,'{');
  const reload=page({db});
  await assert.rejects(reload.offline(),/无法读取/);
  await assert.rejects(reload.api.sendMessage(create),/停止写入/);
  assert.equal(db.get(key),'{');
  const blocked=page();
  blocked.localStorage.getItem=()=>{throw new DOMException('blocked','SecurityError');};
  await assert.rejects(blocked.offline(),/允许此网站/);
  await assert.rejects(blocked.api.sendMessage(create),/允许此网站/);
  assert.equal(blocked.db.size,0);
});
