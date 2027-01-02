import {renderer} from './engine.js';
import {referenceView,residual} from './reference.js';
import {photoPanels,referencePoints} from './photo.js';

// The archived upper portions never include the street. Preserve the full-frame
// coordinate system for registration, and clip both sides to exactly the same area.
export function historicPanels(front,crop){
  const {height}=referenceView(front);
  return photoPanels(front,(front.anchors??referencePoints(front.key)).map(([x,y])=>[x,y*height/crop]));
}
export function comparison({tr,onPhoto}){
  const $=id=>document.getElementById(id);
  const dialog=$('comparison'),stage=$('stage'),range=$('split'),photo=$('archive');
  const model=$('match'),status=$('fitStatus'),apply=$('historic');
  let generation=0,cleanup;
  range.oninput=()=>stage.style.setProperty('--split',range.value+'%');
  dialog.onclose=()=>{
    generation++;cleanup?.();cleanup=null;photo.removeAttribute('src');
    model.width=model.height=1;apply.onclick=null;$('runSpark').onclick=null;
  };
  return async (scene,front)=>{
    const token=++generation,view=referenceView(front),{width,height,cam,ground}=view;
    const hotel=front.key==='electra',crop=hotel?432:460;
    $('compareTitle').textContent=hotel?'Electra Palace':tr('Ολύμπιον','Olympion');
    $('creditHotel').hidden=!hotel;$('creditCinema').hidden=hotel;
    const rms=residual(front,view).rms.toFixed(1);
    status.textContent=tr('Απόκλιση στα 6 σημεία προσαρμογής','Six-point fit RMS')+' · '+rms+' px / '+width+' × '+height+' px';
    const engine=renderer(model);
    engine.resize(width,height);engine.draw(scene.original,cam,ground);
    stage.style.aspectRatio=width+'/'+crop;
    apply.hidden=range.hidden=photo.hidden=true;
    $('missingRef').hidden=true;$('sparkMessage').textContent='';
    $('runSpark').hidden=!hotel;$('runSpark').disabled=false;
    stage.classList.remove('split');
    dialog.showModal();
    $('runSpark').onclick=async()=>{
      $('runSpark').disabled=true;
      $('sparkMessage').textContent=tr('Εκκίνηση τοπικού Spark…','Starting local Spark…');
      try{
        const {preview}=await import('./spark.js');
        if(token!==generation)return;
        const stop=await preview(stage,front,view);
        if(token!==generation){stop();return}
        cleanup=stop;
        range.value=0;range.oninput();
        $('sparkMessage').textContent=tr('Συνθετικό πλαίσιο στο 5ο άνοιγμα · Χωρίς σάρωση','Synthetic frame on bay 5 · No scan');
      }catch{
        if(token===generation)$('sparkMessage').textContent=tr('Το Spark απαιτεί το τοπικό πακέτο και WebGL 2. Η σύγκριση παραμένει διαθέσιμη.','Spark requires the local kit and WebGL 2. Comparison is still available.');
      }
    };
    photo.src='./local-kit/'+front.key+'.jpg';
    try{
      await photo.decode();
      if(token!==generation)return;
      if(photo.naturalWidth!==width||photo.naturalHeight!==crop)throw Error('Different crop');
      photo.hidden=range.hidden=apply.hidden=false;
      range.value=cleanup?0:50;range.oninput();stage.classList.add('split');
      apply.onclick=()=>{
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
        canvas.getContext('2d').drawImage(photo,0,0,1024,1024);
        const panels=historicPanels(front,crop);
        if(!panels)return;
        onPhoto(front.key,canvas,panels);
        dialog.close();
      };
    }catch{if(token===generation)$('missingRef').hidden=false}
  };
}
