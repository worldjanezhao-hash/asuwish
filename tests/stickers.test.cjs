const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function element() {
  const classes = new Set();
  return Object.assign(new EventTarget(), {
    dataset:{}, children:[], style:{setProperty(){}},
    classList:{
      contains:name=>classes.has(name),
      toggle:(name,on)=>on ? classes.add(name) : classes.delete(name)
    },
    append(...items){ this.children.push(...items); },
    replaceChildren(...items){ this.children=items; },
    add(){}, reset(){}, setAttribute(){}, removeAttribute(){}, close(){}, scrollIntoView(){}
  });
}

async function fixture(wishes,screen='records',player='cd') {
  const elements = new Map();
  function $(id) {
    if (!elements.has(id)) elements.set(id,element());
    return elements.get(id);
  }
  $('html').dataset={screen,player};
  $('cd-stage').closest=()=>$('deck');
  $('decor').click=function(){this.checked=!this.checked;this.onchange();};
  let current=wishes[0];
  const context=vm.createContext({
    Event,Option:class {},matchMedia:()=>({matches:false}),
    keepsakeCard:{clear(){},previewCover(){}},
    document:{documentElement:$('html'),getElementById:$,createElement:element},
    localStorage:{getItem(){return null;},setItem(){}},
    wishApi:{onChanged(){},async get(){
      const {entries,...wish}=current;
      return {wish,wishes,entries};
    }}
  });
  for (const file of ['players.js','home.js']) {
    vm.runInContext(fs.readFileSync(require.resolve('../wish-site/'+file),'utf8'),context,{filename:file});
  }
  await vm.runInContext('initialWishRender',context);
  return {$,stage:$('cd-stage'),show(wish){current=wish;return context.render();}};
}

function wish(id,style,initial,...amounts) {
  return {id,name:id,style,initial,goal:10000,weekly:1000,
    entries:amounts.map(amount=>({amount,at:'2026-12-16T08:00:00Z'}))};
}

test('期初恰好 25% 后首次取出仍保留星星，切换心愿和新建预览不借用贴纸',async()=>{
  const unlocked=wish('旧相机','cd',2500,-500);
  const below=wish('新相机','cd',2499);
  const {$,stage,show}=await fixture([unlocked,below]);
  assert.equal(stage.dataset.sticker,'true');
  assert.equal(typeof $('unlocks').children[0].onclick,'function');
  await show(below);
  assert.equal(stage.dataset.sticker,'false');
  assert.equal($('unlocks').children[0].onclick,undefined);
  below.entries.push({amount:1,at:'2026-12-16T08:00:00Z'});
  await show(below);
  assert.equal(stage.dataset.sticker,'true');
  await show(unlocked);
  assert.equal(stage.dataset.sticker,'true');
  $('new-wish').onclick();
  assert.equal(stage.dataset.sticker,'false');
  $('cancel-new').onclick();
  assert.equal(stage.dataset.sticker,'true');
});

test('关闭装饰后点击已解锁的星星，恢复贴纸并通知模型展示',async()=>{
  const {$,stage}=await fixture([wish('耳机','mp3',0,2500)]);
  let shown=false;
  stage.addEventListener('show-sticker',()=>{shown=stage.dataset.sticker==='true';});
  $('decor').click();
  assert.equal(stage.dataset.sticker,'false');
  $('unlocks').children[0].onclick();
  assert.equal(shown,true);
});

test('挂坠按当前心愿的峰值解锁，达到 75% 后取出仍保留，切换心愿和装饰开关即时生效',async()=>{
  const cd=wish('唱片','cd',0,7500,-1000);
  const below=wish('耳机','mp3',7499);
  const tape=wish('磁带','tape',8000);
  const {$,stage,show}=await fixture([cd,below,tape]);
  assert.equal(stage.dataset.charm,'true');
  assert.equal(stage.inert,true);
  await show(below);
  assert.equal(stage.dataset.charm,'false');
  assert.equal(stage.inert,false);
  assert.equal($('unlocks').children[2].onclick,undefined);
  await show(tape);
  assert.equal(stage.dataset.charm,'true');
  assert.equal($('device-action').inert,true);
  $('decor').click();
  assert.equal(stage.dataset.charm,'false');
  assert.equal($('device-action').inert,false);
  $('unlocks').children[2].onclick();
  assert.equal(stage.dataset.charm,'true');
});

test('MP3 入口、转场和新建预览隐藏挂坠，回到已保存的记录时显示',async()=>{
  const {$,stage}=await fixture([wish('耳机','mp3',7500)],'intro','mp3');
  assert.equal(stage.dataset.charm,'false');
  $('html').dataset.screen='records';
  $('html').classList.toggle('docking',true);
  stage.dispatchEvent(new Event('cd-update'));
  assert.equal(stage.dataset.charm,'false');
  assert.equal(stage.classList.contains('charm-space'),true);
  $('html').classList.toggle('docking',false);
  stage.dispatchEvent(new Event('cd-update'));
  assert.equal(stage.dataset.charm,'true');
  $('new-wish').onclick();
  assert.equal(stage.dataset.charm,'false');
  $('cancel-new').onclick();
  assert.equal(stage.dataset.charm,'true');
});

test('MP3 入口按正在预览的心愿显示星星，装饰开关即时生效',async()=>{
  const cd=wish('唱片','cd',3000);
  const first=wish('耳机','mp3',1000);
  const second=wish('旅行','mp3',500,2000,-1000);
  const {$,stage}=await fixture([cd,first,second],'intro','mp3');
  assert.equal(stage.track.id,first.id);
  assert.equal(stage.dataset.sticker,'false');
  stage.dispatchEvent(new CustomEvent('mp3-skip',{detail:'next'}));
  assert.equal(stage.track.id,second.id);
  assert.equal(stage.dataset.sticker,'true');
  for(const checked of [false,true]) {
    $('decor').checked=checked;
    $('decor').onchange();
    assert.equal(stage.dataset.sticker,String(checked));
  }
  stage.dispatchEvent(new CustomEvent('mp3-skip',{detail:'previous'}));
  assert.equal(stage.dataset.sticker,'false');
  for(const player of ['cd','mp3']) {
    $('html').dataset.player=player;
    stage.dispatchEvent(new Event('cd-update'));
    assert.equal(stage.dataset.player,player);
    assert.equal(stage.dataset.sticker,String(player==='cd'));
  }
});
