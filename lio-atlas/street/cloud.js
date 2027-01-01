// Private experiment. Parse only the numeric payload of the Atlas RGBD pilot.
// Never attach the supplied file to the DOM or execute its JavaScript.
export const captures=[
  {label:'2024',start:0,end:5997},
  {label:'2016',start:5997,end:29495},
  {label:'≤ 2006',start:29495,end:74207}
];
export function decodeCloud(text){
  if(text.length>2400000||!text.includes('ATLAS / RGBD PILOT'))throw Error('Unknown pilot');
  const match=/<script type="application\/octet-stream" id="packed">([A-Za-z0-9+/=\s]+)<\/script>/.exec(text);
  const bytes=match&&atob(match[1]);
  if(!bytes||bytes.length!==74207*15)throw Error('Unexpected cloud payload');
  const buffer=new Uint8Array(bytes.length);
  for(let i=0;i<bytes.length;i++)buffer[i]=bytes.charCodeAt(i);
  const dv=new DataView(buffer.buffer);
  return captures.map(({label,start,end})=>{
    const count=end-start,xyz=new Float32Array(count*3),rgb=new Uint8Array(count*3);
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<count;i++)for(let j=0;j<3;j++){
      const offset=(start+i)*15;
      const v=dv.getFloat32(offset+4*j,true);
      if(!Number.isFinite(v)||Math.abs(v)>1000)throw RangeError('Bad coordinate');
      xyz[i*3+j]=v;rgb[i*3+j]=buffer[offset+12+j];
      lo[j]=Math.min(lo[j],v);hi[j]=Math.max(hi[j],v);
    }
    const center=lo.map((x,j)=>(x+hi[j])/2);
    const radius=Math.hypot(...lo.map((x,j)=>x-center[j]));
    if(!(radius>0))throw Error('Degenerate cloud');
    return {label,count,xyz,rgb,center,radius};
  });
}
export async function cloudMesh(THREE,Spark,{xyz,rgb,count}){
  const packed=new Spark.PackedSplats();
  const v=new THREE.Vector3(),q=new THREE.Quaternion(),scales=new THREE.Vector3(.05,.05,.05);
  const color=new THREE.Color();
  for(let i=0;i<count*3;i+=3){
    color.setRGB(rgb[i]/255,rgb[i+1]/255,rgb[i+2]/255);
    packed.pushSplat(v.fromArray(xyz,i),scales,q,.94,color);
  }
  const mesh=new Spark.SplatMesh({splats:packed});
  await mesh.initialized;
  if(mesh.numSplats!==count){mesh.dispose();throw Error('Point loss')}
  return mesh;
}
