import { makeMaterials } from './materials.js?v=cddb8e468421';

export function buildPlayer(T, scene, renderer) {
  const machine = new T.Group();
  scene.add(machine);
  const {material, artwork, silver} = makeMaterials(T, renderer);
  function decal(parent,width,height,texture,x,y,z) {
    return mesh(parent,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    }),x,y,z);
  }
  function mesh(parent, geometry, surface, x, y, z) {
    const part = new T.Mesh(geometry,surface);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  function disc(parent,radius,depth,surface,x,y,z){
    const part=mesh(parent,new T.CylinderGeometry(radius,radius,depth,96),surface,x,y,z);
    part.rotation.x=Math.PI/2;
    return part;
  }
  // D-E351 nominal body: 130.6 mm wide, 150.5 mm deep, 26.3 mm thick.
  const mm = 2 / 130.6;
  const bodyHalfWidth = 65.3 * mm;
  const bodyHalfDepth = 75.25 * mm;
  const bodyThickness = 26.3 * mm;
  const edge = .018;
  const width = bodyHalfWidth - edge;
  const depth = bodyHalfDepth - edge;
  const outline = new T.Shape();
  outline.moveTo(0,depth);
  outline.bezierCurveTo(.50,depth,.97,.76,width,.29);
  outline.bezierCurveTo(width,.16,width,-.32,.965,-.55);
  outline.bezierCurveTo(.948,-.72,.83,-.88,.68,-.97);
  outline.bezierCurveTo(.51,-1.079,.27,-depth,0,-depth);
  outline.bezierCurveTo(-.27,-depth,-.51,-1.079,-.68,-.97);
  outline.bezierCurveTo(-.83,-.88,-.948,-.72,-.965,-.55);
  outline.bezierCurveTo(-width,-.32,-width,.16,-width,.29);
  outline.bezierCurveTo(-.97,.76,-.50,depth,0,depth);
  outline.closePath();

  function shell(parent, shape, extrusion, surface, x, y, z, bevel = edge) {
    return mesh(parent, new T.ExtrudeGeometry(shape, {
      depth: extrusion,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 5,
      curveSegments: 48
    }), surface, x, y, z);
  }
  function smoothCasingRim(part) {
    const geometry = part.geometry;
    const positions = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const {start,count} = geometry.groups[1];
    const sharedNormals = new Map();
    const cornerKeys = [];
    for (let index = start; index < start + count; index++) {
      const key = [positions.getX(index),positions.getY(index),positions.getZ(index)]
        .map(value => Math.round(value*100000)).join(',');
      cornerKeys.push(key);
      const normal = new T.Vector3().fromBufferAttribute(normals,index);
      const previous = sharedNormals.get(key);
      if (previous) previous.add(normal);
      else sharedNormals.set(key,normal);
    }
    for (const normal of sharedNormals.values()) normal.normalize();
    for (const [offset,key] of cornerKeys.entries()) {
      const {x,y,z} = sharedNormals.get(key);
      normals.setXYZ(start + offset,x,y,z);
    }
  }

  const base = new T.Group();
  const lid = new T.Group();
  const cd = new T.Group();
  cd.position.y = .107;
  cd.position.z = -.012;
  const buttons = new T.Group();
  machine.add(base, lid, cd, buttons);

  const bottom = -bodyThickness / 2;
  const top = bodyThickness / 2;
  const castMetal = silver(0xb7b5b2,.57,.72,.003);
  smoothCasingRim(shell(base,outline,.192,castMetal,0,0,bottom + edge));
  shell(base,outline,.009,material(0x2b2928,.6),0,0,.027,.009);
  const chassisTop = outline.clone();
  chassisTop.holes.push(ellipsePath(0,cd.position.y,.946,.946));
  smoothCasingRim(shell(base,chassisTop,.042,silver(0xaaa8a5,.53,.7,.0028),0,0,.038));
  disc(base,.948,.012,material(0x222123,.6),0,cd.position.y,.055);

  const lidOutline = new T.Shape();
  lidOutline.moveTo(0,.989);
  lidOutline.bezierCurveTo(.50,.989,.898,.63,.922,.19);
  lidOutline.bezierCurveTo(.948,-.37,.565,-.947,0,-.947);
  lidOutline.bezierCurveTo(-.565,-.947,-.948,-.37,-.922,.19);
  lidOutline.bezierCurveTo(-.898,.63,-.50,.989,0,.989);
  lidOutline.closePath();
  lid.position.set(0,1.03,.123);
  const crownHeight = top - lid.position.z;
  const satinAluminum = silver(0xb8b7b4,.51,.73,.0024);
  const contour = lidOutline.getSpacedPoints(256).slice(0,-1);
  const lidPanelY = -.925;
  const windowX = .337;
  const windowY = -1.414;
  const windowAngle = .89;
  const windowRadiusX = .202;
  const windowRadiusY = .145;

  function ellipsePath(x,y,rx,ry,angle=0) {
    const path = new T.Path();
    path.absellipse(x,y,rx,ry,0,Math.PI * 2,true,angle);
    return path;
  }
  function lidPanel(scale) {
    const shape = new T.Shape(contour.map(point => point.clone().multiplyScalar(scale)));
    shape.holes.push(ellipsePath(windowX,windowY-lidPanelY,windowRadiusX,windowRadiusY,windowAngle));
    return new T.ShapeGeometry(shape,48);
  }
  const crown = lidPanel(.893);
  const crownUv = crown.attributes.uv;
  for (let index = 0; index < crownUv.count; index++) {
    crownUv.setXY(index,.5 + crownUv.getX(index) / 2,.5 + crownUv.getY(index) / 2);
  }
  mesh(lid,crown,satinAluminum,0,lidPanelY,crownHeight);

  // The rim seats just above the chassis, with clearance at the hinge.
  const profile = [
    [.893,crownHeight],[.913,crownHeight - .001],[.935,crownHeight - .006],
    [.956,crownHeight - .016],[.974,crownHeight - .029],[.989,crownHeight - .043],
    [1,crownHeight - .057],[1.003,crownHeight - .066],[1,.002],
    [.998,-.012],[.991,-.021],[.975,-.022],[.958,-.015],[.949,-.004]
  ];
  const positions = [];
  const uvs = [];
  const indices = [];
  for (const [scale,height] of profile) {
    for (const point of contour) {
      const x = point.x * scale;
      const y = point.y * scale;
      const clearance = Math.max(0,-.004-height) * T.MathUtils.smoothstep(point.y,.82,.985);
      positions.push(x,y,height+clearance);
      uvs.push(.5 + x / 2,.5 + y / 2);
    }
  }
  const pointsPerRing = contour.length;
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let point = 0; point < pointsPerRing; point++) {
      const a = ring * pointsPerRing + point;
      const b = ring * pointsPerRing + (point + 1) % pointsPerRing;
      const c = a + pointsPerRing;
      const d = b + pointsPerRing;
      indices.push(a,b,c,b,d,c);
    }
  }
  const lidRim = new T.BufferGeometry();
  lidRim.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  lidRim.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  lidRim.setIndex(indices);
  lidRim.computeVertexNormals();
  mesh(lid,lidRim,satinAluminum,0,lidPanelY,0);
  const innerLidMaterial = material(0x514e4b,.54,.28);
  innerLidMaterial.side = T.BackSide;
  mesh(lid,lidPanel(.949),innerLidMaterial,0,lidPanelY,-.004);
  disc(lid,.22,.009,material(0x282727,.54),0,-.904,-.009);
  disc(lid,.13,.018,material(0x4a4947,.42,.3),0,-.904,-.016);

  decal(lid,.54,.14,artwork(768,200,context => {
    context.font = '600 145px Georgia, serif';
    context.textAlign = 'center';
    context.fillStyle = '#292623b0';
    context.fillText('SONY',384,149);
    context.fillStyle = '#ebe6df';
    context.fillText('SONY',381,144);
    const metal = context.createLinearGradient(0,43,0,149);
    metal.addColorStop(0,'#f5f0ea');
    metal.addColorStop(.48,'#b5b0aa');
    metal.addColorStop(.67,'#77706a');
    metal.addColorStop(1,'#b5aeaa');
    context.fillStyle = metal;
    context.fillText('SONY',384,144);
  }),0,-.635,crownHeight + .0006);
  decal(lid,.64,.19,artwork(768,228,context => {
    context.fillStyle = '#202039';
    context.font = 'italic 800 58px Arial, sans-serif';
    context.fillText('CD WALKMAN',12,72);
    context.fillStyle = '#393530';
    context.font = '36px Arial, sans-serif';
    context.fillText('ESP MAX',14,148);
    context.font = '26px Arial, sans-serif';
    context.fillText('D-E351',206,128);
    context.font = 'italic 700 31px Arial, sans-serif';
    context.fillText('CD-R/RW',206,162);
  }),-.27,-1.13,crownHeight + .0006);

  const hingeMetal = material(0x67615b,.33,.7);
  const hingeAxle = mesh(base,new T.CylinderGeometry(.021,.021,.64,48),hingeMetal,0,1.009,.109);
  hingeAxle.rotation.z = Math.PI / 2;
  for (const [x,length] of [[-.24,.13],[0,.3],[.24,.13]]) {
    const barrel = mesh(base,new T.CylinderGeometry(.037,.037,length,48),hingeMetal,x,1.009,.109);
    barrel.rotation.z = Math.PI / 2;
  }
  const tray = new T.Group();
  tray.position.y = cd.position.y;
  base.add(tray);
  function trayProfile(profile,surface) {
    const points = profile.map(([radius,z])=>new T.Vector2(radius,z));
    const rim = mesh(tray,new T.LatheGeometry(points,160),surface,0,0,0);
    rim.rotation.x = Math.PI / 2;
    rim.receiveShadow = true;
  }
  trayProfile([
    [.960,.0978],[.950,.0978],[.944,.097],[.936,.095],[.929,.092]
  ],silver(0xaaa6a0,.48,.65,.0014));
  trayProfile([
    [.935,.094],[.929,.0918],[.925,.086],[.924,.080],[.921,.073],[.911,.066],[.895,.066]
  ],material(0x454246,.43,.48));
  const groove = mesh(tray,new T.RingGeometry(.920,.928,160),material(0x272528,.65),0,0,.087);
  groove.receiveShadow = true;
  const guidePlastic = material(0x323033,.5,.15);
  const guideRidges = silver(0x97918b,.48,.53,.0007);
  for (const angle of [.29,2.71,4.78]) {
    const guide = new T.Group();
    guide.position.set(.934 * Math.cos(angle),.934 * Math.sin(angle),.087);
    guide.rotation.z = angle + Math.PI / 2;
    tray.add(guide);
    shell(guide,roundedRect(.043,.011,.005),.008,guidePlastic,0,0,0,.002);
    shell(guide,roundedRect(.032,.004,.003),.002,guideRidges,0,-.003,.008,.002);
  }
  // The pickup travels beneath the disc. Only the end of its channel is exposed.
  const pickup = new T.Group();
  const pickupAngle = -1.03;
  pickup.position.set(.933*Math.cos(pickupAngle),.933*Math.sin(pickupAngle),.093);
  pickup.rotation.z = pickupAngle;
  tray.add(pickup);
  shell(pickup,roundedRect(.011,.028,.006),.002,material(0x141417,.73),0,0,0,.002);
  const railMetal = material(0x858086,.28,.66);
  for (const y of [-.015,.015]) {
    shell(pickup,roundedRect(.007,.0025,.002),.002,railMetal,0,y,.003,.001);
  }
  const record = disc(cd,60 * mm,.009,material(0x09090c,.21,.46),0,0,.094);
  record.material.envMapIntensity = .55;
  record.receiveShadow = true;
  const trackSurface = material(0x373440,.33,.38);
  for (const radius of [.48,.55,.62]) {
    mesh(cd,new T.RingGeometry(radius,radius+.003,128),trackSurface,0,0,.0989);
  }
  decal(cd,1.832,1.832,artwork(768,768,context => {
    context.translate(384,384);
    context.beginPath();
    context.arc(0,0,383,0,Math.PI * 2);
    context.arc(0,0,87,0,Math.PI * 2,true);
    context.clip();
    const sheen = context.createConicGradient(-.2,0,0);
    sheen.addColorStop(0,'#8c879100');
    sheen.addColorStop(.24,'#9ba1aa25');
    sheen.addColorStop(.38,'#a1acbd0b');
    sheen.addColorStop(.65,'#9e86bf00');
    sheen.addColorStop(.84,'#b8b5c424');
    sheen.addColorStop(1,'#8c879100');
    context.fillStyle = sheen;
    context.fillRect(-384,-384,768,768);
    for (const radius of [91,96,108,361,374,379]) {
      context.beginPath();
      context.arc(0,0,radius,0,Math.PI * 2);
      context.strokeStyle = radius === 374 ? '#dad5d875' : '#daddeb26';
      context.stroke();
    }
    context.textAlign = 'center';
    context.fillStyle = '#cbc6c1';
    context.font = '500 20px Helvetica, Arial, sans-serif';
    context.fillText('ASUWISH',0,-200);
    context.font = '12px Helvetica, Arial, sans-serif';
    context.fillText('TRACK 01',0,219);
  }),0,0,.0995);
  disc(cd,.21,.012,material(0x36343a,.24,.62),0,0,.096);
  decal(cd,.422,.422,artwork(256,256,context => {
    context.translate(128,128);
    const ring = context.createConicGradient(0,0,0);
    ring.addColorStop(0,'#d8a6fc22');
    ring.addColorStop(.075,'#a672fdbe');
    ring.addColorStop(.16,'#7ba6dcac');
    ring.addColorStop(.24,'#82d1d134');
    ring.addColorStop(.44,'#e3d6bb00');
    ring.addColorStop(.62,'#e3d6bb9c');
    ring.addColorStop(.84,'#a7aab422');
    ring.addColorStop(1,'#d8a6fc22');
    context.strokeStyle = ring;
    context.lineWidth = 11;
    context.beginPath();
    context.arc(0,0,120,0,Math.PI * 2);
    context.stroke();
    for (const radius of [71,79,96,103,112]) {
      context.strokeStyle = '#b0a9a74a';
      context.lineWidth = 1;
      context.beginPath();
      context.arc(0,0,radius,0,Math.PI * 2);
      context.stroke();
    }
  }),0,0,.103);
  disc(cd,.103,.017,material(0x252527,.32,.42),0,0,.106);
  disc(cd,.069,.014,material(0x0f1011,.21,.36),0,0,.119);
  for (let index = 0; index < 3; index++) {
    const angle = Math.PI * 2 * index / 3;
    disc(cd,.014,.006,material(0x848079,.29,.62),Math.cos(angle)*.075,Math.sin(angle)*.075,.12);
  }

  function ovalShape(rx,ry) {
    const outline = new T.Shape();
    outline.absellipse(0,0,rx,ry,0,Math.PI * 2,false,0);
    return outline;
  }
  function oval(parent,rx,ry,thickness,surface,x,y,z,angle,bevel=.006) {
    const part = shell(parent,ovalShape(rx,ry),thickness,surface,x,y,z,bevel);
    part.rotation.z = angle;
    return part;
  }
  function windowRing(rx,ry,innerX,innerY) {
    const shape = ovalShape(rx,ry);
    shape.holes.push(ellipsePath(0,0,innerX,innerY));
    return shape;
  }
  const windowWell = new T.Group();
  windowWell.position.set(windowX,windowY,crownHeight);
  windowWell.rotation.z = windowAngle;
  lid.add(windowWell);
  const windowGasket = material(0x37313b,.49,.35);
  shell(windowWell,windowRing(.264,.195,.190,.132),.003,windowGasket,0,0,0,.002);
  shell(windowWell,windowRing(.253,.185,.191,.132),.005,silver(0xc2c0bd,.3,.82,.001),0,0,.004,.003);
  shell(windowWell,windowRing(.205,.148,.192,.133),crownHeight+.003,windowGasket,0,0,-crownHeight-.004,.001);
  shell(windowWell,windowRing(.226,.166,.192,.133),.003,material(0x877b87,.46,.46),0,0,-crownHeight-.009,.002);
  const lensShape = new T.LatheGeometry([
    new T.Vector2(.194,.002),new T.Vector2(.195,.007),new T.Vector2(.192,.011),
    new T.Vector2(.18,.013),new T.Vector2(.15,.017),new T.Vector2(.1,.02),
    new T.Vector2(.05,.021),new T.Vector2(0,.022)
  ],128);
  const lens = mesh(windowWell,lensShape,new T.MeshPhysicalMaterial({
    color: 0x7845b1,
    roughness: .14,
    specularIntensity: .35,
    clearcoat: .29,
    clearcoatRoughness: .14,
    transparent: true,
    opacity: .42,
    forceSinglePass: true,
    side: T.DoubleSide
  }),0,0,0);
  lens.rotation.x = Math.PI / 2;
  lens.scale.z = .69;
  lens.renderOrder = 1;

  const socket = material(0x474645);
  const buttonMetal = silver(0xadaaa6,.37,.74,.0011);
  function key(x,y,rx,ry,angle,glyph) {
    oval(buttons,rx+.013,ry+.013,.004,socket,x,y,.092,angle);
    const cap = oval(buttons,rx,ry,.009,buttonMetal,x,y,.103,angle);
    const isLatch = glyph === 'OPEN';
    const stamp = artwork(192,128,context => {
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `700 ${isLatch ? 52 : glyph === '▶Ⅱ' ? 75 : 92}px Arial, sans-serif`;
      context.fillStyle = '#e4dfd8';
      context.fillText(glyph,96,67);
      context.fillStyle = '#252321';
      context.fillText(glyph,96,64);
    });
    decal(cap,isLatch ? .124 : .069,isLatch ? .074 : .059,stamp,0,0,.0155).rotateZ(-angle);
    return cap;
  }
  oval(buttons,.162,.052,.004,material(0x6e6660,.38,.68),-.635,-.854,.089,-.71);
  const latch = key(-.859,-.626,.085,.067,-.67,'OPEN');
  key(-.718,-.783,.036,.037,-.7,'−');
  key(-.551,-.926,.035,.036,-.7,'+');
  key(.551,-.926,.035,.036,.7,'◀');
  key(.706,-.813,.035,.036,.7,'▶');
  const playback = key(.824,-.682,.065,.027,.98,'▶Ⅱ');

  function roundedRect(halfWidth,halfHeight,radius) {
    const shape = new T.Shape();
    const x = halfWidth;
    const y = halfHeight;
    const r = radius;
    shape.moveTo(-x+r,-y);
    shape.lineTo(x-r,-y);
    shape.quadraticCurveTo(x,-y,x,-y+r);
    shape.lineTo(x,y-r);
    shape.quadraticCurveTo(x,y,x-r,y);
    shape.lineTo(-x+r,y);
    shape.quadraticCurveTo(-x,y,-x,y-r);
    shape.lineTo(-x,-y+r);
    shape.quadraticCurveTo(-x,-y,-x+r,-y);
    return shape;
  }
  shell(buttons,roundedRect(.249,.047,.011),.003,silver(0xadaaa6,.38,.62,.001),0,-1.046,.097,.004);
  shell(buttons,roundedRect(.232,.038,.008),.003,material(0x252621,.42),0,-1.046,.104,.002);
  shell(buttons,roundedRect(.218,.032,.007),.002,new T.MeshPhysicalMaterial({
    color: 0x7d8468,roughness: .44,clearcoat: .24
  }),0,-1.046,.11,.002);
  const lcd = artwork(768,128,context => {
    const tint = context.createLinearGradient(0,0,0,128);
    tint.addColorStop(0,'#777d60');
    tint.addColorStop(.22,'#9a9f7f');
    tint.addColorStop(.77,'#b3b798');
    tint.addColorStop(1,'#9da282');
    context.fillStyle = tint;
    context.fillRect(0,0,768,128);
    context.fillStyle = '#222619';
    context.font = '700 74px Menlo, monospace';
    context.textBaseline = 'middle';
    context.fillText('01',57,67);
    context.textAlign = 'right';
    context.fillText('00:00',711,67);
  });
  const lcdFace = decal(buttons,.42,.055,lcd,0,-1.046,.115);

  const keyLabels = artwork(2048,960,context => {
    context.scale(2,2);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (const [label,x,y,angle,size] of [
      ['VOL',175,314,.68,25],['PLAY MODE',873,363,-.69,22],
      ['TRACK',400,367,0,21],['MIN',531,367,0,21],['SEC',629,367,0,21]
    ]) {
      context.save();
      context.translate(x,y);
      context.rotate(angle);
      context.font = `600 ${size}px Helvetica, Arial, sans-serif`;
      context.fillStyle = '#ded5cb';
      context.fillText(label,0,1);
      context.fillStyle = '#383430';
      context.fillText(label,0,0);
      context.restore();
    }
  });
  decal(buttons,1.92,.88,keyLabels,0,-.727,.104);

  for (const [y,radius] of [[-.36,.049],[.16,.035]]) {
    const jack = new T.Group();
    jack.position.set(-.977,y,-.064);
    jack.rotation.y = -Math.PI / 2;
    base.add(jack);
    disc(jack,radius + .013,.012,buttonMetal,0,0,.008);
    disc(jack,radius,.015,material(0x171616,.65),0,0,.013);
    disc(jack,radius*.61,.016,material(0x070709,.82),0,0,.015);
  }
  const holdSlot = shell(base,roundedRect(.073,.019,.008),.006,socket,0,0,0,.005);
  holdSlot.position.set(.981,-.25,-.066);
  holdSlot.rotation.set(0,Math.PI / 2,Math.PI / 2);
  shell(holdSlot,roundedRect(.028,.014,.004),.008,buttonMetal,.028,0,.009,.003);

  // The reverse has its own seams, lettering and recessed fasteners.
  const rearPanel = material(0xa09f9d,.59,.29);
  shell(base,roundedRect(.554,.274,.049),.003,socket,0,.13,bottom-.007,.004);
  shell(base,roundedRect(.542,.264,.041),.004,rearPanel,0,.13,bottom-.01,.004);
  shell(base,roundedRect(.103,.027,.012),.002,buttonMetal,.225,-.074,bottom-.015,.002);
  const rearLabel = artwork(512,160,context => {
    context.fillStyle = '#d0c6b9';
    context.textAlign = 'center';
    context.font = '600 32px Arial, sans-serif';
    context.fillText('PORTABLE CD PLAYER',256,51);
    context.font = '24px Arial, sans-serif';
    context.fillText('D-E351',256,92);
    context.font = '19px Arial, sans-serif';
    context.fillText('DC 4.5 V',256,123);
  });
  decal(base,.65,.20,rearLabel,0,.19,bottom-.016).rotateY(Math.PI);
  const cross = material(0x242323,.75);
  for (const x of [-.59,.59]) {
    for (const y of [-.71,.69]) {
      disc(base,.05,.013,socket,x,y,bottom-.006);
      disc(base,.039,.015,material(0x302e2d,.82),x,y,bottom-.014);
      const screwX = x*.92;
      const screwY = y*.78;
      disc(base,.032,.01,socket,screwX,screwY,bottom-.002);
      disc(base,.023,.012,buttonMetal,screwX,screwY,bottom-.007);
      mesh(base,new T.BoxGeometry(.025,.005,.002),cross,screwX,screwY,bottom-.014);
      mesh(base,new T.BoxGeometry(.005,.025,.002),cross,screwX,screwY,bottom-.014);
    }
  }
  const floor = mesh(scene,new T.PlaneGeometry(16,16),new T.ShadowMaterial({opacity:.12}),0,0,-1.3);
  floor.receiveShadow = true;
  const bodySilhouette = outline.getSpacedPoints(96);
  const lidSilhouette = contour.filter((_,index)=>index % 3 === 0);
  machine.traverse(part => {
    if (part.isMesh && !part.material.transparent) part.castShadow = true;
  });
  return {machine,lid,cd,latch,playback,lcdFace,floor,bodySilhouette,lidSilhouette,bottom,crownHeight,lidPanelY};
}
