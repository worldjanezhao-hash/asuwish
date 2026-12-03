let gatewayIndex=0,gatewayAwake=false;
const gatewayStyles=['cd','mp3','tape'];
function drawGateway(){
 const style=gatewayStyles[gatewayIndex];
 $('gateway-art').innerHTML=playerMarkup(style,0);
 $('gateway-name').textContent=playerNames[style];
 $('gateway-hint').textContent='轻触设备，唤醒心愿';$('gateway-play').hidden=true;gatewayAwake=false;
 $('gateway-device').classList.remove('awake');
}
function showGateway(){document.body.classList.add('at-gateway');drawGateway();}
$('gateway-prev').onclick=()=>{gatewayIndex=(gatewayIndex+2)%3;drawGateway();};
$('gateway-next').onclick=()=>{gatewayIndex=(gatewayIndex+1)%3;drawGateway();};
$('gateway-device').onclick=()=>{
 gatewayAwake=true;$('gateway-device').classList.add('awake');$('gateway-play').hidden=false;
 const match=(state.wishes||[]).find(w=>!w.completedAt&&(w.style||'cd')===gatewayStyles[gatewayIndex]);
 $('gateway-hint').textContent=match?`已唤醒：${match.name}`:'设备已唤醒，按播放装入心愿';
};
$('gateway-play').onclick=async()=>{
 if(!gatewayAwake)return;
 $('gateway-play').disabled=true;
 try{
 const style=gatewayStyles[gatewayIndex];
 const candidates=[...(state.wishes||[])];if(state.wish&&!candidates.some(w=>w.id===state.wish.id))candidates.push(state.wish);
 const match=candidates.find(w=>!w.completedAt&&(w.style||'cd')===style);
 if(match){await send({type:'switchWish',id:match.id||'original'});await render();}
 else {selectedStyle=style;for(const el of $('style-picker').children)el.setAttribute('aria-pressed',String(el.dataset.style===style));$('setup').dataset.creating='1';$('setup').hidden=false;}
 document.body.classList.remove('at-gateway');window.scrollTo(0,0);
 }catch(e){$('gateway-hint').textContent=e.message;}finally{$('gateway-play').disabled=false;}
};
$('back-gateway').onclick=showGateway;
$('gateway-device').onpointermove=event=>{
 if(event.pointerType!=='mouse'||reducedMotion())return;
 const r=event.currentTarget.getBoundingClientRect();
 event.currentTarget.style.setProperty('--rx',`${-(event.clientY-r.top-r.height/2)/22}deg`);
 event.currentTarget.style.setProperty('--ry',`${(event.clientX-r.left-r.width/2)/22}deg`);
};
$('gateway-device').onpointerleave=()=>{$('gateway-device').style.setProperty('--rx','0deg');$('gateway-device').style.setProperty('--ry','0deg');};
showGateway();
