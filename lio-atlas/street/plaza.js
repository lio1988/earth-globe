// Plan coordinates in metres around sites.square. Source and data licence in docs/aristotelous-el.md.
// The survey axes are fixed so a change in the initial camera bearing cannot move a building.
import {rad,clamp} from './geo.js';
const c=Math.cos(28.4*rad),s=Math.sin(28.4*rad);
export const xy=(u,v)=>[c*u+s*v,-s*u+c*v];
export const local=([x,y])=>[c*x-s*y,s*x+c*y];
export const axis=37.6*rad;
export const plaza=(u,v)=>[Math.cos(axis)*u+Math.sin(axis)*v,-Math.sin(axis)*u+Math.cos(axis)*v];

// End points in clockwise outline order. Rank by shape, not vector tile IDs, which change.
export const fronts={
  electra:{start:[-3.3,88.6],end:[-28.4,71],bays:10,height:24},
  olympion:{start:[48.2,56.3],end:[28.3,88.3],bays:9,height:28}
};
const distance=([x,y],[a,b])=>Math.hypot(x-a,y-b);
export function findFront(ring,ends=fronts){
  if(ring.length<5)return;
  const plan=ring.map(local);
  for(const [key,{start,end,bays}] of Object.entries(ends)){
    function nearest(p){
      const distances=plan.map(q=>distance(p,q)),min=Math.min(...distances);
      return min<4?distances.indexOf(min):-1;
    }
    const a=nearest(start),b=nearest(end);
    if(a<0||b<0)continue;
    const steps=(b-a+ring.length)%ring.length;
    if(steps<2)continue;
    const edges=new Set(),points=[ring[b]],lengths=[0];
    for(let i=1;i<=steps;i++){
      const index=(b-i+ring.length)%ring.length;
      edges.add(index);
      lengths.push(lengths.at(-1)+distance(ring[index],points.at(-1)));
      points.push(ring[index]);
    }
    const length=lengths.at(-1),chord=distance(points[0],points.at(-1));
    if(length<chord*1.012||length>chord*1.35)continue;
    // Each bay follows a single continuous arc-length axis, from viewer left to right.
    function sample(u){
      const d=clamp(u/bays,0,1)*length;
      const i=Math.max(1,lengths.findIndex(l=>l>=d));
      const t=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
      return points[i].map((p,j)=>points[i-1][j]*(1-t)+p*t);
    }
    const joints=Array.from({length:bays+1},(_,i)=>sample(i));
    const normals=joints.map((_,i)=>{
      const p=joints[Math.max(0,i-1)],q=joints[Math.min(bays,i+1)],d=distance(p,q);
      return [(q[1]-p[1])/d,(p[0]-q[0])/d];
    });
    function point(u,offset=0){
      const i=clamp(Math.floor(u),0,bays-1),t=u-i;
      const at=(k,j)=>joints[k][j]+offset*normals[k][j];
      return [0,1].map(j=>at(i,j)*(1-t)+at(i+1,j)*t);
    }
    return {key,edges,point,bays,length};
  }
}
export function viewpoint({point,bays,length},aspect=1.5){
  const [x,y]=point(bays/2);
  const reach=clamp(Math.max(32,length*.58/(aspect*Math.tan((aspect<.65?42:33)*rad))),24,60);
  const [a,b]=point(bays/2,reach);
  return {x:a,y:b,heading:Math.atan2(x-a,y-b)/rad,pitch:Math.atan2(12,reach)/rad,eye:1.70};
}
export function balcony(key,row,n){
  if(key==='electra')return (row===1||row===2)&&n>=2&&n<=9;
  return row===0?[3,5,7].includes(n):row===1&&n!==3&&n!==7;
}
export function buildFront(front,floor,height,{face,wall,box,cylinder,mark}){
  const {key,point:outline,bays,length}=front,hotel=key==='electra';
  // The cinema's outer piers take up space outside the arcade. Keep both
  // ends of the mapped curve in place and inset the rhythm of openings.
  const margin=hotel?0:.28,span=1-2*margin/bays,bay=length*span/bays;
  const point=front.bayPoint=(u,d)=>outline(margin+u*span,d);
  const z=h=>floor+h*height;
  // Cornice and arcade are independent controls on the two photographs.
  const a=hotel?.3191:.3214,cap=hotel?.8458:.8397;
  const step=hotel?.134:.16;
  Object.assign(front,{floor,bottom:z(a),top:z(cap),step:step*height});
  const pos=(u,h,d=0)=>[...point(u,d),z(h)];
  function light(u){
    const p=point(u),q=point(u,1);
    return .81+.22*Math.max(0,(q[0]-p[0])*.94-(q[1]-p[1])*.34);
  }
  // Divide bands at every change of tangent, preserving a single texture across the bend.
  function strip(tex,left,right,lo,hi,d,brightness=1,whole=false){
    for(let u=left;u<right-1e-6;){
      const v=Math.min(Math.floor(u)+1,right);
      const f=face(tex,pos(u,lo,d),pos(v,lo,d),pos(v,hi,d),pos(u,hi,d),light((u+v)/2)*brightness);
      if(whole)f.uv=f.uv.map(([x,y])=>[((x?v:u)-left)/(right-left),y]);
      u=v;
    }
  }
  function ledge(l,r,h,depth,t,mat='ivory',offset=0){
    const lum=light((l+r)/2);
    face(mat,pos(l,h,offset),pos(r,h,offset),pos(r,h,depth),pos(l,h,depth),lum*1.08);
    face(mat,pos(l,h-t,offset),pos(r,h-t,offset),pos(r,h-t,depth),pos(l,h-t,depth),lum*.55);
    strip(mat,l,r,h-t,h,depth);
    for(const u of [l,r])face(mat,pos(u,h-t,offset),pos(u,h-t,depth),pos(u,h,depth),pos(u,h,offset),lum*.78);
  }
  function rail(l,r,h,d,offset=0){
    const top=h+.031;
    strip('balusters',l,r,h,top,d);
    for(const i of [l,r])wall('balusters',point(i,offset),point(i,d),z(h),z(top),light(i)*.83);
    ledge(l-.016,r+.016,h,d+.06,.006,'ivory',offset);
    ledge(l-.008,r+.008,h-.006,d+.01,.004,'trim',offset);
  }
  function pier(i){
    const [x,y]=point(i,0);
    const p=point(i-.1),q=point(i+.1),angle=Math.atan2(q[1]-p[1],q[0]-p[0]);
    const spring=a-(hotel?.123:.132);
    if(i===0||i===bays)box(x,y,floor-3,.86,.78,height*spring+3,angle,'ivory');
    else cylinder(x,y,floor-3,.35,.28,height*spring+3,'porphyry',10,3,null);
    box(x,y,z(spring-.015),.77,.8,height*.016,angle,'ivory');
    box(x,y,z(spring-.004),.9,.94,.17,angle,'trim');
    box(x,y,floor-3,.8,.82,3.54,angle,'trim');
  }
  for(let i=0;i<bays;i++){
    const lum=light(i+.5),n=i+1;
    pier(i);
    // Recessed glazing and a soffit behind each arch.
    const shop=Math.abs(i+.5-bays/2)<1.1?'entrance':hotel?'foyer':'cafe';
    wall(shop,point(i,-2.5),point(i+1,-2.5),floor-3,z(a),lum*.91);
    face('plaster',pos(i,a,-2.5),pos(i+1,a,-2.5),pos(i+1,a,.18),pos(i,a,.18),.39);
    const spring=a-(hotel?.123:.132);
    function arch(j,d,extra=0){
      const theta=Math.PI*j/16;
      return pos(i+.5-(.42+extra/bay)*Math.cos(theta),spring+(.061+extra/height)*Math.sin(theta),d);
    }
    for(let j=0;j<16;j++){
      const top=k=>pos(i+.5-.5*Math.cos(Math.PI*k/16),a,.28);
      face('plaster',arch(j,.28,.14),arch(j+1,.28,.14),top(j+1),top(j),lum);
      face('ivory',arch(j,.28),arch(j+1,.28),arch(j+1,.28,.14),arch(j,.28,.14),lum*1.03);
      face('plaster',arch(j,-2.5),arch(j+1,-2.5),arch(j+1,.28),arch(j,.28),lum*.5);
    }
    for(const j of [0,16]){
      const x=j===0?i:i+1;
      face('plaster',pos(x,spring,.28),arch(j,.28,.14),pos(x,a,.28),pos(x,a,.28),lum);
    }
    ledge(i,i+1,a,.43,.005);
    const start=mark();
    for(let row=0;row<3;row++){
      const bottom=a+row*step,top=bottom+step;
      const proj=balcony(key,row,n);
      const rounded=!hotel&&row===2&&n!==3&&n!==7;
      const tex=rounded?(n<3?'greenArch':n>7?'redArch':'fanlight'):
        (!hotel&&!proj||row===2&&n%4===0?'shutter':n%3===0?'curtain':'window');
      strip(tex,i,i+1,bottom,top,0);
      // Stone brows and corbels project from the wall even at a grazing angle.
      if(!rounded)ledge(i+.221,i+.779,top-step*.106,hotel?.115:.205,.005);
      if(proj){
        rail(i+.158,i+.842,bottom+.01,hotel?.91:1.06);
        for(const x of [i+.23,i+.77]){
          ledge(x-.037,x+.037,bottom-.001,.62,.006,'trim');
          ledge(x-.031,x+.031,bottom-.007,.36,.006);
        }
      }
      else if(hotel&&row===0)strip('balusters',i+.25,i+.75,bottom+.004,bottom+.032,.07);
      else ledge(i+.235,i+.765,bottom+.017,.17,.004);
    }
    if(!hotel){
      strip('frieze',i,i+1,a+3*step,cap,0);
      // The three middle fanlights and the two pairs of blinds sit over broad sills.
      if(n!==3&&n!==7)ledge(i+.14,i+.86,a+2*step+.019,.32,.007);
    }
    mark(start,key);
    ledge(i,i+1,cap,.68,.012);ledge(i,i+1,cap-.012,.45,.006,'trim');
    strip('dentils',i,i+1,cap-.035,cap-.018,.17);
    // Setback roof. Two twin openings mark the cinema. The hotel has an open pergola.
    if(hotel){
      strip('plaster',i,i+1,cap,.938,-1.7);
      strip('balusters',i,i+1,cap,cap+.026,-.09);
      const [x,y]=point(i,-.39);
      box(x,y,z(cap),.21,.22,z(.957)-z(cap),0,'ivory');
      ledge(i,i+1,.96,.05,.009,'ivory',-.55);
      for(let j=0;j<4;j++)ledge(i+j/4,i+j/4+.043,.964,.25,.005,'ivory',-2);
      face('roof',pos(i,.938,-1.7),pos(i+1,.938,-1.7),pos(i+1,.938,-3),pos(i,.938,-3),1);
      face('ivory',pos(i,.988,-3),pos(i+1,.988,-3),pos(i+1,.988,-8),pos(i,.988,-8),.9);
      strip('plaster',i,i+1,cap,.988,-8,.75);
      strip('glass',i,i+1,.938,.988,-3,.72);ledge(i,i+1,.996,-2.4,.009,'trim',-3.3);
    }else{
      strip('shutter',i,i+1,cap,.955,-1.85,.88);
      if(n===3||n===7){
        strip('loggia',i,i+.5,cap,.955,-.4);
        strip('loggia',i+.5,i+1,cap,.955,-.4);
        ledge(i,i+1,.958,-.19,.009,'ivory',-2.6);
      }else{
        strip('balusters',i,i+1,cap,cap+.033,-.18);
        for(const x of [i+.04,i+.89]){
          const [a,b]=point(x,-.35);
          box(a,b,z(cap),.19,.23,height*.104,0,'ivory');
        }
        ledge(i,i+1,.932,-.05,.011,'trim',-2.55);
      }
      // Double pitch follows the curved eaves, with a closed back and ridge.
      face('slate',pos(i,.951,-.45),pos(i+1,.951,-.45),pos(i+1,1,-5),pos(i,1,-5),.91,2,2);
      face('slate',pos(i,1,-5),pos(i+1,1,-5),pos(i+1,.95,-9),pos(i,.95,-9),.67,2,2);
      strip('plaster',i,i+1,cap,.95,-9,.75);
      ledge(i,i+1,1.004,-4.88,.006,'terracotta',-5.12);
    }
  }
  pier(bays);
  if(!hotel)for(const u of [0,bays]){
    const left=u===0?outline:point,right=u===0?point:outline;
    wall('plaster',left(u),right(u),floor-3,z(a),light(u));
    const first=mark();
    wall('plaster',left(u),right(u),z(a),z(cap),light(u));
    mark(first,key);
    wall('trim',left(u,.4),right(u,.4),z(cap-.018),z(cap),light(u));
    wall('plaster',left(u,-.45),right(u,-.45),z(cap),z(.951),light(u));
    wall('plaster',outline(u,-.45),outline(u),z(cap),z(.951),.85);
    face('slate',[...left(u,-.45),z(.951)],[...right(u,-.45),z(.951)],
      [...right(u,-5),z(1)],[...left(u,-5),z(1)],.91);
    face('slate',[...left(u,-5),z(1)],[...right(u,-5),z(1)],
      [...right(u,-9),z(.95)],[...left(u,-9),z(.95)],.67);
  }
  if(hotel){
    const start=mark();
    for(let i=0;i<19;i++){
      const left=(i+.5)*.5;
      strip(i%2?'blindArch':'loggia',left,left+.5,a+3*step,cap,.015,1,true);
      strip('balusters',left,left+.5,a+3*step,a+3*step+.025,.1,1,true);
    }
    for(const i of [0,bays-.25])strip('plaster',i,i+.25,a+3*step,cap,0);
    mark(start,key);
  }
  strip(hotel?'hotelSign':'cinemaSign',bays*.315,bays*.685,a-.049,a-.007,.52,1,true);
  for(const u of [0,bays]){
    if(hotel){
      face('trim',pos(u,cap,-1.7),pos(u,cap,-8),pos(u,.988,-8),pos(u,.988,-1.7),.76);
    }else{
      face('trim',pos(u,cap,-.45),pos(u,cap,-9),pos(u,.95,-9),pos(u,.951,-.45),.8);
      face('trim',pos(u,.951,-.45),pos(u,.95,-9),pos(u,1,-5),pos(u,1,-5),.78);
    }
    face('plaster',pos(u,-.11,-2.5),pos(u,-.11,.25),pos(u,a,.25),pos(u,a,-2.5),.62);
    face('plaster',pos(u,cap,-2.5),pos(u,cap,0),pos(u,.956,0),pos(u,.956,-2.5),.8);
  }
  return z(cap);
}

// Secondary frontages use a related typology, not the two landmark patterns.
export function wing(a,b,floor,roof,lum,{wall,face}){
  const [x,y]=a,dx=b[0]-x,dy=b[1]-y,len=Math.hypot(dx,dy);
  const mid=local([(x+b[0])/2,(y+b[1])/2]);
  const u=Math.abs(mid[0]*.987-mid[1]*.16);
  if(len<5||roof-floor<17||u<36||u>60||mid[1]<-60||mid[1]>88)return false;
  const n=Math.max(2,Math.round(len/3.95));
  const p=(j,d)=>[x+dx*j/n-dy*d/len,y+dy*j/n+dx*d/len];
  const h=floor+6.6,levels=Math.max(3,Math.round((roof-h)/4.3)),step=(roof-h)/levels;
  const ledge=(l,r,z,d)=>{
    face('plaster',[...p(l,0),z],[...p(r,0),z],[...p(r,d),z],[...p(l,d),z],lum*.65);
    wall('trim',p(l,d),p(r,d),z-.19,z,lum);
  };
  wall('vestibule',a,b,floor-3,h,lum*.52,n);
  ledge(0,n,h,1.08);ledge(0,n,roof,.6);
  for(let i=0;i<n;i++)for(let row=0;row<levels;row++){
    const z=h+step*row,top=row===levels-1;
    const tex=top?'loggia':(i+row)%3?'window':'curtain';
    wall(tex,p(i,0),p(i+1,0),z,z+step,lum,top?2:1);
    if(top||i%3===row%2)continue;
    ledge(i+.18,i+.82,z+.13,.77);
    wall('balusters',p(i+.18,.77),p(i+.82,.77),z+.13,z+1.04,lum);
  }
  return true;
}

export function overview(aspect=1.5){
  const portrait=aspect<.75;
  const [x,y]=plaza(portrait?-14:-37,-106);
  const [tx,ty]=plaza(0,14);
  return {x,y,heading:Math.atan2(tx-x,ty-y)/rad,pitch:portrait?-25:-24,eye:65};
}
// Interpretive plan. No pixels from the oblique reference are used as map data.
export function gardens(g){
  g.save();g.rotate(-axis);
  const rect=(colour,x,y,w,h)=>{g.fillStyle=colour;g.fillRect(x,y,w,h)};
  const disk=(colour,x,y,r)=>{
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=colour;g.fill();
  };
  // Broad central flags. The red inlay is confined to the inland threshold.
  rect('#c4bcb0',-24,-49,48,93);
  rect('#d5ccbf',-23.4,-48,46.8,91.4);
  rect('#e2d9c8',-21,43,42,10);
  for(const sign of [-1,1]){
    for(const y of [-44,-21,3,26]){
      const x=sign*29-5.3;
      rect('#e4dfd1',x-1,y-1,12.6,20);
      rect('#758a4f',x,y,10.6,18);
      g.strokeStyle='#b8aa96';g.lineWidth=.5;g.strokeRect(x,y,10.6,18);
    }
    rect('#bcb7ab',sign*21,-48,.42,90);
    // Two recessed lawns with circular paved surrounds just above the cross street.
    const u=sign*17;
    disk('#e4dcc7',u,69,9.3);
    rect('#748943',u-8,70,16,6.8);
    disk('#ebe4d4',u,67,6.7);
    disk('#4f555b',u,67,3.8);
    disk('#696767',u,67,2.95);
    disk('#454a50',u,67,1.15);
    disk('#ddcfad',u,67,.46);
  }
  rect('#a77260',-5,42,10,9);
  rect('#f1e4ce',-4.6,42.4,9.2,8.2);
  for(const x of [-4.1,.3])for(const y of [42.9,46.8]){
    rect('#bc8774',x,y,3.8,3.4);rect('#e5d7c6',x+.6,y+.6,2.6,2.2);
    rect('#b37461',x+1,y+1,1.8,1.4);
  }
  g.restore();
}
export function furniture(ground,{box,cylinder},facades){
  // Low planters and twin lanterns frame the entrances. Positions are illustrative.
  for(const {point,bays} of Object.values(facades))for(const side of [-1,1]){
    const u=side<0?1.52:bays-1.52;
    const [x,y]=point(u,7),z=ground(x,y);
    cylinder(x,y,z-.18,.83,.76,.62,'trim',12);
    cylinder(x,y,z+.44,.64,.76,.43,'pine',10,1,null);
    cylinder(x,y,z+.87,.76,.19,.38,'leaves',10,1,'pine');
    const [a,b]=point(u-side*.7,6.6),level=ground(a,b);
    cylinder(a,b,level-.22,.21,.16,1.08,'iron',8);
    cylinder(a,b,level+.8,.102,.069,3.8,'iron',8);
    const p=point(u,6),q=point(u+.1,6),angle=Math.atan2(q[1]-p[1],q[0]-p[0]);
    box(a,b,level+3.58,1.34,.075,.09,angle,'iron');
    for(let i=-1;i<=1;i++){
      const X=a+i*.59*Math.cos(angle),Y=b+i*.59*Math.sin(angle),h=level+(i?3.6:4.15);
      cylinder(X,Y,h,.08,.2,.24,'iron',6);
      cylinder(X,Y,h+.24,.19,.24,.49,'trim',6);
      cylinder(X,Y,h+.73,.31,.045,.27,'iron',6);
    }
  }
  for(const sign of [-1,1]){
    for(const v of [-40,-16,10,35]){
      for(const d of [0,5]){
        const [x,y]=plaza(sign*23.5,v+d),z=ground(x,y);
        box(x,y,z+.37,.64,2.4,.15,-axis,'trim');
        for(const s of [-1,1]){
          const [a,b]=plaza(sign*23.5,v+d+s*.85);
          box(a,b,z-.13,.54,.22,.52,-axis,'roof');
        }
      }
      for(const d of [0,6,12]){
        const [x,y]=plaza(sign*39,v+d),z=ground(x,y);
        cylinder(x,y,z-.3,.07,.07,3.8,'iron',6,1,null);
        cylinder(x,y,z+2.64,3.3,.07,.94,'plaster',8,1,null);
        cylinder(x,y,z+2.45,3.3,3.3,.19,'trim',8,1,null);
        cylinder(x,y,z,.13,.13,.85,'iron',5,1,null);
        cylinder(x,y,z+.83,.95,.95,.12,'wood',8);
      }
    }
    for(let i=0;i<12;i++){
      const [x,y]=plaza(sign*(4+i*3),49.5),z=ground(x,y);
      cylinder(x,y,z-.1,.21,.18,.72,'trim',7);
    }
  }
}
