// Source directory only. No fetching, proxying, geolocation or health recommendations.
const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Athens',year:'numeric',month:'2-digit',day:'2-digit'});
export const localDay=date=>dateFormat.format(date);
export const weatherPages=[
  ['Άνω Πόλη','Ano Poli','kameres-ano-polis'],
  ['Συκιές','Sykies','kamera-sykies-thessalonikis'],
  ['Φίλυρο','Filyro','kamera-filyroy'],
  ['Χορτιάτης','Chortiatis','kamera-chortiati'],
  ['Ποταμός Επανομής','Potamos Epanomis','kamera-potamos-epanomis'],
  ['Δερβένι','Derveni','derveni','north'],
  ['Άφυτος • Χαλκιδική','Afytos • Halkidiki','afytos','north']
].map(([el,en,path,north])=>({el,en,provider:north?'Northellas.eyes':'Meteology Live',
  url:(north?'https://northellaseyes.gr/kameres/':'https://www.meteology.gr/weathercams/')+path+'/'}));

export function schedules(date){
  const day=localDay(date),jan=day.startsWith('2027-01-');
  return [
    {el:'ΦΣΘ · Φαρμακεία',en:'Pharmacies · FSTH',url:'https://efimeries.fsth.gr/',state:'unknown'},
    {el:'3η ΥΠΕ · Νοσοκομεία',en:'3rd RHA · Hospitals',url:'https://www.3ype.gr/enimerosi-politon/efimeries/',
     state:jan?'month':day>'2027-01-31'?'old':'unknown',month:jan?'https://www.3ype.gr/ianoyarios-2027-ver-1/':null},
    {el:'4η ΥΠΕ · Νοσοκομεία',en:'4th RHA · Hospitals',url:'https://www.4ype.gr/efimeries-nosokomeion/',
     state:day>'2026-12-31'?'archive':'unknown'}
  ];
}
export function renderDirectory(root,lang,date=new Date()){
  const day=localDay(date),key=lang+day;
  if(root.dataset.day===key)return;
  root.dataset.day=key;
  const tr=(el,en)=>lang==='en'?en:el;
  const add=(parent,tag,text)=>{
    const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
  };
  function link(parent,url,label){
    const node=add(parent,'a',label+' ↗');node.href=url;node.target='_blank';node.rel='noopener noreferrer';
  }
  const expanded=[...root.querySelectorAll('details')].map(d=>d.open);
  root.replaceChildren();
  const group=(i,title)=>{
    const node=add(root,'details','');node.open=!!expanded[i];add(node,'summary',title);return node;
  };
  const duty=group(0,tr('Θεσσαλονίκη · Εφημερίες','Thessaloniki · On-call schedules'));
  add(duty,'p',tr('Σήμερα ','Today ')+day+tr(' · Ώρα Ελλάδας. Επιβεβαίωσε ημερομηνία, ώρα και ειδικότητα στην επίσημη πηγή πριν πας.',' · Greece. Check the date, time and specialty with the official provider before travelling.'));
  const status={
    unknown:tr('Η τρέχουσα εφημερία είναι άγνωστη.','Current duty unknown.'),
    month:tr('Ιανουάριος 2027 · Δεν έχει επιβεβαιωθεί ποιος εφημερεύει τώρα.','January 2027 · Current duty unverified.'),
    old:tr('Παλιό πρόγραμμα Ιανουαρίου 2027. Δες την πιο πρόσφατη έκδοση.','Expired January 2027 schedule. Check for updates.'),
    archive:tr('Τελευταίο έτος που είδαμε, 2026. Παλιό πρόγραμμα. Η σημερινή εφημερία είναι άγνωστη.','Last year seen was 2026. Outdated schedule. Current duty unknown.')
  };
  for(const entry of schedules(date)){
    link(duty,entry.url,entry[lang]);
    add(duty,'small',status[entry.state]);
    if(entry.month)link(duty,entry.month,tr('Πίνακας Ιανουαρίου','January schedule'));
  }
  add(duty,'small',tr('Έλεγχος σελίδων 01/01/2027 · Χωρίς αυτόματη ενημέρωση','Pages checked 1 Jan 2027 · Manual review'));
  const weather=group(1,tr('Καιρικές κάμερες · 7 σελίδες','Weather cameras · 7 pages'));
  add(weather,'p',tr('Άνοιγμα στον πάροχο. Η ώρα λήψης και η διαθεσιμότητα είναι άγνωστες.','Opens at the provider. Capture time and availability unknown.'));
  for(const provider of new Set(weatherPages.map(p=>p.provider))){
    add(weather,'small',provider);
    for(const entry of weatherPages.filter(p=>p.provider===provider))link(weather,entry.url,entry[lang]);
  }
}
