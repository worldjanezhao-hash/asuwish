import {createScene, addLighting} from './scene.js?v=bed720c2e041';
import {buildPlayer} from './model.js?v=d9fb7116aca2';
import {bindControls} from './controls.js?v=96f86ef0eb98';
import {startAnimation} from './animation.js?v=d6694f8f6aa2';
import {buildMP3} from '../mp3/model.js?v=30d1294e072b';
import {createDisplay} from '../mp3/display.js?v=1f16f3a26255';

// The resin edge follows the die cut in the sticker's 120-unit viewBox.
function starGeometry(T) {
  const points=Array.from({length:10},(_,i)=>{
    const angle=i*Math.PI/5, radius=(i%2 ? 31 : 61)/120;
    return new T.Vector2(Math.sin(angle)*radius,Math.cos(angle)*radius-2/120);
  });
  const shape=new T.Shape();
  points.forEach((p,i)=>{
    const trim=i%2 ? .075 : .145;
    const a=p.clone().lerp(points[(i+9)%10],trim);
    const b=p.clone().lerp(points[(i+1)%10],trim);
    if (!i) shape.moveTo(a.x,a.y);
    else shape.lineTo(a.x,a.y);
    shape.quadraticCurveTo(p.x,p.y,b.x,b.y);
  });
  shape.closePath();
  const bevel=.012;
  const geometry=new T.ExtrudeGeometry(shape,{
    depth:.007, bevelThickness:bevel, bevelSize:.019, bevelOffset:-.013,
    bevelSegments:5, curveSegments:6
  });
  geometry.translate(0,0,bevel);
  // Project the foil across the curved lip without repeating it down the sides.
  const {position,uv}=geometry.attributes;
  for (let i=0;i<uv.count;i++) uv.setXY(i,position.getX(i)+.5,position.getY(i)+.5);
  return geometry;
}

export function mount(T) {
  const viewOptions = new URLSearchParams(location.search);
  const root = document.documentElement;
  const host = document.getElementById('cd-stage');
  const stage = createScene(T);
  const model = buildPlayer(T, stage.scene, stage.renderer);
  addLighting(T, stage.scene);
  const state = {target:0, isPlaying:false, playStarted:0, needsRender:true};
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let mp3, sticker;
  const options = {
    viewOptions, openAngle:-1.36, playRestZ:model.playback.position.z,
    get inWish() { return root.dataset.screen === 'records'; },
    get busy() { return host.inert || root.classList.contains('moving') || root.classList.contains('docking'); },
    get canPlay() { return !this.busy && (!this.inWish || host.dataset.action === 'save'); },
    allowMotion: () => !host.inert && !reduceMotion.matches && !root.classList.contains('motion-off'),
    onPlay: () => host.dispatchEvent(new Event('cd-play')),
    onKey: key => {
      const canSkip=!!host.track?.canSkip;
      if (mp3.display.press(key,canSkip)==='skip') {
        host.dispatchEvent(new CustomEvent('mp3-skip',{detail:key}));
      }
      updateLabels();
    }
  };

  function updateLabels() {
    const play = document.getElementById('play');
    const hint = document.getElementById('interaction-hint');
    const active = !!state.mp3;
    const canSave = host.dataset.action === 'save';
    const action = options.inWish ? '攒一笔' : '进入心愿';
    play.disabled = !options.canPlay;
    play.hidden = options.inWish && !canSave;
    play.setAttribute('aria-label',options.inWish ? '为当前心愿攒一笔' : active?'播放 MP3，进入心愿':'播放 CD，进入心愿');
    document.getElementById('open').hidden = active;
    document.getElementById('mp3-keys').hidden = !active;
    const status=document.getElementById('mp3-status');
    status.textContent=active ? [mp3.display.label,host.track?.name,host.track?.id?Math.round(host.track.ratio*100)+'%':''].filter(Boolean).join(' · ') : '';
    hint.textContent=active && mp3.display.menu ? '沿环滑动或按左右键 · 中键确认' :
      options.inWish && !canSave ? active?'拖动旋转 · 中键切换画面':'拖动旋转' :
      '拖动旋转 · 按 ▶Ⅱ '+action;
  }
  function updateSticker() {
    if (host.dataset.sticker!=='true' || host.dataset.player==='tape') {
      sticker?.removeFromParent();
      return;
    }
    if (!sticker) {
      const url=new URL('../star-sticker.svg?v=f61a9e9019f1',import.meta.url);
      const map=new T.TextureLoader().load(url.href,()=>{
        sticker.material.opacity=1;
        state.needsRender=true;
      });
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=Math.min(8,stage.renderer.capabilities.getMaxAnisotropy());
      sticker=new T.Mesh(starGeometry(T),new T.MeshPhysicalMaterial({
        map, transparent:true, opacity:0, depthWrite:false, toneMapped:false,
        roughness:.42, metalness:.11, clearcoat:1, clearcoatRoughness:.16
      }));
    }
    // Attach to the metal face so the star follows the hinge and is hidden from behind.
    const face=state.mp3?.machine||model.lid;
    if (sticker.parent===face) return;
    sticker.scale.setScalar(state.mp3 ? .31 : .365);
    sticker.rotation.z=state.mp3 ? -.045 : .14;
    if (state.mp3) sticker.position.set(-.485,-.93,.146);
    else sticker.position.set(-.48,-.735,model.crownHeight+.001);
    face.add(sticker);
  }
  function updateControls() {
    const active=host.dataset.player==='mp3';
    if (active && !mp3) {
      mp3=buildMP3(T,stage.scene,stage.renderer);
      mp3.initialAngle=[-.145,-.24,.135];
      mp3.machine.rotation.set(...mp3.initialAngle);
      mp3.display=createDisplay(T,mp3.screen,()=>{state.needsRender=true;},options.allowMotion);
    }
    model.machine.visible=model.floor.visible=!active;
    if (mp3) mp3.machine.visible=mp3.floor.visible=active;
    // An LCD refresh alone doesn't change the silhouette on the desk.
    stage.renderer.shadowMap.autoUpdate=!active;
    state.mp3=active?mp3:null;
    // The printed charm is aligned to the default pose of the closed player.
    if (host.inert) host.dispatchEvent(new Event('show-sticker'));
    updateSticker();
    if (active) mp3.display.update(host.track,host.inert);
    updateLabels();
    state.needsRender = true;
  }
  host.addEventListener('cd-update', updateControls);
  reduceMotion.addEventListener('change', updateControls);
  bindControls(T, model, stage, state, options);
  updateControls();
  startAnimation(model, stage, state, {...options, onReady:updateLabels,
    docking:()=>root.dataset.screen==='records' && root.classList.contains('moving'),
    visible:()=>host.getClientRects().length > 0});
}
