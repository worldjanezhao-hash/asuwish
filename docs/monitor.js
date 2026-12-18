let replacing=null;
const $=id=>document.getElementById(id);
async function send(message) {
  const result=await wishApi.sendMessage(message);
  if(!result?.ok) throw new Error(result?.error||'操作失败');
  return result;
}
function requireNamingSupport(){
  if (!wishApi.canRenameItems) throw Error('请到浏览器扩展管理页重新加载「心愿价格记录」0.9.1，再刷新本页。');
}

// Keep the editor outside the list. Price checks refresh the cards while the user types.
let editSession=0;
function setSaving(busy) {
  $('save-name').disabled=busy;
  $('rename-input').readOnly=busy;
  $('cancel-rename').textContent=busy?'关闭':'取消';
}
function editName(item) {
  editSession++;
  setSaving(false);
  $('rename').dataset.itemId=item.itemId;
  $('rename-product').textContent=`商品 ${item.itemId}`;
  $('rename-input').value=item.customName||'';
  $('rename-input').placeholder=item.lastResult?.title||`商品 ${item.itemId}`;
  $('name-error').textContent='';
  $('rename').showModal();
  $('rename-input').select();
}
$('cancel-rename').onclick=()=>$('rename').close();
$('rename-form').onsubmit=async event=>{
  event.preventDefault();
  if ($('save-name').disabled) return;
  const session=editSession;
  const itemId=$('rename').dataset.itemId, customName=$('rename-input').value.trim();
  try {
    requireNamingSupport();
    setSaving(true);
    $('name-error').textContent='正在保存，关闭窗口后会继续处理。';
    await send({type:'renameItem',itemId,customName});
    if (session===editSession) $('rename').close();
    await action(render);
  } catch(error) {
    const active=session===editSession && $('rename').open;
    $(active?'name-error':'message').textContent=error.message;
  } finally {
    if (session===editSession) setSaving(false);
  }
};
let renderId=0;
async function render() {
  const id=++renderId;
  const {watchItems=[],observations=[]}=await wishApi.get(['watchItems','observations']);
  if (id!==renderId) return;
  $('items').replaceChildren();
  for(const item of watchItems) {
    const article=document.createElement('article'), link=document.createElement('a');
    const heading=document.createElement('div'), rename=document.createElement('button');
    heading.className='product-heading';
    link.href=item.url;
    link.target='_blank';
    link.rel='noopener';
    link.textContent=wishApi.itemLabel(item);
    rename.textContent='重命名';
    rename.className='secondary';
    rename.setAttribute('aria-label','重命名 '+link.textContent);
    rename.onclick=()=>editName(item);
    heading.append(link,rename);
    article.append(heading);
    if (item.customName) {
      const original=document.createElement('span');
      original.className='item-number';
      original.textContent=`商品 ${item.itemId}`;
      article.append(original);
    }
    const info=document.createElement('p'), result=item.lastResult;
    info.textContent=`目标价：${item.targetPrice?'¥'+item.targetPrice:'未设置'} · ${result?(result.ok?(['removed','sold'].includes(result.status)?(result.status==='sold'?'已售出':'已下架')+'，请更新同类商品链接':'最新 ¥'+result.price):result.error)+' · '+new Date(result.attemptedAt).toLocaleString():'等待首次检查'}`;article.append(info);
    if(['removed','sold'].includes(item.availability)){
      const warning=document.createElement('p');warning.textContent='该商品已不可购买。请换一件同型号、相近成色的商品继续观察。';article.append(warning);
      const replace=document.createElement('button');replace.textContent='更新同类链接';replace.onclick=()=>{replacing=item.itemId;$('custom-name').value=item.customName||'';$('url').value='';$('target').value=item.targetPrice||'';$('message').textContent='请粘贴新的同类商品链接后点击添加商品，旧商品历史保留，关联心愿将自动切换。';$('url').focus();};article.append(replace);
    }
    const history=document.createElement('ul');
    for(const row of observations.filter(row=>row.itemId===item.itemId).slice(-10).reverse()) {
      const li=document.createElement('li');li.textContent=`${new Date(row.observedAt).toLocaleString()} · ¥${row.price} · ${row.source==='scheduled-visible-page'?'自动读取，未经人工确认':'人工确认'}`;history.append(li);
    }
    article.append(history);
    if(result?.diagnostics){const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent='检查诊断（可复制给开发者）';pre.style.whiteSpace='pre-wrap';pre.textContent=JSON.stringify(result.diagnostics,null,2);details.append(summary,pre);article.append(details);}
    const remove=document.createElement('button');remove.className='secondary';remove.textContent='停止并移除监测';remove.onclick=()=>action(async()=>{await send({type:'removeItem',itemId:item.itemId});await render();});article.append(remove);$('items').append(article);
  }
}
async function action(job) {try {await job();}catch(error){$('message').textContent=error.message;}}
$('settings').onsubmit=event=>{event.preventDefault();action(async()=>{await send({type:'saveSettings',settings:{time:$('time').value,enabled:$('enabled').checked}});$('message').textContent='每日检查设置已保存。';});};
$('add').onsubmit=event=>{
  event.preventDefault();
  if ($('add-submit').disabled) return;
  action(async()=>{
    const customName=$('custom-name').value.trim();
    if (customName) requireNamingSupport();
    $('add-submit').disabled=true;
    try {
      await send({type:'addItem',url:$('url').value,customName,targetPrice:$('target').value,replaceItemId:replacing});
      replacing=null;
      $('add').reset();
      $('message').textContent='已添加，可立即检查或等待每日任务。';
      await render();
    } finally { $('add-submit').disabled=false; }
  });
};
$('run').onclick=()=>action(async()=>{ $('run').disabled=true;$('message').textContent='正在逐个检查，每件商品最多等待约 20 秒。';try{const result=await send({type:'runNow'});$('message').textContent=`本次成功 ${result.success} 件，失败 ${result.failed} 件。失败商品请展开检查诊断。`;await render();}finally{$('run').disabled=false;}});
$('export').onclick=()=>action(async()=>{const data=await wishApi.get(['watchItems','observations','settings']);const url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:2,...data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='wish-monitor.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
wishApi.onChanged(()=>action(render));
action(async()=>{
  try {
    const {settings={time:'18:00',enabled:true}}=await wishApi.get('settings');
    $('time').value=settings.time;
    $('enabled').checked=settings.enabled;
    $('monitor-controls').hidden=false;
  } catch(error) {
    $('extension-info').hidden=false;
    $('connection-error').textContent=error.message;
    return;
  } finally {
    $('connecting').hidden=true;
  }
  await render();
});
