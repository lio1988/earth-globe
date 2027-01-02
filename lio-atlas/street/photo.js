// Local-only photo registration. Six landmarks on the upper façade, no file or pixel uploads.
// A quadratic through each of the two sets of three tie points follows the visible curvature.
export function register(points,t,v){
  const a=2*(t-.5)*(t-1),b=4*t*(1-t),c=2*t*(t-.5);
  return [0,1].map(j=>{
    const row=i=>a*points[i][j]+b*points[i+1][j]+c*points[i+2][j];
    return row(0)*(1-v)+row(3)*v;
  });
}
export function photoPanels({bays,point,top,bottom},points){
  const faces=[];
  for(let i=0;i<bays*2;i++){
    const a=i/2,b=a+.5;
    const uv=[[a,1],[b,1],[b,0],[a,0]].map(([u,v])=>register(points,u/bays,v));
    if(uv.some(p=>p.some(n=>!Number.isFinite(n)||n<0||n>1)))return null;
    // Both triangles must retain orientation and minimum area.
    for(let k=0;k<4;k++){
      const [x,y]=uv[k],[u,v]=uv[(k+1)%4],[w,h]=uv[(k+2)%4];
      if((u-x)*(h-y)-(v-y)*(w-x)>=-.00008)return null;
    }
    const p=point(a,.025),q=point(b,.025);
    faces.push({tex:'localPhoto',pts:[[...p,bottom],[...q,bottom],[...q,top],[...p,top]],
      uv:uv.map(p=>p.map(t=>Math.max(.001,Math.min(.999,t)))),light:1});
  }
  return faces;
}
// Point positions for two unmodified reference frames, not copies of their pixels.
export function referencePoints(key){
  if(key==='electra')return [[165,130],[465,184],[782,138],[140,378],[462,398],[808,386]]
    .map(([x,y])=>[x/960,y/644]);
  if(key==='olympion')return [[126,126],[499,165],[874,126],[110,411],[499,428],[908,409]]
    .map(([x,y])=>[x/1000,y/670]);
  throw Error('Unknown reference');
}
export function photoTool({engine,tr,show}){
  const $=id=>document.getElementById(id);
  const dialog=$('photoDialog'),file=$('file'),crop=$('crop'),ctx=crop.getContext('2d');
  let points,preview,front,selection,version=0;
  function refresh(){
    ctx.drawImage(preview,0,0,crop.width,crop.height);
    function pixel(p){return [p[0]*crop.width,p[1]*crop.height]}
    const size=crop.width/50;
    ctx.beginPath();
    for(let j=0;j<=60;j++)ctx.lineTo(...pixel(register(points,j/60,0)));
    for(let j=60;j>=0;j--)ctx.lineTo(...pixel(register(points,j/60,1)));
    ctx.closePath();
    const okay=!!photoPanels(front,points);
    ctx.strokeStyle=okay?'#86ffeb':'#ff876a';ctx.lineWidth=size*.35;ctx.stroke();
    ctx.fillStyle='#36ead323';ctx.fill();
    for(const p of points){
      ctx.beginPath();ctx.arc(...pixel(p),size,0,Math.PI*2);
      ctx.fillStyle='#0c243a';ctx.fill();ctx.stroke();
    }
    $('applyPhoto').disabled=!okay;
    $('fileStatus').textContent=okay?'':tr('Έλεγξε τα όρια και τη σειρά των σημείων.','Check point order and bounds.');
  }
  const pos=e=>{
    const b=crop.getBoundingClientRect();
    return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(n=>Math.max(.001,Math.min(.999,n)));
  };
  crop.onpointerdown=e=>{
    if(selection!=null||!preview)return;
    const [x,y]=pos(e);
    const d=points.map(([u,v])=>Math.hypot((u-x)*crop.width,(v-y)*crop.height));
    selection=d.indexOf(Math.min(...d));crop.setPointerCapture(e.pointerId);
    crop.onpointermove(e);
  };
  crop.onpointermove=e=>{
    if(selection==null||!crop.hasPointerCapture(e.pointerId))return;
    points[selection]=pos(e);refresh();
  };
  crop.onlostpointercapture=()=>selection=null;
  function clear(){
    version++;preview?.close();preview=null;file.value='';selection=null;
    $('fitPhoto').hidden=true;
    crop.width=crop.height=1;crop.hidden=true;$('applyPhoto').disabled=true;$('fileStatus').textContent='';
  }
  dialog.onclose=clear;
  file.onchange=async()=>{
    const [image]=file.files;
    if(!image)return;
    clear();const token=version;
    try{
      if(!['image/jpeg','image/webp','image/png'].includes(image.type)||image.size>20*1024*1024)throw Error();
      const decoded=await createImageBitmap(image,{resizeWidth:1536,resizeQuality:'high'});
      if(token!==version||!dialog.open){decoded.close();return}
      if(decoded.height>4096){decoded.close();throw Error()}
      $('fitPhoto').hidden=false;
      preview=decoded;points=[[.12,.15],[.5,.22],[.88,.15],[.12,.68],[.5,.69],[.88,.68]];
      crop.width=preview.width;crop.height=preview.height;crop.hidden=false;refresh();
    }catch{
      if(token===version)$('fileStatus').textContent=tr('Χρειάζεται οριζόντια εικόνα JPEG, PNG ή WebP έως 20 MB.','Choose a landscape JPEG, PNG or WebP up to 20 MB.');
    }
  };
  $('fitPhoto').onclick=()=>{
    if(!preview)return;
    points=[...(front.anchors??referencePoints(front.key))];refresh();
  };
  $('applyPhoto').onclick=()=>{
    if(!preview)return;
    const panels=photoPanels(front,points);
    if(!panels)return;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
    canvas.getContext('2d').drawImage(preview,0,0,1024,1024);
    show(front.key,engine.upload({localPhoto:canvas},panels));
    dialog.close();
  };
  $('removePhoto').onclick=()=>{show(front.key,null);dialog.close()};
  return (selected,active)=>{
    front=selected;$('removePhoto').hidden=!active;
    $('photoName').textContent=front.key==='electra'?'Electra Palace':tr('Ολύμπιον','Olympion');
    $('refHotel').hidden=front.key!=='electra';
    $('refCinema').hidden=front.key!=='olympion';
    dialog.showModal();
  };
}
