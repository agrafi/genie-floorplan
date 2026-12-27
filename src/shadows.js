// Double-buffered day/default canvas dimmer + zero-canvas CPU-composited night <img> reveal.
// Keep the existing footprint of each local mask: in a crossing, shade only once
// and let a known lit region uncover the pixels it covers. Unknown is neutral.
// Night mode uses a detached software canvas and swaps plain <img> buffers (zero GPU canvas FBOs).
const GENIE_DIM_LAYER=new WeakMap(), GENIE_DIM_LIMIT=800, GENIE_LIT_LIMIT=960;
const genieDecodeMask=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
function genieParseRgb(s){
 if(!s)return null;
 const t=String(s).trim();
 const m=t.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
 if(m)return [Math.max(0,Math.min(255,+m[1])),Math.max(0,Math.min(255,+m[2])),Math.max(0,Math.min(255,+m[3]))];
 const h=t.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
 if(h){
  const x=h[1].length===3?h[1].replace(/./g,c=>c+c):h[1];
  return [parseInt(x.slice(0,2),16),parseInt(x.slice(2,4),16),parseInt(x.slice(4,6),16)];
 }
 return null;
}
function genieShadeAmbient(layer){
 return layer.dataset.gcAmbient||layer.closest?.('[data-gc-ambient]')?.dataset.gcAmbient||'default';
}
function genieStateKey(layer,nodes){
 return genieShadeAmbient(layer)+'|'+nodes.map(n=>n.dataset.lightState+':'+(n.style.getPropertyValue('--gc-level')||'')+':'+(n.dataset.tint==='on'?n.style.getPropertyValue('--gc-tint'):'')).join(',');
}
function genieSwapBuf(bufs,activeIdx,attr,instant){
 const nextIdx=1-activeIdx, front=bufs[activeIdx], back=bufs[nextIdx];
 front.removeAttribute(attr);back.setAttribute(attr,'');
 back.style.zIndex='2';front.style.zIndex='1';
 if(instant){
  back.style.transition='none';front.style.transition='none';
  back.style.opacity='1';front.style.opacity='0';
  void back.offsetWidth;
  back.style.transition='';front.style.transition='';
 }else{
  void back.offsetWidth;
  back.style.transition='';
  back.style.opacity='1';front.style.opacity='0';
 }
 return nextIdx;
}
function genieDrawDim(d,instant){
 const nextIdx=1-d.dimActive, back=d.dimBuf[nextIdx], bctx=d.dimCtx[nextIdx], dw=back.width, dh=back.height;
 if(!instant){back.style.transition='none';back.style.opacity='0';}
 const ambient=genieShadeAmbient(d.layer), factor=ambient==='night'?0:ambient==='day'?.16:.5;
 bctx.globalCompositeOperation='source-over';bctx.globalAlpha=1;bctx.clearRect(0,0,dw,dh);
 if(factor>0){
  const mctx=d.dimMaskCtx;
  mctx.globalCompositeOperation='source-over';mctx.globalAlpha=1;mctx.clearRect(0,0,dw,dh);
  let hasOff=false, hasOn=false, hasDayGlow=false;
  for(const row of d.rows){
   const s=row.node.dataset.lightState;
   if(s==='off'){hasOff=true;mctx.drawImage(row.img,0,0,dw,dh);}
   else if(s==='on'){hasOn=true;if(ambient==='day'&&row.node.dataset.tint!=='on')hasDayGlow=true;}
  }
  if(hasOff){
   if(hasOn){
    mctx.globalCompositeOperation='destination-out';
    for(const row of d.rows)if(row.node.dataset.lightState==='on')mctx.drawImage(row.img,0,0,dw,dh);
    mctx.globalCompositeOperation='source-over';
   }
   bctx.drawImage(d.dimMask,0,0,dw,dh);
   bctx.globalCompositeOperation='source-in';
   bctx.fillStyle=`rgba(0,0,0,${factor})`;
   bctx.fillRect(0,0,dw,dh);
   bctx.globalCompositeOperation='source-over';
  }
  if(hasDayGlow){
   mctx.globalCompositeOperation='source-over';mctx.globalAlpha=1;mctx.clearRect(0,0,dw,dh);
   for(const row of d.rows)if(row.node.dataset.lightState==='on'&&row.node.dataset.tint!=='on')mctx.drawImage(row.img,0,0,dw,dh);
   mctx.globalCompositeOperation='source-in';mctx.fillStyle='#ffe6a8';mctx.fillRect(0,0,dw,dh);
   mctx.globalCompositeOperation='source-over';
   bctx.globalAlpha=.08;bctx.drawImage(d.dimMask,0,0,dw,dh);bctx.globalAlpha=1;
  }
 }
 d.dimActive=genieSwapBuf(d.dimBuf,d.dimActive,'data-genie-dim',instant);
}
function genieDrawLit(d,instant){
 const seq=++d.litSeq;
 const lw=d.lw, lh=d.lh, litAlpha=d.litAlpha;
 litAlpha.fill(0);
 let anyOn=false;
 const rgbRows=[];
 for(const row of d.rows){
  if(row.node.dataset.lightState!=='on')continue;
  const lvRaw=parseFloat(row.node.style.getPropertyValue('--gc-level'));
  const level=Number.isFinite(lvRaw)?Math.max(0,Math.min(1,lvRaw)):1;
  if(level<=0)continue;
  const m=row.litMask;
  if(m&&m.x1>=m.x0){
   const bw=m.x1-m.x0+1, ma=m.alpha;
   for(let y=m.y0;y<=m.y1;y++){
    const dstRow=y*lw, srcRow=(y-m.y0)*bw;
    for(let x=m.x0;x<=m.x1;x++){
     const raw=ma[srcRow+(x-m.x0)];
     if(!raw)continue;
     const a=Math.round(raw*level);
     if(a>0){
      anyOn=true;
      const idx=dstRow+x;
      if(a>litAlpha[idx])litAlpha[idx]=a;
     }
    }
   }
   if(row.node.dataset.tint==='on'){
    const rgb=genieParseRgb(row.node.style.getPropertyValue('--gc-tint'));
    if(rgb)rgbRows.push({mask:m,rgb,level});
   }
  }
 }
 if(!anyOn){
  const front=d.litBuf[d.litActive], back=d.litBuf[1-d.litActive];
  if(instant){
   front.style.transition='none';back.style.transition='none';
   front.style.opacity='0';back.style.opacity='0';
   void front.offsetWidth;
   front.style.transition='';back.style.transition='';
  }else{
   front.style.transition='';back.style.transition='';
   front.style.opacity='0';back.style.opacity='0';
  }
  return;
 }
 const out=d.litOutput.data, day=d.dayPixels, total=lw*lh;
 for(let i=0;i<total;i++){
  const a=litAlpha[i], p=i<<2;
  if(a===0){
   out[p]=0;out[p+1]=0;out[p+2]=0;out[p+3]=0;
  }else{
   out[p]=day[p];out[p+1]=day[p+1];out[p+2]=day[p+2];out[p+3]=a;
  }
 }
 for(const {mask:m,rgb:[tr,tg,tb],level} of rgbRows){
  const bw=m.x1-m.x0+1, ma=m.alpha, k=.18*level/255;
  for(let y=m.y0;y<=m.y1;y++){
   const dstRow=y*lw, srcRow=(y-m.y0)*bw;
   for(let x=m.x0;x<=m.x1;x++){
    const raw=ma[srcRow+(x-m.x0)];
    if(!raw)continue;
    const p=(dstRow+x)<<2;
    if(!out[p+3])continue;
    const t=raw*k, inv=1-t;
    out[p]=Math.round(out[p]*inv+tr*t);
    out[p+1]=Math.round(out[p+1]*inv+tg*t);
    out[p+2]=Math.round(out[p+2]*inv+tb*t);
   }
  }
 }
 d.litWorkCtx.putImageData(d.litOutput,0,0);
 const finish=(src,isObjectUrl)=>{
  if(seq!==d.litSeq||!d.layer.isConnected||GENIE_DIM_LAYER.get(d.layer)!==d){
   if(isObjectUrl)URL.revokeObjectURL(src);
   return;
  }
  const nextIdx=1-d.litActive, back=d.litBuf[nextIdx];
  const prevUrl=d.litUrls[nextIdx];
  if(prevUrl)URL.revokeObjectURL(prevUrl);
  d.litUrls[nextIdx]=isObjectUrl?src:null;
  back.src=src;
  const swap=()=>{
   if(seq!==d.litSeq||!d.layer.isConnected||GENIE_DIM_LAYER.get(d.layer)!==d)return;
   if(!instant){back.style.transition='none';back.style.opacity='0';}
   d.litActive=genieSwapBuf(d.litBuf,d.litActive,'data-genie-lit',instant);
  };
  if(typeof back.decode==='function')back.decode().catch(()=>{}).then(swap);
  else swap();
 };
 if(typeof d.litWork.toBlob==='function'){
  d.litWork.toBlob(blob=>{
   if(blob){finish(URL.createObjectURL(blob),true);return;}
   d.litWork.toBlob(pngBlob=>{
    if(pngBlob)finish(URL.createObjectURL(pngBlob),true);
    else finish(d.litWork.toDataURL('image/png'),false);
   },'image/png');
  },'image/webp',0.92);
 }else{
  finish(d.litWork.toDataURL('image/png'),false);
 }
}
function genieCleanup(layer,prev){
 if(!prev)return;
 prev.litSeq=(prev.litSeq||0)+1;
 for(const c of prev.dimBuf)c.remove();
 if(prev.litBuf)for(const c of prev.litBuf)c.remove();
 if(prev.litUrls){
  for(let i=0;i<prev.litUrls.length;i++){
   if(prev.litUrls[i]){URL.revokeObjectURL(prev.litUrls[i]);prev.litUrls[i]=null;}
  }
 }
 layer.removeAttribute('data-shadow-ready');layer.removeAttribute('data-lit-ready');
}
function genieShadows(layer,daySrc=null){
 const nodes=[...layer.children].filter(n=>n._genieMaskAsset);
 const previous=GENIE_DIM_LAYER.get(layer);
 if(!nodes.length){genieCleanup(layer,previous);GENIE_DIM_LAYER.delete(layer);return;}
 if(previous&&previous.daySrc===daySrc&&nodes.length===previous.rows.length&&nodes.every((n,i)=>n===previous.rows[i].node&&n._genieMaskAsset===previous.rows[i].src)){
  if(!previous.ready)return;
  const states=genieStateKey(layer,nodes);if(states===previous.states)return;
  previous.states=states;
  const ambient=genieShadeAmbient(layer), instant=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(ambient==='night'){if(previous.litReady)genieDrawLit(previous,instant);return;}
  previous.litSeq=(previous.litSeq||0)+1;
  genieDrawDim(previous,instant);return;
 }
 genieCleanup(layer,previous);
 const makeBuf=(w,h,attr)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.setAttribute(attr,'');c.setAttribute('aria-hidden','true');return c;};
 const makeImgBuf=attr=>{const img=document.createElement('img');img.setAttribute(attr,'');img.alt='';img.setAttribute('aria-hidden','true');img.draggable=false;img.setAttribute('draggable','false');return img;};
 const rows=nodes.map(node=>({node,src:node._genieMaskAsset}));
 const d={layer,rows,daySrc,dimBuf:[],dimCtx:[],dimActive:0,litBuf:null,litUrls:[null,null],litActive:0,litSeq:0,ready:false,litReady:false};
 GENIE_DIM_LAYER.set(layer,d);
 const build=async()=>{
  const masks=new Map();let width=0,height=0;
  for(const {src} of rows){
   if(masks.has(src))continue;
   const image=await genieDecodeMask(src);
   if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
   if(!width){
    const scale=Math.max(1,480/Math.max(image.naturalWidth,image.naturalHeight));
    width=Math.min(GENIE_DIM_LIMIT,Math.round(image.naturalWidth*scale));
    height=Math.min(GENIE_DIM_LIMIT,Math.round(image.naturalHeight*scale));
    if(!width||!height)return;
   }
   masks.set(src,image);
  }
  for(const row of rows)row.img=masks.get(row.src);
  const dimMask=document.createElement('canvas');dimMask.width=width;dimMask.height=height;
  const dimMaskCtx=dimMask.getContext('2d');
  const d0=makeBuf(width,height,'data-genie-dim-buf'), d1=makeBuf(width,height,'data-genie-dim-buf');
  const dc0=d0.getContext('2d'), dc1=d1.getContext('2d');
  if(!dimMaskCtx||!dc0||!dc1)return;
  d.dimMask=dimMask;d.dimMaskCtx=dimMaskCtx;d.dimBuf=[d0,d1];d.dimCtx=[dc0,dc1];d.dimActive=0;d.ready=true;
  d0.setAttribute('data-genie-dim','');
  layer.prepend(d0,d1);layer.setAttribute('data-shadow-ready','');
  if(daySrc){
   try{
    const dayImg=await genieDecodeMask(daySrc);
    if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
    if(dayImg.naturalWidth>0&&dayImg.naturalHeight>0){
     const lw=Math.max(1,Math.min(GENIE_LIT_LIMIT,dayImg.naturalWidth));
     const lh=Math.max(1,Math.round(dayImg.naturalHeight*(lw/dayImg.naturalWidth)));
     const litWork=document.createElement('canvas');litWork.width=lw;litWork.height=lh;
     const litWorkCtx=litWork.getContext('2d',{willReadFrequently:true});
     const scratch=document.createElement('canvas');scratch.width=lw;scratch.height=lh;
     const sctx=scratch.getContext('2d',{willReadFrequently:true});
     if(litWorkCtx&&sctx){
      litWorkCtx.drawImage(dayImg,0,0,lw,lh);
      litWorkCtx.fillStyle='rgba(255,210,122,0.10)';
      litWorkCtx.fillRect(0,0,lw,lh);
      const dayPixels=new Uint8ClampedArray(litWorkCtx.getImageData(0,0,lw,lh).data);
      const litMasks=new Map();
      for(const [src,img] of masks){
       sctx.clearRect(0,0,lw,lh);
       sctx.drawImage(img,0,0,lw,lh);
       const data=sctx.getImageData(0,0,lw,lh).data;
       let x0=lw,y0=lh,x1=-1,y1=-1;
       for(let y=0;y<lh;y++){
        const rowOff=y*lw;
        for(let x=0;x<lw;x++){
         if(data[(rowOff+x)*4+3]>0){
          if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
         }
        }
       }
       let alpha;
       if(x1>=x0){
        const bw=x1-x0+1, bh=y1-y0+1;
        alpha=new Uint8Array(bw*bh);
        for(let y=y0;y<=y1;y++){
         const srcRow=y*lw, dstRow=(y-y0)*bw;
         for(let x=x0;x<=x1;x++)alpha[dstRow+(x-x0)]=data[(srcRow+x)*4+3];
        }
       }else{
        alpha=new Uint8Array(0);
       }
       litMasks.set(src,{alpha,x0,y0,x1,y1});
      }
      for(const row of rows)row.litMask=litMasks.get(row.src);
      const l0=makeImgBuf('data-genie-lit-buf'), l1=makeImgBuf('data-genie-lit-buf');
      d.lw=lw;d.lh=lh;d.litWork=litWork;d.litWorkCtx=litWorkCtx;
      d.dayPixels=dayPixels;d.litOutput=litWorkCtx.createImageData(lw,lh);d.litAlpha=new Uint8Array(lw*lh);
      d.litBuf=[l0,l1];d.litUrls=[null,null];d.litActive=0;d.litReady=true;
      l0.setAttribute('data-genie-lit','');
      d1.after(l0,l1);layer.setAttribute('data-lit-ready','');
     }
    }
   }catch{ /* Keep CSS night reveal fallback if day image cannot be decoded on Canvas. */ }
  }
  if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
  d.states=genieStateKey(layer,nodes);
  if(genieShadeAmbient(layer)==='night'&&d.litReady)genieDrawLit(d,true);
  else genieDrawDim(d,true);
 };
 build().catch(()=>{ /* Keep the existing CSS shade if Canvas or a mask cannot be read. */ });
}
