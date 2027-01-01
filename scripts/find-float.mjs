const noop=()=>{};const ctx2d=new Proxy({},{get:()=>noop});
global.document={createElement:t=>t==='canvas'?{width:0,height:0,getContext:()=>ctx2d}:new FakeImg(),createElementNS:()=>new FakeImg()};
class FakeImg{addEventListener(e,f){if(e==='load')queueMicrotask(f)}removeEventListener(){}set src(v){queueMicrotask(()=>this.onload?.())}}
global.Image=FakeImg;
import * as THREE from 'three';
import { createMaterials } from '../src/textures.js';
import { buildPig } from '../src/pig.js';
const pig=buildPig(createMaterials());pig.root.updateMatrixWorld(true);
const cam=new THREE.PerspectiveCamera(42,1000/720,0.05,100);
cam.position.set(2.3,1.45,2.5);cam.lookAt(-0.05,0.62,0);cam.updateMatrixWorld(true);
const vp=new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
const v=new THREE.Vector3(), p=new THREE.Vector4();
for(const [id,part] of pig.parts){
  let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9;
  for(const m of part.meshes){
    const pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i+=Math.max(1,Math.floor(pos.count/200))){
      v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      p.set(v.x,v.y,v.z,1).applyMatrix4(vp);
      if(p.w<=0) continue;
      const x=(p.x/p.w*0.5+0.5)*1000, y=(1-(p.y/p.w*0.5+0.5))*720;
      minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y);
    }
  }
  if(minx>700||maxy<260||miny>560) console.log(id.padEnd(16),[minx,maxx,miny,maxy].map(n=>Math.round(n)).join(' '));
}
