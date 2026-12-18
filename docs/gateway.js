let gatewayIndex=0,gatewayAwake=false;
const gatewayStyles=['cd','mp3','tape'];
function drawGateway(){
 const style=gatewayStyles[gatewayIndex];
 $('gateway-art').innerHTML=playerMarkup(style,0);
 $('gateway-name').textContent=playerNames[style];
 $('gateway-hint').textContent=style!=='tape'?'轻触打开 '+playerNames[style]:'轻触设备，唤醒心愿';
 $('gateway-play').hidden=true;gatewayAwake=false;
 $('gateway-device').classList.remove('awake');
}
function showGateway(){document.body.classList.add('at-gateway');drawGateway();}
$('gateway-prev').onclick=()=>{gatewayIndex=(gatewayIndex+2)%3;drawGateway();};
$('gateway-next').onclick=()=>{gatewayIndex=(gatewayIndex+1)%3;drawGateway();};
$('gateway-device').onclick=()=>{
 if(gatewayStyles[gatewayIndex]!=='tape'){closeGateway();returnToPlayer(gatewayStyles[gatewayIndex]);return;}
 gatewayAwake=true;$('gateway-device').classList.add('awake');$('gateway-play').hidden=false;
 const match=(state.wishes||[]).find(w=>!w.completedAt&&(w.style||'cd')===gatewayStyles[gatewayIndex]);
 $('gateway-hint').textContent=match?`已唤醒：${match.name}`:'设备已唤醒，按播放装入心愿';
};
function closeGateway(){
 document.body.classList.remove('at-gateway');
 window.scrollTo(0,0);
}
async function playWish(style,previewId){
 const candidates=[...(state.wishes||[])];if(state.wish&&!candidates.some(w=>w.id===state.wish.id))candidates.push(state.wish);
 const matches=w=>w&&!w.completedAt&&(w.style||'cd')===style;
 const match=candidates.find(w=>previewId && w.id===previewId && matches(w)) || (matches(state.wish)?state.wish:candidates.find(matches));
 if(match){
  delete $('setup').dataset.creating;
  syncWishSetup();
  if(!state.wish||(match.id||'original')!==(state.wish.id||'original')){
   await send({type:'switchWish',id:match.id||'original'});
   await render();
  }
 }else if(candidates.filter(w=>!w.completedAt).length>=3){
  delete $('setup').dataset.creating;
  syncWishSetup();
 }else{
  selectedStyle=style;
  for(const el of $('style-picker').children)el.setAttribute('aria-pressed',String(el.dataset.style===style));
  $('setup').dataset.creating='1';
  syncWishSetup();
 }
 closeGateway();
}
$('gateway-play').onclick=async()=>{
 if(!gatewayAwake)return;
 const style=gatewayStyles[gatewayIndex];
 $('gateway-play').disabled=true;
 try{
  await playWish(style);
 }catch(e){$('gateway-hint').textContent=e.message;}finally{$('gateway-play').disabled=false;}
};
$('gateway-device').onpointermove=event=>{
 if(event.pointerType!=='mouse'||reducedMotion())return;
 const r=event.currentTarget.getBoundingClientRect();
 event.currentTarget.style.setProperty('--rx',`${-(event.clientY-r.top-r.height/2)/22}deg`);
 event.currentTarget.style.setProperty('--ry',`${(event.clientX-r.left-r.width/2)/22}deg`);
};
$('gateway-device').onpointerleave=()=>{$('gateway-device').style.setProperty('--rx','0deg');$('gateway-device').style.setProperty('--ry','0deg');};

const root = document.documentElement;
const host = $('cd-stage');
const surface = $('surface');
let flight;
let entering = false;
history.scrollRestoration = 'manual';

function showScreen(screen) {
  if (root.dataset.screen === screen) return;
  const records = screen === 'records';
  const before = surface.getBoundingClientRect();
  flight?.cancel();
  flight = null;
  root.classList.remove('moving');
  document.querySelector('.header-settings').open=false;
  root.dataset.screen = screen;
  window.scrollTo({top:0,behavior:'instant'});
  host.dispatchEvent(new Event('cd-update'));
  const after = surface.getBoundingClientRect();
  if (!records) $(root.dataset.player==='mp3'?'play':'open').focus({preventScroll:true});
  if (!reducedMotion() && before.width && after.width && !surface.hidden) {
    // Translate the actual WebGL surface, keeping its projection and scene alive.
    const dx = before.left - after.left + (before.width - after.width)/2;
    const dy = before.top - after.top + (before.height - after.height)/2;
    root.classList.add('moving');
    host.dispatchEvent(new Event('cd-update'));
    const motion = surface.animate([
      {transform:'translate('+dx+'px,'+dy+'px) scale('+before.width/after.width+')'},
      {transform:'none'}
    ], {duration:records ? 790 : 640,easing:'cubic-bezier(.22,.75,.17,1)'});
    flight = motion;
    return motion.finished.catch(()=>{}).then(()=>{
      if (flight !== motion) return;
      root.classList.remove('moving');
      flight = null;
      host.dispatchEvent(new Event('cd-update'));
    });
  }
}

async function enterRecords() {
  if (entering || flight || root.dataset.screen !== 'intro') return;
  entering = true;
  try {
    // Start the move immediately even if the extension is still waking up.
    const url = new URL(location.href);
    url.searchParams.set('view','wishes');
    history.pushState({fromCd:true},'',url);
    const style=root.dataset.player||'cd';
    const previewId=style==='mp3'?host.track?.id:null;
    // Retain the same visible machine until selection and docking both finish.
    root.classList.add('docking');
    // Prepare cached data before measuring the final layout. Slow reads must not stall the motion.
    // Even offline, preview the selected style in the disabled creation form.
    const selectPlayer=()=> {
      if (!extensionDisconnected || !state.wish) return playWish(style,previewId);
    };
    const selection = $('record-data').hidden
      ? initialWishRender.then(()=>{ if (root.dataset.screen === 'records') return selectPlayer(); })
      : selectPlayer();
    await Promise.all([showScreen('records'), Promise.resolve(selection).catch(reportWishError)]);
    host.previewId=undefined;
  } catch(error) {
    reportWishError(error);
  } finally {
    entering=false;
    root.classList.remove('docking');
    host.dispatchEvent(new Event('cd-update'));
  }
}
let returningStyle;
function chooseIntro(style) {
  const url=new URL(location.href);
  url.searchParams.delete('view');
  const natural=url.pathname.endsWith('/mp3.html')?'mp3':'cd';
  if (style===natural) url.searchParams.delete('player');
  else url.searchParams.set('player',style);
  root.dataset.player=style;
  history.replaceState(null,'',url);
}
$('switch-device').onclick=()=>{
  if (flight || entering || root.dataset.screen!=='intro') return;
  chooseIntro(root.dataset.player==='mp3'?'cd':'mp3');
  host.dispatchEvent(new Event('cd-update'));
  if (!reducedMotion() && !surface.hidden) {
    surface.animate([{opacity:.2},{opacity:1}],{duration:270,easing:'ease-out'});
  }
};
function returnToPlayer(style) {
  const target=style || (host.dataset.record==='mp3'?'mp3':'cd');
  if (history.state?.fromCd) {
    returningStyle=target;
    history.back();
    return;
  }
  chooseIntro(target);
  showScreen('intro');
}
host.addEventListener('cd-play',()=>{
  if (flight || entering) return;
  if (root.dataset.screen === 'records') openEntry();
  else enterRecords();
});
$('skip').onclick=enterRecords;
$('back-gateway').onclick=()=>returnToPlayer();
$('choose-player').onclick=()=>{
  $('library').close();
  gatewayIndex=Math.max(0,gatewayStyles.indexOf(state.wish?.style));
  showGateway();
};
$('exit-gateway').onclick=closeGateway;

addEventListener('popstate',()=>{
  for (const modal of document.querySelectorAll('dialog[open]')) modal.close();
  document.body.classList.remove('at-gateway');
  const query=new URLSearchParams(location.search);
  const records=query.get('view')==='wishes';
  if (!records && returningStyle) chooseIntro(returningStyle);
  else root.dataset.player=query.get('player')==='mp3' || (!query.has('player')&&location.pathname?.endsWith('/mp3.html'))?'mp3':'cd';
  returningStyle=undefined;
  showScreen(records?'records':'intro');
});
addEventListener('resize',()=>flight?.cancel());
host.addEventListener('cd-update',()=>{ if (reducedMotion()) flight?.cancel(); });
addEventListener('click',event=>{
  const settings=document.querySelector('.header-settings');
  if (!settings.contains(event.target)) settings.open=false;
});
addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    document.querySelector('.header-settings').open=false;
    if(document.body.classList.contains('at-gateway')) closeGateway();
  }
});
const gatewayUrl=new URL(location.href);
const autoplay=gatewayUrl.searchParams.get('play');
if(['cd','mp3'].includes(autoplay)){
  gatewayUrl.searchParams.delete('play');
  gatewayUrl.searchParams.set('view','wishes');
  history.replaceState(null,'',gatewayUrl);
  initialWishRender.then(()=>playWish(autoplay)).catch(reportWishError);
}
