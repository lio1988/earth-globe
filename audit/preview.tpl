<!DOCTYPE html>
<html lang="el"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>World Mirror · Τετράγωνα Θεσσαλονίκης</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#091724;color:#e5f1f5;font:14px/1.45 system-ui,sans-serif;--mint:#7ce6c8;--edge:#283b4b}
h1,h2,h3,p{margin:0}header,nav,.line,.row,.zoom,footer{display:flex;align-items:center;gap:6px}header,.line,.row{justify-content:space-between}
header{height:64px;border-bottom:1px solid var(--edge);padding:0 20px;gap:16px;background:#0d1e2c}
.logo{letter-spacing:2px;font-weight:700;font-size:13px;white-space:nowrap}i{color:var(--mint);font-style:normal}nav{overflow:auto;scrollbar-width:none}
button,select{cursor:pointer;background:#142938;border:1px solid #304753;padding:9px 13px;border-radius:8px;font:inherit;color:inherit;white-space:nowrap}button:hover,select:hover{border-color:var(--mint)}
button.on,.active{background:var(--mint);color:#082521;border-color:transparent;font-weight:650}
main{display:grid;grid-template-columns:314px 1fr;height:calc(100dvh - 64px)}
aside{padding:21px 19px;overflow:auto;scrollbar-width:thin}small,.hint,footer{color:#a1b9c9;font-size:12px}
h1{font-size:23px;margin:6px 0 3px;letter-spacing:-.7px}h2{font-size:18px;margin:6px 0}h3{font-size:13px;margin:15px 0 8px}
hr{border:none;border-top:1px solid var(--edge);margin:18px 0}
.tag{color:var(--mint);font-size:11px;letter-spacing:1.7px;font-weight:700}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:15px 0}.cards>div{background:#122837;border-radius:10px;padding:10px 12px}.cards b{font-size:22px;display:block}
.row{margin:7px 0;color:#b9cfdd;font-size:13px}.row b{color:white}
#map{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
section{position:relative;min-width:0;min-height:0;overflow:hidden;background:#142a39}
.zoom{position:absolute;top:15px;right:13px;flex-direction:column}.zoom button{font-size:21px;width:42px;height:42px;line-height:20px;padding:0}
#select{font-size:12px;max-width:175px;padding:7px}footer{position:absolute;bottom:0;left:0;right:0;background:#081421dc;justify-content:space-between;padding:6px 12px;flex-wrap:wrap;font-size:10px;gap:4px}a{color:var(--mint)}
.key{margin:10px 0;display:grid;gap:6px;font-size:12px}.key span:before{content:"";display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--c);margin-right:8px}
dialog{background:#0d2130;color:#e7f3fa;width:min(760px,94vw);max-height:88dvh;border:1px solid #446070;border-radius:17px;padding:18px 21px;overflow:auto}dialog::backdrop{background:#020811b8}
table{width:100%;border-collapse:collapse;font-size:13px;margin:15px 0}th,td{text-align:left;padding:9px 5px;border-bottom:1px solid #304656}th{color:var(--mint)}
dialog p{margin:10px 0;color:#c1d3df}.note{border-left:2px solid #eeb578;background:#22303a;padding:10px 12px;margin:14px 0;font-size:12px}
#caption{position:absolute;left:15px;top:15px;pointer-events:none;border:1px solid #446070;border-radius:9px;background:#0a1a28e8;color:#f3f9ff;padding:9px 12px;font-size:12px;max-width:calc(100% - 85px)}
@media(max-width:850px){header{height:95px;flex-wrap:wrap;padding:9px 12px;gap:4px 10px}nav{order:3;flex:0 0 100%}button{font-size:12px;padding:7px 10px}main{display:flex;flex-direction:column;height:auto}section{order:-1;height:58dvh;min-height:345px}aside{padding:16px;overflow:visible}.cards{margin:10px 0}.zoom button{height:37px;width:37px}td,th{font-size:12px;padding:6px 4px}dialog{padding:12px}.logo{font-size:11px}#caption{top:12px;left:10px;font-size:11px}}
</style>
<header><div class="logo"><i>◉</i> WORLD MIRROR</div>
<nav><button data-loc="square">Αριστοτέλους</button><button data-loc="statue">Άγαλμα</button><button data-loc="tower">Λευκός Πύργος</button><button data-loc="rotunda">Ροτόντα</button><button data-loc="city">Όλος ο δήμος</button></nav>
<button id="show" class="active">Έλεγχοι 03 ↗</button></header>
<main><aside>
<div class="tag">ΘΕΣΣΑΛΟΝΙΚΗ · 03</div><h1>Γεωγραφική κάλυψη</h1>
<p class="hint">407 τετράγωνα των 250 × 250 μ. σε UTM 34N. Διάλεξε ένα στον χάρτη ή στη λίστα.</p>
<div class="cards"><div><b>27.440</b><small>κτίρια στη βάση</small></div><div><b>3.835</b><small>περνούν όρια</small></div></div>
<hr><div class="line"><strong>Τετράγωνο</strong><select id="select" aria-label="Τετράγωνο"></select></div>
<div id="stats" aria-live="polite"></div><div class="note" id="note"></div>
<div class="key"><span style="--c:#66879b">Κτίρια με εκτίμηση ύψους</span><span style="--c:#74dfc9">Καταχώριση ύψους στη δημοτική βάση</span><span style="--c:#efbc79">Περιγράμματα OSM και θέσεις κάμερας</span><span style="--c:#66b18c">Πράσινο και πάρκα</span></div>
<p class="hint">Σύρε για μετακίνηση. Ζουμ με τη ροδέλα ή με τα κουμπιά. Τα 27.440 κτίρια αντιστοιχούν σε μοναδικά ID. Κάθε τετράγωνο παραπέμπει και στα γειτονικά κτίρια που το διασχίζουν.</p>
</aside>
<section><canvas id="map" aria-label="Κάτοψη κτιρίων, τετραγώνων και διαδρομών"></canvas><div id="caption"></div>
<div class="zoom"><button id="plus" aria-label="Μεγέθυνση">+</button><button id="minus" aria-label="Σμίκρυνση">−</button><button id="reset" aria-label="Επαναφορά">⌂</button></div>
<footer><span id="scale"></span><span>© <a href="https://www.openstreetmap.org/copyright">OSM</a> · EUBUCCO 0.2 · Microsoft · OpenFreeMap · OpenMapTiles · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a></span></footer>
</section></main>
<dialog id="report"><div class="line"><h2>Πριν την ενοποίηση</h2><button id="close">Κλείσιμο ×</button></div>
<p>Οι πορτοκαλί δείκτες στην πλατεία δείχνουν θέσεις κάμερας. Η 03 είναι το σταθερό σημείο αναφοράς. Η τελική έκδοση του Claude δεν έχει παραδοθεί. Η επιλογή ανά λειτουργία παραμένει ανοικτή.</p>
<table><thead><tr><th>Έλεγχος</th><th>GPT · 03 / Atlas</th><th>Claude</th></tr></thead><tbody>
<tr><td>Παραλία</td><td>18 κορυφές τόξων · RMS 3,09 px<br>12 άκρα στεγών · RMS 6,88 px</td><td>Αναμονή</td></tr>
<tr><td>Γραμμή στέγης</td><td>Ολύμπιον 16,44 px · Ηλέκτρα 6,18 px</td><td>Αναμονή</td></tr>
<tr><td>Προσόψεις</td><td>339 / 119 αρχικά τρίγωνα με μερική επένδυση</td><td>Αναμονή</td></tr>
<tr><td>Πλατεία</td><td>16 παρτέρια · 7.541,96 m² δάπεδο UTM</td><td>Αναμονή</td></tr>
<tr><td>Γη και περιήγηση</td><td>Ημέρα, νύχτα, τώρα · 3 προορισμοί του Atlas</td><td>Αναμονή</td></tr>
</tbody></table>
<h3>Τρεις εκκινήσεις ανά διάσταση · Chromium</h3><div id="timing"></div>
<p class="hint">Διάμεσοι χρόνου ετοιμότητας και συχνότητας requestAnimationFrame σε 30 διαστήματα στροφής. SwiftShader, κίνηση σε Canvas. Προσομοίωση κινητού, χωρίς μέτρηση σε φυσική συσκευή. Οι μετρήσεις εικόνας αφορούν εκτιμώμενες κάμερες.</p>
<h3>Απόφαση για τα δεδομένα</h3>
<p>Οι 69 κατόψεις συμφωνούν λόγω κοινής πηγής OSM. Το περίγραμμα της πλατείας διατηρείται από το Pass4. Τα έξι μη έγκυρα πολυπολύγωνα εξαιρέθηκαν. Η κάλυψη του πλέγματος αφορά τις δύο διοικητικές ενότητες LAU 2016, Θεσσαλονίκη και Τριανδρία.</p>
<p>Το πλέγμα δεν αφήνει κενά ή επικαλύψεις επιφάνειας. Στα αρχικά δεδομένα υπάρχουν κτίρια με μερικώς επικαλυπτόμενες κατόψεις. Η 03 μένει ανέπαφη μέχρι την εξέταση των αποκλίσεων.</p>
</dialog>
<script id="data" type="application/json">%%DATA%%</script>
<script>
const $=id=>document.getElementById(id),D=JSON.parse($('data').textContent),canvas=$('map'),g=canvas.getContext('2d');
const cellList=Object.entries(D.cells),select=$('select'),fmt=x=>x.toLocaleString('el-GR');
const pos={...D.sites,statue:D.stats.corridor.statue.model};
let w,h,S,X,Y,selected,focus='square',raf,drag;
const tile=([x,y])=>'34N-'+Math.floor(x/250)+'-'+Math.floor(y/250);
const minX=Math.min(...cellList.map(([,c])=>c.x))*250,minY=Math.min(...cellList.map(([,c])=>c.y))*250,
 maxX=Math.max(...cellList.map(([,c])=>c.x))*250+250,maxY=Math.max(...cellList.map(([,c])=>c.y))*250+250;
const homes={square:'Πλατεία Αριστοτέλους',tower:'Λευκός Πύργος',rotunda:'Ροτόντα',city:'Θεσσαλονίκη και Τριανδρία',statue:'Άγαλμα Αριστοτέλη'};
for(let [k,c] of cellList)select.add(new Option(k,k));
function info(k){
 if(!D.cells[k])return;selected=k;select.value=k;
 let c=D.cells[k],d=c.source;
 const row=(s,v)=>'<div class="row"><span>'+s+'</span><b>'+v+'</b></div>';
 $('stats').innerHTML=row('Κτίρια που το τέμνουν',c.n)+row('Μοναδική ανάθεση εδώ',c.own)+row('Ύψη από OSM στη βάση',c.tagged)+row('Λεπτομερή κτίρια 03',c.detail)+
 (Object.keys(d).length?'<h3>Απόσπασμα Αριστοτέλους – Πύργου</h3>'+row('Δρόμοι / πεζόδρομοι',(d.road||0)+' / '+(d.pedestrian||0))+row('Πεζοδρόμια / σημεία',(d.sidewalk||0)+' / '+(d.poi||0)):'<p class="hint">Εκτός τοπικού αποσπάσματος ή χωρίς καταχωρίσεις.</p>');
 $('note').textContent=focus==='statue'?'Διαφορά 4,57 μ. Στο σχέδιο του Pass4 η θέση της 03 πέφτει σε παρτέρι και το σημείο OSM στο πλακόστρωτο. Η πραγματική θέση θέλει έλεγχο.':focus==='tower'?'Η γενική εκτίμηση δίνει 20,1 μ. Η καταχώριση OSM δίνει 33,9 μ., όπως ο περίπατος του Atlas.':D.stats.grid.square_pieces_m2[k]?'Η πλατεία διασχίζει δύο τετράγωνα. Εδώ βρίσκονται '+fmt(Math.round(D.stats.grid.square_pieces_m2[k]))+' m² πλακόστρωτου.':'Το τετράγωνο καλύπτει '+fmt(Math.round(c.zone))+' m² εντός των ορίων των δύο ενοτήτων.';
 redraw();
}
function home(name){
 focus=name;document.querySelectorAll('[data-loc]').forEach(b=>b.classList.toggle('on',b.dataset.loc===name));
 const a=pos[name]||pos.square;
 [X,Y]=a;S=Math.min(w,h)/({square:415,tower:440,rotunda:420,statue:26}[name]||420);
 if(name==='city'){X=(maxX+minX)/2;Y=(maxY+minY)/2;S=Math.min(w/(maxX-minX),h/(maxY-minY))*.86}
 $('caption').textContent=homes[name]+'  ·  Βορράς ↑';info(tile(a))
}
function init(){
 let r=Math.min(devicePixelRatio,2);w=canvas.clientWidth;h=canvas.clientHeight;canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);g.setTransform(r,0,0,r,0,0);home(focus||'square');
}
const sx=x=>(x-X)*S+w/2,sy=y=>(Y-y)*S+h/2;
function geom(rings,fill,stroke,width=1){
 g.beginPath();for(let line of rings){g.moveTo(sx(line[0]),sy(line[1]));for(let i=2;i<line.length;i+=2)g.lineTo(sx(line[i]),sy(line[i+1]))}
 if(fill){g.fillStyle=fill;g.fill('evenodd')}if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke()}
}
function label(x,y,t,col='#d7f0f3',dy=-14){
 let a=sx(x),b=sy(y);g.beginPath();g.arc(a,b,5,0,7);g.fillStyle=col;g.fill();g.strokeStyle='#071a24';g.lineWidth=2;g.stroke();
 g.font='600 12px system-ui';g.textAlign='center';g.lineWidth=4;g.lineJoin='round';g.strokeText(t,a,b+dy);g.fillText(t,a,b+dy)
}
function draw(){
 raf=0;g.fillStyle='#192e3d';g.fillRect(0,0,w,h);geom(D.sea,'#0c2338','#376a80');geom(D.roads,null,'#496371',Math.max(.7,S*4));geom(D.outline,null,'#8eaab8',1.5);
 const far=S<.18;
 if(!far){
  for(const [tag,...rows] of D.city){
    if(Math.abs(sx(rows[0][0])-w/2)>w/2+650*S||Math.abs(sy(rows[0][1])-h/2)>h/2+650*S)continue;
    geom(rows,tag?'#74dfc9':'#547184','#243b4c',.6)
  }
  for(const [key,f,st,b] of [['road',null,'#9bafbd',2.2],['sidewalk',null,'#8caeac',.9],['pedestrian',null,'#91bbac',1.2],['square','#709493',null,0],['park','#47866e',null,0],['water','#367889',null,0],['building',null,'#efbc79',.9],['coastline',null,'#91d6db',2]])
   for(let r of D.layers[key])geom(r,f,st,b);
  geom(D.square,'#b1aa8f','#fbdfae',1.7);for(let r of D.square.slice(1))geom([r],'#5d9c71',null);
 }
 for(let [k,c] of cellList){
  let x=sx(c.x*250),y=sy(c.y*250+250),a=250*S;if(x+a<0||y+a<0||x>w||y>h)continue;
  if(far||k===selected){g.fillStyle=k===selected?'#42f4cd20':'rgba(72,210,189,'+(.055+Math.min(.85,c.own/240))+')';g.fillRect(x,y,a,a)}
  g.strokeStyle=k===selected?'#74ffe0':'#b4d7e05a';g.lineWidth=k===selected?2:1;g.strokeRect(x,y,a,a)
 }
 if(!far && focus!=='statue')for(let [k,xy] of Object.entries(D.sites))label(...xy,homes[k],'#d7f0f3',k==='square'?21:-14);
 if(S>5){let a=D.stats.corridor.statue;geom([[...a.model,...a.osm]],null,'#fff',1.5);label(...a.osm,'OSM','#7ce6c8');label(...a.model,'03','#ffbb77',21)}
 if(S>.88&&S<5)for(let [i,p] of D.cameras.entries())label(...p.xy,['Παραλία','Προς θάλασσα','Ολύμπιον','Ηλέκτρα'][i],'#ffcf89',i===2?17:-12);
 let step=[1,2,5,10,20,50,100,200,500,1000,2000].filter(v=>v*S<105).pop()||1;g.fillStyle='#d3eeee';g.fillRect(16,h-53,step*S,2);
 g.textAlign='left';g.font='600 12px system-ui';g.strokeStyle='#0a1f2c';g.lineWidth=3;g.strokeText(step+' m',16,h-59);g.fillText(step+' m',16,h-59);
 $('scale').textContent='UTM 34N · '+selected
}
function redraw(){if(!raf)raf=requestAnimationFrame(draw)}
for(let b of document.querySelectorAll('[data-loc]')) b.onclick=()=>home(b.dataset.loc);
function zoom(f,dx=0,dy=0){let s=Math.min(48,Math.max(.03,S*f));X+=dx*(1/S-1/s);Y-=dy*(1/S-1/s);S=s;redraw()}
$('plus').onclick=()=>zoom(1.7);$('minus').onclick=()=>zoom(1/1.7);$('reset').onclick=()=>home(focus||'square');
canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.35:1/1.35,e.offsetX-w/2,e.offsetY-h/2)};
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.offsetX,e.offsetY,X,Y]};
canvas.onpointermove=e=>{if(!drag)return;X=drag[2]-(e.offsetX-drag[0])/S;Y=drag[3]+(e.offsetY-drag[1])/S;redraw()};
function pick(k,move){if(!D.cells[k])return;focus='';document.querySelectorAll('[data-loc]').forEach(b=>b.classList.remove('on'));$('caption').textContent=k+'  ·  Βορράς ↑';if(move){let c=D.cells[k];X=250*c.x+125;Y=250*c.y+125;S=Math.min(w,h)/420}info(k)}
canvas.onpointerup=e=>{if(drag&&Math.hypot(e.offsetX-drag[0],e.offsetY-drag[1])<5)pick(tile([X+(e.offsetX-w/2)/S,Y-(e.offsetY-h/2)/S]),false);drag=null};
canvas.onpointercancel=()=>drag=null;select.onchange=()=>pick(select.value,true);
$('timing').innerHTML=Object.entries(D.perf).map(([k,p])=>'<div class="row"><span>'+({desktop:'1440 × 860',phone:'390 × 844',canvas:'360 × 780 · Canvas'})[k]+'</span><b>'+fmt(p.ready_ms/1000)+' s · '+fmt(p.raf_hz)+' Hz</b></div>').join('');
$('show').onclick=()=>$('report').showModal();$('close').onclick=()=>$('report').close();
new ResizeObserver(init).observe(canvas)
</script></html>
