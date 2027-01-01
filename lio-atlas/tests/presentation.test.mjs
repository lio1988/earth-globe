import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
 SATELLITE,DESTINATIONS,defaultPresentation,normalizePresentation,readPresentationHash,
 writePresentationHash,subsolarPoint,illustrativeSun,unitVector,lightingPixels,
 cloudPixels,cloudOpacity,MERCATOR_LIMIT,mercatorLatitude
} from '../presentation-data.js';

test('satellite basemap is the versioned 2016 EOX layer with CC BY 4.0 attribution',()=>{
 assert.equal(SATELLITE.year,2016);
 assert.equal(SATELLITE.tiles,'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg');
 assert.match(SATELLITE.attribution,/EOxCloudless/);
 assert.match(SATELLITE.attribution,/EOX IT Services GmbH/);
 assert.match(SATELLITE.attribution,/CC BY 4\.0/);
 assert.doesNotMatch(SATELLITE.attribution,/NC-SA/);
});

test('default map stays unchanged and shared presentation settings round-trip',()=>{
 const initial=defaultPresentation();
 assert.equal(initial.basemap,'map');
 assert.equal(initial.presentation,false);
 assert.equal(writePresentationHash(new URLSearchParams(),initial).toString(),'');
 const state={basemap:SATELLITE.id,presentation:true,lighting:'cycle',clouds:false,atmosphere:false};
 assert.deepEqual(readPresentationHash(writePresentationHash(new URLSearchParams(),state),initial),state);
 const old=new URLSearchParams('view=23.19242,38.37256,3.87,0.0,0.0&projection=globe&layers=quakes,natural&hours=24');
 assert.deepEqual(readPresentationHash(old,initial),initial);
});

test('invalid presentation settings fall back to safe defaults',()=>{
 assert.deepEqual(normalizePresentation(null),defaultPresentation());
 assert.deepEqual(normalizePresentation([]),defaultPresentation());
 assert.deepEqual(readPresentationHash(new URLSearchParams('basemap=https://example.com&presentation=yes&light=bad&clouds=bad'),defaultPresentation()),defaultPresentation());
 assert.equal(readPresentationHash(new URLSearchParams('presentation=1'),defaultPresentation()).basemap,SATELLITE.id);
});

test('quick destinations include Greece, Crete and Athens with valid bounds',()=>{
 const contains=(id,lng,lat)=>{
   const d=DESTINATIONS.find(item=>item.id===id);
   assert(d,id);
   assert(lng>=d.bounds[0][0]&&lng<=d.bounds[1][0]&&lat>=d.bounds[0][1]&&lat<=d.bounds[1][1],id);
 };
 contains('greece',23.7275,37.9838);
 contains('crete',25.1442,35.3387);
 contains('athens',23.7275,37.9838);
 contains('central-athens',23.7267,37.9715);
 assert.equal(new Set(DESTINATIONS.map(d=>d.id)).size,DESTINATIONS.length);
 for(const d of DESTINATIONS){
   const [[w,s],[e,n]]=d.bounds;
   assert([w,s,e,n].every(Number.isFinite));
   assert(w>=-180&&e<=180&&s>=-85&&n<=85&&w<e&&s<n,d.id);
   assert(d.el&&d.en);
 }
});

test('approximate solar position follows UTC and seasons',()=>{
 const noon=subsolarPoint(new Date('2027-06-21T12:00:00Z'));
 const midnight=subsolarPoint(new Date('2027-12-21T00:00:00Z'));
 assert(Math.abs(noon.lng)<.001);
 assert(noon.lat>22&&noon.lat<24);
 assert.equal(Math.abs(midnight.lng),180);
 assert(midnight.lat< -22&&midnight.lat> -24);
 const view=illustrativeSun({lng:23,lat:38});
 assert(Number.isFinite(view.lng)&&Number.isFinite(view.lat));
 assert(Math.abs(Math.hypot(...unitVector(view.lng,view.lat))-1)<1e-9);
});

test('lighting darkens the night side and full light is transparent',()=>{
 const width=36,height=24;
 const pixels=lightingPixels(width,height,{lng:5,lat:0});
 // Upper-middle rows near the equator: column 18 is 0..10 degrees east.
 const alpha=(x,y)=>pixels[(y*width+x)*4+3];
 assert.equal(alpha(18,12),0);
 assert.equal(alpha(0,12),Math.round(.76*255));
 assert(lightingPixels(width,height,{lng:5,lat:0},false).every(v=>v===0));
 assert(Math.abs(mercatorLatitude(0)-MERCATOR_LIMIT)<1e-6);
 assert(Math.abs(mercatorLatitude(.5))<1e-9);
});

test('illustrative clouds are deterministic, translucent and disappear in close-ups',()=>{
 const a=cloudPixels(32,32);
 assert.deepEqual(a,cloudPixels(32,32));
 for(let i=3;i<a.length;i+=4)assert(a[i]<=150);
 assert.equal(cloudOpacity(1),1);
 assert.equal(cloudOpacity(5),0);
 assert.equal(cloudOpacity(12),0);
});

test('night lights asset matches its provenance record',async()=>{
 const meta=JSON.parse(await readFile(new URL('../assets/night-lights-2016.json',import.meta.url),'utf8'));
 const data=await readFile(new URL('../assets/night-lights-2016.webp',import.meta.url));
 assert.equal(meta.layer,'VIIRS_Black_Marble');
 assert.equal(meta.date,'2016-01-01');
 assert.equal(createHash('sha256').update(data).digest('hex'),meta.sha256);
 assert.equal(meta.tiles.length,16);
});
