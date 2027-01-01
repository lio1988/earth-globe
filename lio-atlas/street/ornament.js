// Original material studies. No street photographs are stored in the application.
import {texture,random} from './materials.js';
export function ornaments(){
  const result={},r=random(47);
  function paint(name,fn,alpha=false){
    result[name]=texture(256,g=>{
      const rect=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
      function wash(x,y,w,h,...colors){
        const grad=g.createLinearGradient(x,y,x,y+h);
        colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));
        rect(grad,x,y,w,h);
      }
      if(!alpha)rect('#fff0d6',0,0,256,256);
      fn(g,rect,wash);
      if(alpha)return;
      const data=g.getImageData(0,0,256,256);
      for(let i=0;i<data.data.length;i+=4){
        const value=(r()-.5)*16;
        for(let j=0;j<3;j++)data.data[i+j]+=value;
      }
      g.putImageData(data,0,0);
    });
  }
  paint('ivory',(_,rect)=>rect('#fff8e6',0,0,256,256));
  paint('porphyry',(_,rect)=>{
    rect('#a74537',0,0,256,256);
    for(let i=0;i<800;i++)rect(i%2?'#421d2c28':'#f1bc8a45',r()*256,r()*256,r()*16,r()*6);
  });
  paint('balusters',(g,rect,wash)=>{
    wash(0,0,256,31,'#fffdf1','#faebcc','#aa8d78');
    wash(0,216,256,40,'#d7c5ad','#fffdf1','#e6d3ba');
    for(let j=0;j<=8;j++){
      const x=j*32;
      rect('#f7ecd5',x-11,28,22,190);
      rect('#a28a71',x+5,28,6,190);
      rect('#fffdf3',x-10,32,5,183);
      rect('#e3d2bc',x-13,30,26,19);
      rect('#fce9d3',x-13,195,26,22);
    }
  },true);
  paint('dentils',(_,rect,wash)=>{
    wash(0,0,256,256,'#604633','#ba9871','#ead3ae');
    for(let i=0;i<256;i+=40){
      rect('#715644',i+6,10,26,224);wash(i,0,21,199,'#baa486','#f5e0bb','#fff9da');
    }
  });
  paint('frieze',(g,rect,wash)=>{
    wash(0,0,256,256,'#a37f64','#f4e3bf','#ffefcf');
    for(let i=0;i<256;i+=16){
      g.strokeStyle='#d2b282';g.lineWidth=2;
      g.beginPath();g.ellipse(i,181,8,50,0,0,Math.PI*2);g.stroke();
    }
  });
  for(const kind of ['window','shutter','curtain','fanlight','greenArch','redArch','loggia','blindArch']){
    const arch=['fanlight','greenArch','redArch','loggia','blindArch'].includes(kind),small=kind==='loggia'||kind==='blindArch';
    paint(kind,(g,rect,wash)=>{
      const w=small?106:arch?80:60;
      const top=arch?(small?23:16):39,base=arch?221:237;
      const shape=()=>{
        g.beginPath();g.moveTo(128-w,base);
        if(arch)g.arc(128,top+w,w,Math.PI,2*Math.PI);
        else{g.lineTo(128-w,top);g.lineTo(128+w,top)}
        g.lineTo(128+w,base);g.closePath();
      };
      wash(0,0,256,41,'#57392322','#7b6c5000');
      if(arch){
        for(let i=1;i<16;i++){
          const a=Math.PI*i/16;
          g.fillStyle='#ddc19d';g.beginPath();g.arc(128+(w+18)*Math.cos(a),top+w-(w+18)*Math.sin(a),3,0,Math.PI*2);g.fill();
        }
      }
      shape();g.lineWidth=16;g.strokeStyle='#ceb693';g.stroke();g.lineWidth=12;g.strokeStyle='#fffced';g.stroke();
      g.save();g.clip();
      rect('#3a2920',0,0,256,256);
      wash(134-w,top+7,2*w-12,base-top-12,'#1d2931','#415768','#7894a3','#627684','#31414e');
      for(let j=0;j<2*w-14;j+=4){
        const x=135-w+j,y=150+Math.sin(j*.1)*5;
        rect('#122a3a47',x,y,4,base-y-6);
        if(kind==='curtain'||j<w*.4||j>w*1.6)rect(j%12?'#fff5db35':'#fffde976',x,top+12,3,base-top-19);
      }
      for(const x of (arch?[128-w/3,128+w/3]:[128]))rect('#352e29',x-3,top,5,218);
      if(arch){
        rect('#714526',0,top+w-5,256,6);
        for(let i=1;i<6;i++){
          const a=Math.PI*i/6;
          g.beginPath();g.moveTo(128,top+w);g.lineTo(128+w*Math.cos(a),top+w-w*Math.sin(a));g.strokeStyle='#9c703d';g.lineWidth=3;g.stroke();
        }
      }else rect('#342920',0,top+29,256,6);
      if(kind==='greenArch'||kind==='redArch')wash(0,0,256,186,'#161c20',kind==='greenArch'?'#305847':'#96362d');
      if(kind==='blindArch')wash(0,31,256,190,'#745038','#c3a47e','#f2dcbc');
      if(kind==='shutter')for(let j=top+6;j<197;j+=5){
        rect('#795342',134-w,j,2*w-12,5);rect('#57382b',134-w,j,2*w-12,1);
      }
      wash(0,top,256,49,'#140c08ab','#1d191400');
      g.restore();
      wash(118-w,base+2,w*2+20,15,'#fffffd','#ffefd7','#ab8d74');
      if(!arch)wash(118-w,top-12,w*2+20,10,'#fffdf0','#fff0d1','#bda485');
    });
  }
  for(const kind of ['foyer','cafe','entrance']){
    paint(kind,(g,rect,wash)=>{
      const hotel=kind==='foyer';
      wash(0,0,256,256,'#251d15','#212b38','#587078','#1e282b','#262629');
      // Warm interior lights, reflected upper storeys and framed doors below the arcade.
      for(let x=0;x<256;x+=24){
        const y=77+Math.sin(x*.027)*12;
        rect('#efd6af22',x,y,22,44);
        rect('#0c1e2a53',x+3,y+4,12,16);
        rect('#ebe3cd24',x,117,22,27);
      }
      for(let x=8;x<256;x+=49){
        const grad=g.createRadialGradient(x,94,0,x,94,19);
        grad.addColorStop(0,'#ffd978af');grad.addColorStop(1,'#ffb45700');
        rect(grad,x-19,75,38,38);rect('#fff4c4',x-3,93,7,3);
      }
      for(let x=0;x<256;x+=64){
        if(hotel)for(let i=7;i<=53;i+=4)rect(i%8===7?'#fff5cd45':'#ffe6c324',x+i,126,3,68);
        rect('#29221a',x,20,7,188);
        rect('#d5a362',x+2,20,2,188);
      }
      for(const y of [114,192])rect('#977446',0,y,256,5);
      if(kind==='cafe'){
        rect('#351a14',4,95,246,24);rect('#d7af5f',4,117,246,2);
        for(let i=0;i<5;i++){
          const x=i*56-10;
          rect('#2b2019',x,162,20,24);rect('#8d603b',x+1,162,18,4);
          rect('#2b2019',x+4,183,3,15);rect('#2b2019',x+15,183,3,15);
          rect('#422f23',x+23,168,34,4);rect('#332321',x+39,172,3,25);
        }
      }
      if(kind==='entrance'){
        rect('#252422',0,101,256,16);
        for(const x of [115,140])rect('#d1a26d',x,142,4,22);
        for(const x of [7,198]){
          rect('#ceae76',x,128,47,45);
          wash(x+3,130,41,40,'#ecdbb9','#995338','#551b1b');
          rect('#fce9c0',x+6,163,36,2);
        }
      }
      wash(0,190,256,66,'#59493b','#0e1016');
    });
  }
  paint('vestibule',(_,rect,wash)=>{
    wash(0,0,256,256,'#1a1112','#0f202e','#344c55','#25242b');
    for(let x=14;x<256;x+=57){
      rect('#b08b51',x,0,5,256);rect('#dfb56f',x+3,0,1,256);
      for(let y=21;y<220;y+=19)rect('#ffffff15',x+6,y,49,1);
      rect('#e4b46885',x+12,60,28,3);rect('#f9ad5677',x+10,117,6,4);
    }
    for(const y of [81,211])rect('#977446',0,y,256,5);
  });
  for(const hotel of [true,false]){
    paint(hotel?'hotelSign':'cinemaSign',(g,rect)=>{
      rect('#f8e9d7',0,0,256,256);
      const text=hotel?'ELECTRA PALACE HOTEL':'Ο Λ Υ Μ Π Ι Ο Ν';
      // Rasterise text at its natural aspect first (some Canvas implementations clip scaled glyphs).
      const label=document.createElement('canvas');
      label.width=1024;label.height=106;
      const ctx=label.getContext('2d');
      ctx.font='bold '+(hotel?75:96)+'px '+(hotel?'serif':'sans-serif');
      ctx.textBaseline='middle';ctx.textAlign='center';
      ctx.fillStyle='#594536';ctx.fillText(text,517,61,980);
      ctx.fillStyle=hotel?'#ab7835':'#fffdf3';ctx.fillText(text,512,54,980);
      g.drawImage(label,0,0,256,256);
    });
  }
  return result;
}
