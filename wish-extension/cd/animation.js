// Bound both faces of each part against the four perspective frustum planes.
// Shift only when an edge is close. Retreat only if the whole span cannot fit.
export function framePlayer(camera, model, opening, visibleWidth=1) {
  const {machine,lid,bodySilhouette,lidSilhouette,bottom,crownHeight,lidPanelY} = model;
  const slope = Math.tan(camera.fov * Math.PI / 360);
  const side = slope * camera.aspect * .87 * visibleWidth;
  const top = slope * .9;
  const lower = slope * .76; // Leave space for OPEN and the interaction hint.
  let right = -Infinity, left = -Infinity, up = -Infinity, down = -Infinity;
  let floorZ = Infinity;
  function include(part, outline, back, front, offsetY = 0) {
    const m = part.matrixWorld.elements;
    for (const point of outline) {
      const y = point.y + offsetY;
      const x0 = point.x*m[0] + y*m[4] + m[12];
      const y0 = point.x*m[1] + y*m[5] + m[13];
      const z0 = point.x*m[2] + y*m[6] + m[14];
      for (let face=0; face<2; face++) {
        const depth = face ? front : back;
        const x = x0 + depth*m[8], py = y0 + depth*m[9], z = z0 + depth*m[10];
        right = Math.max(right, x + side*z);
        left = Math.max(left, -x + side*z);
        up = Math.max(up, py + top*z);
        down = Math.max(down, -py + lower*z);
        floorZ = Math.min(floorZ,z);
      }
    }
  }
  include(machine,bodySilhouette,bottom-.022,model.top ?? .119);
  if (lid) include(lid,lidSilhouette,-.025,crownHeight+.022,lidPanelY);
  const distance = Math.max(5.4 + .58*opening, (right + left)/(2*side), (up + down)/(top + lower));
  camera.position.x = Math.min(side*distance-left, Math.max(0, right-side*distance));
  camera.position.y = Math.min(lower*distance-down, Math.max(.19*opening, up-top*distance));
  camera.position.z = distance;
  model.floor.position.z = floorZ - .029;
}

export function startAnimation(model, stage, state, options) {
  const {machine,lid,cd,playback} = model;
  const {renderer,camera,scene} = stage;
  const {openAngle, playRestZ, allowMotion} = options;
  const canvas = renderer.domElement;
  let isReady = false;
  // Both layouts use the same square projection and backing store. Only the
  // displayed size changes while docking, so the GPU never clears mid-flight.
  function resize(){
    // Back the larger portrait MP3 surface with enough pixels for its LCD.
    const portrait=innerWidth/innerHeight<=.75;
    const side = Math.max(1, Math.min(portrait ? innerWidth*1.36 : innerWidth,innerHeight));
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    renderer.setSize(side,side,false);
    state.needsRender = true;
  }
  addEventListener('resize',resize);
  resize();
  function drawMP3(device,time,animate) {
    const {machine,wheel,center,pressed,pressTime}=device;
    const age=time-pressTime;
    const movingKey=animate && age>=0 && age<175;
    const displayChanged=device.display.draw(time);
    if (!state.needsRender && !movingKey && !displayChanged && !device.releasing) return false;
    if (state.needsRender) renderer.shadowMap.needsUpdate=true;
    const travel=movingKey?Math.sin(Math.PI*age/175):0;
    device.releasing=movingKey;
    center.position.z=.129-(pressed==='center' ? .009*travel : 0);
    wheel.rotation.x=(pressed==='play'?1:pressed==='menu'?-1:0)*travel*.017;
    wheel.rotation.y=(pressed==='next'?1:pressed==='previous'?-1:0)*travel*.017;
    if (state.needsRender) {
      machine.updateWorldMatrix(false,false);
      // The square canvas can extend past a phone's edges. Fit the hardware
      // inside the visible strip even when the long edge turns horizontal.
      const visibleWidth=Math.min(1,innerWidth / (canvas.offsetWidth || innerWidth));
      framePlayer(camera,device,0,visibleWidth);
    }
    return true;
  }
  let lastFrame = 0;
  renderer.setAnimationLoop(time=>{
    const seconds = (time - lastFrame) / 1000;
    lastFrame = time;
    const animate=allowMotion();
    if (state.mp3) {
      if (!drawMP3(state.mp3,time,animate)) return;
    } else {
      const delta = state.target - lid.rotation.x;
      const playing = state.isPlaying || options.docking();
      const spinning = animate && (playing || state.target === openAngle);
      if (!state.needsRender && delta === 0 && !spinning) return;
      if (options.visible && !options.visible()) return;
      lid.rotation.x = !animate || Math.abs(delta) < .0003 ? state.target : state.target - delta * Math.exp(-8.35 * seconds);
      if (spinning) cd.rotation.z -= Math.min(seconds,.1) * (playing ? .9 : .55);
      const glow = Math.max(0,Math.min(1,(time-state.playStarted)/960));
      model.lcdFace.material.color.setScalar(animate && playing ? 1 + .45*Math.sin(Math.PI*glow) : 1);
      const press = Math.min(1,Math.max(0,(time - state.playStarted) / 175));
      playback.position.z = playRestZ - (animate && state.isPlaying ? .017 * Math.sin(Math.PI * press) : 0);
      machine.updateWorldMatrix(false,false);
      lid.updateWorldMatrix(false,false);
      framePlayer(camera,model,lid.rotation.x/openAngle);
    }
    renderer.render(scene,camera);
    if (!isReady) {
      isReady = true;
      canvas.classList.add('ready');
      document.getElementById('open').disabled = false;
      options.onReady?.();
    }
    state.needsRender = false;
  });
}
