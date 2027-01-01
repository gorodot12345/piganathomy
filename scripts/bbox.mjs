const noop=()=>{};const ctx2d=new Proxy({},{get:()=>noop});
global.document={createElement:t=>t==='canvas'?{width:0,height:0,getContext:()=>ctx2d}:new FakeImg(),createElementNS:()=>new FakeImg()};
class FakeImg{addEventListener(e,f){if(e==='load')queueMicrotask(f)}removeEventListener(){}set src(v){queueMicrotask(()=>this.onload?.())}}
global.Image=FakeImg;
import * as THREE from 'three';
import { createMaterials } from '../src/textures.js';
import { buildPig } from '../src/pig.js';
const pig=buildPig(createMaterials());pig.root.updateMatrixWorld(true);
for(const [id,part] of pig.parts){
  const box=new THREE.Box3();
  for(const m of part.meshes){ m.updateWorldMatrix(true,false); box.expandByObject(m); }
  const mn=box.min.toArray().map(x=>x.toFixed(2)).join(','), mx=box.max.toArray().map(x=>x.toFixed(2)).join(',');
  if(id==='skin'||id==='ears'||id==='snout'||id==='mammary'||id==='hooves'||id==='tail_bones'||id==='esophagus'||id==='brain')
    console.log(id.padEnd(18), 'min', mn, 'max', mx);
}
