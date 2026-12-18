const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const gateway = fs.readFileSync(require.resolve('../wish-site/gateway.js'),'utf8');

function fixture() {
  const elements = new Map();
  function $(id) {
    if (!elements.has(id)) elements.set(id, Object.assign(new EventTarget(), {
      dataset:{}, classList:{remove(){},add(){}}, focus(){}
    }));
    return elements.get(id);
  }
  const root = $('html');
  root.dataset.screen='intro';
  const events = new EventTarget();
  const location = new URL('http://localhost:8765/cd.html?inspect');
  const animations = [];
  const stats = {pushes:0,entries:0,reduce:false};
  const state={wish:{id:'one',style:'cd'}};
  const switches=[];
  const history = {
    replaceState(state,_,url){ this.state=state; location.href=url; },
    pushState(state,_,url){ this.state=state; location.href=url; stats.pushes++; },
    back(){
      this.state=null;
      location.searchParams.delete('view');
      events.dispatchEvent(new Event('popstate'));
    }
  };
  $('surface').getBoundingClientRect=()=>root.dataset.screen==='intro'
    ? {width:800,height:800,left:200,top:0}
    : {width:400,height:400,left:100,top:150};
  $('surface').animate=frames=>{
    let finish,cancel;
    const finished = new Promise((resolve,reject)=>{ finish=resolve; cancel=reject; });
    const motion = {finished,finish,cancel,frames};
    animations.push(motion);
    return motion;
  };
  vm.runInNewContext(gateway,{
    $,location,history,URL,URLSearchParams,Event,window:{scrollTo(){}},
    document:{documentElement:root,body:$('body'),querySelector:()=>$('.header-settings'),querySelectorAll:()=>[]},
    addEventListener:events.addEventListener.bind(events),
    reducedMotion:()=>stats.reduce,extensionDisconnected:false,
    state,syncWishSetup(){},reportWishError:assert.fail,
    async send({type,id}) {
      assert.equal(type,'switchWish');
      switches.push(id);
      state.wish=state.wishes.find(item=>item.id===id);
    },
    async render() { $('cd-stage').dataset.record=state.wish.style; },
    openEntry(){ stats.entries++; }
  });
  return {$,root,location,animations,stats,state,switches,play:()=>$('cd-stage').dispatchEvent(new Event('cd-play'))};
}
const settled=()=>new Promise(resolve=>setImmediate(resolve));

test('MP3 预览不改账本，播放选中的心愿，返回仍保留 MP3',async()=>{
  const {$,root,location,state,switches,stats,play}=fixture();
  stats.reduce=true;
  state.wishes=[state.wish,{id:'two',style:'mp3'},{id:'three',style:'mp3'}];
  $('switch-device').onclick();
  assert.equal(location.searchParams.get('player'),'mp3');
  $('cd-stage').track={id:'three'};
  assert.deepEqual(switches,[]);
  play();
  await settled();
  assert.deepEqual(switches,['three']);
  assert.equal(state.wish.id,'three');
  assert.equal(root.dataset.screen,'records');
  play();
  assert.equal(stats.entries,1);
  $('back-gateway').onclick();
  assert.equal(root.dataset.screen,'intro');
  assert.equal(root.dataset.player,'mp3');
  assert.equal(location.searchParams.get('player'),'mp3');
  $('switch-device').onclick();
  assert.equal(root.dataset.player,'cd');
  assert.ok(!location.searchParams.has('player'));
});

test('PLAY 在原页面移动同一画布，连按只进入一次，再按记账，后退还原',async()=>{
  const {$,play,root,location,animations,stats}=fixture();
  play(); play();
  assert.equal(stats.pushes,1);
  assert.equal(stats.entries,0);
  assert.equal(root.dataset.screen,'records');
  assert.equal(location.searchParams.get('view'),'wishes');
  assert.equal(animations[0].frames[0].transform,'translate(300px,50px) scale(2)');
  animations[0].finish();
  await settled();
  play();
  assert.equal(stats.entries,1);
  $('back-gateway').onclick();
  assert.equal(root.dataset.screen,'intro');
  assert.equal(animations[1].frames[0].transform,'translate(-300px,-50px) scale(0.5)');
  assert.ok(location.searchParams.has('inspect'));
  assert.equal(location.searchParams.has('view'),false);
  animations[1].finish();
  await settled();
});

test('移动中返回可再次进入，关闭动效后不创建动画',async()=>{
  const {$,play,root,animations,stats}=fixture();
  play();
  $('back-gateway').onclick();
  animations[1].finish();
  await settled();
  stats.reduce=true;
  play();
  await settled();
  assert.equal(root.dataset.screen,'records');
  assert.equal(animations.length,2);
  play();
  assert.equal(stats.entries,1);
});
