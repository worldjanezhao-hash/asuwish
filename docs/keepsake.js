// The preview canvas is the file. No second layout, remote images or ledger export.
const keepsakeCard=(()=>{
  const red='#9e3050', ink='#3c292e', muted='#785e60';
  const serif='Georgia,"Times New Roman","Songti SC","Noto Serif CJK SC",serif';
  const sans='"Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif';
  const mono='Menlo,Consolas,monospace';
  const canvas=document.getElementById('memory-card');
  const download=document.getElementById('export-card');
  const status=document.getElementById('card-status');
  let revision=0, lastKey='', fileName='';
  const thumbnail=document.getElementById('default-cover');
  const sleeve=document.createElement('canvas');
  sleeve.width=sleeve.height=600;
  const rabbit=document.getElementById('rabbit-cover');
  let printedTitle;

  // Measure the rendered font, including mixed CJK/Latin and emoji. The paper
  // can grow below the artwork so even a long memory prints in full.
  function wrap(ctx,text,width){
    const lines=[];
    const segmenter=typeof Intl.Segmenter==='function' && new Intl.Segmenter('zh',{granularity:'grapheme'});
    for (const paragraph of text.trim().split(/\s*\n\s*/)) {
      let line='';
      const chars=segmenter?Array.from(segmenter.segment(paragraph),x=>x.segment):Array.from(paragraph);
      // Balance short dedications and keep closing punctuation on the same line.
      const length=ctx.measureText(paragraph).width;
      const limit=length>width && length<1.8*width?length/2+ctx.measureText('心').width:width;
      for(const char of chars){
        const next=ctx.measureText(line+char).width;
        if (line && next>limit && (next>width+20 || !/^[，。！、？；：”」）》]/.test(char))) {
          lines.push(line);
          line='';
        }
        line+=char;
      }
      lines.push(line);
    }
    return lines;
  }

  // One print master for the small sleeve and the full-size souvenir.
  function printSleeve(name){
    if(printedTitle===name)return sleeve;
    const c=sleeve.getContext('2d');
    const paper=c.createLinearGradient(0,0,180,600);
    paper.addColorStop(0,'#98283c');paper.addColorStop(.58,'#831d33');paper.addColorStop(1,'#5d1628');
    c.fillStyle=paper;c.fillRect(0,0,600,600);
    c.fillStyle=c.strokeStyle='#fff2d7';
    c.lineWidth=3;c.strokeRect(21,21,558,558);
    c.textAlign='center';c.font='italic bold 31px '+serif;
    c.fillText('Asuwish Records',300,80);
    c.save();c.translate(300,271);c.rotate(-.38);
    for(let i=0;i<5;i++){
      c.beginPath();c.ellipse(0,0,238-i*17,84+i*10,0,0,Math.PI*2);
      c.lineWidth=i===0?5:2;c.stroke();
    }
    c.restore();
    function glint(x,y,r){
      c.save();c.translate(x,y);c.scale(.76*r,r);
      c.beginPath();c.moveTo(0,-1);
      for(let i=0;i<4;i++){
        c.quadraticCurveTo(.08,-.08,1,0);c.rotate(Math.PI/2);
      }
      c.closePath();c.fill();c.restore();
    }
    glint(300,271,155);glint(445,330,40);glint(132,190,29);
    c.font='bold 49px '+serif;
    const lines=wrap(c,name,490);
    if(lines.length>2)lines[1]+='…';
    lines.slice(0,2).forEach((s,i)=>c.fillText(s,300,(lines.length>1?480:507)+i*56,493));
    // Filter once before the browser tilts the sleeve at 55–90 CSS pixels.
    const small=thumbnail.getContext('2d');
    small.imageSmoothingQuality='high';
    small.drawImage(sleeve,0,0,thumbnail.width,thumbnail.height);
    printedTitle=name;
    return sleeve;
  }

  function defaultCover(wish){
    return wish.style==='mp3' && !(rabbit.complete && !rabbit.naturalWidth)
      ? rabbit : printSleeve(wish.name);
  }

  function previewCover(wish){
    const photo=document.getElementById('cd-cover');
    function display(image){
      photo.hidden=photo!==image;
      rabbit.hidden=rabbit!==image;
      thumbnail.hidden=sleeve!==image;
    }
    const fallback=()=>display(defaultCover(wish));
    rabbit.onerror=()=>{if(!rabbit.hidden)fallback();};
    if(wish.cover?.startsWith('data:image/jpeg;base64,')){
      photo.onerror=fallback;
      if(photo.src!==wish.cover)photo.src=wish.cover;
      if(photo.complete && !photo.naturalWidth)fallback();
      else display(photo);
    }else{
      photo.onerror=null;
      photo.removeAttribute('src');
      fallback();
    }
  }

  function drawRecord(c){
    c.save();
    c.translate(802,497);
    function ring(radius,fill){
      c.beginPath();c.arc(0,0,radius,0,Math.PI*2);
      c.fillStyle=fill;c.fill();
    }
    const foil=c.createConicGradient(-1.67,0,0);
    const shades=['#fffdf2','#a6a5aa','#d1c6dd','#fff','#f0fadc','#ccddff','#f5ccdc','#fff6df',
      '#bec3c0','#fff','#aea5a9','#dadaed','#fff9f1','#eac1d7','#cbe9ee','#fff','#999aa2','#fffdf2'];
    shades.forEach((shade,i)=>foil.addColorStop(i/(shades.length-1),shade));
    c.shadowColor='#4e2a2b44';c.shadowOffsetY=14;c.shadowOffsetX=7;c.shadowBlur=18;
    ring(270,'#a49790');c.shadowColor='transparent';
    ring(267,'#fff');ring(263,foil);
    for(let r=112;r<262;r+=2.3){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);
      c.lineWidth=.65;c.strokeStyle='#4e3e5424';c.stroke();
    }
    ring(112,'#ffffffad');ring(106,'#ffffff22');ring(94,red);
    c.fillStyle='#fff7ed';c.textAlign='center';
    c.font='italic bold 22px '+serif;c.fillText('ASUWISH',0,-51);
    c.font='16px '+mono;c.fillText('SIDE B',0,64);
    ring(44,'#ae9a94');ring(39,'#fff');ring(34,'#ded4cc');ring(29,'#faf3e9');
    c.restore();
  }

  function drawSleeve(c,image){
    c.save();c.translate(447,495);c.rotate(-.085);
    c.shadowColor='#42282652';c.shadowOffsetX=8;c.shadowOffsetY=15;c.shadowBlur=24;
    c.fillStyle='#fffefa';c.fillRect(-278,-278,556,556);c.shadowColor='transparent';
    const width=image.naturalWidth||image.width, height=image.naturalHeight||image.height;
    const side=Math.min(width,height);
    c.drawImage(image,(width-side)/2,(height-side)/2,side,side,-267,-267,534,534);
    const highlight=c.createLinearGradient(-280,50,230,-250);
    highlight.addColorStop(0,'#ffffff00');highlight.addColorStop(.6,'#ffffff04');
    highlight.addColorStop(.61,'#ffffff24');highlight.addColorStop(1,'#ffffff00');
    c.fillStyle=highlight;c.fillRect(-267,-267,534,534);
    c.translate(-193,-244);c.rotate(-.48);
    c.fillStyle='#edb2bbba';c.fillRect(-122,-29,244,58);
    c.fillStyle='#fff3';for(let x=-120;x<121;x+=6)c.fillRect(x,-29,1.2,58);
    c.restore();
  }

  function draw(data,image){
    const c=canvas.getContext('2d');
    const titleFont='bold '+(Array.from(data.name).length>12?54:70)+'px '+serif;
    c.font=titleFont;
    const title=wrap(c,data.name,734);
    c.font='36px '+sans;
    const memory=wrap(c,data.note,988);
    const offset=(title.length-1)*79;
    const height=1500+offset+Math.max(0,memory.length-3)*56;
    canvas.height=height;
    function type(text,x,y,font,color=ink,align='left'){
      c.font=font;c.fillStyle=color;c.textAlign=align;c.fillText(text,x,y);
    }
    function line(y){
      c.fillStyle='#bda8a4';c.fillRect(96,y,1008,2);
    }
    const paper=c.createLinearGradient(0,0,1200,height);
    paper.addColorStop(0,'#fff9ed');paper.addColorStop(.56,'#fffdf7');paper.addColorStop(1,'#f9eae6');
    c.fillStyle=paper;c.fillRect(0,0,1200,height);
    c.strokeStyle='#c8a7a6';c.lineWidth=2;c.strokeRect(40,40,1120,height-80);
    type('ASUWISH',96,126,'italic bold 59px '+serif,red);
    type('✦',110+c.measureText('ASUWISH').width,104,'29px '+serif,red);
    type('W I S H   R E C O R D S',885,120,'23px '+mono,muted,'right');
    c.fillStyle=red;c.fillRect(930,79,172,54);
    type('SIDE B',1016,117,'bold 32px '+mono,'#fff','center');
    line(157);
    drawRecord(c);
    drawSleeve(c,image);
    title.forEach((s,i)=>type(s,98,925+i*79,titleFont));
    c.save();c.translate(980,892);c.rotate(-.14);
    c.strokeStyle=red;c.lineWidth=4;c.strokeRect(-111,-44,222,88);
    c.lineWidth=1.5;c.strokeRect(-103,-36,206,72);
    type('如愿以偿',0,15,'bold 43px '+serif,red,'center');c.restore();
    type(data.dates,100,1006+offset,'32px '+sans,red);
    line(1054+offset);
    memory.forEach((s,i)=>type(s,100,1133+offset+i*56,'36px '+sans));
    line(height-194);
    c.font='32px '+sans;c.fillStyle=ink;c.textAlign='left';
    c.fillText(data.summary,100,height-129,753);
    type('为喜欢的东西，慢慢攒一首歌。',100,height-78,'italic 29px '+serif,muted);
    c.fillStyle=muted;
    for(let x=889,i=0;x<1099;i++){
      const w=[3,7,2,4,9,2,4,2,5][i%9];
      c.fillRect(x,height-153,w,46);x+=w+(i%3+1)*2;
    }
    type('AW / '+data.date.replaceAll('-',''),1104,height-76,'24px '+mono,muted,'right');
    // Small, stable flecks of paper grain stay identical when the price is hidden.
    let seed=217;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    c.fillStyle='#5733380b';
    for(let i=0;i<height*33;i++)c.fillRect(rand()*1200,rand()*height,1.6,1.6);
  }

  function clear(){
    if(!lastKey)return;
    revision++;lastKey='';fileName='';
    canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
    canvas.setAttribute('aria-label','心愿纪念卡预览');
    download.disabled=true;
    status.textContent='';
  }

  async function show(wish,entries,start,showPrice){
    const date=wish.completedAt;
    const days=new Set(entries.filter(e=>e.amount>0).map(e=>localDay(new Date(e.at)))).size;
    const dates=[];
    if (start && start<=date) dates.push((wish.createdAt?'心动于 ':'首次记录 ')+start.replaceAll('-','.'));
    dates.push('如愿于 '+date.replaceAll('-','.'));
    const data={name:wish.name,date,dates:dates.join('     /     '),
      note:wish.memory?.trim()||'那天的心动，今天如愿了。',
      summary:(days?'存入 '+days+' 天    ·    ':'')+(entries.length?entries.length+' 笔记录':'如愿纪念')+
        (showPrice && Number.isFinite(wish.spent)?'    ·    实际花费 '+money(wish.spent):'')};
    const cover=wish.cover?.startsWith('data:image/jpeg;base64,')?wish.cover:'';
    const key=JSON.stringify([data,cover,wish.style]);
    if(lastKey===key)return;
    clear();
    const token=++revision;
    lastKey=key;
    download.disabled=true;
    status.textContent='正在冲印纪念卡…';
    try{
      let image;
      if(cover){
        const photo=new Image();
        photo.src=cover;
        try{await photo.decode();image=photo;}catch{/* use the player's default artwork */}
      }
      if(token!==revision)return;
      image??=defaultCover(wish);
      if(image===rabbit && !rabbit.naturalWidth){
        try{await rabbit.decode();}catch{if(token===revision)image=printSleeve(wish.name);}
      }
      if (token!==revision)return;
      draw(data,image);
      canvas.setAttribute('aria-label',[data.name,data.dates,data.note,data.summary].join('。'));
      fileName='ASUWISH-'+date+'.png';
      status.textContent='';
      download.disabled=false;
    }catch{
      if(token!==revision)return;
      lastKey='';
      status.textContent='纪念卡暂时无法生成。心愿已保存，请刷新页面重试。';
    }
  }

  function save(){
    if(!fileName||download.disabled)return;
    const token=revision;
    canvas.toBlob(blob=>{
      if(token!==revision)return;
      if(!blob){status.textContent='图片保存失败，请重试。';return;}
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);link.download=fileName;link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    },'image/png');
  }
  return {clear,show,save,previewCover};
})();
