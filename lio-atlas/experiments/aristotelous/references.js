// P070 is a single-column material reference, not a 3D observation for each shaft.
// Its tapered crop is remapped onto a thin, switchable skin inside the hotel arcade.
export async function columnSkins(ref,geo,art){
 const photo=new Image();photo.src=ref.src;await photo.decode();
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const g=canvas.getContext('2d');const w=photo.width/450,h=photo.height/600;
 // Two mirrored copies on either side of one seam and soft transitions.
 for(let j=0;j<1024;j++){
    const a=j/1024,left=(246-3*a)*w,width=(61+18*a)*w,y=(104+387*a)*h;
    g.drawImage(photo,left,y,width,1,0,j,512,1);
 }
 g.translate(1024,0);g.scale(-1,1);g.drawImage(canvas,0,0,512,1024,0,0,512,1024);
 art.photo_marble=canvas;
 const front=geo.fronts.electra,faces=[];
 for(let i=1;i<front.bays;i++){
   const [x,y]=front.bayPoint(i,0);
   const spring=front.bottom-24*.123;
   const lo=.67,hi=spring-.775;
   for(let j=0;j<10;j++){
     function point(index,z){
       const a=index*Math.PI/5,r=.35-.07*(z+3)/(spring+3)+.008;
       return [x+r*Math.cos(a),y+r*Math.sin(a),z]
     }
     const u=j/10,v=(j+1)/10;
     faces.push({tex:'photo_marble',owner:'w144215746',pts:[point(j,lo),point(j+1,lo),point(j+1,hi),point(j,hi)],uv:[[u,1],[v,1],[v,0],[u,0]],light:.8-.13*Math.sin((j+.5)*Math.PI/5)})
   }
 }
 return faces
}
export function attachPhotos(refs,pose){
 const $=id=>document.getElementById(id);
 const labels={P070:'Ηλέκτρα · Στοά',P067:'Ολύμπιον · Τόξα',P072:'Ολύμπιον · Καμπύλη'};
 const show=key=>{
   const meta=refs[key];$('shot').src=meta.src;$('shot').alt=labels[key];
   $('author').textContent=meta.credit+'  /  '+meta.date+'  /  Wikimedia Commons ↗';
   $('author').href=meta.url;
   $('shotText').textContent=key==='P070'?'Από αυτόν τον κίονα προέρχεται το δείγμα μαρμάρου της δοκιμής. Η ίδια υφή επαναλαμβάνεται σε εννέα κίονες.':'Οπτικός έλεγχος του σχήματος. Η φωτογραφία και η κάμερα της μακέτας έχουν διαφορετική θέση.';
   document.querySelectorAll('[data-ref]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.ref===key));
 };
 for(const k in labels){
   const b=document.createElement('button');b.dataset.ref=k;b.textContent=labels[k];b.onclick=()=>show(k);$('shots').appendChild(b)
 }
 $('reference').onclick=()=>{show(['arcade','electra'].includes(pose())?'P070':'P072');$('refs').showModal()};
 $('closeRefs').onclick=()=>$('refs').close();
}
