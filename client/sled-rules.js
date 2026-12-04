export const sledOuter=24;
export const sledInner=13;
export const sledEdgeInset=.63;
export const sledOpenEdge=sledInner+.57;
export const sledIntro=4200;
export const sledRush=10000;
export const sledBlast=1600;
export const sledRadius=2;
export const sledDeliveryRadius=3.25;
const sledDeliveryGrace=450;
export const sledStep=32;
export const presentGoal=20;
export const presentOuter=16;
export const sledInputTimeout=1800;
const sledLane=18.5;
const sledTurnSpeed=1.65;

export function newSledMatch(ids,now){
  return sledHeat({matchId:now,initial:ids.length,heat:0,racers:ids.map(id=>({id,alive:true,score:0}))},now);
}
function sledHeat(match,now){
  const racers=match.racers.filter(r=>r.alive);
  match.heat++;
  match.phase='lap';
  match.start=match.tick=now;
  match.deadline=now+sledIntro;
  match.winner=null;
  match.blasts=[];
  const offset=match.heat*.69;
  racers.forEach((r,i)=>{
    const angle=offset+2*Math.PI*i/racers.length;
    Object.assign(r,{x:sledLane*Math.cos(angle),z:sledLane*Math.sin(angle),yaw:-angle-Math.PI,driveSpeed:0,
      vx:0,vz:0,gift:true,ax:0,az:0,inputAt:now,lastReceiver:null});
  });
  match.receivers=Array.from({length:racers.length-1},(_,i)=>{
    const angle=offset+i*Math.PI*2/(racers.length-1);
    const radius=racers.length<=3?3:5.3+(i%2)*2;
    return {x:Math.cos(angle)*radius,z:Math.sin(angle)*radius,claim:null};
  });
  return match;
}
export function driveSled(racer,turn,throttle,dt,hollow=false,outer=sledOuter){
  if(dt<=0)return;
  const steps=Math.ceil(dt*60);
  const step=dt/steps;
  racer.driveSpeed??=-(racer.vx||0)*Math.sin(racer.yaw)-(racer.vz||0)*Math.cos(racer.yaw);
  for(let i=0;i<steps;i++){
    const speed=racer.driveSpeed;
    const target=throttle>1?14:throttle>0?11:throttle<0&&speed<=0?-3.5:0;
    const rate=target===0&&throttle<0?31:target>0&&speed<target?22:13;
    const difference=target-speed;
    racer.driveSpeed+=Math.sign(difference)*Math.min(Math.abs(difference),rate*step);
    racer.yaw-=turn*sledTurnSpeed*step;
    const x=racer.x,z=racer.z;
    racer.x-=Math.sin(racer.yaw)*racer.driveSpeed*step;
    racer.z-=Math.cos(racer.yaw)*racer.driveSpeed*step;
    clampSledToRink(racer,hollow,outer);
    racer.vx=(racer.x-x)/step;
    racer.vz=(racer.z-z)/step;
  }
}
export function clampSledToRink(racer,hollow,outer){
  const radial=Math.hypot(racer.x,racer.z);
  const edge=radial>outer-sledEdgeInset?outer-sledEdgeInset:hollow&&radial<sledOpenEdge?sledOpenEdge:radial;
  if(edge===radial)return;
  const nx=radial>0?racer.x/radial:1,nz=radial>0?racer.z/radial:0;
  const normalSpeed=racer.vx*nx+racer.vz*nz;
  const blockedSpeed=edge<radial?Math.max(0,normalSpeed):Math.min(0,normalSpeed);
  racer.x=nx*edge;racer.z=nz*edge;
  racer.vx-=blockedSpeed*nx;racer.vz-=blockedSpeed*nz;
}
export function sledAngleDelta(from,to){
  const delta=to-from;
  return Math.atan2(Math.sin(delta),Math.cos(delta));
}
export function alignSledPosition(pose,target,travel,turning,throttle,dt,hollow,outer){
  const errorX=target.x-pose.x,errorZ=target.z-pose.z;
  const distance=Math.hypot(errorX,errorZ);
  if(distance<.07||(turning||throttle!==0)&&travel<.001)return;
  const rate=turning ? .65 : 2.7;
  const budget=travel>.001?Math.min(rate*dt,travel*.22):rate*dt;
  const correction=Math.min(distance,budget,distance*dt*4)/distance;
  pose.x+=errorX*correction;pose.z+=errorZ*correction;
  clampSledToRink(pose,hollow,outer);
}
function driveSledFromInput(racer,at,hollow,outer,carrier=false){
  const fresh=at-racer.inputAt<sledInputTimeout;
  const throttle=fresh?-racer.az:0;
  driveSled(racer,fresh?racer.ax:0,carrier?Math.min(1,throttle):throttle,sledStep/1000,hollow,outer);
}
function finishSledHeat(match,at){
  const racers=match.racers.filter(r=>r.alive);
  const gifts=[...racers.filter(r=>r.gift),...match.receivers.filter(r=>r.claim),...match.blasts];
  match.blasts=gifts.map(({x,z})=>({x,z}));
  for(const r of racers){
    if(r.gift||gifts.some(g=>Math.hypot(g.x-r.x,g.z-r.z)<sledRadius))r.alive=false;
  }
  const survivors=match.racers.filter(r=>r.alive);
  for(const r of racers){
    r.score=r.alive&&survivors.length===1?10:Math.round(10*(match.initial-racers.length)/Math.max(1,match.initial-1));
  }
  match.winner=survivors.length===1?survivors[0].id:null;
  match.phase='blast';
  match.start=at;
  match.deadline=at+sledBlast;
}
export function advanceSled(match,now){
  // Advance a bounded number of fixed steps. A room with no active clients does not accrue work.
  for(let iterations=0;match.tick+sledStep<=now&&iterations<700;iterations++){
    const at=match.tick+=sledStep;
    if(match.phase==='blast'){
      if(at>=match.deadline){
        if(match.racers.filter(r=>r.alive).length<=1){match.phase='ended';return match}
        sledHeat(match,at);
      }
      continue;
    }
    if(match.phase==='ended')return match;
    if(match.phase==='lap'){
      if(at>=match.deadline){
        match.phase='rush';match.start=at;match.deadline=at+sledRush;
      }
    }
    if(match.phase==='rush'&&at>=match.deadline){finishSledHeat(match,at);continue}
    for(const r of match.racers)if(r.alive){
      driveSledFromInput(r,at,match.phase==='lap',sledOuter);
      if(match.phase==='rush'&&r.gift){
        const receiver=findSledReceiver(match.receivers,r,sledDeliveryRadius);
        if(receiver)r.lastReceiver={x:receiver.x,z:receiver.z,at};
      }
    }
  }
  return match;
}
export function newPresentMatch(ids,now){
  const racers=ids.map((id,i)=>{
    const angle=(i+.31)*2*Math.PI/ids.length;
    return {id,alive:true,score:0,x:9*Math.sin(angle),z:9*Math.cos(angle),yaw:angle,
      vx:0,vz:0,driveSpeed:0,ax:0,az:0,inputAt:now};
  });
  return {type:'present',phase:'ready',heat:now,start:now,tick:now,go:now+3000,deadline:now+93000,
    winner:null,outer:presentOuter,racers,receivers:[],blasts:[],present:{x:0,z:0,holder:null,guardUntil:0}};
}
function endPresentMatch(match,racers){
  const score=Math.max(0,...racers.map(r=>r.score));
  const leaders=racers.filter(r=>r.score===score);
  match.winner=leaders.length===1?leaders[0].id:null;
  match.phase='ended';
}
function presentHullDistance(x,z,yaw,gift){
  const dx=gift.x-x,dz=gift.z-z;
  const forwardX=-Math.sin(yaw),forwardZ=-Math.cos(yaw);
  const length=Math.max(-.62,Math.min(1.05,dx*forwardX+dz*forwardZ));
  return Math.hypot(dx-forwardX*length,dz-forwardZ*length);
}
function loosePresentDistance(before,racer,gift){
  const middleYaw=before.yaw+sledAngleDelta(before.yaw,racer.yaw)*.5;
  return Math.min(
    presentHullDistance(before.x,before.z,before.yaw,gift),
    presentHullDistance((before.x+racer.x)*.5,(before.z+racer.z)*.5,middleYaw,gift),
    presentHullDistance(racer.x,racer.z,racer.yaw,gift));
}
export function advancePresentMatch(match,now,ids){
  if(match.phase==='ended')return;
  const gift=match.present;
  for(const r of match.racers)if(r.alive&&!ids.has(r.id)){
    r.alive=false;
    if(gift.holder===r.id)Object.assign(gift,{x:r.x,z:r.z,holder:null,guardUntil:0});
  }
  const racers=match.racers.filter(r=>r.alive);
  if(racers.length<=1){endPresentMatch(match,racers);return}
  if(now-match.tick>1000)match.tick=now-1000;
  while(match.tick+sledStep<=now){
    const at=match.tick+=sledStep;
    if(at<match.go)continue;
    if(at>=match.deadline){endPresentMatch(match,racers);return}
    match.phase='running';
    const holder=racers.find(r=>r.id===gift.holder);
    if(holder){
      holder.score=(Math.round(holder.score*1000)+sledStep)/1000;
      if(holder.score>=presentGoal){holder.score=presentGoal;endPresentMatch(match,racers);return}
    }
    let next=null,best=Infinity;
    for(const r of racers){
      const before=holder?null:{x:r.x,z:r.z,yaw:r.yaw};
      driveSledFromInput(r,at,false,match.outer??sledOuter,r===holder);
      if(before){
        const distance=loosePresentDistance(before,r,gift);
        if(distance<=.97&&distance<best){next=r;best=distance}
      }
    }
    if(holder){
      Object.assign(gift,{x:holder.x,z:holder.z});
      if(at<gift.guardUntil)continue;
      for(const r of racers){
        if(r===holder)continue;
        const dx=gift.x-r.x,dz=gift.z-r.z;
        const distance=Math.hypot(dx,dz);
        if(distance>2.1||distance>=best||r.vx*dx+r.vz*dz<=.5*distance)continue;
        next=r;best=distance;
      }
    }
    if(next)Object.assign(gift,{holder:next.id,x:next.x,z:next.z,guardUntil:at+(holder?1800:1000)});
  }
}
export function deliverSledGift(match,id){
  if(match.phase!=='rush')return 'The ice has to freeze first.';
  const racer=match.racers.find(p=>p.id===id&&p.alive);
  if(!racer?.gift)return 'You have no gift to deliver.';
  const receiver=sledDeliveryTarget(match,racer);
  if(!receiver)return 'Drive into an open green delivery circle.';
  receiver.claim=id;
  racer.gift=false;
  return null;
}
export function findSledReceiver(receivers,pose,maximum=Infinity){
  let nearest=null,best=maximum;
  for(const receiver of receivers){
    if(receiver.claim)continue;
    const distance=Math.hypot(receiver.x-pose.x,receiver.z-pose.z);
    if(distance<=best){nearest=receiver;best=distance}
  }
  return nearest;
}
export function sledDeliveryTarget(match,pose,recent=pose.lastReceiver){
  const nearby=findSledReceiver(match.receivers,pose,sledDeliveryRadius);
  if(nearby||!recent||match.tick-recent.at>sledDeliveryGrace)return nearby;
  return match.receivers.find(r=>!r.claim&&r.x===recent.x&&r.z===recent.z)??null;
}
export function steerSled(match,id,x,z,now,heading){
  const racer=match.racers.find(r=>r.id===id&&r.alive);
  if(!racer||now<racer.inputAt)return;
  racer.ax=Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0;
  racer.az=Number.isFinite(z)?Math.max(-2,Math.min(1,z)):0;
  if(Number.isFinite(heading)&&(match.phase==='lap'||match.phase==='rush'||match.phase==='running')){
    const correction=sledAngleDelta(racer.yaw,heading);
    const limit=Math.min(.8,.08+Math.max(0,now-racer.inputAt)*.001);
    racer.yaw+=Math.max(-limit,Math.min(limit,correction));
  }
  racer.inputAt=now;
}
export function removeSledRacer(match,id){
  const racer=match.racers.find(r=>r.id===id&&r.alive);
  if(!racer)return;
  racer.alive=false;racer.gift=false;
  if(match.phase!=='lap'&&match.phase!=='rush')return;
  const alive=match.racers.filter(r=>r.alive);
  const maximum=Math.max(0,alive.length-1);
  while(match.receivers.length>maximum){
    const unused=match.receivers.findIndex(r=>!r.claim);
    if(unused>=0)match.receivers.splice(unused,1);
    else {
      const receiver=match.receivers.pop();
      if(receiver.claim)match.blasts.push({x:receiver.x,z:receiver.z});
    }
  }
  if(alive.length<=1){
    match.winner=alive[0]?.id||null;
    if(alive[0])alive[0].score=10;
    match.phase='ended';
  }
}
