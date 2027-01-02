// Original repeating materials for the estimated reconstruction. No imagery from third-party maps.
import {gardens} from './plaza.js';
export function random(seed=717){
  return ()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
}
export function texture(size,draw){
  const c=document.createElement('canvas');c.width=c.height=size;
  const g=c.getContext('2d',{willReadFrequently:true});draw(g,size);
  return c;
}
function grain(g,size,r,intensity){
  const im=g.getImageData(0,0,size,size),p=im.data;
  for(let i=0;i<p.length;i+=4){
    const v=(r()-.5)*intensity;
    for(let k=0;k<3;k++)p[i+k]+=v;
  }
  g.putImageData(im,0,0);
}
function stone(brick,r){
  return texture(512,(g,s)=>{
    g.fillStyle=brick?'#c6aa90':'#998371';g.fillRect(0,0,s,s);
    let y=0;
    while(y<s){
      const h=brick?15:16+Math.floor(r()*22);
      let x=-Math.floor(r()*55);
      while(x<s){
        const w=brick?51:20+Math.floor(r()*60),red=brick||r()<.08;
        g.fillStyle=red?'hsl(17,41%,'+(40+r()*19)+'%)':'hsl('+(28+r()*11)+','+(16+r()*16)+'%,'+(54+r()*26)+'%)';
        g.beginPath();g.roundRect(x+1,y+1,w-2,h-2,red?1:2+r()*4);g.fill();
        g.fillStyle='#fffae345';g.fillRect(x+3,y+1,w-6,1.8);
        g.fillStyle='#45291242';g.fillRect(x+1,y+h-2,w-2,2);
        for(let j=0;j<20;j++){g.fillStyle=r()<.5?'#33251a22':'#fff7dd20';g.fillRect(x+r()*w,y+r()*h,2+r()*4,1+r()*3)}
        x+=w;
      }
      y+=h;
    }
    grain(g,s,r,37);
  });
}
function facade(color,index,r){
  return texture(256,(g,s)=>{
    const rect=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
    rect(color,0,0,256,256);
    let shadow=g.createLinearGradient(0,0,0,95);
    shadow.addColorStop(0,'#2c201599');shadow.addColorStop(1,'#352a2000');
    rect(shadow,0,0,256,100);
    rect('#38333350',47,40,164,203);rect('#fff4df',44,37,162,200);rect('#372e2c',49,40,152,196);
    let glass=g.createLinearGradient(0,42,0,216);
    glass.addColorStop(0,'#364654');glass.addColorStop(.38,'#71919f');glass.addColorStop(.48,'#485862');glass.addColorStop(1,'#1e2d38');
    rect(glass,60,53,133,173);
    for(let x=69;x<167;x+=34)rect('#fff1dd30',x,54,10,165);
    rect('#d7d2c2',122,51,5,170);rect('#d7d2c2',59,91,134,3);
    const blinds=[0,24,16,6,0,15][index];
    for(let i=0;i<blinds;i++){rect('#e1d6c3',57,50+i*6,139,5);rect('#bdb7aa',57,55+i*6,139,1)}
    if(index%2===0){
      rect('#e3d6c2',0,227,256,29);rect('#c4b8a8',0,242,256,12);rect('#fffceb',0,225,256,4);
      for(let x=0;x<256;x+=13)rect('#40434a',x,157,2,70);
      rect('#393c40',0,154,256,4);rect('#5d5751',0,166,256,2);
      rect('#a36145',186,209,38,16);
      for(let i=0;i<35;i++)rect(r()<.5?'#536235':'#849156',182+r()*42,187+r()*20,6,9);
    }else{
      rect('#d9cdb6',0,239,256,15);rect('#fff7e2',0,233,256,7);
      rect('#fff9ec',34,218,180,9);
      rect('#e9e4d4',15,40,31,176);rect('#e9e4d4',206,40,31,176);
    }
    grain(g,s,r,16);
  });
}
export function materials(){
  const r=random(),out={};
  out.stone=stone(false,r);out.brick=stone(true,r);
  out.slate=texture(256,(g,s)=>{
    g.fillStyle='#b1603a';g.fillRect(0,0,s,s);
    for(let y=0;y<s;y+=32)for(let x=0;x<s;x+=16){
      g.fillStyle='hsl(19,54%,'+(39+12*r())+'%)';g.fillRect(x,y,15,30);
      g.fillStyle='#f7b380';g.fillRect(x+2,y,3,28);
    }
    grain(g,s,r,19);
  });
  const colors=['#f5e1c1','#ddc5af','#fff6e3','#e6dac4','#f4e3d7','#ddc9ae'];
  colors.forEach((c,i)=>out['wall'+i]=facade(c,i,r));
  out.gallery=texture(256,(g,s)=>{
    g.drawImage(out.wall0,0,0);
    g.fillStyle='#ffedda';g.fillRect(0,0,s,67);
    g.fillStyle='#c18962';g.fillRect(0,1,s,7);
    g.beginPath();g.arc(126,110,80,Math.PI,2*Math.PI);
    g.lineWidth=15;g.strokeStyle='#d9b495';g.stroke();
    g.beginPath();g.arc(126,110,71,Math.PI,2*Math.PI);
    g.fillStyle='#355066';g.fill();
    g.lineWidth=3;g.strokeStyle='#dfd5c7';
    for(let i=1;i<=5;i++){
      const a=i/6*Math.PI;
      g.beginPath();g.moveTo(126,110);g.lineTo(126+69*Math.cos(a),110-69*Math.sin(a));g.stroke();
    }
    g.fillStyle='#ffefd6';g.fillRect(40,109,176,6);
    g.fillStyle='#dbb59b';g.fillRect(0,230,s,26);
    for(let x=0;x<s;x+=19){g.fillStyle='#5e5346';g.fillRect(x,236,10,15)}
  });
  out.shutters=texture(256,(g,s)=>{
    g.fillStyle='#302926';g.fillRect(0,0,s,s);
    for(let x=0;x<s;x+=17){g.fillStyle='hsl(22,35%,'+(20+r()*12)+'%)';g.fillRect(x,0,15,s)}
    g.fillStyle='#221d19';for(const y of [42,189])g.fillRect(0,y,s,10);
    for(let x=7;x<s;x+=17)for(const y of [48,194]){g.fillStyle='#9e8d70';g.fillRect(x,y,3,3)}
  });
  out.glass=texture(256,(g,s)=>{
    g.fillStyle='#152332';g.fillRect(0,0,s,s);g.fillStyle='#566774';g.fillRect(12,20,232,204);
    g.fillStyle='#25323d';for(let i=0;i<3;i++)g.fillRect(16+i*85,12,5,225);
    g.fillRect(0,62,256,5);g.fillRect(0,195,256,5);
  });
  out.flag=texture(256,g=>{
    g.fillStyle='#fcfcf7';g.fillRect(0,0,256,256);
    g.fillStyle='#145bb3';for(let j=0;j<9;j+=2)g.fillRect(0,j*256/9,256,256/9);
    g.fillRect(0,0,94.82,142.23);g.fillStyle='white';g.fillRect(37.93,0,18.96,142.23);g.fillRect(0,56.89,94.82,28.44);
  });
  for(const [k,col] of Object.entries({trim:'#f9e8cb',roof:'#cbbfaf',iron:'#2d3840',shade:'#322922',wood:'#81654b',sand:'#cfad82',plaster:'#f8e9d7',terracotta:'#c48264',leaves:'#688046',pine:'#335d46',lightgreen:'#92a556'})){
    out[k]=texture(4,g=>{g.fillStyle=col;g.fillRect(0,0,4,4)});
  }
  return out;
}

// Project stylised shadows onto the horizontal ground plane.
export function surface(items,site,height,shapes,trees,sun){
  const dx=sun?.dx??-.63,dy=sun?.dy??.79;
  const r=random(962);
  return texture(2048,(g,s)=>{
    const size=640;
    g.fillStyle='#c7bca9';g.fillRect(0,0,s,s);
    g.save();g.translate(s/2,s/2);g.scale(s/size,-s/size);
    function path(rings){
      g.beginPath();
      for(const ring of rings)for(let i=0;i<ring.length;i++)g[i?'lineTo':'moveTo'](...ring[i]);
    }
    function polygon(rings,color){path(rings);g.fillStyle=color;g.fill('evenodd')}
    for(const f of items)if(f.name==='landcover'||f.name==='park'||['park','grass','garden'].includes(f.props.class))polygon(f.rings,'#8c9f60');
    for(const f of items)if(f.name==='water')polygon(f.rings,'#267f96');
    if(site.radius){
      g.fillStyle='#ddd0b6';g.beginPath();g.arc(0,0,site.radius+14,0,2*Math.PI);g.fill();
      g.strokeStyle='#b2a288';g.lineWidth=.55;
      for(let i=0;i<3;i++){g.beginPath();g.arc(0,0,site.radius+5+i*4,0,Math.PI*2);g.stroke()}
    }else{
      g.save();g.rotate(-.49);g.fillStyle='#e3d2b7';g.fillRect(-34,-65,68,135);
      g.strokeStyle='#afa292';g.lineWidth=.67;
      for(let y=-60;y<=60;y+=9)g.strokeRect(-29,y,58,8.5);
      g.restore();
    }
    for(const f of items)if(f.name==='transportation'&&f.type===3)polygon(f.rings,'#ded1bc');
    for(const pass of [0,1,2])for(const f of items)if(f.name==='transportation'&&f.type===2){
      const k=f.props.class,width=({trunk:15,motorway:17,primary:12,secondary:10,tertiary:8,minor:6,service:4,path:2.6,track:2.8})[k];
      if(!width||pass===2&&width<8)continue;
      path(f.rings);g.lineJoin='round';g.lineCap='round';g.lineWidth=[width+2.6,width,.18][pass];
      g.strokeStyle=['#d8cbb7',width<4?'#ebdfce':'#66686a','#f0eadc'][pass];
      if(pass===2)g.setLineDash([3,5]);g.stroke();
    }
    g.setLineDash([]);
    if(!site.radius){
      if(items.some(f=>f.props.pass4)){
        for(const f of items)if(f.props.pass4&&f.name==='park')polygon(f.rings,'#8c9f60');
      }else gardens(g);
    }
    g.save();g.globalAlpha=sun?.beam??1;
    g.fillStyle='#30344952';
    for(const {rings,h} of shapes){
      const ring=rings[0];g.beginPath();
      for(let i=0;i<ring.length;i++){
        const [x,y]=ring[i],[a,b]=ring[(i+1)%ring.length];
        g.moveTo(x,y);g.lineTo(a,b);g.lineTo(a+h*dx,b+h*dy);g.lineTo(x+h*dx,y+h*dy);g.closePath();
      }
      g.fill();
    }
    for(const [x,y,h] of trees){
      for(let n=0;n<40;n++){
        g.fillStyle='#17291f1a';g.beginPath();g.arc(x+h*dx*.69+(r()-.5)*h*.72,y+h*dy*.69+(r()-.5)*h*.6,h*(.04+r()*.13),0,Math.PI*2);g.fill();
      }
    }
    g.restore();
    // Soft contact bands and a darker seam at the actual footprint.
    for(const {rings} of shapes){
      path(rings);
      for(const [w,c] of [[2.3,'#392c2518'],[.82,'#1d1b2438']]){
        g.lineWidth=w;g.strokeStyle=c;g.stroke();
      }
    }
    g.restore();grain(g,s,r,13);
  });
}
