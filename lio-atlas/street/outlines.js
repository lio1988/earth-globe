// Two outer rings © OpenStreetMap contributors, ODbL 1.0, via OpenFreeMap/OpenMapTiles.
// https://www.openstreetmap.org/copyright · https://opendatacommons.org/licenses/odbl/1-0/
// Rounded metre samples in tests/square-survey.html on 2027-01-01. Use only if the
// neighbourhood is absent. Never overlay a stale copy on a newer or partial building.
import {xy} from './plaza.js';
import {bounds} from './geo.js';
const survey=[
  [29,[[-15.7,109.7],[-.9,107.9],[-3.3,88.6],[-10.8,88.2],[-19,84.2],[-22,82.1],[-25.3,77.8],[-28.4,71],[-52,74.6],[-50.7,84.6],[-38.9,82.8],[-35,88],[-46.6,97.1],[-41.5,101.9],[-33.5,107.2],[-28.7,108.8],[-23.3,97.9],[-17.1,99.7]]],
  [28,[[30.2,101.1],[52.8,98.4],[55.1,96],[64.2,95.3],[71,80],[71.5,75.1],[70.9,70.7],[71.2,67.2],[68.4,53.4],[48.2,56.3],[48.6,63.2],[44.6,72.4],[41.4,78.4],[36.2,83.3],[28.3,88.3]]]
];
export function withOutlines(items){
  if(items.some(item=>item.name==='building'))return items;
  return items.concat(survey.map(([height,vertices])=>{
    const ring=vertices.map(([u,v])=>xy(u,v));
    return {name:'building',rings:[ring],box:bounds(ring),props:{render_height:height}};
  }));
}
