// Named views are independent of third-party dashboards. They modify only
// built-in feeds, preserving any custom sources configured on this device.
export const VIEWS = Object.freeze({
  city:['cameras','traffic','aircraft','places'],
  earth:['quakes','natural'], weather:['wind','rain'], sea:['waves'], space:['iss']
});
const aliases=new Map([['earthquakes','quakes'],['satellites','iss'],
  ['wind_controls','wind'],['rain_controls','rain'],['global_incidents','natural'],
  ['cctv','cameras'],['cctv_previews','cameras'],['flights','aircraft'],['poi','places']]);
export function sharedLayers(value,ids) {
  const tokens=value.split(',').map(token=>token.trim().toLowerCase());
  const selected=new Set(tokens.map(id=>aliases.get(id)||id).filter(id=>ids.includes(id)));
  return {selected,live:tokens.includes('day_night')};
}

export function sameView(feedList) {
  const enabled=feedList.filter(f=>f.enabled&&!f.custom).map(f=>f.id);
  return Object.keys(VIEWS).find(key=>VIEWS[key].length===enabled.length &&
    VIEWS[key].every(id=>enabled.includes(id))) || '';
}

// Join wind and precipitation sampled at the same city without moving
// either measurement to a made-up position. A missing value stays missing.
export function readings(feeds) {
  const locations=new Map();
  for(const id of ['wind','rain','waves']) {
    const feed=feeds.get(id);
    if(!feed?.enabled)continue;
    for(const f of feed.features) {
      const p=f.properties;
      if(!Number.isFinite(p.value))continue;
      const coords=f.geometry.coordinates;
      const key=coords.slice(0,2).join(',');
      if(!locations.has(key))locations.set(key,{coords,parts:[],priority:0});
      const location=locations.get(key);
      const suffix=id==='rain'?' mm':id==='waves'?' m':' km/h';
      const value=p.value.toFixed(id==='wind'?0:1);
      const flag=feed.status==='error'?'*':'';
      location.parts.push(value+suffix+flag);
      location.priority+=id==='rain'?Math.min(15,p.value)*4:p.value;
    }
  }
  return [...locations.values()];
}
