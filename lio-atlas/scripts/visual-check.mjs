// Optional regression test. Inspect the final composited browser pixels, never
// just the source texture. Requires playwright-core, pngjs, maplibre-gl and Chrome.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright-core');
const {PNG}=require('pngjs');
const root=fileURLToPath(new URL('../dist',import.meta.url));
const dir=fileURLToPath(new URL('../.local/screenshots/',import.meta.url));
await mkdir(dir,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.geojson':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try{
    const rel=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
    const file=resolve(root,rel);
    if(!file.startsWith(root+sep))throw Error('outside dist');
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data);
  }catch{res.writeHead(404);res.end()}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const host='http://127.0.0.1:'+server.address().port;
const report=[],faults=[];
let browser;
try{
  browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
  for(const [name,width,height,mobile] of [['desktop',1440,960,false],['mobile',390,844,true]]){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?2:1,isMobile:mobile,
      hasTouch:mobile,locale:'el-GR',reducedMotion:'reduce'});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    let tiles=0;
    page.on('response',resp=>{if(resp.url().startsWith('https://tiles.maps.eox.at/')&&resp.ok())tiles++});
    await page.route('https://unpkg.com/maplibre-gl@5.6.1/dist/*',route=>{
      const end=route.request().url().endsWith('.css')?'css':'js';
      return route.fulfill({path:resolve('node_modules/maplibre-gl/dist/maplibre-gl.'+end),contentType:end==='css'?'text/css':'text/javascript'});
    });
    try {
      await page.goto(host+'/#layers=&basemap=satellite&lighting=day&projection=globe',{waitUntil:'domcontentloaded'});
      await page.locator('.atlas-ground').waitFor({state:'visible',timeout:30000});
      const capture=async (mode)=>{
        await page.waitForTimeout(1000);
        const screenshot=await page.screenshot({path:dir+name+'-'+mode+'.png',scale:'css'});
        const {data}=PNG.sync.read(screenshot);
        const workspace=await page.locator('#workspace').boundingBox();
        const cx=Math.round(width/2+(mobile?-18:144)),cy=Math.round(workspace.y+workspace.height/2+(mobile?-19:-37));
        const radius=Math.floor(.4*Math.min(width-(mobile?60:448),workspace.height-(mobile?178:102)));
        let total=0,dim=0,lum=0,lum2=0,colour=0;
        for(let y=-radius;y<=radius;y+=2)for(let x=-radius;x<=radius;x+=2){
          if(x*x+y*y>=radius*radius)continue;
          const i=4*((cy+y)*width+cx+x),r=data[i],g=data[i+1],b=data[i+2];
          const l=(r*3+g*6+b)/10;
          total++;if(Math.max(r,g,b)<15)dim++;lum+=l;lum2+=l*l;
          if(Math.max(r,g,b)-Math.min(r,g,b)>15)colour++;
        }
        const mean=lum/total,sd=Math.sqrt(lum2/total-mean*mean);
        const row={name,mode,mean,sd,black:dim/total,colour:colour/total,tiles};
        report.push(row);console.log(JSON.stringify(row));
        if(row.black>.2||sd<5||row.colour<.15)faults.push(name+' '+mode+' blank globe or flat image');
        return mean;
      };
      const day=await capture('day');
      if(mobile){
        const header=await page.locator('.topbar').boundingBox();
        const globe=await page.locator('#workspace').boundingBox();
        if(header && header.y+header.height>globe.y+globe.height/2-19-width*.41)
          faults.push('Mobile navigation overlaps the globe');
      }
      const setLight=async value=>{
        if(mobile)await page.locator('#open-panel').click();
        await page.locator('#lighting-mode').selectOption(value);
        if(mobile)await page.locator('#close-panel').click();
      };
      await setLight('night');
      const night=await capture('night');
      if(day-night<12)faults.push(name+' day/night did not change');
      await setLight('live');await capture('live');
      await setLight('day');
      for(const destination of ['greece','crete','athens','thessaloniki','world']){
        await page.locator('#quick-'+destination).click();
        await page.waitForFunction(id=>document.querySelector('#quick-'+id).getAttribute('aria-pressed')==='true',destination,{timeout:10000});
        if(destination!=='world')await page.waitForTimeout(1200);
        await capture(destination);
      }
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
      if(overflow)faults.push(name+' has horizontal overflow');
    }catch(error){
      faults.push(name+' '+error.message);
      await page.screenshot({path:dir+name+'-error.png',scale:'css'}).catch(()=>{});
    }finally{
      faults.push(...errors);
      await context.close();
    }
  }
  await writeFile(dir+'report.json',JSON.stringify({report,faults},null,2));
  assert.deepEqual(faults,[]);
}finally{
  await browser?.close();server.close();
}
