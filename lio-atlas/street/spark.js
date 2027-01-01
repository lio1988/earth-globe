// MIT · © 2027 lio1988. Test specimen only, generated at runtime. No scan or remote data.
// Local coordinates: right along the fifth bay, up, out into the square, in metres.
import {frame,rad,sites} from './geo.js';
export function anchor(front){
  if(front.key!=='electra'||front.bays!==10)throw RangeError('Expected Electra');
  const [a,b]=front.point(4),[c,d]=front.point(5),len=Math.hypot(c-a,d-b);
  if(!(len>2&&len<5)||!Number.isFinite(front.bottom))throw RangeError('Bad bay');
  const tx=(c-a)/len,ty=(d-b)/len;
  const [x,y]=front.point(4.5);
  return {origin:[x,front.bottom,-y],ll:frame(sites.square.center).ll([x,y]),
    right:[tx,0,-ty],up:[0,1,0],out:[ty,0,tx]};
}
export async function makeMesh(THREE,Spark,front){
  const packed=new Spark.PackedSplats();
  const v=new THREE.Vector3(),q=new THREE.Quaternion(),scales=new THREE.Vector3(.034,.036,.034);
  const gold=new THREE.Color(1,.69,.27),jade=new THREE.Color(.07,.87,.82);
  // Asymmetric visible fiducial on the left. Vary depth across the lintel.
  for(let i=0;i<=64;i++)for(let j=0;j<=32;j++){
    if(i>1&&i<63&&j>1&&j<31&&!(i===32&&j<11))continue;
    v.set((j-16)*.05,.11+i*.045,.16+(i>62?.12:0));
    packed.pushSplat(v,scales,q,.96,j<2||i===32?jade:gold);
  }
  const mesh=new Spark.SplatMesh({splats:packed});
  await mesh.initialized;
  const {right,up,out,origin}=anchor(front);
  const asVector=p=>new THREE.Vector3(...p);
  mesh.position.fromArray(origin);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(asVector(right),asVector(up),asVector(out)));
  mesh.updateMatrixWorld(true);
  if(mesh.numSplats!==packed.numSplats||!mesh.numSplats){mesh.dispose();throw Error('Empty splats')}
  return mesh;
}
export function cameraFor(THREE,{width,height,cam,ground}){
  const camera=new THREE.PerspectiveCamera(cam.fov,width/height,.16,315);
  camera.position.set(cam.x,ground(cam.x,cam.y)+cam.eye,-cam.y);
  camera.rotation.set(cam.pitch*rad,-cam.heading*rad,0,'YXZ');
  camera.updateMatrixWorld();
  return camera;
}
// Optional fixed-frame overlay only. Never register WebGL or import third-party code at boot.
export async function preview(stage,front,view){
  const [THREE,Spark]=await Promise.all([import('three'),import('@sparkjsdev/spark')]);
  const canvas=document.createElement('canvas'),context=canvas.getContext('webgl2',{alpha:true});
  if(!context)throw Error('WebGL 2');
  let renderer,mesh,spark,request=0,closed=false;
  function clean(){
    closed=true;cancelAnimationFrame(request);
    canvas.remove();spark?.dispose();mesh?.dispose();renderer?.dispose();
    context.getExtension('WEBGL_lose_context')?.loseContext();
  }
  try{
    renderer=new THREE.WebGLRenderer({canvas,context,alpha:true});
    renderer.setClearColor(0,0);renderer.setSize(view.width,view.height,false);
    const scene=new THREE.Scene(),camera=cameraFor(THREE,view);
    // Redraw if the sort worker finishes late, without an idle render loop.
    const onDirty=()=>{
      if(closed||request)return;
      request=requestAnimationFrame(()=>{
        request=0;
        if(!closed&&mesh)renderer.render(scene,camera);
      });
    };
    spark=new Spark.SparkRenderer({renderer,onDirty});
    mesh=await makeMesh(THREE,Spark,front);
    scene.add(spark,mesh);stage.append(canvas);
    renderer.render(scene,camera);
    return clean;
  }catch(error){clean();throw error}
}
