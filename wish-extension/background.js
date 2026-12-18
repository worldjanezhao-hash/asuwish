importScripts('parser.js','wishes.js','backup.js');

function makeQueue() {
  let tail = Promise.resolve();
  return job => {
    const result = tail.then(job);
    tail = result.catch(() => {});
    return result;
  };
}
const ledgerQueue = makeQueue();
const priceQueue = makeQueue();
const ledgerKeys = ['wish', 'entries', 'wishes'];
const ledgerActions = new Set(['createWish','switchWish','editWish','completeWish',
  'reopenWish','recordEntry','linkProduct']);
const day = date => `${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`;
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
async function saveObservation(row) {
  const {observations=[]} = await chrome.storage.local.get('observations');
  observations.push(row);
  await chrome.storage.local.set({observations});
}
async function check(item) {
  let tab, owned=false, result, injectionError;
  const attemptedAt = new Date().toISOString();
  try {
    const opened=await chrome.tabs.query({url:['https://www.goofish.com/item*','https://goofish.com/item*']});
    tab=opened.find(t=>{try{return new URL(t.url).searchParams.get('id')===item.itemId;}catch(_){return false;}});
    if(!tab){tab=await chrome.tabs.create({url:item.url,active:false});owned=true;}
    for (let attempt=0;attempt<8;attempt++) {
      await pause(2500);
      try {
        const [injection] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:parseVisibleProduct});
        result = injection?.result;
        if (result && result.itemId !== item.itemId) {
          result = null;
          throw Error('商品页面已切换，已跳过本次检查');
        }
        if (['removed','sold'].includes(result?.status) || (result?.scopeFound && result.title && Number(result.price)>0)) break;
      } catch (error) { injectionError=error.message; }
    }
    if(['removed','sold'].includes(result?.status)){
      if(item.availability!==result.status){
        await chrome.notifications.create({type:'basic',iconUrl:'icon.png',title:result.status==='sold'?'心愿商品已售出':'心愿商品已下架',message:(item.customName ? item.customName+' · ' : '')+'请打开网站更新同类商品链接，原有攒钱和价格历史会保留。'}).catch(()=>{});
      }
      return {attemptedAt,ok:true,status:result.status,title:result.title,diagnostics:result.diagnostics};
    }
    if (!result?.scopeFound || !result.title || !(Number(result.price)>0)) throw new Error(result?.diagnostics?.reason || injectionError || '页面尚未加载出可读取的商品信息');
    const {observations=[]} = await chrome.storage.local.get('observations');
    const previous = observations.filter(row => row.itemId===item.itemId).at(-1);
    const row = {...result,price:Number(result.price),status:'unknown',source:'scheduled-visible-page',confirmed:false};
    await saveObservation(row);
    const reached = item.targetPrice>0 && row.price<=item.targetPrice;
    const crossed = reached && (!previous || previous.price>item.targetPrice);
    const decreased = previous && row.price<previous.price;
    if (crossed || decreased) {
      await chrome.notifications.create({type:'basic',iconUrl:'icon.png',title:crossed?'心愿商品达到目标价':'心愿商品降价了',message:`${(item.customName||row.title).slice(0,60)}：¥${row.price}${previous?'，上次 ¥'+previous.price:''}`});
    }
    return {attemptedAt,ok:true,price:row.price,title:row.title};
  } catch(error) { return {attemptedAt,ok:false,error:error.message,diagnostics:result?.diagnostics||{injectionError},tabMode:owned?'新建后台页':'已有商品页'}; }
  finally { if (tab && owned) await chrome.tabs.remove(tab.id).catch(()=>{}); }
}
async function run(manual=false) {
  const {watchItems=[],settings={time:'18:00',enabled:true}} = await chrome.storage.local.get(['watchItems','settings']);
  if (!manual && !settings.enabled) return;
  const now = new Date(), today = day(now);
  const [hours,minutes] = settings.time.split(':').map(Number);
  const due = new Date(now); due.setHours(hours,minutes,0,0);
  let success=0, failed=0;
  for (const item of watchItems) {
    if (!item.enabled || (!manual && (now<due || item.lastAttemptDay===today))) continue;
    // Persist attempt before opening a tab, so worker interruption cannot create a retry loop.
    item.lastAttemptDay=today; item.lastResult={ok:false,error:'检查中或上次检查被浏览器中断',attemptedAt:new Date().toISOString()};
    await chrome.storage.local.set({watchItems});
    item.lastResult=await check(item);
    if(item.lastResult.ok)item.availability=item.lastResult.status||'available';
    if(item.lastResult.ok)success++;else failed++;
    await chrome.storage.local.set({watchItems});
  }
  return {success,failed};
}
let scheduled;
function scheduleCheck() {
  if (!scheduled) scheduled = priceQueue(async () => {
    await ensureBackup();
    await run();
  }).finally(() => { scheduled = null; });
  return scheduled;
}
async function initialize() {
  await ensureBackup();
  if (!await chrome.alarms.get('wish-daily'))
    await chrome.alarms.create('wish-daily', {periodInMinutes:1});
  await scheduleCheck();
}
chrome.runtime.onInstalled.addListener(initialize);
chrome.runtime.onStartup.addListener(initialize);
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'wish-daily') return scheduleCheck();
});

async function handle(message, sender) {
  const url = sender.url || '';
  const website = url.startsWith('http://localhost:8765/') ||
    url.startsWith('https://worldjanezhao-hash.github.io/asuwish/');
  if (!website && !url.startsWith(chrome.runtime.getURL(''))) throw Error('不受支持的网站来源');
  if (message.type === 'readState') {
    const data = await chrome.storage.local.get(stateKeys);
    return {data:readWishes(data), protocol:4, canRenameItems:true};
  }
  if (message.type === 'writeEntries' || message.type === 'writeWish')
    throw Error('旧版页面无法直接覆盖账本，请刷新页面');
  await ensureBackup();
  if (message.type === 'backupReady') return {};
  if (ledgerActions.has(message.type)) {
    return ledgerQueue(async () => {
      const data = await chrome.storage.local.get(ledgerKeys);
      const next = updateWishes(data, message);
      await chrome.storage.local.set(next);
      return {};
    });
  }
  return priceQueue(() => handlePrice(message));
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  handle(message, sender).then(
    result => respond({ok:true, ...result}),
    error => respond({ok:false, error:error.message})
  );
  return true;
});

function customName(value) {
  if (typeof value !== 'string' || value.length > 40 || /[\r\n]/.test(value))
    throw Error('商品自定义名称最多 40 个字符，请勿换行');
  return value.trim();
}

async function handlePrice(message) {
  if(message.type==='runNow') {return await run(true);}
  if(message.type==='saveObservation') {
    const row=message.row;
    if(['removed','sold'].includes(row.status)){
      const {watchItems=[]}=await chrome.storage.local.get('watchItems');
      const item=watchItems.find(x=>x.itemId===row.itemId);
      if(item){item.availability=row.status;item.lastResult={ok:true,status:row.status,title:row.title,attemptedAt:new Date().toISOString()};await chrome.storage.local.set({watchItems});}
      return {};
    }
    await saveObservation(row); return {};
  }
  if(message.type==='saveSettings') {
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(message.settings.time)) throw new Error('时间无效');
    await chrome.storage.local.set({settings:message.settings}); return {};
  }
  const {watchItems=[]}=await chrome.storage.local.get('watchItems');
  if(message.type==='addItem') {
    const url=new URL(message.url);
    if(!['www.goofish.com','goofish.com'].includes(url.hostname)||url.protocol!=='https:'||url.pathname!=='/item'||!/^\d+$/.test(url.searchParams.get('id')||'')) throw new Error('请粘贴完整的闲鱼商品详情链接');
    const itemId=url.searchParams.get('id'), targetPrice=Number(message.targetPrice);
    if(message.replaceItemId===itemId)throw new Error('请提供另一件同类商品的链接');
    if(!Number.isFinite(targetPrice)||targetPrice<0) throw new Error('目标价无效');
    const name = customName(message.customName ?? '');
    let item = watchItems.find(row=>row.itemId===itemId);
    if (!item) {
      item = {itemId,url:`https://www.goofish.com/item?id=${itemId}`};
      watchItems.push(item);
    }
    item.targetPrice=targetPrice;
    item.enabled=true;
    // Re-adding a link just to update its price must keep the existing name.
    if (name) item.customName=name;
  } else if(message.type==='renameItem') {
    const item = watchItems.find(row=>row.itemId===message.itemId);
    if (!item) throw Error('找不到这条监测链接，请刷新后重试');
    const name = customName(message.customName);
    if (name) item.customName=name;
    else delete item.customName;
  } else if(message.type==='removeItem') {
    await chrome.storage.local.set({watchItems:watchItems.filter(row=>row.itemId!==message.itemId)}); return {};
  } else throw new Error('未知操作');
  if(message.type==='addItem'&&message.replaceItemId){
    const old=watchItems.find(x=>x.itemId===message.replaceItemId);if(old)old.enabled=false;
    // Price jobs also touch the ledger only during this short atomic update.
    const newId = new URL(message.url).searchParams.get('id');
    return ledgerQueue(async () => {
      const data = await chrome.storage.local.get(ledgerKeys);
      const wishes = wishList(data);
      for (const w of wishes) {
        if (w.itemId === message.replaceItemId) w.itemId = newId;
      }
      const next = data.wish ? snapshot(wishes, data.wish.id || 'original') : {wishes};
      await chrome.storage.local.set({...next, watchItems});
      return {};
    });
  }
  await chrome.storage.local.set({watchItems});
  return {};
}
