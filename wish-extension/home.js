const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(n/100);
const cents=value=>Math.round(Number(value)*100);
let state={wish:null,entries:[],watchItems:[],observations:[]};
let writing=false, selectedStyle='cd', editingEntry=null, coverDraft='';
const reducedMotion=()=>document.documentElement.classList.contains('motion-off')||matchMedia('(prefers-reduced-motion: reduce)').matches;
async function send(message){const result=await chrome.runtime.sendMessage(message);if(!result.ok)throw Error(result.error);}
const localDay=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
async function mutate(job){if(writing)return;writing=true;try{await job();$('message').textContent='';await render();}catch(e){$('message').textContent=e.message;$('entry-error').textContent=e.message;}finally{writing=false;}}
async function render(){
  const data=await chrome.storage.local.get(['wish','entries','wishes','watchItems','observations']);
  state={wish:null,entries:[],watchItems:[],observations:[],...data};
  const w=state.wish;
  if(w&&data.wishes){const i=data.wishes.findIndex(x=>x.id===(w.id||'original'));if(i>=0)data.wishes[i]={...w,entries:state.entries};}
  $('wish-switch').replaceChildren();
  const list=[...(data.wishes||[])];if(w&&!list.some(x=>x.id===(w.id||'original')))list.push({...w,id:w.id||'original'});
  for(const item of list)$('wish-switch').add(new Option(`${item.completedAt?'已完成 · ':''}${item.name}`,item.id));
  $('wish-switch').value=w?.id||'original';$('edit-wish').disabled=!w;
  const ongoing=list.filter(x=>!x.completedAt);$('capacity').textContent=`${ongoing.length}/3 个心愿正在播放 · 完成后收入收藏`;$('new-wish').disabled=ongoing.length>=3;
  $('shelf').replaceChildren();$('collection').replaceChildren();$('collection-heading').hidden=!list.some(x=>x.completedAt);
  for(const item of list){const card=document.createElement('button');card.className='shelf-card';card.setAttribute('aria-pressed',String(item.id===(w?.id||'original')));const sum=(item.entries||[]).reduce((n,e)=>n+e.amount,item.initial),pct=Math.min(100,Math.round(sum/item.goal*100));const art=document.createElement('div');art.className='miniature';art.innerHTML=playerMarkup(item.style||'cd',pct);const title=document.createElement('b');title.textContent=item.name;const desc=document.createElement('small');desc.textContent=item.completedAt?'收藏 · '+item.completedAt:`${money(sum)} / ${money(item.goal)} · ${pct}%`;card.append(art,title,desc);card.onclick=()=>mutate(()=>send({type:'switchWish',id:item.id}));$(item.completedAt?'collection':'shelf').append(card);}
  if(!w)return;
  if(!$('setup').dataset.creating)$('setup').hidden=true;$('dashboard').hidden=false;$('heading').textContent=w.name;
  const saved=state.entries.reduce((sum,e)=>sum+e.amount, w.initial),remaining=Math.max(0,w.goal-saved),ratio=Math.min(1,saved/w.goal);
  $('saved').textContent=money(saved);$('remaining').textContent=`目标 ${money(w.goal)} · 还差 ${money(remaining)}`;$('progress').value=ratio*100;
  const weeks=Math.ceil(remaining/w.weekly);const date=new Date();date.setDate(date.getDate()+weeks*7);
  $('estimate').textContent=remaining?`按每周 ${money(w.weekly)}，预计还需 ${weeks} 周（约 ${date.toLocaleDateString()}）。`:'已经攒够了！购买前再确认商品情况与总费用。';
  const today=localDay(new Date()),deposits=state.entries.filter(e=>e.amount>0),days=new Set(deposits.map(e=>localDay(new Date(e.at)))),todayAmount=deposits.filter(e=>localDay(new Date(e.at))===today).reduce((n,e)=>n+e.amount,0);
  $('daily').textContent=`今天存入 ${money(todayAmount)} · 累计攒钱 ${days.size} 天${todayAmount?' · 今天又向心愿走近了一点':' · 今天也可以从一小笔开始'}`;
  $('entry-form').hidden=Boolean(w.completedAt);$('complete-form').hidden=Boolean(w.completedAt);$('reopen').hidden=!w.completedAt;$('completed').hidden=!w.completedAt;
  if(w.completedAt){$('completed').replaceChildren();const h=document.createElement('h2');h.textContent='心愿已实现';const p=document.createElement('p');p.textContent=`${w.completedAt} · 实际花费 ${money(w.spent)} · 留存 ${money(saved-w.spent)}`;const note=document.createElement('p');note.textContent=w.memory||'把这一天，留给未来的自己。';$('completed').append(h,p,note);}
  $('player').innerHTML=playerMarkup(w.style||'cd',ratio*100);
  if(w.cover){const img=document.createElement('img');img.src=w.cover;img.alt='心愿封面';img.className='wish-cover';$('player').querySelector('.album-art, .disc-center, .tape-label')?.append(img);}
  $('device-action').disabled=Boolean(w.completedAt);$('open-entry').hidden=Boolean(w.completedAt);
  $('stage').textContent=w.completedAt?'SIDE B · 心愿已经实现':ratio>=1?'READY · 准备好实现':`${Math.round(ratio*100)}% · 正在播放你的心愿`;
  const peak=Math.max(ratio,...state.entries.reduce((a,e)=>{a.push((a.length?a.at(-1):w.initial)+e.amount);return a;},[]).map(n=>n/w.goal));
  document.documentElement.style.setProperty('--sticker',peak>=.25?1:0);document.documentElement.style.setProperty('--charm',peak>=.75?1:0);
  $('unlocks').replaceChildren();for(const [value,label]of [[.25,'25% 星星贴纸'],[.5,'50% 日期收藏'],[.75,'75% 挂件'],[1,'100% READY']]){const span=document.createElement('span');span.className='unlock'+(peak>=value?' on':'');span.textContent=label;$('unlocks').append(span);}
  $('day-stamps').replaceChildren();for(const d of [...days].sort()){const stamp=document.createElement('button');stamp.className='stamp';stamp.textContent=d.slice(5);stamp.setAttribute('aria-label','查看 '+d+' 的攒钱记录');stamp.onclick=()=>{$('message').textContent=state.entries.filter(e=>localDay(new Date(e.at))===d).map(e=>`${e.amount>0?'存入':'取出'} ${money(Math.abs(e.amount))}${e.note?' · '+e.note:''}`).join('；');};$('day-stamps').append(stamp);}
  $('product').replaceChildren(new Option('选择已添加的监测商品',''));
  for(const item of state.watchItems)$('product').add(new Option(item.lastResult?.title||`商品 ${item.itemId}`,item.itemId));
  $('product').value=w.itemId||'';prices(saved);
  $('ledger').replaceChildren();
  for(const row of [...state.entries].reverse()){const li=document.createElement('li');li.textContent=`${new Date(row.at).toLocaleString()} · ${row.amount>=0?'存入':'取出'} ${money(Math.abs(row.amount))}${row.note?' · '+row.note:''}`;if(!w.completedAt){const edit=document.createElement('button');edit.className='secondary';edit.textContent='更正';edit.onclick=()=>{editingEntry=state.entries.indexOf(row);$('amount').value=Math.abs(row.amount)/100;$('kind').value=row.amount<0?'withdrawal':'deposit';$('note').value=row.note;$('entry-dialog').showModal();previewEntry();};li.append(edit);}$('ledger').append(li);}
}
function prices(saved){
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
 const line=document.createElementNS(svgNS,'polyline');line.setAttribute('points',points.map(p=>p.join(',')).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke','#246c89');line.setAttribute('stroke-width','3');$('chart').append(line);
 for(const [x,y]of points){const circle=document.createElementNS(svgNS,'circle');circle.setAttribute('cx',x);circle.setAttribute('cy',y);circle.setAttribute('r','4');circle.setAttribute('fill','#246c89');$('chart').append(circle);}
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
$('wish-form').onsubmit=e=>{e.preventDefault();mutate(async()=>{const w={name:$('name').value.trim(),goal:cents($('goal').value),initial:cents($('initial').value),style:selectedStyle,weekly:cents($('weekly').value),deadline:$('deadline').value,extras:cents($('extras').value)};await send({type:'createWish',wish:w});delete $('setup').dataset.creating;$('setup').hidden=true;$('wish-form').reset();});};
$('entry-form').onsubmit=e=>{e.preventDefault();mutate(async()=>{const {wish,entries=[]}=await chrome.storage.local.get(['wish','entries']);const amount=cents($('amount').value)*($('kind').value==='withdrawal'?-1:1);if(!Number.isSafeInteger(amount)||!amount)throw Error('金额无效');const row={amount,note:$('note').value.trim(),at:editingEntry===null?new Date().toISOString():entries[editingEntry].at};const next=[...entries];if(editingEntry===null)next.push(row);else next[editingEntry]=row;if(next.reduce((n,r)=>n+r.amount,wish.initial)<0)throw Error('取出金额不能超过已攒金额');await chrome.storage.local.set({entries:next});$('entry-dialog').close();$('entry-form').reset();editingEntry=null;if(!reducedMotion()){$('device-action').classList.add('playing');setTimeout(()=>$('device-action').classList.remove('playing'),1100);}setTimeout(()=>$('message').textContent=`已记录${amount>0?'存入':'取出'} ${money(Math.abs(amount))}。`,0);});};
$('product').onchange=()=>mutate(async()=>{const {wish}=await chrome.storage.local.get('wish');await chrome.storage.local.set({wish:{...wish,itemId:$('product').value}});});
$('backup').onclick=()=>mutate(async()=>{const data=await chrome.storage.local.get(null),url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:3,...data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='wish-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
chrome.storage.onChanged.addListener(()=>render().catch(e=>$('message').textContent=e.message));render().catch(e=>$('message').textContent=e.message);

$('new-wish').onclick=()=>{$('setup').dataset.creating='1';$('setup').hidden=false;$('setup').scrollIntoView({behavior:'smooth'});};
$('cancel-new').onclick=()=>{delete $('setup').dataset.creating;if(state.wish)$('setup').hidden=true;};
$('wish-switch').onchange=()=>mutate(()=>send({type:'switchWish',id:$('wish-switch').value}));
$('edit-wish').onclick=()=>{const w=state.wish;$('edit-style').value=w.style||'cd';coverDraft=w.cover||'';$('edit-name').value=w.name;$('edit-goal').value=w.goal/100;$('edit-weekly').value=w.weekly/100;$('edit-deadline').value=w.deadline||'';$('edit-extras').value=(w.extras||0)/100;$('edit-dialog').showModal();};
$('cancel-edit').onclick=()=>$('edit-dialog').close();
$('edit-form').onsubmit=e=>{e.preventDefault();mutate(async()=>{await send({type:'editWish',fields:{style:$('edit-style').value,cover:coverDraft,name:$('edit-name').value.trim(),goal:cents($('edit-goal').value),weekly:cents($('edit-weekly').value),deadline:$('edit-deadline').value,extras:cents($('edit-extras').value)}});$('edit-dialog').close();});};
$('purchase-date').value=localDay(new Date());$('purchase-date').max=localDay(new Date());
$('complete-form').onsubmit=e=>{e.preventDefault();mutate(()=>send({type:'completeWish',spent:cents($('spent').value),date:$('purchase-date').value,memory:$('memory').value}));};
$('reopen').onclick=()=>mutate(()=>send({type:'reopenWish'}));

function openEntry(){if(!state.wish||state.wish.completedAt)return;editingEntry=null;$('entry-form').reset();$('entry-error').textContent='';$('entry-preview').textContent='';$('entry-dialog').showModal();$('amount').focus();}
$('open-entry').onclick=openEntry;$('device-action').onclick=openEntry;$('close-entry').onclick=()=>$('entry-dialog').close();
$('buy-window').onclick=()=>$('purchase-window').scrollIntoView({behavior:reducedMotion()?'instant':'smooth'});
function previewEntry(){const amount=cents($('amount').value)*($('kind').value==='withdrawal'?-1:1),w=state.wish;if(!w||!Number.isFinite(amount))return;let sum=state.entries.reduce((n,e)=>n+e.amount,w.initial);if(editingEntry!==null)sum-=state.entries[editingEntry].amount;sum+=amount;$('entry-preview').textContent=`记录后余额 ${money(sum)} · 进度 ${Math.round(Math.max(0,sum)/w.goal*100)}%`;$('entry-error').textContent='';}
$('amount').oninput=previewEntry;$('kind').onchange=previewEntry;
for(const style of ['cd','mp3','tape']){const b=document.createElement('button');b.type='button';b.className='style-choice';b.dataset.style=style;b.setAttribute('aria-pressed',String(style===selectedStyle));b.innerHTML='<div class="miniature">'+playerMarkup(style,25)+'</div>';const label=document.createElement('span');label.textContent=playerNames[style];b.append(label);b.onclick=()=>{selectedStyle=style;for(const el of $('style-picker').children)el.setAttribute('aria-pressed',String(el.dataset.style===style));};$('style-picker').append(b);}
$('motion').checked=localStorage.getItem('wish-motion-off')==='1';document.documentElement.classList.toggle('motion-off',$('motion').checked);$('motion').onchange=()=>{localStorage.setItem('wish-motion-off',$('motion').checked?'1':'0');document.documentElement.classList.toggle('motion-off',$('motion').checked);};
$('decor').checked=localStorage.getItem('wish-decor-off')!=='1';document.documentElement.classList.toggle('no-decor',!$('decor').checked);$('decor').onchange=()=>{localStorage.setItem('wish-decor-off',$('decor').checked?'0':'1');document.documentElement.classList.toggle('no-decor',!$('decor').checked);};
$('export-card').onclick=()=>{const w=state.wish;if(!w?.completedAt){$('message').textContent='买到并记录完成后，就能保存纪念卡。';return;}const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1200;const ctx=canvas.getContext('2d');ctx.fillStyle='#e8f0ff';ctx.fillRect(0,0,1000,1200);ctx.strokeStyle='#9eb4d7';ctx.strokeRect(45,45,910,1110);ctx.fillStyle='#304a88';ctx.font='24px monospace';ctx.fillText('ASUWISH / SIDE B',90,120);ctx.font='140px serif';ctx.fillText('✳',410,350);ctx.font='40px sans-serif';const chars=[...w.name];for(let i=0;i<Math.min(4,Math.ceil(chars.length/18));i++)ctx.fillText(chars.slice(i*18,i*18+18).join(''),90,470+i*54);ctx.font='26px sans-serif';ctx.fillText('心愿实现于 '+w.completedAt,90,730);const days=new Set(state.entries.filter(e=>e.amount>0).map(e=>localDay(new Date(e.at)))).size;ctx.fillText(`攒钱 ${days} 天 · ${state.entries.length} 笔足迹`,90,785);if($('show-money').checked)ctx.fillText('实际花费 '+money(w.spent),90,840);ctx.font='23px sans-serif';const words=[...(w.memory||'把喜欢的生活，慢慢播放。')];for(let i=0;i<4;i++)ctx.fillText(words.slice(i*30,i*30+30).join(''),90,935+i*38);canvas.toBlob(blob=>{const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='asuwish-memory.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});};
$('cover-file').onchange=async()=>{const file=$('cover-file').files[0];if(!file)return;try{if(!file.type.startsWith('image/')||file.size>10*1024*1024)throw Error('请选择 10MB 以内的图片');const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');canvas.width=400;canvas.height=400;const ctx=canvas.getContext('2d'),side=Math.min(bitmap.width,bitmap.height);ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,400,400);bitmap.close();coverDraft=canvas.toDataURL('image/jpeg',.8);}catch(e){$('message').textContent=e.message;}};
