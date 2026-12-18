const {test, before} = require('node:test');
const assert = require('node:assert/strict');

let T, model, camera, controlAt;
before(async () => {
  T = await import('../wish-site/vendor/three.module.min.js');
  const mp3 = await import('../wish-site/mp3/model.js');
  controlAt = mp3.controlAt;
  // Skip texture painting only. Build the real geometry and raycast against every part.
  const ctx = new Proxy({
    createImageData:()=>({data:[]}), measureText:s=>({width:String(s).length*10})
  }, {get:(obj,key)=>obj[key]??(()=>({addColorStop(){}}))});
  const old = globalThis.document;
  try {
    globalThis.document = {createElement:()=>({getContext:()=>ctx})};
    model = mp3.buildMP3(T,new T.Scene(),{capabilities:{getMaxAnisotropy:()=>1}});
  } finally {
    if (old) globalThis.document=old;
    else delete globalThis.document;
  }
  camera = new T.PerspectiveCamera(34,1,.1,100);
  camera.position.z=5.4;
  camera.updateMatrixWorld();
});

function pose(x=0,y=0,z=0) {
  model.machine.rotation.set(x,y,z);
  model.machine.updateMatrixWorld(true);
}

function hitAt(point) {
  const ray = new T.Raycaster();
  ray.setFromCamera(point.clone().project(camera),camera);
  const hit = ray.intersectObject(model.machine,true).find(h=>h.object.material.depthWrite);
  assert.ok(hit,'射线应落到实体机身');
  return controlAt(model,hit);
}

test('MP3 正面、倾斜及横向旋转后，白色圆环四个方向和独立中心键均可准确命中',()=>{
  pose();
  const {wheel,center} = model;
  const bounds = new T.Box3().setFromObject(wheel);
  const radius = bounds.getSize(new T.Vector3()).x/2;
  const origin = bounds.getCenter(new T.Vector3());
  const keys = [[0,1,'menu'],[0,-1,'play'],[-1,0,'previous'],[1,0,'next']];
  const targets = keys.map(([x,y,name])=>[
    model.machine.worldToLocal(origin.clone().add(new T.Vector3(x,y,0).multiplyScalar(radius*.76))), name
  ]);
  targets.push([model.machine.worldToLocal(center.getWorldPosition(new T.Vector3())),'center']);
  for(const angles of [[0,0,0],[-.22,.46,-.15],[.25,-.55,Math.PI/2]]) {
    pose(...angles);
    for (const [point,name] of targets) {
      assert.equal(hitAt(model.machine.localToWorld(point.clone())),name);
    }
  }
});

test('MP3 背面朝向用户时，按键被外壳挡住，不能穿透触发播放',()=>{
  pose(0,Math.PI);
  const {center,wheel} = model;
  const button = center.getWorldPosition(new T.Vector3());
  assert.equal(hitAt(button),null);
  const size = new T.Box3().setFromObject(wheel).getSize(new T.Vector3());
  button.y -= size.y*.38;
  assert.equal(hitAt(button),null);
});

test('手机竖屏放大时，转动中的 MP3 仍在实际可视宽度内',async()=>{
  const {framePlayer}=await import('../wish-site/cd/animation.js');
  const phoneCamera=new T.PerspectiveCamera(34,1,.1,100);
  const visible=390/530;
  for(let i=0;i<36;i++) {
    pose(i*.27,i*.13,i*Math.PI/18);
    framePlayer(phoneCamera,model,0,visible);
    phoneCamera.updateMatrixWorld();
    for (const {x,y} of model.bodySilhouette) {
      for(const z of [model.bottom,model.top]) {
        const p=new T.Vector3(x,y,z).applyMatrix4(model.machine.matrixWorld).project(phoneCamera);
        assert.ok(Math.abs(p.x)<visible && p.y>-.8 && p.y<.94);
      }
    }
  }
});

async function displayFixture(t) {
  const {createDisplay}=await import('../wish-site/mp3/display.js');
  const painted=[],images=[],covers=[];
  const ctx=new Proxy({
    measureText:s=>({width:String(s).length*15}),
    fillText:s=>painted.push(s),
    drawImage:image=>covers.push(image.src)
  },{get:(obj,key)=>obj[key]??(()=>({addColorStop(){}}))});
  const {document,Image}=globalThis;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  globalThis.Image=class {
    constructor(){ images.push(this); }
    load(){
      this.complete=true;
      this.width=this.height=this.naturalWidth=this.naturalHeight=500;
      this.onload?.();
    }
  };
  t.after(()=>{
    if(document) globalThis.document=document;else delete globalThis.document;
    if(Image) globalThis.Image=Image;else delete globalThis.Image;
  });
  const display=createDisplay(T,model.screen,()=>{},()=>false);
  return {display,painted,images,covers};
}

test('默认使用带版本的红兔子原图，自定义封面优先，切换心愿后恢复默认图',async t=>{
  const {display,images,covers}=await displayFixture(t);
  const cover='data:image/jpeg;base64,AAAA';
  display.update({id:'a',cover});
  const [rabbit,custom]=images;
  assert.match(String(rabbit.src),/mp3\/red-rabbit\.jpg\?v=[\w.-]+$/);
  custom.load();
  rabbit.load(); // An earlier request may finish after the user's cover.
  display.draw(0);
  assert.equal(covers.at(-1),cover);
  covers.length=0;
  display.update({id:'b'});
  display.draw(200);
  assert.equal(covers.at(-1),rabbit.src);
  display.update({id:'a',cover});
  display.update({id:'b'});
  images.at(-1).load();
  display.draw(400);
  assert.equal(covers.at(-1),rabbit.src);
});

test('液晶屏菜单和储蓄记录使用当前心愿，关闭动效后进度直接到位',async t=>{
  const {display,painted}=await displayFixture(t);
  display.update({id:'a',name:'旅行相机',saved:18000,goal:20000,ratio:.9,
    rows:[{amount:1000,at:'2026-12-15T12:00:00Z'}]});
  display.draw(0);
  assert.ok(painted.includes('90%') && painted.includes('¥180 / ¥200'));
  assert.equal(display.draw(200),false);
  display.press('menu');
  display.press('previous',true);
  assert.equal(display.label,'菜单 · 最近记录');
  display.press('center');
  display.draw(300);
  assert.ok(painted.includes('+ ¥10'));
  assert.equal(display.press('next',true),'skip');
  display.update({id:'b',name:'滑板',saved:4000,goal:20000,ratio:.2});
  painted.length=0;
  display.draw(400);
  assert.ok(painted.includes('滑板') && painted.includes('20%') && !painted.includes('旅行相机'));
});

test('挂坠解锁时退出 MP3 菜单，静止画面保留当前心愿和进度',async t=>{
  const {display,painted}=await displayFixture(t);
  const track={id:'a',name:'旅行相机',saved:14000,goal:20000,ratio:.7};
  display.update(track);
  display.press('menu');
  assert.equal(display.menu,true);
  display.update({...track,saved:15000,ratio:.75},true);
  display.draw(0);
  assert.equal(display.menu,false);
  assert.ok(painted.includes('旅行相机') && painted.includes('75%'));
  assert.equal(display.draw(200),false);
});

test('MP3 有实际厚度，屏幕在转轮上方，旋转时整机保留画面边距',()=>{
  pose();
  const {machine,screen,wheel} = model;
  const bounds = new T.Box3().setFromObject(machine,true);
  const {x,y,z} = bounds.getSize(new T.Vector3());
  assert.ok(y>x && x>z && z>.05, '机身应为有厚度的竖版随身听');
  assert.ok(new T.Box3().setFromObject(screen).min.y>new T.Box3().setFromObject(wheel).max.y);
  // All vertices lie within the eight corners of the local box.
  const corners=[];
  for(const x of [bounds.min.x,bounds.max.x])
    for(const y of [bounds.min.y,bounds.max.y])
      for(const z of [bounds.min.z,bounds.max.z])
        corners.push(machine.worldToLocal(new T.Vector3(x,y,z)));
  for(let i=0;i<12;i++)for(let j=0;j<12;j++){
    pose(i*Math.PI/6,j*Math.PI/6,-.15);
    for (const p of corners) {
      const point=machine.localToWorld(p.clone()).project(camera);
      assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y))<.97,'机身被画布边缘裁切');
    }
  }
});
