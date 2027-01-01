const noop = () => {};
const ctx2d = new Proxy({}, { get: () => noop });
global.document = {
  createElement: t => t === 'canvas' ? { width: 0, height: 0, getContext: () => ctx2d } : new FakeImg(),
  createElementNS: () => new FakeImg()
};
class FakeImg {
  addEventListener(ev, fn){ if(ev==='load') queueMicrotask(fn); }
  removeEventListener(){}
  set src(v){ queueMicrotask(()=>this.onload?.()); }
}
global.Image = FakeImg;

import * as THREE from 'three';
import zlib from 'zlib';
import fs from 'fs';
import { createMaterials } from '../src/textures.js';
import { buildPig } from '../src/pig.js';

const W = 1000, H = 720;
const M = createMaterials();
const colorByName = {
  skin:'#eab0a4', skinInner:'#d88e8a', bristle:'#b89684', hoof:'#4a403a', eye:'#2b1c17', eyeWhite:'#ffffff', nostril:'#8d5352',
  muscle:'#b84444', fat:'#f0dcbc', bone:'#e8ddc8', cartilage:'#dcd2c4',
  heart:'#a33b3c', lung:'#df9a96', trachea:'#d8c4bb', liver:'#7d332a', gallbladder:'#6f8c3b',
  stomach:'#d79c91', spleen:'#7c3f4b', pancreas:'#e0c29c', smallIntestine:'#d99c8e',
  largeIntestine:'#c58e80', mesentery:'#f0d4b6', kidney:'#9b4c40', bladder:'#e0b9a8',
  uterus:'#d29a94', brain:'#dfb9ad', nerve:'#e8d27a', artery:'#be3b3d', vein:'#4b5e94', diaphragm:'#b85555'
};
const matColor = new Map();
for (const [k,v] of Object.entries(M)) {
  if (v?.isMaterial) matColor.set(v.uuid, colorByName[k] || '#cccccc');
  else if (v && typeof v === 'object') for (const vv of Object.values(v)) if (vv?.isMaterial) matColor.set(vv.uuid, colorByName[k] || '#cccccc');
}

const pig = buildPig(M);
pig.root.updateMatrixWorld(true);
const mode = process.argv[2] || 'outside';
const camPos = mode === 'front' ? new THREE.Vector3(3.2, 0.95, 0.02) : new THREE.Vector3(2.3, 1.45, 2.5);
const camera = new THREE.PerspectiveCamera(42, W/H, 0.05, 100);
camera.position.copy(camPos);
camera.lookAt(new THREE.Vector3(-0.05, 0.62, 0));
camera.updateMatrixWorld(true);
const viewProj = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

const visibleLayers = mode === 'outside' ? ['skin'] :
  mode === 'organs' ? ['organs','nervous','vessels'] :
  mode === 'skeleton' ? ['skeleton'] :
  mode === 'muscles' ? ['muscles'] : ['skin','muscles','skeleton','organs','nervous','vessels'];

const img = Buffer.alloc(W*H*3);
for (let i=0;i<W*H;i++){ img[i*3]=240; img[i*3+1]=234; img[i*3+2]=222; }
const zbuf = new Float32Array(W*H).fill(Infinity);
const L = new THREE.Vector3(0.5,0.8,0.6).normalize();
const va=new THREE.Vector3(), vb=new THREE.Vector3(), vc=new THREE.Vector3();
const e1=new THREE.Vector3(), e2=new THREE.Vector3(), n=new THREE.Vector3(), cent=new THREE.Vector3();
const pa=new THREE.Vector4(), pb=new THREE.Vector4(), pc=new THREE.Vector4();

function visible(o){ while(o){ if(!o.visible) return false; o=o.parent; } return true; }
let drawn = 0;
pig.root.traverse(o => {
  if (!o.isMesh || !visible(o)) return;
  let layerId = null, p = o;
  while (p) { if (p.name?.startsWith('layer-')) { layerId = p.name.slice(6); break; } p = p.parent; }
  if (!visibleLayers.includes(layerId)) return;
  if (process.argv[3] && o.userData.partId !== process.argv[3]) return;
  const geo=o.geometry, pos=geo.attributes.position, idx=geo.index;
  const col = new THREE.Color(matColor.get(o.material.uuid) || '#d0a090');
  const count = idx ? idx.count : pos.count;
  for (let i=0;i<count;i+=3) {
    const i0=idx?idx.getX(i):i, i1=idx?idx.getX(i+1):i+1, i2=idx?idx.getX(i+2):i+2;
    va.fromBufferAttribute(pos,i0).applyMatrix4(o.matrixWorld);
    vb.fromBufferAttribute(pos,i1).applyMatrix4(o.matrixWorld);
    vc.fromBufferAttribute(pos,i2).applyMatrix4(o.matrixWorld);
    e1.subVectors(vb,va); e2.subVectors(vc,va); n.crossVectors(e1,e2).normalize();
    cent.copy(va).add(vb).add(vc).multiplyScalar(1/3);
    if (n.dot(camPos.clone().sub(cent).normalize()) <= 0) continue;
    pa.set(va.x,va.y,va.z,1).applyMatrix4(viewProj);
    pb.set(vb.x,vb.y,vb.z,1).applyMatrix4(viewProj);
    pc.set(vc.x,vc.y,vc.z,1).applyMatrix4(viewProj);
    if (pa.w<=0||pb.w<=0||pc.w<=0) continue;
    const A=[(pa.x/pa.w*0.5+0.5)*W,(1-(pa.y/pa.w*0.5+0.5))*H,pa.w];
    const B=[(pb.x/pb.w*0.5+0.5)*W,(1-(pb.y/pb.w*0.5+0.5))*H,pb.w];
    const C=[(pc.x/pc.w*0.5+0.5)*W,(1-(pc.y/pc.w*0.5+0.5))*H,pc.w];
    const minX=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))), maxX=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));
    const minY=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))), maxY=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));
    const denom=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
    if (Math.abs(denom)<1e-6) continue;
    const shade=0.42+0.58*Math.max(0,n.dot(L));
    const r=Math.min(255,col.r*255*shade), g=Math.min(255,col.g*255*shade), b=Math.min(255,col.b*255*shade);
    for (let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++){
      const px=x+0.5, py=y+0.5;
      const w0=((B[1]-C[1])*(px-C[0])+(C[0]-B[0])*(py-C[1]))/denom;
      const w1=((C[1]-A[1])*(px-C[0])+(A[0]-C[0])*(py-C[1]))/denom;
      const w2=1-w0-w1;
      if (w0<0||w1<0||w2<0) continue;
      const z=w0*A[2]+w1*B[2]+w2*C[2];
      const k=y*W+x;
      if (z<zbuf[k]) { zbuf[k]=z; img[k*3]=r; img[k*3+1]=g; img[k*3+2]=b; drawn++; }
    }
  }
});

// encode PNG
const crcTable=[]; for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crcTable[n]=c>>>0;}
const crc=b=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0;};
const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const t=Buffer.from(type);const cr=Buffer.alloc(4);cr.writeUInt32BE(crc(Buffer.concat([t,data])));return Buffer.concat([len,t,data,cr]);};
const raw=Buffer.alloc((W*3+1)*H);
for(let y=0;y<H;y++){raw[y*(W*3+1)]=0;img.copy(raw,y*(W*3+1)+1,y*W*3,(y+1)*W*3);}
const ihdr=Buffer.alloc(13); ihdr.writeUInt32BE(W,0); ihdr.writeUInt32BE(H,4); ihdr[8]=8; ihdr[9]=2;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
fs.writeFileSync(`/tmp/pig-${mode}.png`,png);
console.log(mode,'pixels drawn:',drawn,'-> /tmp/pig-'+mode+'.png');
