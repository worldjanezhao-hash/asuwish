const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(n/100);
const cents=value=>Math.round(Number(value)*100);
let state={wish:null,entries:[],watchItems:[],observations:[]};
let writing=false, selectedStyle=document.documentElement.dataset.player||'cd', entryDraft=null, coverDraft='';
let editingWishId, renderNumber=0, newCover='';
let pendingNewCover=false, pendingEditCover=false;
let extensionDisconnected=false;
const reducedMotion=()=>document.documentElement.classList.contains('motion-off')||matchMedia('(prefers-reduced-motion: reduce)').matches;
async function send(message){const result=await wishApi.sendMessage(message);if(!result.ok)throw Error(result.error);}
const localDay=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function firstDay(wish,entries){
  const stamp=wish.createdAt || entries[0]?.at;
  return stamp && Number.isFinite(Date.parse(stamp)) ? localDay(new Date(stamp)) : '';
}
function setStatus(id,message,isError=false){
  const element=$(id);
  element.textContent=message;
  element.dataset.state=isError?'error':'info';
}
function reportWishError(error){
  if(error instanceof ExtensionConnectionError)extensionDisconnected=true;
  setStatus('message',error.message,true);
}
function syncWishSetup(){
  const creating=$('setup').dataset.creating==='1';
  $('setup').hidden=Boolean(state.wish)&&!creating;
  const visible = $('setup').hidden;
  $('dashboard').hidden = $('details').hidden = !visible;
  $('cd-stage').dataset.action = visible && !state.wish.completedAt ? 'save' : 'idle';
  // A new wish previews its own device, never the previous wish's save button.
  $('device-action').disabled = !visible || Boolean(state.wish?.completedAt);
  renderWishPlayer(visible ? state.wish : {style:selectedStyle}, visible ? $('progress').value/100 : 0);
  $('cancel-new').hidden=!state.wish||!creating;
}
async function mutate(job){
  if(writing)return;
  writing=true;
  try{
    const status=await job();
    setStatus('message',status || '');
    try { await render(); }
    catch (error) { setStatus('message','操作已完成，刷新数据失败。'+error.message,true); }
  }
  catch(e){reportWishError(e);$('entry-error').textContent=e.message;}
  finally{writing=false;}
}
async function render(){
  const number=++renderNumber;
  const data=await wishApi.get(['wish','entries','wishes','watchItems','observations']);
  if(number!==renderNumber)return;
  if(extensionDisconnected)setStatus('message','');
  extensionDisconnected=false;
  $('local-mode').hidden=!wishApi.isLocal;
  if(!writing)$('create-wish').disabled=pendingNewCover;
  const previousId=state.wish?.id;
  state={wish:null,entries:[],watchItems:[],observations:[],...data};
  const w=state.wish;
  $('wish-switch').replaceChildren();
  const list=[...(data.wishes||[])];if(w&&!list.some(x=>x.id===(w.id||'original')))list.push({...w,id:w.id||'original'});
  const wishSwitch=$('wish-switch');
  if(!w)wishSwitch.add(new Option(list.length?'请选择一个心愿':'暂无心愿，先在下方创建一个',''));
  for(const item of list)wishSwitch.add(new Option(`${item.completedAt?'已完成 · ':''}${item.name}`,item.id));
  wishSwitch.value=w?(w.id||'original'):'';
  wishSwitch.disabled=list.length===0;
  $('edit-wish').hidden=!w;
  $('new-wish').hidden=list.length===0;
  const ongoing=list.filter(x=>!x.completedAt);
  $('capacity').textContent=list.length?`${ongoing.length}/3 个心愿正在播放`:'';
  $('new-wish').disabled=ongoing.length>=3;
  $('shelf').replaceChildren();$('collection').replaceChildren();$('collection-heading').hidden=!list.some(x=>x.completedAt);
  for(const item of list){const card=document.createElement('button');card.className='shelf-card';card.setAttribute('aria-pressed',String(item.id===(w?.id||'original')));const sum=(item.entries||[]).reduce((n,e)=>n+e.amount,item.initial),pct=Math.min(100,Math.round(sum/item.goal*100));const art=document.createElement('div');art.className='miniature';art.innerHTML=playerMarkup(item.style||'cd',pct);const title=document.createElement('b');title.textContent=item.name;const desc=document.createElement('small');desc.textContent=item.completedAt?'收藏 · '+item.completedAt:`${money(sum)} / ${money(item.goal)} · ${pct}%`;card.append(art,title,desc);card.onclick=()=>selectWish(item.id);$(item.completedAt?'collection':'shelf').append(card);}
  if (previousId !== w?.id) {
    $('complete-form').reset();
    $('day-entry').textContent='';
    $('finish-status').textContent='';
    $('message').textContent='';
    $('purchase-date').value=localDay(new Date());
  }
  const group = list.filter(item => Boolean(item.completedAt) === Boolean(w?.completedAt));
  const current = group.findIndex(item => item.id === w?.id);
  const pad = value => String(value).padStart(2,'0');
  $('side-label').textContent=w?.completedAt?'SIDE B':'SIDE A';
  $('track').textContent='TRACK '+pad(current+1)+' / '+pad(group.length);
  for (const [id, step] of [['previous',-1],['next',1]]) {
    $(id).disabled=group.length<2;
    $(id).onclick=()=>selectWish(group[(current+step+group.length)%group.length].id);
  }
  $('keepsake').hidden=$('view-card').hidden=!w?.completedAt;
  $('finish-title').textContent=w?.completedAt?'如愿以偿':'实现这个心愿';
  if (!w?.completedAt && typeof keepsakeCard!=='undefined') keepsakeCard.clear();
  $('heading').textContent=w?.name||'我的心愿';
  if(!w)return syncWishSetup();
  keepsakeCard.previewCover(w);
  const saved=state.entries.reduce((sum,e)=>sum+e.amount, w.initial),remaining=Math.max(0,w.goal-saved),ratio=Math.min(1,saved/w.goal);
  const start=firstDay(w,state.entries);
  const when=w.completedAt || start;
  const label=w.completedAt?'如愿于':w.createdAt?'心动于':'首次记录';
  $('record-date').textContent=when ? label+' '+when.replaceAll('-','.') : playerNames[w.style||'cd'];
  $('saved').textContent=money(saved);$('goal-label').textContent='/ '+money(w.goal);
  $('remaining').textContent=remaining?'再存 '+money(remaining)+'，就攒够了。':'你已经攒够了这份喜欢。';
  $('progress').value=ratio*100;
  const weeks=Math.ceil(remaining/w.weekly);const date=new Date();date.setDate(date.getDate()+weeks*7);
  $('estimate').textContent=remaining?`每周存 ${money(w.weekly)}，预计 ${weeks} 周后攒够（${localDay(date).replaceAll('-','.')}）。`:'买到它以后，记得来收下你的纪念卡。';
  const today=localDay(new Date()),deposits=state.entries.filter(e=>e.amount>0),days=new Set(deposits.map(e=>localDay(new Date(e.at)))),todayAmount=deposits.filter(e=>localDay(new Date(e.at))===today).reduce((n,e)=>n+e.amount,0);
  $('daily').textContent=w.completedAt
    ? `攒了 ${days.size} 天　·　留下 ${state.entries.length} 笔记录`
    : `今天存入 ${money(todayAmount)}　·　累计攒钱 ${days.size} 天`;
  $('complete-form').hidden=Boolean(w.completedAt);
  $('reopen').hidden=$('completed').hidden=!w.completedAt;
  if (w.completedAt) {
    const summary=document.createElement('p');
    summary.textContent=`实际花费 ${money(w.spent)}　·　剩余 ${money(saved-w.spent)}`;
    const note=document.createElement('p');
    note.textContent=w.memory||'那天的心动，今天如愿了。';
    $('completed').replaceChildren(summary,note);
    renderCard();
  }
  syncWishSetup();
  $('open-entry').hidden=Boolean(w.completedAt);
  $('stage').textContent=Math.round(ratio*100)+'%';
  $('estimate').hidden=$('remaining').hidden=Boolean(w.completedAt);
  renderUnlocks(peakProgress(w,state.entries));
  $('day-entry').textContent='';
  $('day-stamps').replaceChildren();for(const d of [...days].sort()){const stamp=document.createElement('button');stamp.className='stamp';stamp.textContent=d.slice(5);stamp.setAttribute('aria-label','查看 '+d+' 的攒钱记录');stamp.onclick=()=>{$('day-entry').textContent=d+'　'+state.entries.filter(e=>localDay(new Date(e.at))===d).map(e=>`${e.amount>0?'存入':'取出'} ${money(Math.abs(e.amount))}${e.note?' · '+e.note:''}`).join('；');};$('day-stamps').append(stamp);}
  $('product').replaceChildren(new Option('选择已添加的监测商品',''));
  for(const item of state.watchItems)$('product').add(new Option(wishApi.itemLabel(item),item.itemId));
  $('product').value=w.itemId||'';prices(saved);
  $('ledger').replaceChildren();
  for(const row of [...state.entries].reverse()){
    const li=document.createElement('li');
    const when=document.createElement('time'), at=new Date(row.at);
    when.dateTime=row.at;
    when.textContent=localDay(at).replaceAll('-','.')+'　'+at.toTimeString().slice(0,5);
    const amount=document.createElement('strong');
    amount.textContent=(row.amount>=0?'存入 ':'取出 ')+money(Math.abs(row.amount));
    li.append(when,amount);
    if(!w.completedAt){
      const edit=document.createElement('button');
      edit.className='secondary';edit.textContent='更正';edit.onclick=()=>openEntry(row);
      li.append(edit);
    }
    if(row.note){
      const note=document.createElement('p');
      note.textContent=row.note;
      li.append(note);
    }
    $('ledger').append(li);
  }
  if(!state.entries.length){
    const empty=document.createElement('li');
    empty.className='empty-line';
    empty.textContent=w.completedAt?'没有单独的存取记录。':'存下第一笔，这里就会留下日期和你写的话。';
    $('ledger').append(empty);
  }
}
function renderUnlocks(peak){
  $('unlocks').replaceChildren();
  for (const [value,label] of [[.25,'25% 星星贴纸'],[.5,'50% 日期收藏'],[.75,'75% 挂坠'],[1,'100% READY']]) {
    const earned=peak>=value;
    const viewable=earned && (value===.25 || value===.75);
    const badge=document.createElement(viewable?'button':'span');
    badge.className='unlock'+(earned?' on':'');
    if (viewable) {
      badge.type='button';
      if (value===.25) badge.innerHTML=starSticker;
      const action=document.createElement('span');
      action.textContent=$('decor').checked?'查看':'显示装饰';
      badge.append(label,action);
      badge.onclick=showDecoration;
    } else badge.textContent=label;
    $('unlocks').append(badge);
  }
}
function showDecoration(){
  if (!$('decor').checked) $('decor').click();
  const stage=$('cd-stage');
  const still=stage.dataset.charm==='true';
  if (!still && stage.dataset.player!=='tape') stage.dispatchEvent(new Event('show-sticker'));
  stage.closest('.deck').scrollIntoView({block:'center',behavior:still||reducedMotion()?'instant':'smooth'});
}
function renderWishPlayer(wish,ratio){
  const style=wish.style||'cd';
  $('device-action').hidden=style!=='tape';
  $('cd-stage').dataset.record=style;
  $('cd-stage').classList.toggle('other-device',style==='tape');
  $('cd-stage').dispatchEvent(new Event('cd-update'));
  $('player').replaceChildren();
  if (style!=='tape') return;
  const peak=peakProgress(wish,state.entries);
  $('player').style.setProperty('--sticker',peak>=.25?1:0);
  $('player').innerHTML=playerMarkup(style,ratio*100);
  if (wish.cover) {
    const img=document.createElement('img');
    img.src=wish.cover;
    img.alt='心愿封面';
    img.className='wish-cover';
    $('player').querySelector('.tape-label').append(img);
  }
}

// The entrance previews wishes without writing a new selection to storage.
// In the record view the screen always follows the same wish as the ledger.
function deviceQueue(device){
  const list=(state.wishes||[]).filter(w=>(w.style||'cd')===device && !w.completedAt);
  const current=state.wish;
  if (current && !current.completedAt && (current.style||'cd')===device && !list.some(w=>w.id===current.id)) list.push(current);
  return list;
}
function updateDevice(){
  const stage=$('cd-stage'), html=document.documentElement;
  const preview=html.dataset.screen==='intro'||html.classList.contains('docking');
  const device=preview?html.dataset.player:stage.dataset.record||html.dataset.player;
  stage.dataset.player=device;
  $('switch-device').setAttribute('aria-label',device==='mp3'?'切换至 CD':'切换至 MP3');
  const list=preview?deviceQueue(device):(state.wishes||[]).filter(w=>!!w.completedAt===!!state.wish?.completedAt);
  const track=preview
    ? list.find(w=>w.id===stage.previewId) || list.find(w=>w.id===state.wish?.id) || list[0]
    : $('setup').hidden ? state.wish : null;
  const rows=track && track.id===state.wish?.id?state.entries:track?.entries||[];
  const peak=html.classList.contains('no-decor') ? 0 : peakProgress(track,rows);
  stage.dataset.sticker=String(peak>=.25);
  // Reserve the charm's space before measuring the destination of the entrance.
  stage.classList.toggle('charm-space',html.dataset.screen==='records' && peak>=.75);
  const still=!preview && peak>=.75;
  stage.dataset.charm=String(still);
  stage.inert=$('device-action').inert=still;
  if (!track || device!=='mp3') { stage.track=undefined; return; }
  const saved=rows.reduce((sum,row)=>sum+row.amount,track.initial);
  stage.track={
    id:track.id, name:track.name, cover:track.cover, completed:!!track.completedAt,
    saved, goal:track.goal, ratio:Math.min(1,Math.max(0,saved/track.goal)),
    index:list.findIndex(w=>w.id===track.id)+1,count:list.length,
    canSkip:list.length>1,rows:rows.slice(-4).reverse()
  };
}
$('cd-stage').addEventListener('cd-update',updateDevice);
$('cd-stage').addEventListener('mp3-skip',event=>{
  if (document.documentElement.dataset.screen==='records') {
    $(event.detail).click();
    return;
  }
  const stage=$('cd-stage'),list=deviceQueue('mp3');
  if (list.length<2) return;
  const index=list.findIndex(w=>w.id===stage.track?.id);
  const step=event.detail==='next'?1:-1;
  stage.previewId=list[(index+step+list.length)%list.length].id;
  stage.dispatchEvent(new Event('cd-update'));
});
updateDevice();

function prices(saved){
 if(wishApi.isLocal){
   $('product-selector').hidden=true;
   $('chart').style.display='none';
   $('price-summary').textContent='跟踪闲鱼挂牌价需要安装「心愿价格记录」扩展。';
   $('advice').textContent='你可以继续攒钱、解锁贴纸和生成纪念卡。体验记录与扩展账本分开保存。';
   $('monitor-link').textContent='查看扩展安装方法 ↗';
   return;
 }
 const id=state.wish.itemId,rows=state.observations.filter(r=>r.itemId===id&&Number.isFinite(r.price)&&r.price>0).sort((a,b)=>a.observedAt.localeCompare(b.observedAt));
 $('chart').replaceChildren();$('product-link').hidden=true;
 const unavailable=state.watchItems.find(x=>x.itemId===id);
 const isUnavailable=['removed','sold'].includes(unavailable?.availability);
 if(isUnavailable){
   $('price-summary').textContent=`${unavailable.availability==='sold'?'已售出':'已下架'} · 检查时间 ${new Date(unavailable.lastResult?.attemptedAt).toLocaleString()} · 价格历史仅供回顾`;
   $('advice').textContent='请点击下方“更新同类商品链接”，更换同型号、相近成色的商品。攒钱记录保留。';
 }else if(unavailable?.lastResult?.ok===false){$('price-summary').textContent='最近检查未成功：'+unavailable.lastResult.error;$('advice').textContent='请重新检查商品状态，旧价格不代表当前可购买。';return;}
 if(!rows.length){if(!isUnavailable){$('price-summary').textContent='尚无该商品的价格记录。添加商品并完成一次检查后即可查看。';$('advice').textContent='';}return;}
 const latest=rows.at(-1),values=rows.map(r=>r.price),low=Math.min(...values),high=Math.max(...values);
 if(!isUnavailable)$('price-summary').textContent=`最近记录 ¥${latest.price} · ${new Date(latest.observedAt).toLocaleString()} · 共 ${rows.length} 次记录 · ${latest.confirmed===false?'自动读取待核对':'人工确认'}`;
 const svgNS='http://www.w3.org/2000/svg';const points=values.map((v,i)=>[30+(values.length===1?.5:i/(values.length-1))*660,165-(v-low)/(high-low||1)*130]);
 const line=document.createElementNS(svgNS,'polyline');line.setAttribute('points',points.map(p=>p.join(',')).join(' '));line.setAttribute('fill','none');line.style.stroke='var(--matcha)';line.setAttribute('stroke-width','3');$('chart').append(line);
 for(const [x,y]of points){const circle=document.createElementNS(svgNS,'circle');circle.setAttribute('cx',x);circle.setAttribute('cy',y);circle.setAttribute('r','4');circle.style.fill='var(--matcha)';$('chart').append(circle);}
 $('chart').setAttribute('aria-label',`挂牌价历史，最低 ${low} 元，最高 ${high} 元，共 ${rows.length} 次记录`);
 if(['removed','sold'].includes(unavailable?.availability)){$('advice').textContent=`该商品${unavailable.availability==='sold'?'已售出':'已下架'}，历史价格仅供回顾。请前往商品价格监测更新同类链接，攒钱记录会保留。`;$('product-link').hidden=true;return;}
 const stale=Date.now()-new Date(latest.observedAt).getTime()>86400000;
 const extras=state.wish.extras||0,total=cents(latest.price)+extras,gap=Math.max(0,total-saved);
 const observedDays=new Set(rows.map(r=>localDay(new Date(r.observedAt)))).size;
 const deadline=state.wish.deadline, daysLeft=deadline?Math.ceil((new Date(deadline+'T23:59:59')-new Date())/86400000):null;
 let advice=stale?'最近价格已超过一天，请先检查最新价格。':gap>0?`按最近挂牌价加预留费用，预计需要 ${money(total)}，还差 ${money(gap)}。`:`当前储蓄已覆盖挂牌价与预留费用，合计 ${money(total)}。`;
 if(!stale&&gap===0)advice+=observedDays<3?'观察不足 3 个不同日期，暂不判断价格是否合适。':latest.price===low?'目前是这件商品已记录的最低挂牌价，可进一步核验成色、配件和卖家情况。':`已记录最低挂牌价为 ¥${low}，当前高出 ¥${(latest.price-low).toFixed(2)}，可以继续观察。`;
 if(daysLeft!==null)advice+=daysLeft<0?'期望购买日期已过，可调整计划。':daysLeft<=3?`距离期望购买日期不足 ${Math.max(1,daysLeft)} 天，请确认商品仍在售、配送时间和最终成交总价。`:`距离期望购买日期约 ${daysLeft} 天。`;
 advice+='以上仅参考这一件商品的挂牌记录，不能代表同类市场最低价。';
 $('advice').textContent=advice;

 $('product-link').href=`https://www.goofish.com/item?id=${encodeURIComponent(id)}`;$('product-link').hidden=false;
}
$('wish-form').onsubmit=async event=>{
  event.preventDefault();
  if(writing || pendingNewCover)return;
  const name=$('name').value.trim();
  if(!name){
    setStatus('wish-form-feedback','请填写心愿名称。',true);
    $('name').focus();
    return;
  }
  if(extensionDisconnected){
    setStatus('wish-form-feedback','心愿尚未保存。请启用扩展并刷新后重试。',true);
    return;
  }
  const wish={
    name,goal:cents($('goal').value),initial:cents($('initial').value),
    style:selectedStyle,cover:newCover,weekly:cents($('weekly').value),
    deadline:$('deadline').value,extras:cents($('extras').value)
  };
  const submit=$('create-wish');
  writing=true;
  submit.disabled=true;
  setStatus('wish-form-feedback','正在保存心愿…');
  try{
    await send({type:'createWish',wish});
    delete $('setup').dataset.creating;
    $('setup').hidden=true;
    $('wish-form').reset();
    newCover='';
    $('cover-label').textContent='添加封面（选填）';
    $('cover-thumb').hidden=true;
    $('cover-thumb').removeAttribute('src');
    setStatus('wish-form-feedback','');
    setStatus('message','');
  }catch(error){
    if(error instanceof ExtensionConnectionError)reportWishError(error);
    setStatus('wish-form-feedback',error instanceof ExtensionConnectionError
      ?'扩展未回应。刷新后请先查看心愿是否已保存。':error.message,true);
    return;
  }finally{
    submit.disabled=false;
    writing=false;
  }
  try{await render();}
  catch(error){setStatus('message',`心愿已保存。 ${error.message}`,true);}
};
$('entry-form').onsubmit = event => {
  event.preventDefault();
  if (!entryDraft || writing) return;
  const draft = entryDraft;
  const amount = signedAmount();
  const note = $('note').value.trim();
  mutate(async () => {
    if (!Number.isSafeInteger(amount) || !amount) throw Error('金额无效');
    await send({
      type:'recordEntry', wishId:draft.wish.id, operationId:draft.operationId,
      entryId:draft.row?.id, revision:draft.row?.revision, amount, note
    });
    if (draft === entryDraft) {
      $('entry-dialog').close();
      entryDraft = null;
    }
    if (!reducedMotion()) {
      $('device-action').classList.add('playing');
      setTimeout(() => $('device-action').classList.remove('playing'), 1100);
    }
    return draft.wish.name + ' · 已记录' + (amount>0?'存入':'取出') + ' ' + money(Math.abs(amount));
  });
};
$('product').onchange = () => {
  const wishId = state.wish.id, itemId = $('product').value;
  mutate(() => send({type:'linkProduct', wishId, itemId}));
};
$('backup').onclick=()=>mutate(async()=>{const data=await wishApi.get(null),url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:3,...data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='wish-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
wishApi.onChanged(()=>render().catch(reportWishError));
const initialWishRender = render().catch(reportWishError).finally(()=>{
  $('loading-records').hidden=true;
  $('record-data').hidden=false;
  $('create-wish').disabled=extensionDisconnected||pendingNewCover;
});
function selectWish(id){
  if(!id || writing) return;
  $('library').close();
  delete $('setup').dataset.creating;
  mutate(()=>send({type:'switchWish',id}));
}
$('show-library').onclick=()=>$('library').showModal();
$('close-library').onclick=()=>$('library').close();

$('new-wish').onclick=()=>{
  $('library').close();
  $('setup').dataset.creating='1';
  setStatus('wish-form-feedback','');
  syncWishSetup();
  $('setup').scrollIntoView({behavior:reducedMotion()?'instant':'smooth'});
};
$('cancel-new').onclick=()=>{delete $('setup').dataset.creating;syncWishSetup();};
$('wish-switch').onchange=()=>selectWish($('wish-switch').value);
$('edit-wish').onclick=()=>{const w=state.wish;if(!w)return;editingWishId=w.id;$('cover-file').value='';$('edit-photo-status').textContent='';$('edit-style').value=w.style||'cd';coverDraft=w.cover||'';$('edit-name').value=w.name;$('edit-goal').value=w.goal/100;$('edit-weekly').value=w.weekly/100;$('edit-deadline').value=w.deadline||'';$('edit-extras').value=(w.extras||0)/100;$('edit-dialog').showModal();};
$('cancel-edit').onclick=()=>$('edit-dialog').close();
$('edit-form').onsubmit=e=>{e.preventDefault();if(pendingEditCover)return;mutate(async()=>{await send({type:'editWish',wishId:editingWishId,fields:{style:$('edit-style').value,cover:coverDraft,name:$('edit-name').value.trim(),goal:cents($('edit-goal').value),weekly:cents($('edit-weekly').value),deadline:$('edit-deadline').value,extras:cents($('edit-extras').value)}});$('edit-dialog').close();});};
$('purchase-date').value=localDay(new Date());$('purchase-date').max=localDay(new Date());
function viewCard(){
  $('keepsake').focus({preventScroll:true});
  $('keepsake').scrollIntoView({block:'center',behavior:reducedMotion()?'instant':'smooth'});
}
$('view-card').onclick=viewCard;
$('complete-form').onsubmit=async event=>{
  event.preventDefault();
  if (writing) return;
  const wishId=state.wish.id;
  $('finish-status').textContent='';
  await mutate(()=>send({type:'completeWish',wishId,spent:cents($('spent').value),date:$('purchase-date').value,memory:$('memory').value}));
  if (state.wish?.id!==wishId) return;
  if (state.wish.completedAt) viewCard();
  else $('finish-status').textContent=$('message').textContent;
};
$('reopen').onclick=()=>mutate(()=>send({type:'reopenWish',wishId:state.wish.id}));

function openEntry(row=null) {
  if (!state.wish || state.wish.completedAt || $('entry-dialog').open) return;
  entryDraft = {wish:state.wish, entries:state.entries, row, operationId:crypto.randomUUID()};
  $('entry-form').reset();
  $('entry-error').textContent = '';
  $('entry-preview').textContent = '';
  $('entry-heading').textContent = (row ? '更正记录 · ' : '为喜欢存一笔 · ') + state.wish.name;
  if (row) {
    $('amount').value = Math.abs(row.amount)/100;
    $('kind').value = row.amount < 0 ? 'withdrawal' : 'deposit';
    $('note').value = row.note;
    previewEntry();
  }
  $('entry-dialog').showModal();
  $('amount').focus();
}
$('open-entry').onclick = $('device-action').onclick = () => openEntry();
$('close-entry').onclick = () => $('entry-dialog').close();
$('go-ledger').onclick=()=>$('footprints').scrollIntoView({behavior:reducedMotion()?'instant':'smooth'});
$('buy-window').onclick=()=>$('purchase-window').scrollIntoView({behavior:reducedMotion()?'instant':'smooth'});
function signedAmount() {
  return cents($('amount').value) * ($('kind').value === 'withdrawal' ? -1 : 1);
}
function previewEntry() {
  if (!entryDraft) return;
  const {wish, entries, row} = entryDraft;
  const sum = entries.reduce((n,e)=>n+e.amount,wish.initial) - (row?.amount || 0) + signedAmount();
  $('entry-preview').textContent = '记录后余额 ' + money(sum) + ' · 进度 ' +
    Math.round(Math.max(0,sum)/wish.goal*100) + '%';
  $('entry-error').textContent = '';
}
$('amount').oninput=previewEntry;$('kind').onchange=previewEntry;
for(const style of ['cd','mp3','tape']){const b=document.createElement('button');b.type='button';b.className='style-choice';b.dataset.style=style;b.setAttribute('aria-pressed',String(style===selectedStyle));b.innerHTML='<div class="miniature">'+playerMarkup(style,25)+'</div>';const label=document.createElement('span');label.textContent=playerNames[style];b.append(label);b.onclick=()=>{selectedStyle=style;syncWishSetup();for(const el of $('style-picker').children)el.setAttribute('aria-pressed',String(el.dataset.style===style));};$('style-picker').append(b);}
function readPreference(key){try{return localStorage.getItem(key);}catch{return null;}}
function savePreference(key,value){try{localStorage.setItem(key,value);}catch{/* Use the current page's setting. */}}
$('motion').checked=readPreference('wish-motion-off')==='1';document.documentElement.classList.toggle('motion-off',$('motion').checked);$('motion').onchange=()=>{savePreference('wish-motion-off',$('motion').checked?'1':'0');document.documentElement.classList.toggle('motion-off',$('motion').checked);$('cd-stage').dispatchEvent(new Event('cd-update'));};
$('decor').checked=readPreference('wish-decor-off')!=='1';
document.documentElement.classList.toggle('no-decor',!$('decor').checked);
$('decor').onchange=()=>{
  savePreference('wish-decor-off',$('decor').checked?'0':'1');
  document.documentElement.classList.toggle('no-decor',!$('decor').checked);
  renderUnlocks(peakProgress(state.wish,state.entries));
  $('cd-stage').dispatchEvent(new Event('cd-update'));
};
function renderCard(){
  const {wish,entries}=state;
  if (wish?.completedAt) {
    keepsakeCard.show(wish,entries,firstDay(wish,entries),$('show-money').checked);
  }
}
$('show-money').onchange=renderCard;
$('export-card').onclick=()=>keepsakeCard.save();

// Use the same local 400px JPEG for the album, MP3 and keepsake.
async function readCover(file){
  if(!file.type.startsWith('image/') || file.size>10*1024*1024) throw Error('请选择 10 MB 以内的图片。');
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=400;
    const side=Math.min(bitmap.width,bitmap.height);
    canvas.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,400,400);
    return canvas.toDataURL('image/jpeg',.8);
  } finally { bitmap.close(); }
}
async function chooseCover(edit){
  const input=$(edit?'cover-file':'new-cover');
  const file=input.files?.[0];
  if (!file) return;
  const button=$(edit?'save-plan':'create-wish');
  const status=$(edit?'edit-photo-status':'wish-form-feedback');
  if (edit) pendingEditCover=true;
  else pendingNewCover=true;
  input.disabled=button.disabled=true;
  status.textContent='正在准备封面…';
  try{
    const src=await readCover(file);
    if (input.files?.[0]!==file) return;
    if (edit) {
      coverDraft=src;
      status.textContent='已选择封面 · '+file.name;
    } else {
      newCover=src;
      $('cover-thumb').src=src;
      $('cover-thumb').hidden=false;
      $('cover-label').textContent='更换封面';
      status.textContent='';
    }
  }catch(error){
    input.value='';
    status.textContent=error.message || '无法读取图片，请换一张。';
  }finally{
    if (edit) pendingEditCover=false;
    else pendingNewCover=false;
    input.disabled=false;
    button.disabled=!edit && extensionDisconnected;
  }
}
$('new-cover').onchange=()=>chooseCover(false);
$('cover-file').onchange=()=>chooseCover(true);
