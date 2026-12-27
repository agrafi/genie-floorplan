// Double-buffered GPU canvas compositor with hardware CSS opacity cross-fade.
// Keep the existing footprint of each local mask: in a crossing, shade only once
// and let a known lit region uncover the pixels it covers. Unknown is neutral.
// Zero getImageData/putImageData and zero per-frame JS pixel loops.
const GENIE_DIM_LAYER=new WeakMap(), GENIE_DIM_LIMIT=800, GENIE_LIT_LIMIT=1280;
const genieDecodeMask=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
function genieShadeAmbient(layer){
 return layer.dataset.gcAmbient||layer.closest?.('[data-gc-ambient]')?.dataset.gcAmbient||'default';
}
function genieStateKey(layer,nodes){
 return genieShadeAmbient(layer)+'|'+nodes.map(n=>n.dataset.lightState+':'+(n.style.getPropertyValue('--gc-level')||'')+':'+(n.dataset.tint==='on'?n.style.getPropertyValue('--gc-tint'):'')).join(',');
}
function genieSwapBuf(d,bufs,activeIdx,attr,instant,mode='cross'){
 const nextIdx=1-activeIdx, front=bufs[activeIdx], back=bufs[nextIdx], tKey=attr+'Timer';
 clearTimeout(d[tKey]);
 front.removeAttribute(attr);back.setAttribute(attr,'');
 if(instant){
  back.style.zIndex='2';front.style.zIndex='1';
  back.style.transition='none';front.style.transition='none';
  back.style.opacity='1';front.style.opacity='0';
  void back.offsetWidth;
  back.style.transition='';front.style.transition='';
 }else if(mode==='in'){
  // New buffer is a superset of front: fade back in over opaque front so unchanged lit rooms never dip.
  front.style.transition='none';front.style.opacity='1';front.style.zIndex='1';
  back.style.transition='none';back.style.opacity='0';back.style.zIndex='2';
  void back.offsetWidth;
  front.style.transition='';back.style.transition='';
  back.style.opacity='1';
  d[tKey]=setTimeout(()=>{front.style.transition='none';front.style.opacity='0';void front.offsetWidth;front.style.transition='';},380);
 }else if(mode==='out'){
  // Front is a superset of back: reveal opaque back underneath and fade front out cleanly.
  back.style.transition='none';back.style.opacity='1';back.style.zIndex='1';
  front.style.transition='none';front.style.opacity='1';front.style.zIndex='2';
  void front.offsetWidth;
  back.style.transition='';front.style.transition='';
  front.style.opacity='0';
 }else{
  back.style.zIndex='2';front.style.zIndex='1';
  back.style.transition='none';back.style.opacity='0';
  void back.offsetWidth;
  back.style.transition='';front.style.transition='';
  back.style.opacity='1';front.style.opacity='0';
 }
 return nextIdx;
}
function genieDrawDim(d,instant){
 const nextIdx=1-d.dimActive, back=d.dimBuf[nextIdx], bctx=d.dimCtx[nextIdx], dw=back.width, dh=back.height;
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
 d.dimActive=genieSwapBuf(d,d.dimBuf,d.dimActive,'data-genie-dim',instant,'cross');
}
function genieDrawLit(d,instant){
 const nextIdx=1-d.litActive, back=d.litBuf[nextIdx], bctx=d.litCtx[nextIdx], lw=back.width, lh=back.height;
 const mctx=d.litMaskCtx;
 mctx.globalCompositeOperation='source-over';mctx.globalAlpha=1;mctx.clearRect(0,0,lw,lh);
 let anyOn=false;
 const rgbRows=[], curLevels=[];
 for(const row of d.rows){
  if(row.node.dataset.lightState!=='on'){curLevels.push({lv:0,tint:''});continue;}
  anyOn=true;
  const lvRaw=parseFloat(row.node.style.getPropertyValue('--gc-level'));
  const level=Number.isFinite(lvRaw)?Math.max(0,Math.min(1,lvRaw)):1;
  mctx.globalAlpha=level;mctx.drawImage(row.img,0,0,lw,lh);
  let tint='';
  if(row.node.dataset.tint==='on'){
   tint=row.node.style.getPropertyValue('--gc-tint')||'';
   if(tint)rgbRows.push({img:row.img,tint,level});
  }
  curLevels.push({lv:level,tint});
 }
 const prev=d.prevLitLevels;
 let mode='cross';
 if(prev&&prev.length===curLevels.length){
  let grew=false, shrank=false;
  for(let i=0;i<curLevels.length;i++){
   if(curLevels[i].lv>prev[i].lv||(curLevels[i].lv>0&&curLevels[i].tint!==prev[i].tint))grew=true;
   if(curLevels[i].lv<prev[i].lv||(prev[i].lv>0&&curLevels[i].tint!==prev[i].tint))shrank=true;
  }
  mode=grew&&!shrank?'in':shrank&&!grew?'out':'cross';
 }
 d.prevLitLevels=curLevels;
 mctx.globalAlpha=1;
 bctx.globalCompositeOperation='source-over';bctx.globalAlpha=1;bctx.clearRect(0,0,lw,lh);
 if(anyOn){
  bctx.drawImage(d.dayTinted,0,0,lw,lh);
  if(rgbRows.length){
   if(!d.rgbTmp){d.rgbTmp=document.createElement('canvas');d.rgbTmp.width=lw;d.rgbTmp.height=lh;d.rgbTmpCtx=d.rgbTmp.getContext('2d');}
   const tctx=d.rgbTmpCtx;
   if(tctx){
    for(const {img,tint,level} of rgbRows){
     tctx.globalCompositeOperation='source-over';tctx.clearRect(0,0,lw,lh);tctx.drawImage(img,0,0,lw,lh);
     tctx.globalCompositeOperation='source-in';tctx.fillStyle=tint;tctx.fillRect(0,0,lw,lh);
     bctx.globalCompositeOperation='source-atop';bctx.globalAlpha=.18*level;bctx.drawImage(d.rgbTmp,0,0,lw,lh);
    }
    bctx.globalAlpha=1;
   }
  }
  bctx.globalCompositeOperation='destination-in';bctx.drawImage(d.litMask,0,0,lw,lh);
  bctx.globalCompositeOperation='source-over';
 }
 d.litActive=genieSwapBuf(d,d.litBuf,d.litActive,'data-genie-lit',instant,mode);
}
function genieCleanup(layer,prev){
 if(!prev)return;
 clearTimeout(prev['data-genie-dimTimer']);clearTimeout(prev['data-genie-litTimer']);
 for(const c of prev.dimBuf)c.remove();
 if(prev.litBuf)for(const c of prev.litBuf)c.remove();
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
  genieDrawDim(previous,instant);return;
 }
 genieCleanup(layer,previous);
 const makeBuf=(w,h,attr)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.setAttribute(attr,'');c.setAttribute('aria-hidden','true');return c;};
 const rows=nodes.map(node=>({node,src:node._genieMaskAsset}));
 const d={layer,rows,daySrc,dimBuf:[],dimCtx:[],dimActive:0,litBuf:null,litCtx:null,litActive:0,ready:false,litReady:false};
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
    const lScale=Math.min(1,GENIE_LIT_LIMIT/Math.max(dayImg.naturalWidth,dayImg.naturalHeight));
    const lw=Math.max(1,Math.round(dayImg.naturalWidth*lScale)), lh=Math.max(1,Math.round(dayImg.naturalHeight*lScale));
    const dayTinted=document.createElement('canvas');dayTinted.width=lw;dayTinted.height=lh;
    const dtCtx=dayTinted.getContext('2d');
    const litMask=document.createElement('canvas');litMask.width=lw;litMask.height=lh;
    const litMaskCtx=litMask.getContext('2d');
    const l0=makeBuf(lw,lh,'data-genie-lit-buf'), l1=makeBuf(lw,lh,'data-genie-lit-buf');
    const lc0=l0.getContext('2d'), lc1=l1.getContext('2d');
    if(dtCtx&&litMaskCtx&&lc0&&lc1){
     dtCtx.drawImage(dayImg,0,0,lw,lh);
     dtCtx.fillStyle='rgba(255,210,122,0.10)';
     dtCtx.fillRect(0,0,lw,lh);
     d.dayTinted=dayTinted;d.litMask=litMask;d.litMaskCtx=litMaskCtx;
     d.litBuf=[l0,l1];d.litCtx=[lc0,lc1];d.litActive=0;d.litReady=true;
     l0.setAttribute('data-genie-lit','');
     d1.after(l0,l1);layer.setAttribute('data-lit-ready','');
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
