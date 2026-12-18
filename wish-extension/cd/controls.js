import {controlAt} from '../mp3/model.js?v=30d1294e072b';

export function bindControls(T, model, stage, state, options) {
  const {machine,lid,latch,playback} = model;
  const {renderer,camera} = stage;
  const {viewOptions, openAngle, allowMotion} = options;
  const initialAngle = [-.34,-.31,-.11];
  const play = document.getElementById('play');
  const open = document.getElementById('open');
  const activeMachine=()=>state.mp3?.machine||machine;
  function press(key) {
    if (!state.mp3 || options.busy || state.isPlaying) return;
    state.mp3.pressed=key;
    state.mp3.pressTime=performance.now();
    state.needsRender=true;
    options.onKey(key);
  }
  function playDevice() {
    if (!options.canPlay || state.isPlaying) return;
    const device=state.mp3;
    press('play');
    state.isPlaying = true;
    state.playStarted = performance.now();
    state.needsRender = true;
    const wasDocked = options.inWish;
    function finish() {
      state.isPlaying = false;
      state.needsRender = true;
      if (state.mp3 === device && options.inWish === wasDocked && options.canPlay) options.onPlay();
    }
    if (allowMotion()) setTimeout(finish, 175);
    else finish();
  }
  play.onclick = playDevice;
  for(const key of ['menu','previous','center','next']) {
    document.getElementById('mp3-'+key).onclick=()=>press(key);
  }

  function toggleLid() {
    if (state.mp3 || state.isPlaying) return;
    state.target = state.target === 0 ? openAngle : 0;
    open.textContent = state.target ? 'CLOSE' : 'OPEN';
    open.setAttribute('aria-pressed',String(Boolean(state.target)));
    state.needsRender = true;
    if (!allowMotion()) lid.rotation.x = state.target;
  }
  open.onclick = toggleLid;
  const showInspection = viewOptions.has('inspect');
  const front = document.getElementById('front');
  const side = document.getElementById('side');
  front.hidden = side.hidden = !showInspection;
  front.onclick=()=>{ activeMachine().rotation.set(0,0,0); state.needsRender = true; };
  side.onclick=()=>{ activeMachine().rotation.set(0,Math.PI/2,0); state.needsRender = true; };
  function resetAngle() {
    activeMachine().rotation.set(...(state.mp3?.initialAngle||initialAngle));
    state.needsRender = true;
  }
  resetAngle();
  document.getElementById('cd-stage').addEventListener('show-sticker',()=>{
    resetAngle();
    if (!state.mp3 && state.target) toggleLid();
  });
  const canvas=renderer.domElement;
  let drag = null;
  let lastEmptyTap = null;
  const raycaster = new T.Raycaster();
  const cursorPosition = new T.Vector2();
  function pointRay(event) {
    const rect = canvas.getBoundingClientRect();
    cursorPosition.set(
      2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height
    );
    raycaster.setFromCamera(cursorPosition,camera);
  }
  function pickPart(event) {
    pointRay(event);
    const hit=raycaster.intersectObject(activeMachine(),true).find(({object})=>object.material.depthWrite);
    if (!hit) return null;
    if (state.mp3) return controlAt(state.mp3,hit)||'body';
    return hit.object===latch?'open':hit.object===playback?'play':'body';
  }
  function interactive(part) {
    return part && part!=='body' && !options.busy && (part!=='play'||options.canPlay);
  }
  function showCursor(event) {
    if (event.pointerType === 'touch') return;
    const part = pickPart(event);
    canvas.classList.toggle('over-key',Boolean(interactive(part)));
  }
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    canvas.classList.remove('dragging','over-key');
  }
  // Only take over a drag that starts on the white ring inside the menu.
  // Resolve the gesture in the tilted wheel's plane, including past ±π.
  function startScroll(event) {
    const device=state.mp3;
    if (!device?.display.menu || options.busy) return null;
    const key=pickPart(event);
    if (!['previous','next','play','menu'].includes(key)) return null;
    const wheel=device.wheel;
    const plane=new T.Plane(new T.Vector3(0,0,1),-.02).applyMatrix4(wheel.matrixWorld);
    const local=new T.Vector3();
    function angle() {
      if (!raycaster.ray.intersectPlane(plane,local)) return null;
      wheel.worldToLocal(local);
      if (Math.hypot(local.x,local.y)<.12) return null;
      return Math.atan2(-local.y,local.x);
    }
    let last=angle(),travel=0;
    return event=>{
      pointRay(event);
      const next=angle();
      if (last!=null && next!=null) travel+=Math.atan2(Math.sin(next-last),Math.cos(next-last));
      last=next;
      const step=Math.PI/4;
      while (Math.abs(travel)>=step) {
        options.onKey(travel>0?'next':'previous');
        travel-=Math.sign(travel)*step;
      }
    };
  }
  canvas.onpointerdown = event => {
    if (drag || event.button !== 0) return;
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      device:activeMachine(),
      scroll:startScroll(event),
      rotationX: activeMachine().rotation.x,
      rotationY: activeMachine().rotation.y,
      moved: false
    };
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = event => {
    if (!drag) {
      showCursor(event);
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    drag.moved ||= Math.hypot(dx,dy) > 5;
    if (!drag.moved) return;
    canvas.classList.add('dragging');
    if (drag.scroll) {
      if (drag.device===state.mp3?.machine && state.mp3.display.menu && !options.busy) drag.scroll(event);
      return;
    }
    drag.device.rotation.y = drag.rotationY + dx * .01;
    drag.device.rotation.x = drag.rotationX + dy * .01;
    state.needsRender = true;
  };
  canvas.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const clicked = drag.device===activeMachine() && !drag.moved && Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY) <= 5;
    endDrag(event);
    const part = clicked ? pickPart(event) : null;
    if (event.pointerType !== 'touch') {
      canvas.classList.toggle('over-key',Boolean(interactive(part)));
    }
    if (interactive(part)) {
      if (part==='open') toggleLid();
      else if (part==='play') playDevice();
      else press(part);
    }
    if (!clicked || part || event.pointerType !== 'touch') {
      lastEmptyTap = null;
      return;
    }
    if (lastEmptyTap && event.timeStamp - lastEmptyTap.time < 350 &&
        Math.hypot(event.clientX - lastEmptyTap.x,event.clientY - lastEmptyTap.y) < 25) {
      lastEmptyTap = null;
      resetAngle();
    } else {
      lastEmptyTap = {time:event.timeStamp,x:event.clientX,y:event.clientY};
    }
  };
  canvas.onpointerleave = () => canvas.classList.remove('over-key');
  canvas.onlostpointercapture = endDrag;
  canvas.onpointercancel = event => {
    endDrag(event);
    lastEmptyTap = null;
  };
  document.getElementById('cd-stage').ondblclick = event => {
    if (event.target === event.currentTarget) resetAngle();
  };
  canvas.ondblclick = event => {
    if (!pickPart(event)) resetAngle();
  };
}
