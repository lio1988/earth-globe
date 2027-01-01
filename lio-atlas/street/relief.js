// Terrarium RGB, evaluated on pixel centres. Fetch only the footprint of the active view.
import {frame,tileXY,tilesFor,clamp} from './geo.js';
export const decode=(r,g,b)=>256*r+g+b/256-32768;
export function relief(site,tiles){
  const {ll}=frame(site.center);
  function at(i,j){
    const rgba=tiles.get(Math.floor(i/256)+'/'+Math.floor(j/256));
    const k=4*((j&255)*256+(i&255));
    if(!rgba?.[k+3])return null;
    return decode(rgba[k],rgba[k+1],rgba[k+2]);
  }
  function raw(x,y){
    const [tx,ty]=tileXY(ll([x,y]),12);
    const u=tx*256-.5,v=ty*256-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const h=[at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1)];
    if(h.some(n=>n==null||n< -50||n>250))return null;
    return (h[0]*(1-a)+h[1]*a)*(1-b)+(h[2]*(1-a)+h[3]*a)*b;
  }
  // A 29 m raster includes rooftops. Use a gentle neighbourhood grade, not jagged steps.
  const h0=raw(0,0);
  if(h0===null)return {available:false,ground:()=>0};
  const H=(x,y)=>raw(x,y)??h0;
  const dx=clamp((H(85,0)-H(-85,0))/170,-.07,.07);
  const dy=clamp((H(0,85)-H(0,-85))/170,-.07,.07);
  return {available:true,ground:(x,y)=>Math.max(0,h0+x*dx+y*dy)};
}
export async function terrain(site,signal){
  const tiles=new Map();
  await Promise.allSettled(tilesFor(site,12,175).map(async ([x,y])=>{
    const response=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/'+x+'/'+y+'.png',{signal});
    if(!response.ok)throw Error('DEM');
    const bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'});
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
    tiles.set(x+'/'+y,ctx.getImageData(0,0,256,256).data);
  }));
  return relief(site,tiles);
}
