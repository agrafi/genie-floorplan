// Keep the existing footprint of each local mask. In a crossing, shade only once
// and let a known lit region uncover the pixels it covers. Unknown is neutral.
// Keep the existing optional RGB tint separate.
const GENIE_DIM_LAYER=new WeakMap(), GENIE_SHADE_TIME=350, GENIE_SHADE_LIMIT=640, GENIE_LIT_LIMIT=1280;
const genieDecodeMask=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
function genieReadMask(img,context,width,height){
 context.clearRect(0,0,width,height);context.drawImage(img,0,0,width,height);
 const rgba=context.getImageData(0,0,width,height).data;let l=width,r=0,t=height,b=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(rgba[(y*width+x)*4+3]){l=Math.min(x,l);r=Math.max(x+1,r);t=Math.min(y,t);b=Math.max(y+1,b);}
 const alpha=new Uint8Array(Math.max(0,r-l)*Math.max(0,b-t));
 for(let y=t,i=0;y<b;y++)for(let x=l;x<r;x++)alpha[i++]=rgba[(y*width+x)*4+3];
 return {l,r,t,b,alpha};
}
function genieShadeEase(x){ // CSS ease: cubic-bezier(.25,.1,.25,1)
 let lo=0,hi=1,t=x;
 for(let n=0;n<10;n++){const u=1-t,px=.75*u*t+t*t*t;if(px<x)lo=t;else hi=t;t=(lo+hi)/2;}
 const u=1-t;return .3*u*u*t+3*u*t*t+t*t*t;
}
function genieShadeAmbient(layer){
 return layer.dataset.gcAmbient||layer.closest?.('[data-gc-ambient]')?.dataset.gcAmbient||'default';
}
function genieStateKey(layer,nodes){
 return genieShadeAmbient(layer)+'|'+nodes.map(n=>n.dataset.lightState+':'+(n.style.getPropertyValue('--gc-level')||'')).join(',');
}
function genieComposeShade(d){
 const w=d.output.width,dark=new Uint8Array(w*d.output.height),lit=d.lit;lit.fill(0);let hasDark=false,hasLit=false;
 const ambient=genieShadeAmbient(d.layer);
 const factor=ambient==='night'?0:ambient==='day'?.16:.5;
 if(!factor)return dark;
 for(const row of d.rows){
  const state=row.node.dataset.lightState;if(state!=='off'&&state!=='on')continue;
  const on=state==='on',target=on?lit:dark,{l,r,t,b,alpha}=row.mask;
  if(on)hasLit=true;else hasDark=true;
  for(let y=t,i=0;y<b;y++)for(let x=l,k=y*w+l;x<r;x++,k++,i++)if(alpha[i]>target[k])target[k]=alpha[i];
 }
 if(hasDark)for(let i=0;i<dark.length;i++)if(dark[i])dark[i]=Math.round(dark[i]*factor*(hasLit?1-lit[i]/255:1));
 return dark;
}
function genieComposeLit(d){
 const w=d.output.width,lit=new Uint8Array(w*d.output.height);
 for(const row of d.rows){
  if(row.node.dataset.lightState!=='on')continue;
  const lvRaw=parseFloat(row.node.style.getPropertyValue('--gc-level'));
  const level=Number.isFinite(lvRaw)?Math.max(0,Math.min(1,lvRaw)):1;
  const {l,r,t,b,alpha}=row.mask;
  for(let y=t,i=0;y<b;y++)for(let x=l,k=y*w+l;x<r;x++,k++,i++){
   const a=Math.round(alpha[i]*level);
   if(a>lit[k])lit[k]=a;
  }
 }
 return lit;
}
function genieShadeDraw(d,now){
 d.frame=0;if(!d.layer.isConnected||GENIE_DIM_LAYER.get(d.layer)!==d||!d.ready)return;
 const p=(now-d.start)/GENIE_SHADE_TIME,mix=d.from===null||p>=1?1:p<=0?0:genieShadeEase(p),rgba=d.output.data;
 for(let i=0,k=3;i<d.to.length;i++,k+=4){
  rgba[k]=mix===1?d.to[i]:Math.round(d.from[i]+(d.to[i]-d.from[i])*mix);
 }
 d.ctx.putImageData(d.output,0,0);
 if(mix<1)d.frame=requestAnimationFrame(t=>genieShadeDraw(d,t));else d.from=null;
}
function genieLitDraw(d,now){
 d.litFrame=0;if(!d.layer.isConnected||GENIE_DIM_LAYER.get(d.layer)!==d||!d.litReady)return;
 const p=(now-d.litStart)/GENIE_SHADE_TIME,mix=d.litFrom===null||p>=1?1:p<=0?0:genieShadeEase(p),rgba=d.litOutput.data;
 let any=false;
 for(let i=0,k=3;i<d.litTo.length;i++,k+=4){
  const raw=mix===1?d.litTo[i]:Math.round(d.litFrom[i]+(d.litTo[i]-d.litFrom[i])*mix);
  // Clamp sub-threshold alpha (1..5) to 0 to avoid premultiplied-alpha white fringe on mobile/Mali GPUs.
  const a=raw<6?0:raw;
  rgba[k]=a;if(a)any=true;
 }
 const lctx=d.litCtx, wctx=d.litWorkCtx, lw=d.litCanvas.width, lh=d.litCanvas.height;
 lctx.clearRect(0,0,lw,lh);
 if(any){
  d.litMaskCtx.putImageData(d.litOutput,0,0);
  wctx.globalCompositeOperation='copy';
  wctx.drawImage(d.dayTinted,0,0,lw,lh);
  wctx.globalCompositeOperation='destination-in';
  wctx.drawImage(d.litMaskCanvas,0,0,lw,lh);
  wctx.globalCompositeOperation='source-over';
  lctx.drawImage(d.litWorkCanvas,0,0,lw,lh);
 }
 if(mix<1)d.litFrame=requestAnimationFrame(t=>genieLitDraw(d,t));else d.litFrom=null;
}
function genieShadows(layer,daySrc=null){
 const nodes=[...layer.children].filter(n=>n._genieMaskAsset);
 const previous=GENIE_DIM_LAYER.get(layer);
 if(!nodes.length){
  if(previous){cancelAnimationFrame(previous.frame);cancelAnimationFrame(previous.litFrame);previous.canvas.remove();previous.litCanvas?.remove();GENIE_DIM_LAYER.delete(layer);layer.removeAttribute('data-shadow-ready');layer.removeAttribute('data-lit-ready');}
  return;
 }
 if(previous&&previous.daySrc===daySrc&&nodes.length===previous.rows.length&&nodes.every((n,i)=>n===previous.rows[i].node&&n._genieMaskAsset===previous.rows[i].src)){
  if(!previous.ready)return;
  const states=genieStateKey(layer,nodes);if(states===previous.states)return;
  previous.states=states;
  const ambient=genieShadeAmbient(layer), now=performance.now(), instant=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(ambient==='night'){
   cancelAnimationFrame(previous.frame);
   if(!previous.litReady)return;
   const to=genieComposeLit(previous);if(previous.litTo&&to.every((a,i)=>a===previous.litTo[i]))return;
   cancelAnimationFrame(previous.litFrame);
   previous.litFrom=instant||!previous.litTo?null:Uint8Array.from(to,(_,i)=>previous.litOutput.data[i*4+3]);
   previous.litTo=to;previous.litStart=now;genieLitDraw(previous,now);return;
  }
  cancelAnimationFrame(previous.litFrame);
  const to=genieComposeShade(previous);if(previous.to&&to.every((a,i)=>a===previous.to[i]))return;
  cancelAnimationFrame(previous.frame);
  // Fade between resolved layers, not between room masks. A still-lit crossing
  // does not blink when its two lights swap states in one HA update.
  previous.from=instant||!previous.to?null:Uint8Array.from(to,(_,i)=>previous.output.data[i*4+3]);
  previous.to=to;previous.start=now;genieShadeDraw(previous,now);return;
 }
 if(previous){cancelAnimationFrame(previous.frame);cancelAnimationFrame(previous.litFrame);previous.canvas.remove();previous.litCanvas?.remove();}
 layer.removeAttribute('data-shadow-ready');layer.removeAttribute('data-lit-ready');
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),scratch=document.createElement('canvas'),read=scratch.getContext('2d',{willReadFrequently:true});
 if(!ctx||!read)return;
 canvas.dataset.genieDim='';canvas.setAttribute('aria-hidden','true');
 const rows=nodes.map(node=>({node,src:node._genieMaskAsset}));
 const d={layer,canvas,ctx,rows,daySrc,ready:false,litReady:false,frame:0,litFrame:0};GENIE_DIM_LAYER.set(layer,d);
 const build=async()=>{
  const masks=new Map();let width=0,height=0;
  for(const {src} of rows){
   if(masks.has(src))continue;
   // Decode one data URL at a time so large compressed imports do not all expand in memory.
   const image=await genieDecodeMask(src);
   if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
   if(!width){
    const scale=Math.max(1,480/Math.max(image.naturalWidth,image.naturalHeight));
    width=Math.min(GENIE_SHADE_LIMIT,Math.round(image.naturalWidth*scale));height=Math.min(GENIE_SHADE_LIMIT,Math.round(image.naturalHeight*scale));
    if(!width||!height)return;
    scratch.width=canvas.width=width;scratch.height=canvas.height=height;
   }
   masks.set(src,genieReadMask(image,read,width,height));
  }
  scratch.width=scratch.height=0;
  for(const row of rows)row.mask=masks.get(row.src);
  d.output=ctx.createImageData(width,height);d.lit=new Uint8Array(width*height);
  d.ready=true;
  layer.prepend(canvas);layer.setAttribute('data-shadow-ready','');
  if(daySrc){
   try{
    const dayImg=await genieDecodeMask(daySrc);
    if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
    const litCanvas=document.createElement('canvas'), litCtx=litCanvas.getContext('2d');
    const litWorkCanvas=document.createElement('canvas'), litWorkCtx=litWorkCanvas.getContext('2d');
    const dayTinted=document.createElement('canvas'), dayTintCtx=dayTinted.getContext('2d');
    const litMaskCanvas=document.createElement('canvas'), litMaskCtx=litMaskCanvas.getContext('2d');
    if(litCtx&&litWorkCtx&&dayTintCtx&&litMaskCtx){
     const lScale=Math.min(1,GENIE_LIT_LIMIT/Math.max(dayImg.naturalWidth,dayImg.naturalHeight));
     const lw=Math.max(1,Math.round(dayImg.naturalWidth*lScale));
     const lh=Math.max(1,Math.round(dayImg.naturalHeight*lScale));
     litCanvas.width=litWorkCanvas.width=dayTinted.width=lw;
     litCanvas.height=litWorkCanvas.height=dayTinted.height=lh;
     // Pre-bake warm tint once offscreen to avoid per-frame source-atop premultiplied-alpha edge artifacts.
     dayTintCtx.drawImage(dayImg,0,0,lw,lh);
     dayTintCtx.fillStyle='rgba(255,210,122,0.10)';
     dayTintCtx.fillRect(0,0,lw,lh);
     litCanvas.dataset.genieLit='';litCanvas.setAttribute('aria-hidden','true');
     litMaskCanvas.width=width;litMaskCanvas.height=height;
     d.dayTinted=dayTinted;d.litCanvas=litCanvas;d.litCtx=litCtx;d.litWorkCanvas=litWorkCanvas;d.litWorkCtx=litWorkCtx;d.litMaskCanvas=litMaskCanvas;d.litMaskCtx=litMaskCtx;
     d.litOutput=litMaskCtx.createImageData(width,height);d.litReady=true;
     canvas.after(litCanvas);layer.setAttribute('data-lit-ready','');
    }
   }catch{ /* Keep CSS night reveal fallback if day image cannot be decoded on Canvas. */ }
  }
  if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
  d.states=genieStateKey(layer,nodes);
  const ambient=genieShadeAmbient(layer), now=performance.now();
  if(ambient==='night'&&d.litReady){
   d.litFrom=null;d.litTo=genieComposeLit(d);d.litStart=0;genieLitDraw(d,now);
  }else{
   d.from=null;d.to=genieComposeShade(d);d.start=0;genieShadeDraw(d,now);
  }
 };
 build().catch(()=>{ /* Keep the existing CSS shade if Canvas or a mask cannot be read. */ });
}
