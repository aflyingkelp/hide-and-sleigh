import * as T from './three.module.js';
import {santaMaze,santaCellSize,santaTasks,santaBlocked,santaRushTasks,santaBreaker} from './santa-rules.js?v=20';

export function makeSantaMaze(makeAvatar){
  const scene=new T.Scene();
  scene.background=new T.Color('#15101b');scene.fog=new T.FogExp2('#15101b',.051);
  const camera=new T.PerspectiveCamera(72,innerWidth/innerHeight,.045,76);
  camera.rotation.order='YXZ';scene.add(camera);
  const ambience=new T.HemisphereLight(0xe1bcaa,0x604b69,.78);
  scene.add(ambience);
  const fixtures=new T.MeshBasicMaterial({color:'#be936e'});
  const warmLight=new T.Color('#be936e'),deadLight=new T.Color('#160e19');
  const unit=new T.BoxGeometry(1,1,1);
  const mats=new Map();
  function mat(color){
    if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.91}));
    return mats.get(color);
  }
  function block(w,h,d,c,x,y,z,parent=scene){
    const object=new T.Mesh(unit,mat(c));
    object.scale.set(w,h,d);object.position.set(x,y,z);parent.add(object);return object;
  }
  const size=santaMaze.length*santaCellSize;
  block(size,.2,size,'#544139',size/2,-.11,size/2);
  block(size,.24,size,'#271e32',size/2,3.45,size/2);
  const walls=[],trim=[];
  for(let z=0;z<santaMaze.length;z++)for(let x=0;x<santaMaze.length;x++){
    const px=(x+.5)*santaCellSize,pz=(z+.5)*santaCellSize;
    if(santaMaze[z][x]){
      walls.push([px,1.65,pz,santaCellSize,3.3,santaCellSize]);
      trim.push([px,.13,pz,santaCellSize+.035,.24,santaCellSize+.035]);
      trim.push([px,2.85,pz,santaCellSize+.035,.13,santaCellSize+.035]);
    }else if((x*3+z*7)%5===0){
      block(1.5,.045,.29,'#96736d',px,3.24,pz).material=fixtures;
      block(1.12,.028,1.22,'#784b50',px,.013,pz);
    }
  }
  const matrix=new T.Matrix4();
  for(const [items,color] of [[walls,'#aa8c67'],[trim,'#513949']]){
    const batch=new T.InstancedMesh(unit,mat(color),items.length);
    items.forEach(([x,y,z,w,h,d],i)=>{matrix.makeScale(w,h,d);matrix.setPosition(x,y,z);batch.setMatrixAt(i,matrix)});
    scene.add(batch);
  }
  const light=new T.SpotLight(0xffe5ca,15,18,Math.PI/5,.45,1.6);
  light.position.set(.18,-.15,-.28);
  light.target.position.set(0,0,-10);
  camera.add(light,light.target);
  const image=new T.TextureLoader().load(new URL('./santa-art/hunter.png',import.meta.url).href);
  image.colorSpace=T.SRGBColorSpace;
  const santa=new T.Sprite(new T.SpriteMaterial({map:image,depthTest:true,alphaTest:.4,color:'#ffdfd9'}));
  santa.scale.set(1.5,2.8,1);scene.add(santa);
  const readyLight=new T.MeshBasicMaterial({color:0x83edff});
  const doneLight=new T.MeshBasicMaterial({color:0x57936d});
  const rushLight=new T.MeshBasicMaterial({color:0xffbd53});
  const breakerLight=new T.MeshBasicMaterial({color:0xff5656});
  const breaker=block(.78,.94,.53,'#485266',santaBreaker.x,.47,santaBreaker.z);
  const breakerLamp=block(.19,.12,.15,'#a4f0d9',santaBreaker.x,.98,santaBreaker.z);
  const toy=new T.Group();scene.add(toy);
  block(.46,.23,.3,'#bb6045',0,.19,0,toy);
  block(.12,.11,.09,'#f7c76c',0,.325,0,toy);
  for(const x of [-.19,.19])for(const z of [-.13,.13])block(.13,.12,.1,'#28313e',x,.08,z,toy);
  const palette={order:'#937458',toggle:'#66725e',wire:'#705e83',dial:'#6c768e',memory:'#915f65'};
  const stations=santaTasks.map(task=>{
    block(.9,.20,.68,palette[task.kind],task.x,.73,task.z);
    block(.56,.72,.52,'#45323f',task.x,.36,task.z);
    block(.64,.31,.36,palette[task.kind],task.x,1.0,task.z);
    const indicator=block(.23,.10,.16,'#72dbed',task.x,1.18,task.z);
    indicator.material=readyLight;
    return indicator;
  });
  const remote=new Map();
  let resetKey=null,position={x:0,z:0},started=false;
  const santaSamples=[];
  const playbackDelay=250;
  let playbackTime=0,sampleReceivedAt=0;
  function receive(game,id){
    const self=game.racers.find(p=>p.id===id);
    if(resetKey!==game.start){
      resetKey=game.start;
      position={x:self?.x??5.7,z:self?.z??5.7};
      santa.position.set(game.santa.x,1.4,game.santa.z);
      santaSamples.length=0;
      playbackTime=game.tick-playbackDelay;
      started=true;
    }else if(self?.alive&&Math.hypot(self.x-position.x,self.z-position.z)>2.4)position={x:self.x,z:self.z};
    if(!santaSamples.length||game.tick>santaSamples.at(-1).tick){
      santaSamples.push({tick:game.tick,...game.santa});
      sampleReceivedAt=performance.now();
      if(santaSamples.length>16)santaSamples.shift();
    }
  }
  function moveSantaSprite(dt,running){
    const latest=santaSamples.at(-1);
    const expected=latest.tick+performance.now()-sampleReceivedAt-playbackDelay;
    const rate=T.MathUtils.clamp(1+(expected-playbackTime)/400,.8,1.3);
    const limit=latest.tick+(running?120:0);
    playbackTime=Math.min(limit,playbackTime+dt*1000*rate);
    while(santaSamples.length>2&&santaSamples[1].tick<=playbackTime)santaSamples.shift();
    const [a,b]=santaSamples;
    if(!b)return;
    const sampleTime=Math.max(a.tick,playbackTime);
    const fraction=(sampleTime-a.tick)/(b.tick-a.tick);
    const x=T.MathUtils.lerp(a.x,b.x,fraction),z=T.MathUtils.lerp(a.z,b.z,fraction);
    if(fraction<=1||!santaBlocked(x,z,.32)){santa.position.x=x;santa.position.z=z}
  }
  function draw(renderer,game,id,dt,look,keys,flash){
    const self=game.racers.find(p=>p.id===id);
    const observer=self?.alive?self:game.racers.find(p=>p.alive);
    if(observer?.id===id&&started&&game.phase==='running'){
      const moveX=Number(!!keys.d)-Number(!!keys.a),moveZ=Number(!!keys.s)-Number(!!keys.w);
      const step=(keys.shift?6.8:4.8)*dt/Math.max(1,Math.hypot(moveX,moveZ));
      const dx=(moveX*Math.cos(look.yaw)+moveZ*Math.sin(look.yaw))*step;
      const dz=(moveZ*Math.cos(look.yaw)-moveX*Math.sin(look.yaw))*step;
      if(!santaBlocked(position.x+dx,position.z))position.x+=dx;
      if(!santaBlocked(position.x,position.z+dz))position.z+=dz;
    }
    const view=observer&&observer.id!==id?observer:position;
    camera.position.set(view.x,1.63,view.z);
    camera.rotation.set(observer?.id!==id&&observer?0:look.pitch,observer?.id!==id&&observer?observer.yaw:look.yaw,0);
    if(camera.aspect!==innerWidth/innerHeight){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
    light.visible=flash;
    const easing=1-Math.exp(-dt*13);
    const dark=game.workshop?.power==='off';
    ambience.intensity+=((dark ? .045 : .78)-ambience.intensity)*easing;
    fixtures.color.lerp(dark?deadLight:warmLight,easing);
    santa.material.color.setScalar(dark ? .28 : 1);
    if(dark&&flash){
      const dx=santa.position.x-view.x,dz=santa.position.z-view.z;
      const distance=Math.hypot(dx,dz);
      const facing=(-Math.sin(camera.rotation.y)*dx-Math.cos(camera.rotation.y)*dz)/Math.max(.01,distance);
      santa.material.color.setScalar(.28+.72*T.MathUtils.smoothstep(facing,.78,.97)*Math.max(0,1-distance/18));
    }
    breaker.visible=breakerLamp.visible=!!game.workshop;
    breakerLamp.material=dark?breakerLight:doneLight;
    const signal=game.workshop?.signal;
    toy.visible=signal?.kind==='decoy'&&game.tick<signal.expires;
    if(toy.visible){toy.position.set(signal.x,0,signal.z);toy.rotation.y=(game.tick-signal.at)*.002}
    for(const [i,station] of stations.entries()){
      station.material=self?.tasks?.includes(i)?doneLight:game.workshop&&santaRushTasks.has(i)?rushLight:readyLight;
    }
    if(santaSamples.length)moveSantaSprite(dt,game.phase==='running');
    for(const p of game.racers){
      if(p.id===id)continue;
      if(!remote.has(p.id)){const art=makeAvatar(p.id);art.position.set(p.x,0,p.z);scene.add(art);remote.set(p.id,art)}
      const art=remote.get(p.id);
      art.visible=p.alive&&p.id!==observer?.id;
      art.position.x+=(p.x-art.position.x)*easing;
      art.position.z+=(p.z-art.position.z)*easing;
      art.rotation.y=p.yaw;
    }
    for(const [id,art] of remote)if(!game.racers.some(p=>p.id===id)){scene.remove(art);remote.delete(id)}
    renderer.render(scene,camera);
    let task=null,best=1.72;
    if(self?.alive)for(const item of santaTasks){
      const distance=Math.hypot(view.x-item.x,view.z-item.z);
      if(distance<best&&!self.tasks?.includes(item.id)){best=distance;task=item}
    }
    const byBreaker=dark&&Math.hypot(view.x-santaBreaker.x,view.z-santaBreaker.z)<1.72;
    return {distance:Math.hypot(view.x-santa.position.x,view.z-santa.position.z),task,byBreaker,view};
  }
  return {receive,draw,position:()=>position};
}
