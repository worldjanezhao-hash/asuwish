import { makeMaterials } from '../cd/materials.js?v=cddb8e468421';

// A single rocking annulus. Use the hit in the wheel's own frame, including
// after the user has turned the player over or tilted it sideways.
export function controlAt(model,hit) {
  if (!hit) return null;
  if (hit.object === model.center) return 'center';
  if (hit.object !== model.wheel) return null;
  const {x,y} = model.wheel.worldToLocal(hit.point.clone());
  if (Math.abs(y)>Math.abs(x)) return y>0?'menu':'play';
  return x>0?'next':'previous';
}

export function buildMP3(T,scene,renderer) {
  const machine=new T.Group();
  scene.add(machine);
  const wheelY=-.513;
  const {artwork,silver,material}=makeMaterials(T,renderer);
  const aluminum=silver(0xc3c2c0,.51,.66,.003);
  const grain=aluminum.roughnessMap;
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.repeat.set(.66,.66);
  aluminum.map=grain;
  const chrome=material(0xd4d4d3,.205,.91);
  const edge=material(0x666560,.31,.73);
  const seam=material(0x222322,.52,.33);
  const inset=material(0x121213,.55,.1);
  const porcelain=material(0xfffefc,.48,.03);
  porcelain.emissive.setHex(0x50504f);
  const cap=silver(0xc4c4c2,.47,.66,.002);
  cap.map=grain;
  function mesh(parent,geometry,surface,x,y,z) {
    const part=new T.Mesh(geometry,surface);
    part.position.set(x,y,z);
    part.castShadow=surface.depthWrite;
    parent.add(part);
    return part;
  }
  function rect(w,h,r) {
    const s=new T.Shape(), x=w/2-r,y=h/2-r;
    s.moveTo(-x,-h/2);
    s.lineTo(x,-h/2); s.absarc(x,-y,r,-Math.PI/2,0,false);
    s.lineTo(w/2,y); s.absarc(x,y,r,0,Math.PI/2,false);
    s.lineTo(-x,h/2); s.absarc(-x,y,r,Math.PI/2,Math.PI,false);
    s.lineTo(-w/2,-y); s.absarc(-x,-y,r,Math.PI,Math.PI*1.5,false);
    s.closePath();
    return s;
  }
  function circle(r,y=0) {
    // Close with the exact first vertex. Nearly coincident ends create a
    // visible radial seam when the lip is beveled.
    const shape=new T.Shape();
    shape.moveTo(r,y);
    for(let i=1;i<128;i++) {
      const theta=i*Math.PI/64;
      shape.lineTo(r*Math.cos(theta),y+r*Math.sin(theta));
    }
    shape.closePath();
    return shape;
  }
  function solid(shape,z,depth,bevel,surface,x=0,y=0) {
    const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,
      bevelThickness:bevel,bevelSegments:bevel<.01?4:8,curveSegments:bevel<.01?10:24});
    // The wheel recess has a much smaller fillet than the outer shell.
    if (surface===aluminum) {
      const {position,uv}=geo.attributes;
      for(let i=0;i<position.count;i++) {
        const dx=position.getX(i),dy=position.getY(i)-wheelY;
        const radius=Math.hypot(dx,dy);
        if (radius>.52) continue;
        const scale=(.46+(radius-.46)*.17)/radius;
        const px=dx*scale,py=wheelY+dy*scale;
        position.setXY(i,px,py);
        uv.setXY(i,px,py);
      }
      geo.computeVertexNormals();
    }
    // Weld normals on the fillets without softening the machined seams.
    if (bevel) {
      const positions=geo.attributes.position, normals=geo.attributes.normal;
      const groups=new Map(), keys=[];
      for(let i=0;i<positions.count;i++) {
        const key=[positions.getX(i),positions.getY(i),positions.getZ(i)].map(v=>Math.round(v*1e5)).join(',');
        keys.push(key);
        const normal=new T.Vector3().fromBufferAttribute(normals,i);
        if (groups.has(key)) groups.get(key).add(normal);
        else groups.set(key,normal);
      }
      for (const v of groups.values()) v.normalize();
      keys.forEach((key,i)=>{
        const z=positions.getZ(i);
        if (Math.abs(z+bevel)<1e-6) normals.setXYZ(i,0,0,-1);
        else if (Math.abs(z-depth-bevel)<1e-6) normals.setXYZ(i,0,0,1);
        else {
          const n=groups.get(key);
          normals.setXYZ(i,n.x,n.y,n.z);
        }
      });
    }
    return mesh(machine,geo,surface,x,y,z);
  }
  function label(parent,w,h,x,y,z,map,opacity=1) {
    const ink=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity,toneMapped:false});
    return mesh(parent,new T.PlaneGeometry(w,h),ink,x,y,z);
  }

  // Two rounded shells meeting at a narrow polished belt.
  const w=1.48,h=2.4,r=.148;
  const shell=bevel=>rect(w-bevel*2,h-bevel*2,r-bevel);
  solid(shell(.077),-.074,.052,.077,chrome);
  solid(shell(.004),.001,.009,.003,seam);
  solid(shell(.004),.012,.008,.004,chrome);
  const front=shell(.058);
  front.holes.push(circle(.518,wheelY));
  solid(front,.076,.011,.058,aluminum);
  solid(circle(.465),.059,.062,.002,edge,0,wheelY);
  solid(circle(.459),.124,.012,.001,seam,0,wheelY);

  const ring=circle(.449);
  ring.holes.push(circle(.18));
  const wheel=solid(ring,.128,.015,.005,porcelain,0,wheelY);
  const center=solid(circle(.164),.129,.015,.005,cap,0,wheelY);
  const icons=artwork(1024,1024,ctx=>{
    ctx.translate(512,512);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 56px Helvetica Neue, Arial, sans-serif';
    function arrow(x,y) {
      ctx.beginPath();ctx.moveTo(x-19,y-24);ctx.lineTo(x+19,y);
      ctx.lineTo(x-19,y+24);ctx.closePath();ctx.fill();
    }
    function print(color) {
      ctx.fillStyle=color;
      ctx.fillText('MENU',0,-378);
      for(const dir of [-1,1]) {
        ctx.save();ctx.scale(dir,1);
        arrow(344,0);arrow(382,0);
        ctx.fillRect(400,-24,10,48);ctx.restore();
      }
      arrow(-32,377);
      ctx.fillRect(2,353,13,48);ctx.fillRect(27,353,13,48);
    }
    ctx.translate(0,2);print('#ffffff');ctx.translate(0,-2);print('#767776');
  });
  label(wheel,.9,.9,0,0,.0206,icons);

  // LCD, thin inset gasket and a separate glass reflection layer.
  const lcdY=.618;
  solid(rect(1.271,.958,.038),.142,.002,.006,edge,0,lcdY);
  solid(rect(1.258,.947,.035),.148,.002,.005,material(0x151719,.28,.32),0,lcdY);
  const screen=mesh(machine,new T.PlaneGeometry(1.207,.90525),
    new T.MeshBasicMaterial({toneMapped:false}),0,lcdY,.1555);
  const glass=artwork(768,576,ctx=>{
    const reflection=ctx.createLinearGradient(100,0,430,570);
    for(const [at,color] of [[0,'#ffffff40'],[.38,'#ffffff08'],[.39,'#ffffff00'],[1,'#a5b7da10']])
      reflection.addColorStop(at,color);
    ctx.fillStyle=reflection;ctx.fillRect(0,0,768,576);
    ctx.strokeStyle='#10142035';ctx.lineWidth=6;ctx.strokeRect(0,0,768,576);
    ctx.fillStyle='#00091d09';
    for(let i=0;i<576;i+=3)ctx.fillRect(0,i,768,1);
  });
  label(machine,1.207,.90525,0,lcdY,.156,glass);

  // Top: chrome-trimmed headphone socket, orange hold switch and engraved label.
  function socket(radius,height,mat,y) {
    return mesh(machine,new T.CylinderGeometry(radius,radius,height,56),mat,.494,y,0);
  }
  socket(.072,.008,edge,1.2);
  socket(.062,.009,chrome,1.201);
  socket(.048,.01,inset,1.202);
  const portRim=mesh(machine,new T.TorusGeometry(.049,.004,10,64),edge,.494,1.208,0);
  portRim.rotation.x=Math.PI/2;
  function port(width,thickness,radius,mat,x,y) {
    const lip=solid(rect(width,thickness,radius),0,.005,.002,mat,x,y);
    lip.rotation.x=y>0?-Math.PI/2:Math.PI/2;
    return lip;
  }
  port(.279,.09,.044,seam,-.443,1.201);
  port(.25,.067,.032,material(0xe68342,.58,.07),-.443,1.206);
  port(.173,.061,.029,porcelain,-.405,1.212);
  const hold=artwork(256,68,ctx=>{
    ctx.font='bold 52px Arial';ctx.fillStyle='#555555';ctx.fillText('HOLD  ▸',12,53);
  });
  label(machine,.165,.044,-.177,1.202,0,hold).rotation.x=-Math.PI/2;

  // Lower edge: dock aperture, contacts and two screws.
  port(.64,.105,.021,edge,0,-1.201);
  port(.624,.09,.018,chrome,0,-1.205);
  port(.596,.073,.014,inset,0,-1.21);
  port(.53,.014,.005,material(0x65625e),0,-1.216).position.z=-.009;
  const gold=material(0xb9905a,.29,.66);
  for(let i=0;i<30;i++) mesh(machine,new T.BoxGeometry(.008,.004,.011),gold,(i-14.5)*.017,-1.223,.002);
  for(const x of [-.448,.448]) {
    port(.049,.049,.024,seam,x,-1.2);
    port(.04,.04,.019,chrome,x,-1.205);
    for(const a of [0,Math.PI/2]) mesh(machine,new T.BoxGeometry(.024,.002,.005),seam,x,-1.212,0).rotation.y=a;
  }
  const stamp=artwork(1024,1536,ctx=>{
    ctx.fillStyle='#484a50';ctx.textAlign='center';
    ctx.font='bold 114px Helvetica Neue, Arial';ctx.fillText('ASUWISH',512,345);
    ctx.font='54px Helvetica Neue, Arial';ctx.fillText('Digital Audio Player',512,427);
    ctx.lineWidth=5;ctx.strokeStyle=ctx.fillStyle;
    ctx.strokeRect(390,1170,244,101);
    ctx.font='bold 66px Arial';ctx.fillText('80 GB',512,1245);
    ctx.font='38px Arial';ctx.fillText('Model AW–02   •   Portable Wish Player',512,1350);
    ctx.fillText('Designed by ASUWISH     5V ⎓ 1A',512,1410);
    ctx.font='bold 42px monospace';ctx.fillText('S/N   AW0207121501',512,1486);
  });
  label(machine,1.13,1.695,0,0,-.152,stamp,.87).rotation.y=Math.PI;
  const floor=mesh(scene,new T.PlaneGeometry(16,16),new T.ShadowMaterial({opacity:.15}),0,0,-1);
  floor.castShadow=false;
  floor.receiveShadow=true;
  const bodySilhouette=shell(0).getSpacedPoints(88);
  return {machine,screen,wheel,center,floor,bodySilhouette,bottom:-.151,top:.157};
}
