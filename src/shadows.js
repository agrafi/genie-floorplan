// Keep the existing footprint of each local mask. In a crossing, shade only once
// and let a known lit region uncover the pixels it covers. Unknown is neutral.
// Single resolved-layer canvas per mode avoids double-buffer brightening or dipping.
const GENIE_DIM_LAYER=new WeakMap(), GENIE_SHADE_TIME=350, GENIE_SHADE_LIMIT=800;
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
 const w=d.output.width,dark=new Uint8Array(w*d.output.height),ambient=genieShadeAmbient(d.layer);
 const factor=ambient==='night'?0:ambient==='day'?.16:.5;
 if(!factor)return dark;
 const lit=d.lit;lit.fill(0);let hasDark=false,hasLit=false;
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
 const w=d.output.width,alphaOut=new Uint8Array(w*d.output.height);
 if(genieShadeAmbient(d.layer)!=='night')return alphaOut;
 for(const row of d.rows){
  if(row.node.dataset.lightState!=='on')continue;
  const lvRaw=parseFloat(row.node.style.getPropertyValue('--gc-level'));
  const level=Number.isFinite(lvRaw)?Math.max(0,Math.min(1,lvRaw)):1;
  const {l,r,t,b,alpha}=row.mask;
  for(let y=t,i=0;y<b;y++)for(let x=l,k=y*w+l;x<r;x++,k++,i++){
   const v=Math.round(alpha[i]*level);if(v>alphaOut[k])alphaOut[k]=v;
  }
 }
 return alphaOut;
}
function genieShadeDraw(d,now){
 d.frame=0;if(!d.layer.isConnected||GENIE_DIM_LAYER.get(d.layer)!==d||!d.ready)return;
 const p=(now-d.start)/GENIE_SHADE_TIME,mix=d.from===null||p>=1?1:p<=0?0:genieShadeEase(p),rgba=d.output.data;
 let shaded=false;
 for(let i=0,k=3;i<d.to.length;i++,k+=4){
  const a=mix===1?d.to[i]:Math.round(d.from[i]+(d.to[i]-d.from[i])*mix);rgba[k]=a;if(a)shaded=true;
 }
 if(shaded||!d.canvas.hidden)d.ctx.putImageData(d.output,0,0);d.canvas.hidden=!shaded;
 if(mix<1)d.frame=requestAnimationFrame(t=>genieShadeDraw(d,t));else d.from=null;
}
function genieLitDraw(d,now){
 d.litFrame=0;if(!d.layer.isConnected||GENIE_DIM_LAYER.get(d.layer)!==d||!d.litReady)return;
 const p=(now-d.litStart)/GENIE_SHADE_TIME,mix=d.litFrom===null||p>=1?1:p<=0?0:genieShadeEase(p),rgba=d.litOutput.data,src=d.dayPixels;
 let lit=false;
 for(let i=0,k=0;i<d.litTo.length;i++,k+=4){
  const a=mix===1?d.litTo[i]:Math.round(d.litFrom[i]+(d.litTo[i]-d.litFrom[i])*mix);
  if(a){rgba[k]=src[k];rgba[k+1]=src[k+1];rgba[k+2]=src[k+2];rgba[k+3]=a;lit=true;}
  else if(rgba[k+3]){rgba[k]=0;rgba[k+1]=0;rgba[k+2]=0;rgba[k+3]=0;}
 }
 if(lit||!d.litCanvas.hidden)d.litCtx.putImageData(d.litOutput,0,0);d.litCanvas.hidden=!lit;
 if(mix<1)d.litFrame=requestAnimationFrame(t=>genieLitDraw(d,t));else d.litFrom=null;
}
function genieCleanup(layer,prev){
 if(!prev)return;
 cancelAnimationFrame(prev.frame);cancelAnimationFrame(prev.litFrame);
 prev.canvas.remove();prev.litCanvas?.remove();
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
  const now=performance.now(),instant=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const to=genieComposeShade(previous);
  if(!to.every((a,i)=>a===previous.to[i])){
   cancelAnimationFrame(previous.frame);
   previous.from=instant?null:Uint8Array.from(to,(_,i)=>previous.output.data[i*4+3]);
   previous.to=to;previous.start=now;genieShadeDraw(previous,now);
  }
  if(previous.litReady){
   const litTo=genieComposeLit(previous);
   if(!litTo.every((a,i)=>a===previous.litTo[i])){
    cancelAnimationFrame(previous.litFrame);
    previous.litFrom=instant?null:Uint8Array.from(litTo,(_,i)=>previous.litOutput.data[i*4+3]);
    previous.litTo=litTo;previous.litStart=now;genieLitDraw(previous,now);
   }
  }
  return;
 }
 genieCleanup(layer,previous);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true}),scratch=document.createElement('canvas'),read=scratch.getContext('2d',{willReadFrequently:true});
 if(!ctx||!read)return;
 canvas.dataset.genieDim='';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
 const rows=nodes.map(node=>({node,src:node._genieMaskAsset}));
 const d={layer,canvas,ctx,rows,daySrc,ready:false,litReady:false,frame:0,litFrame:0};GENIE_DIM_LAYER.set(layer,d);
 const build=async()=>{
  const masks=new Map();let width=0,height=0;
  for(const {src} of rows){
   if(masks.has(src))continue;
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
  d.output=ctx.createImageData(width,height);d.lit=new Uint8Array(width*height);d.states=genieStateKey(layer,nodes);
  d.from=null;d.to=genieComposeShade(d);d.start=0;d.ready=true;
  layer.prepend(canvas);layer.setAttribute('data-shadow-ready','');genieShadeDraw(d,performance.now());
  if(daySrc){
   try{
    const dayImg=await genieDecodeMask(daySrc);
    if(GENIE_DIM_LAYER.get(layer)!==d||!layer.isConnected)return;
    const litCanvas=document.createElement('canvas'),litCtx=litCanvas.getContext('2d',{willReadFrequently:true});
    if(litCtx){
     litCanvas.width=width;litCanvas.height=height;
     litCtx.drawImage(dayImg,0,0,width,height);
     litCtx.fillStyle='rgba(255,210,122,0.10)';litCtx.fillRect(0,0,width,height);
     const litOutput=litCtx.getImageData(0,0,width,height), dayPixels=new Uint8ClampedArray(litOutput.data);
     litOutput.data.fill(0);litCtx.putImageData(litOutput,0,0);
     litCanvas.dataset.genieLit='';litCanvas.setAttribute('aria-hidden','true');litCanvas.hidden=true;
     d.litCanvas=litCanvas;d.litCtx=litCtx;d.litOutput=litOutput;d.dayPixels=dayPixels;
     d.litFrom=null;d.litTo=genieComposeLit(d);d.litStart=0;d.litReady=true;
     canvas.after(litCanvas);layer.setAttribute('data-lit-ready','');genieLitDraw(d,performance.now());
    }
   }catch{ /* Keep CSS night reveal fallback if day image cannot be decoded on Canvas. */ }
  }
 };
 build().catch(()=>{ /* Keep the existing CSS shade if Canvas or a mask cannot be read. */ });
}
