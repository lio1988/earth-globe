import {sites,inside,bounds} from './geo.js';
import {findFront,buildFront,plaza,wing,furniture,fronts as profiles} from './plaza.js';
import {random} from './materials.js';
const {sin,cos,PI,hypot}=Math,turn=2*PI;
const shade=(nx,ny)=>.56+.51*Math.max(0,.94*nx-.34*ny);
export function circle(x,y,r,n=48){
  return Array.from({length:n},(_,i)=>[x+r*cos(turn*i/n),y+r*sin(turn*i/n)]);
}
// Split at each turning height in plan, pairing crossings by even/odd parity.
// Roof cuts respect courtyards, concavities and the original source outline.
export function roofSlices(rings,emit){
  const stops=[...new Set(rings.flat().map(p=>p[1]))].sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){
    const y=stops[i-1],v=stops[i],mid=(y+v)*.5,pairs=[];
    for(const ring of rings)for(let k=0;k<ring.length;k++){
      const [x0,y0]=ring[k],[x1,y1]=ring[(k+1)%ring.length];
      if((y0>mid)===(y1>mid))continue;
      const slope=(x1-x0)/(y1-y0);
      pairs.push([x0+(y-y0)*slope,x0+(v-y0)*slope]);
    }
    pairs.sort((a,b)=>(a[0]+a[1])-(b[0]+b[1]));
    for(let k=1;k<pairs.length;k+=2){
      const [x,a]=pairs[k-1],[u,b]=pairs[k];
      emit([[x,y],[u,y],[b,v],[a,v]]);
    }
  }
}
export function geometry(site,items,relief,onBuilding,detail){
  const roofs=random(49);
  const ground=relief.ground,r=random(125),faces=[],walls=[],shapes=[],trees=[];
  const base=ground(0,0),fronts={};
  function face(tex,p,q,s,t,light=1,width=1,height=1){
    const quad={tex,pts:[p,q,s,t],light,uv:[[0,height],[width,height],[width,0],[0,0]]};
    faces.push(quad);return quad;
  }
  function mark(start,key){
    if(start!=null)for(let i=start;i<faces.length;i++)faces[i].front=key;
    return faces.length;
  }
  function wall(tex,a,b,z,top,light=1,u=1,v=1){
    face(tex,[...a,z],[...b,z],[...b,top],[...a,top],light,u,v);
  }
  function blocker(rings,h){
    const box=bounds(rings[0]);walls.push({rings,box});shapes.push({rings,h});
  }
  function cylinder(x,y,z,lo,hi,h,tex,n=48,tile=1,cap='roof'){
    for(let j=0;j<n;j++){
      const a=j*turn/n,b=(j+1)*turn/n,point=(r,angle,height)=>[x+r*cos(angle),y+r*sin(angle),height];
      const p=point(lo,a,z),q=point(lo,b,z),s=point(hi,b,z+h),t=point(hi,a,z+h);
      face(tex,p,q,s,t,shade(cos(a),sin(a)),1,Math.max(1,h/tile));
      if(cap)face(cap,t,s,[x,y,z+h],[x,y,z+h],1);
    }
  }
  function box(x,y,z,w,d,h,angle,tex){
    const ring=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+cos(angle)*u*w/2-sin(angle)*v*d/2,y+sin(angle)*u*w/2+cos(angle)*v*d/2]);
    for(let i=0;i<4;i++){
      const a=ring[i],b=ring[(i+1)%4],len=i%2?d:w;
      wall(tex,a,b,z,z+h,shade((b[1]-a[1])/len,(a[0]-b[0])/len));
    }
    face(tex,...ring.map(a=>[...a,z+h]),1.06);
  }
  // Arched portals, radial coordinates about the monument axis.
  function arch(a,radius,z,w,h,tex,frame='sand',thick=.22){
    const centre=z+h-w/2;
    const point=(u,depth=.03)=>[cos(a)*(radius+depth)-sin(a)*u,sin(a)*(radius+depth)+cos(a)*u];
    const front=(u,v,d)=>[...point(u,d),v];
    const lum=shade(cos(a),sin(a));
    wall(tex,point(-w/2),point(w/2),z,centre,.8*lum);
    for(const sign of [-1,1]){
      const mid=point(sign*(w+thick)/2,.12);
      box(...mid,z,.24,thick,centre-z,a,frame);
    }
    for(let j=0;j<12;j++){
      const l=j*PI/12,k=(j+1)*PI/12;
      const arc=(b,s,d)=>front(cos(b)*s,centre+sin(b)*s,d);
      face('shade',arc(l,w/2,.04),arc(k,w/2,.04),front(0,centre,.04),front(0,centre,.04),.5);
      face(frame,arc(l,w/2,.2),arc(k,w/2,.2),arc(k,w/2+thick,.2),arc(l,w/2+thick,.2),lum*(j%2?.96:1.04));
    }
  }
  function whiteTower(){
    const body=site.height-6,rev=site.radius;
    blocker([circle(0,0,rev)],body);
    cylinder(0,0,base-2,rev,rev,body+2,'stone',32,2.4);
    cylinder(0,0,base,rev+.13,rev+.13,.85,'stone',27,2,null);
    cylinder(0,0,base+17,rev+.04,rev+.19,.28,'sand',56,2,null);
    for(let i=0;i<53;i++){
      const a=i*turn/53;
      box(cos(a)*11.07,sin(a)*11.07,base+24.5,.85,.39,1.55,a,'sand');
    }
    cylinder(0,0,base+25.67,11.3,11.61,.64,'brick',53,1,null);
    for(const [top,radius,count] of [[body,11.56,35],[site.height,6.17,20]]){
      if(top===site.height)cylinder(0,0,base+body-.25,6,6,5.3,'stone',17,2);
      cylinder(0,0,base+top-1.6,radius,radius,.81,'brick',count,1,null);
      for(let j=0;j<count;j++){
        const a=j*turn/count;
        box((radius-.24)*cos(a),(radius-.24)*sin(a),base+top-.83,.58,turn*radius/count*.59,.83,a,'brick');
      }
    }
    // The total number of windows is documented. Angles and recesses are approximate.
    for(const [level,n,offset] of [[4,3,0],[8.8,5,.3],[13.2,6,0],[18.8,8,.35],[22,9,.1],[28.2,9,.16]]){
      for(let j=0;j<n;j++){
        const a=2.4+(j+offset)*4.75/n;
        arch(a,level>26?6:rev,base+level+r()*.65,level>26?1.18:.82,level>26?2.48:1.65,'shade','sand',.14);
      }
    }
    arch(2.84,rev,base-.22,2.2,4.24,'shutters','trim',.39);
    cylinder(0,0,base+32.9,.065,.044,6,'iron',8);
    for(let i=0;i<12;i++){
      const point=(n,d)=>[n*.27,n*.17+sin(.63*n)*.22,base+38.7-d-n*.036];
      face('flag',point(i,2.05),point(i+1,2.05),point(i+1,0),point(i,0),.97);
      faces.at(-1).uv=[[i/12,1],[(i+1)/12,1],[(i+1)/12,0],[i/12,0]];
    }
  }
  function rotunda(){
    blocker([circle(0,0,site.radius)],21);
    cylinder(0,0,base-2,site.radius,site.radius,17,'brick',36,2.4);
    for(const [z,rad,h,r2] of [[14.8,18.95,2.7,15.4],[17.4,15.4,4.4,15.4],[21.8,16,2.9,12.7],[24.6,12.7,2,12.7],[26.5,13.2,3.3,.01]]){
      cylinder(0,0,base+z,rad,r2,h,rad===r2?'brick':'slate',48,2);
    }
    for(let j=0;j<8;j++){
      const a=turn*j/8;
      arch(a,18.55,base+5.9,3.8,7.88,'glass','sand',.59);
      arch(a,15.4,base+17.6,2.5,3.85,'glass','brick',.4);
      const b=a+PI/8;
      box(cos(b)*18.4,sin(b)*18.4,base-1,2.55,2.7,13,b,'brick');
    }
    arch(-PI/2,18.55,base-.5,3.2,5.5,'shutters','sand',.62);
    blocker([circle(19,0,7.4,20)],13);
    cylinder(19,0,base-1,7.4,7.4,14,'brick',20,2);
    cylinder(19,0,base+13,7.7,.3,3.4,'slate',24);
    const x=-23,y=-14;
    cylinder(x,y,base-2,2.2,1.45,29,'sand',16);
    cylinder(x,y,base+24,1.45,2.45,1.25,'brick',16);
    cylinder(x,y,base+25.2,2.44,2.44,1,'sand',16);
    cylinder(x,y,base+26,1.34,1.22,6,'sand',16);
    cylinder(x,y,base+32,1.42,.09,6,'iron',16);blocker([circle(x,y,2,10)],30);
  }
  // Arcaded walkways facing Aristotelous. The arch profile, bays and depth are illustrative.
  function arcade(a,b,base,top,light){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=hypot(dx,dy),angle=Math.atan2(dy,dx);
    const count=Math.max(1,Math.round(len/4.5)),bay=len/count;
    const point=(u,depth,h)=>[a[0]+(u*dx-depth*dy)/len,a[1]+(u*dy+depth*dx)/len,h];
    const spring=top-Math.min(bay*.44,2.1)-.37;
    for(let i=0;i<=count;i++){
      const [x,y]=point(i*bay,0,0);
      box(x,y,base-1.6,.59,.65,spring-base+1.6,angle,'plaster');
      box(x,y,spring-.25,.79,.8,.29,angle,'sand');
      box(x,y,base-.5,.8,.82,1.08,angle,'sand');
      if(i===count)continue;
      const curve=t=>[(i+.5)*bay+(bay*.5-.24)*Math.cos(t),spring+(top-spring-.37)*Math.sin(t)];
      for(let j=0;j<8;j++){
        const [u,h]=curve(PI*j/8),[v,k]=curve(PI*(j+1)/8);
        face('sand',point(u,.31,h),point(v,.31,k),point(v,.31,k+.18),point(u,.31,h+.18),light);
        face('plaster',point(u,.30,h+.17),point(v,.30,k+.17),point(v,.30,top),point(u,.30,top),light);
        face('sand',point(u,-1,h),point(v,-1,k),point(v,.31,k),point(u,.31,h),light*.53);
      }
    }
  }
  // Texture scale uses actual metre lengths. Façade modules are invented, independent of OSM.
  let count=0,heightCount=0;
  for(const f of items){
    const begin=faces.length;
    if(f.name!=='building'||f.props.hide_3d||f.rings[0].length>300)continue;
    const [w,s,e,n]=f.box,x=(w+e)/2,y=(s+n)/2,dist=hypot(x,y);
    if(dist>290||site.radius&&(dist<site.radius+4||inside(0,0,f.rings[0])))continue;
    const height=f.props.render_height,measured=Number.isFinite(height)&&height>0&&height<160;
    const h=measured?height:6,lo=Math.max(0,Number(f.props.render_min_height)||0);
    if(lo>=h||Math.max(e-w,n-s)<1.5)continue;
    const front=site===sites.square&&lo===0&&dist<125&&findFront(f.rings[0]);
    const special=front&&!fronts[front.key];
    if(special)fronts[front.key]=front;
    // Use a single façade datum near the threshold on sloping terrain.
    const roof=special?buildFront(front,ground(...front.point(front.bays/2)),profiles[front.key].height,{face,wall,box,cylinder,mark}):ground(x,y)+(detail?.eaves?.(f,h)??h);
    const tex='wall'+Math.floor(r()*6);
    count++;if(measured)heightCount++;
    if(lo<2)blocker(f.rings,special?profiles[front.key].height:h);
    for(const ring of f.rings)for(let i=0;i<ring.length;i++){
      if(special&&ring===f.rings[0]&&front.edges.has(i))continue;
      const p=ring[i],q=ring[(i+1)%ring.length],dx=q[0]-p[0],dy=q[1]-p[1],len=hypot(dx,dy);
      if(len<.1)continue;
      const lum=shade(-dy/len,dx/len),floor=ground(x,y)+lo;
      const walk=lo===0&&h>5&&len>3&&dist<125;
      const square=site===sites.square&&dist<125&&walk&&h>=9&&len>3.5&&(p[0]*dy-p[1]*dx)/len>15;
      if(detail?.elevation?.(f,p,q,roof,lum,{face,wall,box,cylinder,arcade}))continue;
      if(square&&wing(p,q,floor,roof,lum,{wall,face})){
        const offset=t=>[t[0]-dy/len*.74,t[1]+dx/len*.74];
        arcade(offset(p),offset(q),floor,floor+6.6,lum);continue;
      }
      const z=walk?floor+(square?5.8:3.45):floor;
      const u=Math.max(1,Math.round(len/3.15)),v=Math.max(1,Math.round((roof-z)/(square?3.65:3.12)));
      if(walk)wall('glass',p,q,floor-1.7,z,lum*(square?.57:1),u,1);
      else if(!lo)wall('roof',p,q,floor-3,floor,lum*.7);
      wall(square?'gallery':len>1.75?tex:'plaster',p,q,z,roof,lum,u,v);
      if((dist<95||square)&&len>3){
        const edge=(a,d)=>[a[0]-dy/len*d,a[1]+dx/len*d];
        for(let l=0;l<=v;l++){
          const level=z+(roof-z)*l/v,d=l===v?.32:square?1.05:.61;
          const a=edge(p,d),b=edge(q,d);
          face('trim',[...p,level],[...q,level],[...b,level],[...a,level],lum*.78);
          wall('trim',a,b,level-.14,level,lum);
          if(square&&l===0)arcade(a,b,floor,z,lum);
        }
      }
    }
    detail?.roof?.(f,roof,h,{face,wall,box,cylinder});
    const light=site===sites.square?.84+.23*roofs():1.04;
    roofSlices(f.rings,points=>face('roof',...points.map(p=>[...p,roof]),light));
    if(site===sites.square&&h>12&&dist<210){
      // Low parapets and indicative roof stair enclosures, kept off courtyard openings.
      const ring=f.rings[0];
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length];
        if(special&&front.edges.has(i))continue;
        wall('plaster',a,b,roof,roof+.54,.89);
      }
      const clear=(u,v)=>inside(u,v,ring)&&!f.rings.slice(1).some(r=>inside(u,v,r));
      if(!special&&roof===ground(x,y)+h&&[[0,0],[3,2],[3,-2],[-3,2],[-3,-2]].every(([u,v])=>clear(x+u,y+v))){
        const width=2.7+roofs()*2,height=.9+roofs()*1.7;
        box(x,y,roof,width,3.3,height,-.65,'plaster');
        box(x,y,roof+height,width+.3,3.65,.18,-.65,'trim');
        if(roofs()<.65&&clear(x+5,y)&&clear(x+4,y-2))box(x+4,y-1,roof,1.85,1.6,.79,-.65,'roof');
      }
    }
    onBuilding?.(f,faces,begin,faces.length);
  }
  if(site===sites.tower)whiteTower();
  if(site===sites.rotunda)rotunda();
  function tree(x,y,h){
    const z=ground(x,y);
    trees.push([x,y,h]);cylinder(x,y,z-.3,.2,.11,h*.66,'wood',6,1,null);
    if(site===sites.square&&trees.length<=(detail?.palms??6)){
      // Alternating arched fronds around the crown.
      for(let i=0;i<18;i++){
        const a=i*2.4,len=h*(.25+.13*r()),lift=.16+r()*.3;
        const leaf=(f,d)=>[x+Math.cos(a)*f*len-Math.sin(a)*d,y+Math.sin(a)*f*len+Math.cos(a)*d,z+h*(.64+lift*f-.39*f*f)];
        for(let j=0;j<4;j++){
          const a=j/4,b=(j+1)/4,u=Math.sin(a*PI)*.44,v=Math.sin(b*PI)*.44;
          face(i%3?'leaves':'pine',leaf(a,-u),leaf(b,-v),leaf(b,v),leaf(a,u),.73+.33*r());
        }
      }
      return;
    }
    const cypress=site!==sites.square&&r()<.22;
    for(let j=0;j<5;j++){
      const a=j*turn/5,dx=cypress?0:h*.18*cos(a),dy=cypress?0:h*.18*sin(a),width=h*(cypress?.14:.24);
      const mid=z+h*(cypress?.43+.13*j:.7+r()*.24);
      const rad=width*(cypress?1-j*.1:.7+r()*.42);
      const tex=cypress?'pine':j%2?'leaves':'lightgreen';
      cylinder(x+dx,y+dy,mid-h*.21,.19,rad,h*.19,tex,6,1,null);
      cylinder(x+dx,y+dy,mid-h*.02,rad,.07,h*.25,tex,6,1,null);
    }
  }
  // Illustrative planting at plaza edges. Keep each initial line of sight unobstructed.
  const positions=site===sites.tower?[[-24,14],[-24,23],[16,23],[-22,39],[25,28],[35,-8],[40,-18],[11,-23],[26,-43],[20,-46],[-30,27],[-50,31],[-5,37]]
    :site===sites.rotunda?[[-27,-20],[-31,-8],[-34,0],[24,-15],[19,-27],[31,2],[9,-37],[-20,-40],[-24,-35]]
    :Array.from({length:18},(_,i)=>plaza(i%2?28:-28,[-36,33,10,-16,-7,18,40,-43,28][Math.floor(i/2)]));
  if(detail?.landscape){
    detail.landscape({tree,box,cylinder,face},fronts);
  }else{
  for(const [x,y] of positions)tree(x,y,5+r()*6);
  for(const [x,y] of positions.filter((_,i)=>i%3===0)){
    const z=ground(x+2,y);cylinder(x+2,y,z-.2,.09,.06,4.5,'iron',8);
    cylinder(x+2,y,z+4.3,.15,.37,.57,'trim',8);cylinder(x+2,y,z+4.87,.42,.02,.28,'iron',8);
  }
  if(site===sites.square)furniture(ground,{box,cylinder},fronts);
  }
  const pos=(x,y)=>[x,y,ground(x,y)];
  // A 20 m terrain grid follows the interpolated neighbourhood slope.
  for(let x=-320;x<320;x+=20)for(let y=-320;y<320;y+=20){
    const pts=[pos(x,y),pos(x+20,y),pos(x+20,y+20),pos(x,y+20)];
    faces.push({tex:'ground',pts,light:1,uv:pts.map(([x,y])=>[.5+x/640,.5-y/640])});
  }
  return {faces,walls,shapes,trees,count,heightCount,fronts};
}
