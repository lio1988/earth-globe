import {aligned} from './framing.js';
const source={
 seafront:['Παραλία','Δική σου λήψη · ημερομηνία άγνωστη','Εκτίμηση κάμερας από 24 γωνίες παρτεριών. Σύγκρινε τις στοές και τη διάβαση. Η φωτογραφία παραμένει στο τοπικό αρχείο.'],
 olympion:['Ολύμπιον','MWD · 02/08/2006 · κοινό κτήμα','Σύγκρινε το γείσο, τα μπαλκόνια και τις θέσεις των ανοιγμάτων. Ίδια περικοπή στο πάνω μέρος και στις δύο όψεις.','Thessaloniki_Olympion_Cinema.jpg'],
 electra:['Ηλέκτρα','Leandro Neumann Ciuffo · 10/06/2012 · CC BY 2.0','Σύγκρινε το τόξο και την απόληξη της στέγης. Ίδια περικοπή στο πάνω μέρος και στις δύο όψεις.','Electra_Palace.jpg'],
 P065:['Προς θάλασσα','Park Hotel-1 · 04/04/2024 · CC0','Εκτίμηση από 23 γωνίες παρτεριών. Η επιφάνεια είναι επίπεδη και το ύψος της λήψης προσεγγιστικό.','View_of_Aristotelous_Square_in_Thessaloniki.jpg']
};
export function comparison(data,fronts,render,stop,pose){
 const $=id=>document.getElementById(id),dialog=$('check'),slider=$('divider'),board=$('board'),img=$('actual'),canvas=$('reconstruction');
 const keys=Object.keys(source);
 let active;
 function set(n){
   slider.value=n;board.style.setProperty('--pos',n+'%');
   slider.setAttribute('aria-valuetext','Φωτογραφία '+n+'%, μακέτα '+(100-n)+'%');
 }
 function select(key){
   const [label,author,caption,link]=source[key],v=aligned(key,fronts);
   active=key;
   const h=key==='olympion'?460:key==='electra'?432:v.height;
   const scale=Math.min(1,1400/v.width);
   canvas.width=Math.round(v.width*scale);canvas.height=Math.round(h*scale);
   board.style.aspectRatio=v.width+'/'+h;
   board.style.width='min(100%, '+(v.width/h*56)+'dvh)';
   img.src=data.views[key];img.alt=label+' · φωτογραφία';
   $('basis').textContent=caption;
   $('owner').textContent=author+(link?' · Wikimedia Commons ↗':'');
   if(link)$('owner').href='https://commons.wikimedia.org/wiki/File:'+link;
   else $('owner').removeAttribute('href');
   $('license2').hidden=key!=='electra';
   for(const b of $('choices').children)b.setAttribute('aria-pressed',b.dataset.frame===key);
   set(50);render(canvas,v.cam,canvas.width,Math.round(v.height*scale));
 }
 for(const key of keys){
   const button=document.createElement('button');button.textContent=source[key][0];
   button.dataset.frame=key;button.onclick=()=>select(key);$('choices').append(button)
 }
 $('checkOpen').onclick=()=>{
   stop();dialog.showModal();
   const k=pose();
   select(k==='electra'||k==='arcade'?'electra':k==='olympion'?'olympion':'seafront')
 };
 $('checkClose').onclick=()=>dialog.close();
 slider.oninput=()=>set(+slider.value);
 function drag(e){
   const r=board.getBoundingClientRect();set(Math.min(100,Math.max(0,Math.round(100*(e.clientX-r.left)/r.width))))
 }
 board.onpointerdown=e=>{board.setPointerCapture(e.pointerId);drag(e)};
 board.onpointermove=e=>{if(board.hasPointerCapture(e.pointerId))drag(e)};
 $('allPhoto').onclick=()=>set(100);$('allModel').onclick=()=>set(0);
}
