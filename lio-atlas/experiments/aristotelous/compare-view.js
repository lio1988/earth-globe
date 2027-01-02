import {aligned} from './framing.js';
// Matched crops. Both sides use exactly the same camera and pixel rectangle.
const cuts={
 west:['Δυτική όψη',88,809,501,423,'Δυτική πτέρυγα · πράσινες τέντες, ενιαία μεσαία μπαλκόνια και στενότερος τελευταίος όροφος.'],
 curves:['Καμπύλες',674,687,674,269,'Ηλέκτρα αριστερά, Ολύμπιον δεξιά. Παρατήρησε την καμπύλη του γείσου και την κεραμοσκεπή.'],
 east:['Ανατολική όψη',1412,791,515,427,'Ανατολική πτέρυγα · δύο σειρές σκιάστρων, ανοιχτόχρωμα ρολά και εννέα τόξα στη στοά.']
};
const source={
 seafront:['Παραλία','Δική σου λήψη · ημερομηνία άγνωστη','Εκτίμηση κάμερας από 24 γωνίες παρτεριών. Σύγκρινε τις στοές και τη διάβαση. Η φωτογραφία παραμένει στο τοπικό αρχείο.'],
 olympion:['Ολύμπιον','MWD · 02/08/2006 · κοινό κτήμα','Σύγκρινε το γείσο, τα μπαλκόνια και τις θέσεις των ανοιγμάτων. Ίδια περικοπή στο πάνω μέρος και στις δύο όψεις.','Thessaloniki_Olympion_Cinema.jpg'],
 electra:['Ηλέκτρα','Leandro Neumann Ciuffo · 10/06/2012 · CC BY 2.0','Σύγκρινε το τόξο και την απόληξη της στέγης. Ίδια περικοπή στο πάνω μέρος και στις δύο όψεις.','Electra_Palace.jpg'],
 P065:['Προς θάλασσα','Park Hotel-1 · 04/04/2024 · CC0','Εκτίμηση από 23 γωνίες παρτεριών. Η επιφάνεια είναι επίπεδη και το ύψος της λήψης προσεγγιστικό.','View_of_Aristotelous_Square_in_Thessaloniki.jpg']
};
export function comparison(data,fronts,render,stop,pose){
 const $=id=>document.getElementById(id),dialog=$('check'),slider=$('divider'),board=$('board'),img=$('actual'),canvas=$('reconstruction');
 const keys=['seafront',...Object.keys(cuts),'olympion','electra','P065'];
 let full;
 function set(n){
   slider.value=n;board.classList.toggle('single',n===100||n===0);board.style.setProperty('--pos',n+'%');
   slider.setAttribute('aria-valuetext','Φωτογραφία '+n+'%, μακέτα '+(100-n)+'%');
 }
 function select(key){
   const crop=cuts[key],ref=crop?'seafront':key;
   const [label,author,caption,link]=source[ref],v=aligned(ref,fronts);
   const fullHeight=key==='olympion'?460:key==='electra'?432:v.height;
   const [,x,y,w,h,note]=crop||[label,0,0,v.width,fullHeight,caption];
   board.style.aspectRatio=w+'/'+h;
   board.style.width='min(100%, '+(w/h*52)+'dvh)';
   if(img.dataset.ref!==ref){
     img.src=data.views[ref];img.dataset.ref=ref
   }
   img.alt=(crop?crop[0]:label)+' · φωτογραφία';
   Object.assign(img.style,{width:100*v.width/w+'%',height:100*fullHeight/h+'%',left:-100*x/w+'%',top:-100*y/h+'%'});
   $('basis').textContent=note;
   $('owner').textContent=author+(link?' · Wikimedia Commons ↗':'');
   if(link)$('owner').href='https://commons.wikimedia.org/wiki/File:'+link;
   else $('owner').removeAttribute('href');
   $('license2').hidden=key!=='electra';
   for(const b of $('choices').children)b.setAttribute('aria-pressed',b.dataset.frame===key);
   set(50);
   canvas.width=w;canvas.height=h;
   if(ref==='seafront'){
     if(!full){
       full=document.createElement('canvas');full.width=v.width;full.height=v.height;
       render(full,v.cam,v.width,v.height)
     }
     canvas.getContext('2d').drawImage(full,x,y,w,h,0,0,w,h);
   }else render(canvas,v.cam,v.width,v.height);
 }
 for(const key of keys){
   const button=document.createElement('button');button.textContent=(cuts[key]||source[key])[0];
   button.dataset.frame=key;button.onclick=()=>select(key);$('choices').append(button)
 }
 $('checkOpen').onclick=()=>{
   stop();dialog.showModal();
   const k=pose();
   select(k==='electra'||k==='arcade'?'electra':k==='olympion'?'olympion':'seafront')
 };
 dialog.addEventListener('close',()=>{if(full){full.width=full.height=1;full=null}});
 $('checkClose').onclick=()=>dialog.close();
 slider.oninput=()=>set(+slider.value);
 function drag(e){
   const r=board.getBoundingClientRect();set(Math.min(100,Math.max(0,Math.round(100*(e.clientX-r.left)/r.width))))
 }
 board.onpointerdown=e=>{board.setPointerCapture(e.pointerId);drag(e)};
 board.onpointermove=e=>{if(board.hasPointerCapture(e.pointerId))drag(e)};
 $('allPhoto').onclick=()=>set(100);$('allModel').onclick=()=>set(0);
}
