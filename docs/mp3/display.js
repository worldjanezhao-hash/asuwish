import { createSleeve } from './sleeve.js?v=0a57ea8e924e';

const pages=['正在播放','储蓄进度','最近记录'];
const cash=cents=>'¥'+(cents/100).toFixed(2).replace(/\.00$/,'');
const ease=t=>1-(1-Math.min(1,Math.max(0,t)))**3;
const W=768, H=576;
function panel(w=W,h=H) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas;
}

export function createDisplay(T,screen,invalidate,allowMotion) {
  const canvas=panel(),ctx=canvas.getContext('2d');
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  screen.material.map=texture;
  screen.material.needsUpdate=true;
  let track={},page=0,menu=false,choice=0;
  let dirty=true,start=performance.now(),previous=0,pressed=-Infinity;
  const sleeve=createSleeve(()=>{dirty=true; invalidate();});
  let lastDraw=-Infinity,slide=0,settling=false;
  const font='-apple-system, "Helvetica Neue", Arial, "PingFang SC", sans-serif';
  function text(str,x,y,size,weight=600,color='#181d27',width=700,align='left') {
    ctx.font=weight+' '+size+'px '+font;
    ctx.textAlign=align;
    ctx.fillStyle=color;
    while (str.length>1 && ctx.measureText(str).width>width) {
      str=Array.from(str.replace(/…$/,'')).slice(0,-1).join('')+'…';
    }
    ctx.fillText(str,x,y);
  }
  function fill(x,y,w,h,...colors) {
    const g=ctx.createLinearGradient(0,y,0,y+h);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    ctx.fillStyle=g; ctx.fillRect(x,y,w,h);
  }
  function header() {
    fill(0,0,W,65,'#ffffff','#ebeff2','#c5c9cd','#afb5bb');
    ctx.fillStyle='#81868f';ctx.fillRect(0,64,W,2);
    text(menu?'MENU':page?pages[page]:track.completed?'已收藏':'Now Playing',24,46,37,700);
    ctx.beginPath();ctx.moveTo(598,14);ctx.lineTo(635,32);ctx.lineTo(598,51);ctx.closePath();
    ctx.fillStyle='#1788b8';ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle='#286583';ctx.stroke();
    ctx.fillStyle='#4e5357';ctx.fillRect(662,14,74,35);ctx.fillRect(736,24,6,14);
    fill(665,17,68,29,'#dcffc0','#96cb3d','#73b124','#548725');
  }
  function meter(value,x,y,width,height) {
    fill(x,y,width,height,'#969ca6','#d8dae2','#eeeef2','#fafbfe','#bbbec6');
    ctx.strokeStyle='#9fa3ae';ctx.lineWidth=1.5;ctx.strokeRect(x,y,width,height);
    if(value>0)fill(x,y,width*value,height,'#1676b6','#65ceff','#009dec','#1386d9');
  }
  function album() {
    const image=sleeve.image;
    if (!image) return;
    const side=Math.min(image.width,image.height);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,338,338);
  }
  function nowPlaying(t,value) {
    ctx.save();ctx.translate(26,100);
    album();
    ctx.translate(0,678);ctx.scale(1,-1);ctx.globalAlpha=.31;album();ctx.restore();
    fill(24,440,344,136,'#f7f8fe00','#f7f8fe','#f7f8fe');
    text(track.name||'As U Wish',396,187,48,740,'#141922',352);
    text('ASUWISH',397,240,33,600);
    text(track.id ? cash(track.saved)+' / '+cash(track.goal) : 'Wish Player',397,286,31,500,'#363b43',340);
    text((track.index||1)+' / '+(track.count||1),397,391,32);
    for(let i=0;i<5;i++){
      const h=allowMotion() ? 10+Math.round(33*(.5+.5*Math.sin(t*.009+i*1.9))) : [16,34,41,20,28][i];
      ctx.fillStyle='#4789b3';ctx.fillRect(648+i*16,391-h,10,h);
    }
    meter(value,119,493,516,33);
    text(Math.round(value*100)+'%',20,524,34,650,'#1c212b',93);
    text('100%',745,524,34,650,'#1c212b',102,'right');
  }
  function progress(value) {
    text(track.name||'还没有装入心愿',40,165,46);
    text(Math.round(value*100)+'%',36,300,105,700,'#187cba');
    meter(value,42,352,684,39);
    text(track.id?'已存 '+cash(track.saved)+'   /   目标 '+cash(track.goal):'按播放键，开始一个心愿',42,489,38,550);
  }
  function entries() {
    const rows=track.rows||[];
    if(!rows.length) text('还没有攒钱记录',W/2,324,44,550,'#596570',690,'center');
    rows.forEach(({at,amount},i)=>{
      const y=161+i*116;
      const d=new Date(at);
      text((d.getMonth()+1)+' 月 '+d.getDate()+' 日',40,y,38,550);
      text((amount<0?'− ':'+ ')+cash(Math.abs(amount)),720,y,43,600,amount<0?'#a24332':'#387447',430,'right');
      ctx.fillStyle='#cdd2d9';ctx.fillRect(40,y+40,680,2);
    });
  }
  function list() {
    pages.forEach((label,i)=>{
      const y=66+i*129,active=i===choice;
      if(active)fill(0,y,W,129,'#71c4fc','#107cdb');
      const color=active?'#fff':'#232932';
      text(label,35,y+84,47,650,color);
      text('›',698,y+84,70,550,color);
    });
    text('左右选择  ·  中键确认',W/2,534,34,500,'#5a6673',700,'center');
  }
  function update(next={},still=false) {
    const changed=next.id!==track.id;
    if (next.cover!==track.cover) sleeve.select(next.cover);
    if (changed || next.ratio!==track.ratio) {
      previous=changed?0:track.ratio||0;
      start=performance.now();
    }
    if (changed || still) {menu=false;page=0;}
    track=next;
    dirty=true;
    invalidate();
  }
  function press(key,canSkip) {
    const step=key==='previous'?-1:1;
    const shift=n=>(n+step+pages.length)%pages.length;
    pressed=performance.now();
    if (key==='menu') {menu=!menu;choice=page;}
    else if (key==='play') {menu=false;page=0;}
    else if (key==='center') {page=menu?choice:(page+1)%pages.length;menu=false;}
    else if (menu) choice=shift(choice);
    else if (canSkip) {page=0;slide=step;return 'skip';}
    else page=shift(page);
    slide=menu?0:step;
    dirty=true;
    invalidate();
  }
  function draw(time) {
    const motion=allowMotion(),age=time-pressed;
    const animating=motion && (age<420 || time-start<690 || (!menu && page===0));
    if (!dirty && !settling && !animating) return false;
    if (!dirty && animating && time-lastDraw<(age<420 || time-start<690?30:100)) return false;
    const ratio=track.ratio||0;
    const value=motion?previous+(ratio-previous)*ease((time-start)/610):ratio;
    fill(0,0,W,H,'#fdfdfd','#f7f8fe');
    header();
    ctx.save();
    ctx.translate(motion?slide*115*(1-ease(age/240)):0,0);
    if(menu)list();
    else if(page===0)nowPlaying(time,value);
    else if(page===1)progress(value);
    else entries();
    ctx.restore();
    if(motion && age<300) {
      ctx.fillStyle='rgba(255,255,255,'+(.39*(1-ease(age/300)))+')';
      ctx.fillRect(0,0,W,H);
    }
    texture.needsUpdate=true;
    settling=motion && (age<300 || time-start<610);
    dirty=false;
    lastDraw=time;
    return true;
  }
  return {update,press,draw,get menu(){return menu;},get label(){return menu?'菜单 · '+pages[choice]:pages[page];}};
}
