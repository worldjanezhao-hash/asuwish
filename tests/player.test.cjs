const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const path = require('node:path');

test('本地、发布目录和扩展共用同一组网页资源', () => {
  execFileSync(process.execPath,[path.join(__dirname,'../scripts/sync-site.mjs'),'--check']);
});

test('MP3 入口到机身和按键的每层脚本都按内容更新缓存地址', () => {
  const root=path.join(__dirname,'../wish-site');
  const visited=new Set();
  function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    const source=readFileSync(path.join(root,file),'utf8');
    for (const [,ref,query] of source.matchAll(/["']((?:cd\/|\.{1,2}\/)[\w./-]+\.js)([^"']*)["']/g)) {
      const dependency=path.posix.join(path.posix.dirname(file),ref);
      const bytes=readFileSync(path.join(root,dependency));
      assert.equal(query,'?v='+createHash('sha256').update(bytes).digest('hex').slice(0,12),file+' → '+ref);
      if (!dependency.startsWith('vendor/')) visit(dependency);
    }
  }
  visit('mp3.html');
  for (const file of ['cd/main.js','cd/animation.js','cd/controls.js','mp3/model.js','mp3/display.js']) {
    assert.ok(visited.has(file),file);
  }
});

test('拖动、取消、空白复位、开盖、转盘、按键回弹和减弱动画', async t => {
  const {bindControls} = await import('../wish-site/cd/controls.js');
  const {startAnimation} = await import('../wish-site/cd/animation.js');
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id,Object.assign(new EventTarget(),{classList:{add(){},remove(){},toggle(){}},setAttribute(){}}));
    return elements.get(id);
  };
  for (const [key,value] of Object.entries({
    document:{getElementById:el,body:el('body')},
    location:{protocol:'http:',href:'http://localhost:8765/cd.html'},addEventListener(){},
    innerWidth:900,innerHeight:700
  })) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
  }
  const part = () => ({
    rotation:{set(x,y,z){Object.assign(this,{x,y,z})},x:0,y:0,z:0},
    position:{z:0},matrixWorld:{elements:Array(16).fill(0)},updateWorldMatrix(){}
  });
  const model={machine:part(),cd:part(),lid:part(),playback:part(),latch:part(),
    lcdFace:{material:{color:{setScalar(v){this.value=v}}}},floor:part(),bodySilhouette:[],lidSilhouette:[],bottom:0,crownHeight:0,lidPanelY:0};
  const canvas=Object.assign(el('canvas'),{
    setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:900,height:700})
  });
  const T={Raycaster:class{setFromCamera(){} intersectObject(){return []}},Vector2:class{set(){}}};
  let frame, motion=true, docking=false;
  const stage={camera:{fov:34,position:{},updateProjectionMatrix(){}},
    renderer:{domElement:canvas,setAnimationLoop(fn){frame=fn},render(){},setSize(){}}};
  const options={viewOptions:new URLSearchParams(),canPlay:true,inWish:false,
    docking:()=>docking,allowMotion:()=>motion,openAngle:-1.36,playRestZ:0};
  const state={target:0,needsRender:true,isPlaying:false,playStarted:0};
  bindControls(T,model,stage,state,options);
  startAnimation(model,stage,state,options);
  frame(0);
  const event={pointerId:1,button:0,clientX:0,clientY:0};
  canvas.onpointerdown(event);
  canvas.onpointermove({...event,clientX:40});
  assert.equal(model.machine.rotation.y,-.31+40*.01);
  canvas.onpointercancel(event);
  canvas.onpointermove({...event,clientX:80});
  assert.equal(model.machine.rotation.y,-.31+40*.01);
  canvas.ondblclick(event);
  assert.equal(model.machine.rotation.y,-.31);
  el('open').onclick();
  frame(100);
  assert.ok(model.lid.rotation.x < 0 && model.lid.rotation.x > -1.36);
  assert.equal(model.cd.rotation.z,-.1*.55);
  state.isPlaying=true;
  state.playStarted=100;
  frame(187.5);
  assert.equal(model.playback.position.z,-.017);
  frame(275);
  assert.ok(Math.abs(model.playback.position.z)<1e-10);
  state.isPlaying=false;
  docking=true;
  frame(520);
  assert.ok(model.lcdFace.material.color.value>1.4);
  docking=false;
  motion=false;
  el('side').onclick();
  el('cd-stage').dispatchEvent(new Event('show-sticker'));
  assert.equal(model.machine.rotation.y,-.31);
  assert.equal(el('open').textContent,'OPEN');
  const previous=model.cd.rotation.z;
  frame(600);
  assert.equal(model.lcdFace.material.color.value,1);
  const plays=[];
  options.onPlay=()=>plays.push(options.inWish?'save':'enter');
  el('play').onclick();
  options.inWish=true;
  el('play').onclick();
  options.canPlay=false;
  el('play').onclick();
  assert.deepEqual(plays,['enter','save']);
  assert.equal(model.cd.rotation.z,previous);
  assert.equal(model.lid.rotation.x,0);
});

test('原模型开合及各方向旋转时，底盘和上盖均完整落在视野内',async t=>{
  const T=await import('../wish-site/vendor/three.module.min.js');
  const {buildPlayer}=await import('../wish-site/cd/model.js');
  const {framePlayer}=await import('../wish-site/cd/animation.js');
  // Only texture painting is stubbed. Use the real hinge, outlines and perspective.
  const ctx=new Proxy({createImageData:()=>({data:[]})},{
    get:(obj,key)=>obj[key]??(()=>({addColorStop(){}}))
  });
  const old=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  const model=buildPlayer(T,new T.Scene(),{capabilities:{getMaxAnisotropy:()=>1}});
  const camera=new T.PerspectiveCamera(34,1,.1,100);
  const point=new T.Vector3();
  const {machine,lid,bodySilhouette,lidSilhouette,lidPanelY,crownHeight,bottom}=model;
  for (const opening of [0,.5,1]) {
    lid.rotation.x=-1.36*opening;
    for(let x=0;x<12;x++)for(let y=0;y<12;y++) {
      machine.rotation.set(x*Math.PI/6,y*Math.PI/6,-.11);
      machine.updateWorldMatrix(false,false);
      lid.updateWorldMatrix(false,false);
      framePlayer(camera,model,opening);
      camera.updateMatrixWorld();
      if(!opening) assert.equal(camera.position.z,5.4);
      for (const [part,points,offset,faces] of [
        [lid,lidSilhouette,lidPanelY,[-.025,crownHeight+.022]],
        [machine,bodySilhouette,0,[bottom-.022,.119]]
      ]) for(const p of points) for(const z of faces) {
        point.set(p.x,p.y+offset,z).applyMatrix4(part.matrixWorld).project(camera);
        assert.ok(Math.abs(point.x)<.9 && point.y<.92 && point.y>-.78);
      }
    }
  }
});
