const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../wish-site/keepsake.js'),'utf8');
const rabbit='mp3/red-rabbit.jpg';

function fixture(){
  const texts=[],images=[],pending=[];
  const gradient=()=>({addColorStop(){}});
  const ctx={
    fillText(t){texts.push(t);},drawImage(image){images.push(image.src);},
    measureText(t){return {width:Array.from(t).length*36};},
    createConicGradient:gradient,createLinearGradient:gradient,
    save(){},restore(){},translate(){},rotate(){},beginPath(){},arc(){},fill(){},stroke(){},
    strokeRect(){},fillRect(){},clearRect(){texts.length=images.length=0;}
  };
  const canvas={getContext:()=>ctx,setAttribute(k,v){this[k]=v;}};
  const coverCtx=new Proxy({
    measureText:ctx.measureText,createLinearGradient:gradient,createRadialGradient:gradient,createConicGradient:gradient
  },{get(target,key){return target[key]??(()=>{});}});
  const button={};
  const elements={'memory-card':canvas,'export-card':button,'card-status':{},
    'default-cover':{width:150,height:150,getContext:()=>coverCtx},
    'rabbit-cover':{naturalWidth:500,naturalHeight:500,src:rabbit}};
  class Photo {
    constructor(){this.naturalWidth=this.naturalHeight=400;}
    decode(){return new Promise((resolve,reject)=>pending.push({resolve,reject}));}
  }
  const card=vm.runInNewContext(source+'\nkeepsakeCard',{
    document:{getElementById:id=>elements[id],createElement:()=>({src:'bundled',getContext:()=>coverCtx})},Image:Photo,
    money:n=>'¥'+(n/100).toFixed(2),localDay:d=>d.toISOString().slice(0,10)
  });
  return {card,texts,images,pending,canvas,button};
}
const wish={name:'一台相机',completedAt:'2026-12-18',spent:29050,createdAt:'2026-11-01T20:00:00Z'};
const rows=[{amount:10,at:'2026-12-05T10:00Z'},{amount:120,at:'2026-12-05T11:00Z'},{amount:-30,at:'2026-12-06T11:00Z'}];

test('同名同日期的心愿从 MP3 切换到 CD 时重绘默认封面',async()=>{
  const {card,images}=fixture();
  await card.show({...wish,style:'mp3'},rows,'',false);
  assert.deepEqual(images,[rabbit]);
  await card.show({...wish,style:'cd'},rows,'',false);
  assert.deepEqual(images,['bundled']);
});

test('MP3 优先显示上传的照片',async()=>{
  const {card,images,pending}=fixture();
  const cover='data:image/jpeg;base64,abc';
  const loading=card.show({...wish,style:'mp3',cover},rows,'',false);
  pending[0].resolve();
  await loading;
  assert.deepEqual(images,[cover]);
});

test('MP3 上传的照片无法读取时回退到红兔封面',async()=>{
  const {card,images,pending}=fixture();
  const loading=card.show({...wish,style:'mp3',cover:'data:image/jpeg;base64,bad'},rows,'',false);
  pending[0].reject(Error('invalid'));
  await loading;
  assert.deepEqual(images,[rabbit]);
});

test('取消金额后，纪念卡画面与替代文字都不再写入花费，重复存入按天去重',async()=>{
  const {card,canvas,texts,button}=fixture();
  await card.show(wish,rows,'2026-11-02',true);
  assert.match(texts.join(''),/存入 1 天.*3 笔记录.*¥290.50/);
  await card.show(wish,rows,'2026-11-02',false);
  assert.doesNotMatch(texts.join('')+canvas['aria-label'],/290.50|实际花费/);
  assert.equal(button.disabled,false);
  card.clear();
  assert.equal(button.disabled,true);
  assert.doesNotMatch(canvas['aria-label'],/相机/);
});

test('切换心愿时，较早的封面迟到也不会覆盖新卡或泄露金额',async()=>{
  const {card,images,texts,pending}=fixture();
  const old=card.show({...wish,cover:'data:image/jpeg;base64,abc'},rows,'',true);
  await card.show({...wish,name:'心愿小卡'},rows,'',false);
  pending[0].resolve();
  await old;
  assert.deepEqual(images,['bundled']);
  assert.ok(texts.includes('心愿小卡'));
  assert.doesNotMatch(texts.join(''),/一台相机|290.50/);
});

test('无法读取照片时采用默认封面，长留言不会被截断或伪造心动日期',async()=>{
  const {card,images,texts,pending,canvas}=fixture();
  const memory='明天带它去看海。'.repeat(55)+'最后一句。';
  const loading=card.show({...wish,memory,cover:'data:image/jpeg;base64,bad'},[],'2026-12-19',false);
  pending[0].reject(Error('invalid'));
  await loading;
  assert.deepEqual(images,['bundled']);
  assert.ok(canvas.height>1500);
  assert.ok(texts.join('').includes(memory));
  assert.doesNotMatch(texts.join(''),/2026.12.19/);
});
