// Compact Home Assistant card. The editor and legacy offline walkthrough keep their own presentation.
const GENIE_CARD_VERSION = '1.9.4';
const GENIE_AUDIO_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#fb923c'];
const GENIE_CARD_COPY = {
  he: {home:'מפת הבית', morning:'בוקר טוב', afternoon:'צהריים טובים', evening:'ערב טוב', night:'לילה טוב', connected:'מחובר', offline:'לא מחובר', lights:'תאורה ותריסים', climate:'מיזוג', media:'מדיה', utilities:'מערכות', options:'עוד', rooms:'כל החדרים', loose:'תריסים ללא מיקום', off:'כבוי', on:'דולק', absent:'לא זמין', open:'פתח', stop:'עצור', close:'סגור', dismiss:'סגור חלונית', position:'אחוז פתיחה',adjustPosition:'גרור מעלה לפתיחה',adjustCurtain:'גרור לפתיחת הווילון',positionUnknown:'אחוז הפתיחה לא ידוע', details:'פרטים נוספים',holdHelp:'לחיצה קצרה להדלקה או לכיבוי, לחיצה ארוכה לפרטים נוספים', empty:'אין פקדים זמינים לחדר הזה.', tools:'שליטה בתצוגה', floor:'בחירת קומה', level:'עוצמה', scenes:'תרחישים', lightsOn:'אורות דולקים', shuttersOpen:'תריסים פתוחים', unplaced:'לא הוגדר מיקום על המפה', shade:'תריס', unknown:'מצב לא ידוע', states:{open:'פתוח',closed:'סגור',opening:'נפתח',closing:'נסגר'}, failed:'הפעולה לא הצליחה', allHome:'כל הבית', zoomIn:'הגדלה', zoomOut:'הקטנה', zoomControls:'אזורי תצוגה וזום', audioGroup:'קבוצת שמע', audioJoined:'מחובר', audioAdd:'הוסף', audioLeave:'נתק אזור זה', audioJoinTo:'הצטרף ל־', audioMore:'שליטה מלאה / עוצמה', audioChoose:'בחר קבוצת שמע', audioJoinedToast:(room,leader)=>`${room} צורף ל־${leader}`, audioLeftToast:room=>`${room} נותק מהקבוצה`},
  en: {home:'Home floorplan', morning:'Good morning', afternoon:'Good afternoon', evening:'Good evening', night:'Good night', connected:'Connected', offline:'Offline', lights:'Lights and shades', climate:'Climate', media:'Media', utilities:'Systems', options:'More', rooms:'All rooms', loose:'Unplaced shades', off:'Off', on:'On', absent:'Unavailable', open:'Open', stop:'Stop', close:'Close', dismiss:'Dismiss panel', position:'Open position',adjustPosition:'Slide up to open',adjustCurtain:'Slide to open curtain',positionUnknown:'Open position unavailable', details:'More details',holdHelp:'Short press to toggle; hold for more options', empty:'No controls are available for this room.', tools:'Display controls', floor:'Choose floor', level:'Brightness', scenes:'Scenes', lightsOn:'Lights on', shuttersOpen:'Shades open', unplaced:'No map position set', shade:'Shade', unknown:'Unknown state', states:{open:'Open',closed:'Closed',opening:'Opening',closing:'Closing'}, failed:'The action failed', allHome:'Full', zoomIn:'Zoom in', zoomOut:'Zoom out', zoomControls:'Zoom and zones', audioGroup:'Audio group', audioJoined:'Connected', audioAdd:'Add', audioLeave:'Leave group', audioJoinTo:'Join ', audioMore:'More details', audioChoose:'Choose audio group', audioJoinedToast:(room,leader)=>`Joined ${room} to ${leader}`, audioLeftToast:room=>`Removed ${room} from group`},
};
const GENIE_QUICK_COPY={
 he:{title:'סצנות ותסריטים',more:'כל הפעולות',home:'חזרה לתפריט הבית',open:'פתוחים',openHint:'תריסים פתוחים לפחות חלקית, בכל הקומות'},
 en:{title:'Scenes and scripts',more:'All actions',home:'Back to Home Assistant home',open:'open',openHint:'Shades at least partly open across all floors'},
};
// Resolve legacy shortcuts without changing the saved bindings or action indices.
function genieShortcutIcon({name,icon}){
  const label=String(name).trim().toLowerCase();
  if(icon==='script'||icon==='scene'){
    if(/^(good morning|בוקר טוב)$/.test(label))return 'sun';
    if(/^(good night|לילה טוב)$/.test(label))return 'moon';
  }
  if(['shade','script','scene'].includes(icon)){
    if(/^(open (shades|blinds|shutters)|פתיחת תריסים)$/.test(label))return 'shadeOpen';
    if(/^(close (shades|blinds|shutters)|סגירת תריסים)$/.test(label))return 'shadeClosed';
  }
  return Object.hasOwn(GENIE_CARD_ICONS,icon)?icon:'scene';
}
const GENIE_CARD_ICONS = {
  sun:'<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon:'<path fill="currentColor" d="M10 3a9.2 9.2 0 1 0 11 11A8 8 0 0 1 10 3Z"/>',
  shadeOpen:'<path d="M4 21V4h16v17M4 8h16m-8 12v-9m-4 4 4-4 4 4"/>',
  shadeClosed:'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 8h16M4 12h16M4 16h16"/>',
  script:'<path d="M8 5v14l12-7L8 5Z"/>',
  fan:'<circle cx="12" cy="12" r="2"/><path d="M11 10C5 5 10 1 13 4c2 2 0 5-1 6m2 2c8-1 9 5 5 7-3 1-4-3-6-5m-2 0c-2 8-9 6-9 2 0-3 5-3 8-3"/>',
  switch:'<rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="15" cy="12" r="2.5"/>',
  device:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 12h6m-3-3v6"/>',
  sensor:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>',
  lock:'<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/>',
  camera:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  vacuum:'<circle cx="12" cy="12" r="8"/><path d="M8 15h8m-4-7v2"/>',
  light:'<path d="M8 14a6 6 0 1 1 8 0c-.8.7-1 1.5-1 2h-6c0-.5-.2-1.3-1-2Zm2 5h4m-3 2h2"/>',
  shade:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 8h16M4 12h16M4 16h16"/>',
  curtain:'<path d="M3 4h18M5 4v16c2-2 3-5 3-9V4m11 0v16c-2-2-3-5-3-9V4M5 12h3m8 0h3"/>',
  heat:'<path d="M3 20h18M7 16c-1.5-2 1.5-4 0-6s1.5-4 0-6m5 12c-1.5-2 1.5-4 0-6s1.5-4 0-6m5 12c-1.5-2 1.5-4 0-6s1.5-4 0-6"/>',
  water:'<path d="M12 3s6 6.8 6 11a6 6 0 1 1-12 0c0-4.2 6-11 6-11Zm-2 12a2.5 2.5 0 0 0 2.5 2.5"/>',
  gate:'<path d="M3 19V7l5 2v10m13 0V7l-5 2v10M8 13h8M3 19h18"/>',
  climate:'<path d="M3 8h12a2.5 2.5 0 1 0-2.5-2.5M3 12h17M3 16h10a2.5 2.5 0 1 1-2.5 2.5"/>',
  media:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8m-6-13 5 3-5 3z"/>',
  more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  coverUp:'<path d="M12 19V5m-6 6 6-6 6 6"/>',
  coverStop:'<rect x="7" y="7" width="10" height="10" rx="1" fill="currentColor" stroke="none"/>',
  coverDown:'<path d="M12 5v14m-6-6 6 6 6-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  scene:'<path d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z"/>',
  expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  shrink:'<path d="M3 9h6V3m12 6h-6V3M9 21v-6H3m12 6v-6h6"/>',
  floor:'<path d="m3 8 9-5 9 5-9 5-9-5zm0 5 9 5 9-5M3 18l9 5 9-5"/>',
};
const genieCardIcon = key => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GENIE_CARD_ICONS[key]}</svg>`;
const genieCardEsc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const genieCardLayout = `<main class="gc" aria-label="Genie Floorplan">
  <header class="gc-top"><div class="gc-identity"><strong id="gc-home"></strong><span id="gc-greeting"></span><span id="gc-day"></span><time id="gc-time"></time></div><div id="gc-live" class="gc-live"></div><div id="gc-categories" class="gc-categories"></div><button type="button" class="gc-more" id="gc-fullscreen" hidden></button><button type="button" class="gc-more" id="gc-more" data-open="menu" aria-haspopup="dialog">${genieCardIcon('more')}</button></header>
  <section id="gc-stage" class="gc-stage"><div id="gc-plane" class="gc-plane"><img id="art" alt=""><div class="gc-lights" id="gc-lights" aria-hidden="true"></div><div class="gc-lights" id="gc-effects" aria-hidden="true"></div><div class="gc-shutters" id="gc-shutters" aria-hidden="true"></div><div class="gc-targets" id="gc-targets"></div><div id="gc-player" hidden></div></div><nav id="gc-floors" class="gc-floors"></nav><div id="gc-zones" class="gc-zones" hidden></div></section>
  <footer class="gc-bottom" id="gc-bottom" hidden></footer>
  <dialog class="gc-dialog" id="gc-dialog" aria-labelledby="gc-dialog-label"><div class="gc-panel"><header><h2 id="gc-dialog-label"></h2><button type="button" id="gc-dismiss" data-dismiss>${genieCardIcon('close')}</button></header><div id="gc-panel-content"></div></div></dialog>
  <p id="gc-status" class="gc-status" role="status"></p></main><dialog id="gc-viewport" aria-label="Genie Floorplan"></dialog>`;

// Keep a short, device-local history. Never persist messages, URLs, stacks or entity data.
function genieDiagnostics(on,scope){
  const partition=genieDisplayKey(scope);
  const key=partition?.replace('genie.display.v1.','genie.diagnostics.v2.');
  const legacy='genie.diagnostics.v1:'+String(scope||'default');
  let rows=[],saved=true,connected,last=Date.now(),lastError=0;
  try{
    const data=JSON.parse(key?(localStorage.getItem(key)??localStorage.getItem(legacy)??'[]'):'[]');
    if(Array.isArray(data))rows=data.slice(-99).filter(r=>Array.isArray(r)&&Number.isFinite(r[0])&&typeof r[1]==='string'&&r[1].length<64);
  }catch{}
  function record(event){
    rows.push([Date.now(),event]);
    if(rows.length>100)rows.shift();
    if(!key){saved=false;return;}
    try{localStorage.setItem(key,JSON.stringify(rows));}catch{saved=false;}
  }
  const nav=performance.getEntriesByType?.('navigation')?.[0];
  const first=!window.__genieMapMounted;
  window.__genieMapMounted=true;
  record(first?(nav?.type==='reload'?'Page reload':'Page start'):'Map remounted');
  // Remove only this scope's legacy log after the first successful write.
  if(saved&&key){try{localStorage.removeItem(legacy);}catch{}}
  on(window,'pagehide',()=>record('Page hidden'));
  on(window,'pageshow',e=>{last=Date.now();if(e.persisted)record('Page restored');});
  on(document,'visibilitychange',()=>{last=Date.now();record(document.hidden?'Background':'Foreground');});
  for(const type of ['online','offline'])on(window,type,()=>record('Network '+type));
  function error(event){
    if(Date.now()-lastError<1000)return;
    lastError=Date.now();
    const name=event.error?.name;
    const kind=['TypeError','ReferenceError','RangeError','SyntaxError'].includes(name)?name:'JS error';
    const source=/genie[-_]floorplan/i.test(event.filename||'')?'Map':'Page';
    record(event.type==='error'?source+' '+kind+' L'+(Number(event.lineno)||0):'Page promise rejection');
  }
  on(window,'error',error);
  on(window,'unhandledrejection',error);
  return {
    recovery:record,
    tick(){
      const now=Date.now(),gap=now-last;
      last=now;
      if(!document.hidden&&gap>=4000)record('Timer gap '+Math.round(gap/1000)+'s');
    },
    connection(value){
      if(typeof value!=='boolean'||connected===value)return;
      connected=value;record(value?'HA connected':'HA disconnected');
    },
    action(ms,failed){if(failed||ms>=1000)record((failed?'Action failed ':'Slow action ')+Math.round(ms)+'ms');},
    slow(ms){if(ms>=250)record('Slow render '+Math.round(ms)+'ms');},
    dispose(){record('Map closed');},
    report(){
      const ver=typeof GENIE_CARD_VERSION==='string'?GENIE_CARD_VERSION:'1.9.0';
      return 'Genie FloorWish v'+ver+'\n'+(saved?'':'Memory only\n')+rows.slice().reverse().map(([t,event])=>{
        const date=new Date(t);
        return date.toLocaleString('en-GB',{hour12:false})+'  '+event;
      }).join('\n');
    }
  };
}

function mountCompactGenie(root,{floors,language='en',homeName='',displayScope,adapter}) {
  const $=id=>root.getElementById(id), esc=genieCardEsc, icon=genieCardIcon;
  const c=GENIE_CARD_COPY[language]||GENIE_CARD_COPY.en, qc=GENIE_QUICK_COPY[language]||GENIE_QUICK_COPY.en, locale=language==='he'?'he-IL':'en-GB';
  const shell=$('gc-home').closest('main'), stage=$('gc-stage'), plane=$('gc-plane'), art=$('art'), dialog=$('gc-dialog');
  const controls=new AbortController(), on=(el,event,fn)=>el.addEventListener(event,fn,{signal:controls.signal});
  let floor=0, category='lights', state={}, panel=null, opener=null, last='', lastSrc='', lastCategory='', lastFooterHidden=null, panelMarkup='', snapshotKey='', noticeTimer=0, drawing=false, changesPending=false, pendingCoverPosition=null, pressedLight=null, lightClick=null, overlayFloor=null, liveMarkup='', categoryMarkup='', floorMarkup='', shutterStructureKey='', markerStructureKey='', effectMarkup='', shortcutMarkup='';
  shell.lang=language;shell.dir=language==='he'?'rtl':'ltr';$('gc-home').textContent=homeName||c.home;
  $('gc-more').ariaLabel=c.options;$('gc-dismiss').ariaLabel=c.dismiss;$('gc-floors').ariaLabel=c.floor;
  const current=()=>floors[floor], itemName=(o,key)=>language==='en'&&o[`${key}En`]?o[`${key}En`]:o[key];
  const button=(label,attrs='',body=esc(label))=>`<button type="button" ${attrs}>${body}</button>`;
  const active=(entry)=>entry?.ready && (entry.position!==null ? entry.position>0 : entry.state==='open');
  const clock=()=>{const now=new Date(),h=now.getHours();$('gc-greeting').textContent=h>=5&&h<12?c.morning:h>=12&&h<17?c.afternoon:h>=17&&h<22?c.evening:c.night;$('gc-day').textContent=new Intl.DateTimeFormat(locale,{weekday:'short'}).format(now);$('gc-time').textContent=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hour12:false}).format(now);$('gc-time').dateTime=now.toISOString()};
  const diagnostics=genieDiagnostics(on,displayScope);
  const diagnosticTitle=language==='he'?'יומן אבחון':'Diagnostics';
  const playerBox=$('gc-player'), minimized=new Map(), recentPlayer=new Map();
  const musicText=language==='he'
    ? ['מתנגן עכשיו','מוזיקה','הקודם','הפעל','השהה','הבא','כווץ נגן','הרחב נגן','לא זמין','מושהה']
    : ['Now playing','Music','Previous','Play','Pause','Next','Collapse player','Expand player','Unavailable','Paused'];
  const musicPaths={previous:'M5 5h2v14H5zM19 5 8 12l11 7z',next:'M17 5h2v14h-2zM5 5l11 7-11 7z',play:'M6 4v16l14-8z',pause:'M5 4h5v16H5zm9 0h5v16h-5z',less:'M5 11h14v2H5z',more:'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z'};
  const musicIcon=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="'+musicPaths[k]+'"/></svg>';
  let playerHTML='',progressRows=[];
  function progress(){
    for(const {node,m} of progressRows){
      const elapsed=m.status==='playing'&&m.updated?Math.max(0,(Date.now()-m.updated)/1000):0;
      node.style.transform='scaleX('+Math.min(1,(m.position+elapsed)/m.duration)+')';
    }
  }
  const searchText=language==='he'
    ? ['חיפוש שירים','שם שיר או אמן','חיפוש','מחפש…','לא נמצאו שירים','החיפוש נכשל. נסו שוב','לא ניתן לנגן את השיר','טוען שיר…']
    : ['Search songs','Song or artist','Search','Searching…','No songs found','Search failed. Try again','Could not play this song','Loading track…'];
  const glass='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="6.6"/><path d="m15 15 6 6"/></svg>';
  const groupSvg='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  function showNotice(msg){
    const status=$('gc-status');if(!status)return;
    status.textContent=msg;clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{status.textContent='';},3500);
  }
  function computeAudioGroups(f){
    const byKey=new Map(), playerColor=new Map(), playerGroup=new Map(), mediaRows=[];
    f.placements.forEach((p,i)=>{
      const x=state.placements?.[p.id];
      if(!x||x.domain!=='media_player')return;
      mediaRows.push({p,i,x});
    });
    const activeStatuses=['playing','paused','buffering','on'];
    for(const {p,i,x} of mediaRows){
      if(!state.online||!x.available)continue;
      const members=Array.isArray(x.groupMembers)?x.groupMembers:[];
      const hasExternalLeader=Boolean(x.groupLeader)&&x.groupLeader!==x.key;
      const isGrouped=members.length>1||hasExternalLeader;
      if(!x.canGroup&&!isGrouped)continue;
      const isActive=activeStatuses.includes(x.rawState)||isGrouped;
      if(!isActive)continue;
      const gKey=isGrouped?(x.groupLeader||[...members].sort().join(',')):x.key;
      let g=byKey.get(gKey);
      if(!g){
        const color=GENIE_AUDIO_COLORS[byKey.size%GENIE_AUDIO_COLORS.length];
        const initMembers=isGrouped?(members.length>1?members:[x.groupLeader,x.key].filter(Boolean)):[x.key];
        g={key:gKey,leaderId:isGrouped?(x.groupLeader||members[0]):x.key,leaderPlacement:p,leaderIdx:i,color,members:new Set(initMembers),memberRows:[]};
        byKey.set(gKey,g);
      }else{
        if(members.length>1)for(const m of members)g.members.add(m);
        else g.members.add(x.key);
        if(x.key===g.leaderId){g.leaderPlacement=p;g.leaderIdx=i;}
      }
      g.memberRows.push({p,i,x});
      playerColor.set(x.key,g.color);
      playerGroup.set(x.key,g);
    }
    for(const g of byKey.values()){
      for(const {p,i,x} of mediaRows){
        if(g.members.has(x.key)&&!playerGroup.has(x.key)){
          playerColor.set(x.key,g.color);
          playerGroup.set(x.key,g);
          g.memberRows.push({p,i,x});
        }
      }
      const found=mediaRows.find(r=>r.x.key===g.leaderId);
      if(found){g.leaderPlacement=found.p;g.leaderIdx=found.i;}
    }
    const groupableCount=mediaRows.filter(r=>r.x.canGroup).length;
    return {groups:[...byKey.values()],playerColor,playerGroup,mediaRows,groupableCount};
  }
  function openSearch(i,source){
    const p=current().placements[i],x=state.placements?.[p?.id];
    if(!state.online||!x?.available||!x.music?.searchable)return;
    open({kind:'search',p,key:x.key,items:[],seq:0},source);
    $('np-query').focus({preventScroll:true});
  }
  function searchValid(s){
    return panel===s&&dialog.open&&!controls.signal.aborted;
  }
  function showMatches(s){
    $('np-results').innerHTML=s.items.map((item,i)=>button('',`data-song="${i}"`,'<bdi>'+esc(item.title)+'</bdi>'+musicIcon('play'))).join('');
  }
  async function searchSongs(s){
    if(s.busy||!searchValid(s))return;
    const query=$('np-query').value.trim(),seq=++s.seq;
    s.items=[];showMatches(s);
    $('np-message').textContent=query?searchText[3]:'';
    if(!query)return;
    try{
      const items=await adapter.search(s.p,s.key,query);
      if(!searchValid(s)||seq!==s.seq)return;
      s.items=items;showMatches(s);
      $('np-message').textContent=items.length?'':searchText[4];
    }catch{
      if(searchValid(s)&&seq===s.seq)$('np-message').textContent=searchText[5];
    }
  }
  function queueSearch(s,delay){
    clearTimeout(s.timer);
    s.seq++;s.items=[];showMatches(s);
    $('np-message').textContent='';
    if(delay)s.timer=setTimeout(()=>searchSongs(s),delay);
    else searchSongs(s);
  }
  on(root,'input',e=>{
    if(panel?.kind==='search'&&e.target.id==='np-query'&&!panel.busy)queueSearch(panel,500);
  });
  on(root,'submit',e=>{
    if(panel?.kind!=='search'||e.target.id!=='np-form')return;
    e.preventDefault();if(!panel.busy)queueSearch(panel,0);
  });
  async function chooseSong(s,i){
    const item=s.items[i];if(!item||s.busy)return;
    s.busy=true;
    $('np-query').readOnly=true;
    $('np-message').textContent=searchText[7];
    try{
      await adapter.playSong(s.p,s.key,item);
      if(searchValid(s))dialog.close();
    }catch{
      if(searchValid(s)){
        s.busy=false;$('np-query').readOnly=false;
        $('np-message').textContent=searchText[6];
      }
    }
  }
  function paintPlayer(f,audio=computeAudioGroups(f)){
    const seen=new Set(), players=[];
    if(f.nowPlaying)f.placements.forEach((p,i)=>{
      const x=state.placements?.[p.id];
      if(!x?.music||seen.has(x.key))return;
      players.push({p,i,x,m:x.music,ready:state.online&&x.available});
      seen.add(x.key);
    });
    playerBox.hidden=!players.length;
    if(!players.length){progressRows=[];playerHTML='';playerBox.replaceChildren();return;}
    const liveAll=players.filter(r=>r.ready&&['playing','buffering'].includes(r.m.status));
    // Collapse synced group members into one row (preferring the group leader) while preserving simultaneous independent streams.
    const liveSeen=new Set(), liveRows=[];
    for(const r of liveAll){
      const g=audio.playerGroup.get(r.x.key), gk=g?g.key:r.x.key;
      if(liveSeen.has(gk))continue;
      const leaderRow=g?liveAll.find(o=>o.x.key===g.leaderId)||r:r;
      liveSeen.add(gk);liveRows.push(leaderRow);
    }
    const lastUsed=players.find(r=>r.ready&&r.p.id===recentPlayer.get(f.id));
    const rows=liveRows.length?liveRows:[lastUsed||players.find(r=>r.ready&&r.m.status==='paused')||players.find(r=>r.ready)||players[0]];
    recentPlayer.set(f.id,rows[0].p.id);
    const small=minimized.get(f.id)??(stage.clientWidth<540);
    playerBox.classList.toggle('mini',small);
    playerBox.classList.toggle('duet',!small&&rows.length>1);
    playerBox.style.setProperty('--nx',f.nowPlaying[0]+'%');
    playerBox.style.setProperty('--ny',f.nowPlaying[1]+'%');
    const toggle=button('',`class="np-size" data-np-size aria-label="${musicText[small?7:6]}" aria-expanded="${!small}"`,musicIcon(small?'more':'less'));
    const visible=small?rows.slice(0,1):rows;
    const markup=toggle+visible.map(({p,i,x,m,ready})=>{
      const playing=m.status==='playing',show=ready&&['playing','paused','buffering'].includes(m.status);
      const title=!ready?musicText[8]:show&&m.title?m.title:musicText[playing?0:1];
      const artist=show?m.artist:'';
      const g=audio.playerGroup.get(x.key), color=g?.color||'', extraCount=g&&g.members.size>1?g.members.size-1:0;
      const roomLabel=p.name+(extraCount?` (+${extraCount})`:'');
      const label=esc([roomLabel,title,artist].filter(Boolean).join(' · '));
      const art=show&&m.art?'<img alt="" loading="lazy" src="'+esc(m.art)+'">':'';
      const control=(cmd,index,flag)=>button('',`aria-label="${musicText[index]} · ${esc(p.name)}" data-np="${cmd}" data-player="${i}" ${ready&&(m.flags&flag)?'':'disabled'}`,musicIcon(cmd));
      const dot=color?'<span class="np-dot" aria-hidden="true"></span>':'';
      const meta='<span class="np-art"><span>♫</span>'+art+'</span><span class="np-text"><bdi class="np-room">'+dot+esc(roomLabel)+(show&&!playing&&m.status==='paused'?' · '+musicText[9]:'')+'</bdi><bdi class="np-track">'+esc(title)+'</bdi>'+(artist?'<bdi class="np-artist">'+esc(artist)+'</bdi>':'')+'</span>';
      const lens=m.searchable&&adapter.search?button('',`class="np-search" data-search-player="${i}" aria-label="${searchText[0]} · ${esc(p.name)}" aria-haspopup="dialog" ${ready?'':'disabled'}`,glass):'';
      const grp=x.canGroup&&audio.groupableCount>=2&&adapter.joinGroup?button('',`class="np-group" data-group-player="${i}" aria-label="${esc(c.audioGroup)} · ${esc(p.name)}" aria-haspopup="dialog" ${ready?'':'disabled'}`,groupSvg):'';
      return '<div class="np-row'+(color?' has-group':'')+'"'+(color?` style="--gc-audio-color:${color}"`:'')+'>'+lens+grp+button('',`class="np-info" data-placement="${i}" aria-label="${label}" ${ready?'':'disabled'}`,meta)+
        (small?'':'<div class="np-actions">'+control('previous',2,16)+
        (playing?control('pause',4,1):control('play',3,16384))+control('next',5,32)+'</div>')+
        (show&&m.duration>0&&m.position!==null?'<span class="np-meter"><i data-meter="'+i+'"></i></span>':'')+'</div>';
    }).join('');
    if(markup!==playerHTML){
      playerBox.innerHTML=markup;playerHTML=markup;
      for(const img of playerBox.querySelectorAll('img'))img.onerror=()=>img.remove();
    }
    progressRows=visible.map(({i,m})=>({node:playerBox.querySelector('[data-meter="'+i+'"]'),m})).filter(r=>r.node);
    progress();
  }
  const timer=setInterval(()=>{diagnostics.tick();progress();clock();},1000);clock();
  let display;
  const zoom={scale:1,tx:0,ty:0,zone:'all'};
  let baseW=0,baseH=0,baseShift=0,baseTopInset=0,baseBottomInset=0,zoomAnimTimer=0,zoomIdleTimer=0,suppressClickUntil=0,zoneMarkup='';
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  function clampPan(s,tx,ty){
    if(s<=1.01||!baseW||!baseH)return [0,0];
    const rect=stage.getBoundingClientRect();
    const maxX=Math.max(0,(baseW*s-Math.min(rect.width,baseW))/2);
    const maxY=Math.max(0,(baseH*s-Math.min(rect.height,baseH))/2);
    return [clamp(tx,-maxX,maxX),clamp(ty,-maxY,maxY)];
  }
  function renderZones(){
    const f=current(), bar=$('gc-zones'), zones=f.zones||[];
    const show=zones.length>0||zoom.scale>1.02;
    bar.hidden=!show;
    if(!show){if(zoneMarkup){zoneMarkup='';bar.replaceChildren();}return;}
    bar.setAttribute('role','group');bar.setAttribute('aria-label',c.zoomControls);
    const markup=button(c.allHome,`data-zone="all" aria-pressed="${zoom.zone==='all'&&zoom.scale<=1.02}"`,esc(c.allHome))
      +zones.map(z=>{const name=itemName(z,'name');return button(name,`data-zone="${esc(z.id)}" aria-pressed="${zoom.zone===z.id}"`,esc(name));}).join('')
      +button('−',`class="gc-zoom-step" data-zoom="out" aria-label="${esc(c.zoomOut)}" title="${esc(c.zoomOut)}" ${zoom.scale<=1.02?'disabled':''}`,'−')
      +button('+',`class="gc-zoom-step" data-zoom="in" aria-label="${esc(c.zoomIn)}" title="${esc(c.zoomIn)}" ${zoom.scale>=3?'disabled':''}`,'+');
    if(zoneMarkup!==markup){
      const focusedZone=root.activeElement?.closest?.('#gc-zones button')?.dataset;
      zoneMarkup=markup;bar.innerHTML=markup;
      if(focusedZone?.zone)bar.querySelector(`[data-zone="${CSS.escape(focusedZone.zone)}"]`)?.focus({preventScroll:true});
      else if(focusedZone?.zoom){const btn=bar.querySelector(`[data-zoom="${focusedZone.zoom}"]`);if(btn&&!btn.disabled)btn.focus({preventScroll:true});}
    }
  }
  function armZoomReset(){
    clearTimeout(zoomIdleTimer);
    if(!shell.hasAttribute('data-gc-wall')||zoom.scale<=1.02||dialog.open)return;
    zoomIdleTimer=setTimeout(()=>{if(!controls.signal.aborted&&shell.hasAttribute('data-gc-wall')&&zoom.scale>1.02&&!dialog.open)resetZoom(true);},45000);
  }
  function applyZoom(animate=false){
    clearTimeout(zoomAnimTimer);
    if(animate){plane.classList.add('is-zooming');zoomAnimTimer=setTimeout(()=>plane.classList.remove('is-zooming'),340);}
    else plane.classList.remove('is-zooming');
    if(zoom.scale<=1.01){zoom.scale=1;zoom.tx=0;zoom.ty=0;if(!zoom.zone)zoom.zone='all';}
    else [zoom.tx,zoom.ty]=clampPan(zoom.scale,zoom.tx,zoom.ty);
    plane.style.transform=zoom.scale>1||zoom.tx||zoom.ty
      ?`translate(${Math.round(zoom.tx)}px,${Math.round(baseShift+zoom.ty)}px) scale(${zoom.scale.toFixed(4)})`
      :(baseShift?`translateY(${Math.round(baseShift)}px)`:'');
    plane.style.setProperty('--gc-zoom',zoom.scale.toFixed(4));
    plane.style.setProperty('--gc-zoom-inv',(1/Math.pow(zoom.scale,.55)).toFixed(4));
    plane.classList.toggle('is-zoomed',zoom.scale>1.01);
    stage.toggleAttribute('data-gc-zoomed',zoom.scale>1.02);
    renderZones();
    armZoomReset();
  }
  function resetZoom(animate=true){zoom.scale=1;zoom.tx=0;zoom.ty=0;zoom.zone='all';applyZoom(animate);}
  function zoomToZone(id,animate=true){
    if(id==='all'){resetZoom(animate);return;}
    const z=(current().zones||[]).find(item=>item.id===id);
    if(!z||!baseW||!baseH){resetZoom(animate);return;}
    const rect=stage.getBoundingClientRect();
    const availW=Math.max(1,rect.width*.94), availH=Math.max(1,(rect.height-baseTopInset-baseBottomInset)*.94);
    const zw=Math.max(1,z.width/100*baseW), zh=Math.max(1,z.height/100*baseH);
    const s=clamp(Math.min(availW/zw,availH/zh),1,3);
    const cx=((z.x+z.width/2)/100-.5)*baseW, cy=((z.y+z.height/2)/100-.5)*baseH;
    zoom.scale=s;zoom.tx=-cx*s;zoom.ty=-cy*s;zoom.zone=z.id;
    applyZoom(animate);
  }
  function stepZoom(dir){
    const next=dir==='in'?clamp(zoom.scale*1.35,1,3):zoom.scale/1.35<=1.06?1:clamp(zoom.scale/1.35,1,3);
    const ratio=next/zoom.scale;
    zoom.scale=next;zoom.tx*=ratio;zoom.ty*=ratio;zoom.zone=next<=1.01?'all':'';
    applyZoom(true);
  }
  function fit(){
    const ratio=art.naturalWidth/art.naturalHeight;
    if(!ratio||!Number.isFinite(ratio))return;
    shell.style.setProperty('--gc-image-ratio',String(ratio));
    const rect=stage.getBoundingClientRect(), overlay=shell.hasAttribute('data-gc-wall')||Boolean(shell.dataset.gcView);
    const f=current(), candidates=[...f.rooms.map(r=>[r.x,r.y]),...placed().map(genieShutterControl),...f.placements.map(p=>[p.x,p.y])];
    const topHeight=overlay?shell.querySelector('.gc-top').offsetHeight:0, bottomHeight=overlay?$('gc-bottom').offsetHeight:0;
    const rawHeight=Math.min(rect.width/ratio,rect.height), rawY=(rect.height-rawHeight)/2;
    // Edge pins must not disappear under the bars. Reserve only the relevant band,
    // and keep that space when the bars fade, so the target never moves on a wake tap.
    const nearTop=topHeight>0&&candidates.some(([,y])=>rawY+y/100*rawHeight-22<topHeight);
    const nearBottom=bottomHeight>0&&candidates.some(([,y])=>rawY+y/100*rawHeight+22>rect.height-bottomHeight);
    const topInset=nearTop?topHeight+22:0,bottomInset=nearBottom?bottomHeight+22:0;
    const w=Math.min(rect.width,Math.max(0,rect.height-topInset-bottomInset)*ratio), shift=(topInset-bottomInset)/2;
    baseW=Math.round(w);baseH=Math.round(w/ratio);baseShift=Math.round(shift);baseTopInset=topInset;baseBottomInset=bottomInset;
    plane.style.width=`${baseW}px`;plane.style.height=`${baseH}px`;
    stage.style.setProperty('--gc-zones-bottom',`${bottomHeight+10}px`);
    if(zoom.zone&&zoom.zone!=='all')zoomToZone(zoom.zone,false);else applyZoom(false);
    playerBox.classList.toggle("np-narrow",w<840);
    const rail=$('gc-floors');if(rail.hidden)return;const railX=(rect.width-w)/2+Math.min(8,w/45);rail.style.left=`${railX}px`;rail.classList.remove('gc-compact-rail');const railWidth=rail.offsetWidth, railHeight=rail.offsetHeight;
    const offsetX=(rect.width-w)/2, offsetY=(rect.height-w/ratio)/2+shift;
    const minY=topHeight+6, bottomPad=bottomHeight+6;
    const bands=[(rect.height-railHeight)/2,minY,rect.height-railHeight-bottomPad];
    const fits=y=>y>=(overlay?minY:0)&&(!overlay||y+railHeight<=rect.height-bottomPad)&&candidates.every(([x,o])=>offsetX+x/100*w>railX+railWidth+22||offsetY+o/100*w/ratio+23<y||offsetY+o/100*w/ratio-23>y+railHeight);
    const safe=bands.find(fits);
    rail.classList.toggle('gc-compact-rail',safe===undefined);
    const collapsed=rail.offsetHeight, small=[minY,rect.height-collapsed-bottomPad,(rect.height-collapsed)/2].find(y=>y>=(overlay?minY:0)&&(!overlay||y+collapsed<=rect.height-bottomPad)&&candidates.every(([x,o])=>offsetX+x/100*w>railX+rail.offsetWidth+22||offsetY+o/100*w/ratio+23<y||offsetY+o/100*w/ratio-23>y+collapsed));
    rail.style.top=`${safe??small??minY}px`;
  }
  const observer=new ResizeObserver(fit);observer.observe(stage);on(art,'load',fit);
  function counts(){
    const lights=new Map(), covers=new Map();
    for(const f of floors){
      for(const r of f.rooms){const x=state.rooms?.[r.id];if(x?.key&&x.kind!=='fan')lights.set(x.key,x);}
      for(const p of f.placements){const x=state.placements?.[p.id];if(x?.kind==='light')lights.set(x.key,x);}
      for(const s of f.shutters){const x=state.shutters?.[s.id];if(x?.key)covers.set(x.key,x);}
      for(const x of state.unplaced?.[f.id]||[])covers.set(x.key,x);
    }
    const count=(name,kind,amount,caption='')=>{
      const num=state.online?amount:'–';
      return `<span class="gc-count" data-count="${kind}" ${kind==='light'&&state.online&&amount?'data-lit':''} title="${esc(name)}" aria-label="${esc(name)}: ${num}">${icon(kind)}<bdi>${num}</bdi>${caption?`<span aria-hidden="true">${esc(caption)}</span>`:''}</span>`;
    };
    return count(c.lightsOn,'light',[...lights.values()].filter(x=>x.available&&x.on).length)+count(qc.openHint,'shade',[...covers.values()].filter(active).length,qc.open);
  }
  const hasPlacementCat=k=>current().placements.some(p=>p.category===k&&state.placements?.[p.id]);
  const categories=()=>['lights','climate','media','utilities'].filter(k=>
    k==='lights'
    ||(k==='utilities'?hasPlacementCat('utilities')
      :current().rooms.some(r=>state.rooms?.[r.id]?.devices.some(d=>d.domain===(k==='climate'?'climate':'media_player')))||hasPlacementCat(k)));
  const placed=()=>current().shutters.filter(s=>state.shutters?.[s.id]);
  const loose=()=>state.unplaced?.[current().id]||[];
  const categoryButtons=()=>categories().map(k=>button(c[k],`class="gc-choice" data-category="${k}" aria-pressed="${category===k}"`,esc(c[k]))).join('');
  const point=(x,y)=>`--gx:${x}%;--gy:${y}%`;
  const fanEffect=(x,y)=>`<span class="gc-fan-effect" style="${point(x,y)}">${icon('fan')}</span>`;
  const isFan=s=>s?.kind==='fan'||s?.domain==='fan';
  const fanOn=s=>state.online&&s?.available&&s.on&&isFan(s);
  const deviceFanEffect=(s,x,y,fx,fy)=>fanOn(s)&&(x!==fx||y!==fy)?fanEffect(fx,fy):'';
  const powered=(s,on)=>!state.online||!s.available?'is-unavailable':on?'is-on':'';
  const fanClass=(fan,glyph)=>fan&&glyph==='fan'?' is-spinning-fan':'';
  const markerGlyph=(glyph,fan)=>icon(glyph)+(fan&&glyph!=='fan'?`<span class="gc-fan-badge" aria-hidden="true">${icon('fan')}</span>`:'');
  const marker=(name,kind,pos,open,key,visual='',extra='',fan=false)=>button(name,`class="gc-marker ${visual}${fanClass(fan,kind)}" style="${pos}" data-open="${open}" data-key="${key}" aria-label="${esc(name)}" ${extra||`aria-haspopup="dialog" title="${esc(name)}"`}`,markerGlyph(kind,fan));
  const nameHint=name=>`${name}: ${c.holdHelp}`;
  const advanced=s=>Boolean(s&&(s.dimmer||s.rgb||s.devices?.length));
  function renderRoomLights(f){
    const layer=$('gc-lights');
    if(overlayFloor!==f.id){overlayFloor=f.id;layer.replaceChildren(...f.rooms.map(r=>genieMask(r.id,r.mask)));}
    layer.dataset.gcAmbient=shell.dataset.gcAmbient||'default';
    [...layer.querySelectorAll('[data-room-mask]')].forEach((n,i)=>{const s=state.rooms?.[f.rooms[i].id];const known=state.online&&s?.available&&s.kind!=='fan';geniePaintMask(n,known?(s.on?'on':'off'):'unknown',s?.rgb?s.actualRgb:null,s?.dimmer?s.level:null);});genieShadows(layer,f.nightSrc?f.src:null);
  }
  function coverText(x){if(!state.online||!x?.ready)return c.absent;const s=c.states[x.state]||c.unknown;return x.position===null?s:`${s} · ${x.position}%`}
  function open(next,source){
    const first=!dialog.open;if(first)opener=source;
    clearTimeout(zoomIdleTimer);
    panel=next;renderPanel();if(first)dialog.showModal();display.wake();$('gc-dismiss').focus({preventScroll:true});
  }
  function shortcutButton(s,i){
    const key=genieShortcutIcon(s);
    const group=['sun','moon'].includes(key)?'day':['shadeOpen','shadeClosed'].includes(key)?'shade':'other';
    return button(s.name,`data-icon="${key}" data-group="${group}" data-scene="${i}" aria-haspopup="dialog" aria-label="${esc(s.name)}" title="${esc(s.name)}" ${s.available&&state.online?'':'disabled'}`,icon(key)+`<bdi>${esc(s.name)}</bdi>`);
  }
  function validShortcut(p){
    const item=state.scenes?.[current().id]?.[p.index];
    return state.online&&current().id===p.floorId&&item?.available&&item.key===p.key&&item.name===p.name;
  }
  function renderPanel(){
    if(!panel)return;
    const previous=root.activeElement?.id, content=$('gc-panel-content');let heading='', html='';
    if(panel.kind==='search'){
      heading=searchText[0]+' · '+panel.p.name;
      html=`<form id="np-form"><input id="np-query" type="search" dir="auto" maxlength="160" autocomplete="off" enterkeyhint="search" aria-label="${searchText[1]}" placeholder="${searchText[1]}"><button type="submit" aria-label="${searchText[2]}">${glass}</button></form><div role="status" id="np-message"></div><div class="gc-rows" id="np-results"></div>`;
      panelMarkup='';
    }else if(panel.kind==='diagnostics'){
      heading=diagnosticTitle;
      html='<pre dir="ltr" style="white-space:pre-wrap;text-align:left;user-select:text;-webkit-user-select:text;font:13px/1.6 monospace">'+esc(diagnostics.report())+'</pre>';
    }else if(panel.kind==='display'){heading=display.copy.title;html=display.settings();}
    else if(panel.kind==='floors'){
      heading=c.floor;html=`<div class="gc-rows">${floors.map((f,i)=>button(itemName(f,'label'),`data-floor="${i}" aria-current="${i===floor?'true':'false'}"`)).join('')}</div>`;
    }else if(panel.kind==='confirmShortcut'){
      const he=language==='he';
      heading=he?`האם להפעיל תרחיש ״${panel.name}״?`:`Run “${panel.name}”?`;
      const valid=validShortcut(panel);
      html=(valid?'':`<p>${esc(c.absent)}</p>`)+`<div class="gc-rows">
        ${button(he?'ביטול':'Cancel','id="gc-cancel-shortcut" data-dismiss')}
        ${button(he?'הפעל':'Run',`id="gc-run-shortcut" data-run-shortcut ${valid?'':'disabled'}`)}
      </div>`;
    }else if(panel.kind==='audioGroup'){
      const f=current(), audio=computeAudioGroups(f);
      const clicked=f.placements[panel.placementIdx], clickedState=clicked&&state.placements?.[clicked.id];
      const g=audio.groups.find(item=>item.leaderId===panel.leaderId)||audio.playerGroup.get(clickedState?.key);
      const leaderId=g?.leaderId||panel.leaderId||clickedState?.key;
      const leaderRow=audio.mediaRows.find(r=>r.x.key===leaderId)|| (clicked?{p:clicked,i:panel.placementIdx,x:clickedState}:null);
      const leaderName=leaderRow?.p?.name||c.audioGroup, color=g?.color||GENIE_AUDIO_COLORS[0];
      const memberSet=g?g.members:new Set(leaderId?[leaderId]:[]);
      heading=leaderName;
      const groupables=audio.mediaRows.filter(r=>r.x.canGroup&&r.x.available);
      const chips=groupables.map(({p,x})=>{
        const joined=memberSet.has(x.key), soleLast=joined&&memberSet.size<=1;
        const badge=joined?c.audioJoined:c.audioAdd;
        return button('',`class="gc-audio-chip${joined?' is-joined':''}" style="--gc-audio-color:${color}" data-audio-toggle="${esc(x.key)}" data-audio-leader="${esc(leaderId)}" data-audio-joined="${joined?'1':'0'}" data-audio-name="${esc(p.name)}" ${!state.online||soleLast?'disabled':''}`,`<bdi>${esc(p.name)}</bdi><span class="gc-audio-badge">${esc(badge)}</span>`);
      }).join('');
      const canLeave=clickedState?.key&&memberSet.has(clickedState.key)&&memberSet.size>1;
      const moreIdx=leaderRow?leaderRow.i:panel.placementIdx;
      html=`<p class="gc-audio-head" style="--gc-audio-color:${color}"><span class="gc-audio-dot" aria-hidden="true"></span><span>${esc(c.audioGroup)}</span></p>`
        +`<div class="gc-audio-chips">${chips}</div>`
        +`<div class="gc-audio-footer">${canLeave?button(c.audioLeave,`data-audio-leave="${esc(clickedState.key)}" data-audio-name="${esc(clicked.name)}"`):''}${button(c.audioMore,`data-audio-more="${moreIdx}"`)}</div>`;
    }else if(panel.kind==='audioChoose'){
      const f=current(), audio=computeAudioGroups(f);
      const target=f.placements[panel.placementIdx], targetState=target&&state.placements?.[target.id];
      const activeStreams=audio.groups.filter(g=>g.memberRows.some(r=>['playing','buffering','paused'].includes(r.x.rawState)));
      heading=target?.name||c.audioChoose;
      html=`<p class="gc-hint">${esc(c.audioChoose)}</p><div class="gc-audio-chips">`
        +activeStreams.map(g=>button('',`class="gc-audio-chip is-joined" style="--gc-audio-color:${g.color}" data-audio-join-leader="${esc(g.leaderId)}" data-audio-join-member="${esc(targetState?.key||'')}" data-audio-leader-name="${esc(g.leaderPlacement.name)}" data-audio-name="${esc(target?.name||'')}"`,
          `<bdi>${esc(c.audioJoinTo+g.leaderPlacement.name)}</bdi><span class="gc-audio-badge">${g.members.size}</span>`)).join('')
        +`</div><div class="gc-audio-footer">${button(c.audioMore,`data-audio-more="${panel.placementIdx}"`)}</div>`;
    }else if(panel.kind==='shortcuts'){
      heading=qc.title;html=`<div class="gc-rows gc-shortcut-list">${(state.scenes?.[current().id]||[]).map(shortcutButton).join('')}</div>`;
    }else if(panel.kind==='menu'){
      const groups=loose();heading=c.tools;
      html=`<div class="gc-rows">${adapter.home?button(qc.home,'id="gc-return-home" data-home'): ''}<button type="button" id="gc-display-settings">${display.copy.title}</button><button type="button" data-open="diagnostics">${diagnosticTitle}</button>${floors.length>1?button(c.floor,'data-open="floors"'):''}</div><p class="gc-menu-clock">${esc($('gc-greeting').textContent)} · ${esc($('gc-day').textContent)} · <bdi>${esc($('gc-time').textContent)}</bdi></p><div class="gc-menu-categories">${categoryButtons()}</div><h3>${c.rooms}</h3><div class="gc-rows">${current().rooms.map((r,i)=>button(itemName(r,'name'),`data-open="room" data-key="${i}"`)).join('')}</div>${groups.length?`<h3>${c.loose}</h3><div class="gc-rows">${groups.map((x,i)=>button(x.name,`data-open="loose" data-key="${i}"`,`${esc(x.name)} <bdi>${esc(coverText(x))}</bdi>`)).join('')}</div>`:''}`;
    } else if(panel.kind==='cover'||panel.kind==='loose'){
      const s=placed()[panel.index], looseCover=panel.kind==='loose', isCurtain=!looseCover&&s?.icon==='curtain';
      const x=looseCover?loose()[panel.index]:s&&state.shutters?.[s.id];
      heading=looseCover?(x?.name||c.shade):s?itemName(s,'name'):c.shade;
      const ready=state.online&&x?.ready, reported=ready?x.position:null;
      const pending=targets.get(x?.key);
      const shown=pending?.value??reported;
      const adjustable=reported!==null&&Boolean(x.features&4);
      const buttons=ready?[['open',1,'coverUp'],['stop',8,'coverStop'],['close',2,'coverDown']].filter(([,flag])=>x.features&flag):[];
      const status=ready?c.states[x.state]||c.unknown:c.absent;
      const helpText=isCurtain?c.adjustCurtain:c.adjustPosition;
      const glassBody=isCurtain
        ?'<div class="gc-cover-drape gc-cover-drape-l"></div><div class="gc-cover-drape gc-cover-drape-r"></div>'
        :`<div class="gc-cover-curtain"></div>${adjustable?'<div class="gc-cover-handle"></div>':''}`;
      const position=reported===null?'':`<div class="gc-cover-position" id="gc-cover-position" style="--gc-closed:${100-shown}%" data-adjustable="${adjustable}" data-cover-kind="${isCurtain?'curtain':'shade'}">
        <div class="gc-cover-readout"><span id="gc-position-label">${c.position}</span><output id="gc-range-value" ${adjustable?'for="gc-cover-range"':''}><bdi>${shown}%</bdi></output>${adjustable?`<small id="gc-position-help">${helpText}</small>`:''}</div>
        <div class="gc-cover-window"><div class="gc-cover-glass" aria-hidden="true">${glassBody}</div>
        ${adjustable?`<input id="gc-cover-range" aria-labelledby="gc-position-label" aria-describedby="gc-position-help" aria-valuetext="${shown}%" type="range" min="0" max="100" value="${shown}" data-reported="${shown}">`:''}</div>
      </div>`;
      html=`<p class="gc-entity-state gc-cover-state">${pending?esc(language==='he'?`יעד ${shown}% · דיווח אחרון ${reported}%`:`Target ${shown}% · Last reported ${reported}%`):esc(status)}</p>${looseCover?`<p class="gc-hint">${c.unplaced}</p>`:''}${position}${ready&&reported===null&&(x.features&4)?`<p class="gc-hint">${c.positionUnknown}</p>`:''}${buttons.length?`<div class="gc-cover-actions" role="group" aria-label="${c.shade}">${buttons.map(([a,,glyph])=>button(c[a],`id="gc-${a}" data-cover-action="${a}" aria-label="${c[a]}" title="${c[a]}"`,icon(glyph))).join('')}</div>`:''}`;
    } else {
      const r=current().rooms[panel.index], s=state.rooms?.[r?.id], domain=panel.kind==='climate'?'climate':panel.kind==='media'?'media_player':'';
      heading=r?itemName(r,'name'):c.rooms;
      const choices=(s?.devices||[]).map((d,i)=>({d,i})).filter(({d})=>!domain||d.domain===domain);
      html=`${s?.configured&&!domain?`<p class="gc-entity-state">${state.online&&s.available?(s.on?c.on:c.off):c.absent}</p>${state.online&&s.available?`<div class="gc-controls">${button(s.on?c.off:c.on,'id="gc-light-toggle" data-light="toggle"')}</div>${s.dimmer?`<label class="gc-slider">${c.level}<input id="gc-light-range" type="range" min="1" max="100" value="${s.level}"><output id="gc-range-value">${s.level}%</output></label>`:''}${s.rgb?`<div class="gc-controls">${GENIE_SHADES.map(([name,color],i)=>button(UI[language][name],`aria-pressed="${s.color===i}" data-color="${i}" class="gc-color" style="--gc-swatch:${color}"`,esc(UI[language][name]))).join('')}</div>`:''}`:''}`:''}${choices.length?`<div class="gc-rows">${choices.map(({d,i})=>['sensor','binary_sensor','cover'].includes(d.domain)?`<p>${esc(d.name)} <bdi>${esc(state.online&&d.available?d.state:c.absent)}</bdi></p>`:button(d.name,`data-device="${i}" ${state.online&&d.available?'':'disabled'}`,`${esc(d.name)} <bdi>${esc(state.online&&d.available?d.state:c.absent)}</bdi>`)).join('')}</div>`:s?.configured&&!domain?'':`<p>${c.empty}</p>`}`;
    }
    $('gc-dialog-label').textContent=heading;
    if(panelMarkup!==html){panelMarkup=html;content.innerHTML=html;if(previous&&$(previous))$(previous).focus({preventScroll:true});}
  }
  function markerItems(f,audio=computeAudioGroups(f)){
    const items=[];
    const pushPlacement=(p,i)=>{
      const x=state.placements?.[p.id];if(!x)return;
      const canUse=state.online&&x.available, fan=fanOn(x), tapLight=['light','switch','fan'].includes(x.domain);
      const tapMedia=category==='media'&&x.domain==='media_player'&&x.canGroup&&Boolean(adapter.joinGroup);
      const audioColor=x.domain==='media_player'?(audio.playerColor.get(x.key)||''):'';
      const visual=powered(x,x.active)||(canUse&&['binary_sensor','cover'].includes(x.domain)&&x.on?'is-open':'');
      items.push({
        id:`p:${i}:${p.icon}:${tapLight?1:0}:${tapMedia?1:0}`,
        cls:`gc-marker ${visual}${audioColor?' has-audio-group':''}${fanClass(fan,p.icon)}`,
        pos:point(p.x,p.y), audioColor, name:p.name, title:x.advanced?nameHint(p.name):p.name,
        glyph:p.icon, fan, open:null, key:null, placement:String(i),
        tapLight, tapMedia, pressed:tapLight?String(canUse&&x.on===true):null,
        ariaDisabled:tapMedia?String(!canUse):null, disabled:tapMedia?false:!canUse,
        hasPopup:(tapLight&&Boolean(x.advanced))||tapMedia,
        keyShortcuts:(tapLight&&x.advanced)||tapMedia?'Shift+F10 Alt+Enter':null,
      });
    };
    if(category!=='lights'){
      const domain=category==='climate'?'climate':category==='media'?'media_player':null;
      if(domain)f.rooms.forEach((r,i)=>{
        const matches=state.rooms?.[r.id]?.devices.filter(d=>d.domain===domain)||[];
        if(!matches.length)return;
        const name=itemName(r,'name');
        items.push({
          id:`d:${category}:${i}`,
          cls:`gc-marker ${powered({available:matches.some(d=>d.available)},matches.some(d=>d.available&&d.active))}`,
          pos:point(r.x,r.y), name, title:name, glyph:category, fan:false,
          open:category, key:String(i), placement:null,
          tapLight:false, pressed:null, ariaDisabled:null, disabled:false,
          hasPopup:true, keyShortcuts:null,
        });
      });
      f.placements.forEach((p,i)=>{if((p.category||'lights')===category)pushPlacement(p,i);});
      return items;
    }
    f.rooms.forEach((r,i)=>{
      const x=state.rooms?.[r.id];if(!x?.configured)return;
      const name=itemName(r,'name'), canUse=state.online&&x.available, hasAdvanced=advanced(x), glyph=r.icon||(isFan(x)?'fan':'light'), fan=fanOn(x);
      items.push({
        id:`r:${i}:${glyph}`,
        cls:`gc-marker ${powered(x,x.on)}${fanClass(fan,glyph)}`,
        pos:point(r.x,r.y), name, title:hasAdvanced?nameHint(name):name,
        glyph, fan, open:'room', key:String(i), placement:null,
        tapLight:true, pressed:String(canUse&&x.on===true), ariaDisabled:String(!canUse), disabled:false,
        hasPopup:hasAdvanced, keyShortcuts:hasAdvanced?'Shift+F10 Alt+Enter':null,
      });
    });
    placed().forEach((s,i)=>{
      const x=state.shutters[s.id], name=itemName(s,'name'), glyph=s.icon||'shade';
      items.push({
        id:`c:${i}:${glyph}`,
        cls:`gc-marker ${active(x)&&state.online?'is-open':!state.online||!x.ready?'is-unavailable':''}`,
        pos:point(...genieShutterControl(s)), name, title:name,
        glyph, fan:false, open:'cover', key:String(i), placement:null,
        tapLight:false, pressed:null, ariaDisabled:null, disabled:false,
        hasPopup:true, keyShortcuts:null,
      });
    });
    f.placements.forEach((p,i)=>{if((p.category||'lights')==='lights')pushPlacement(p,i);});
    return items;
  }
  function renderMarkerHTML(m){
    const style=m.audioColor?`${m.pos};--gc-audio-color:${m.audioColor}`:m.pos;
    const attrs=[
      `class="${m.cls}"`,
      `style="${style}"`,
      m.open?`data-open="${m.open}" data-key="${m.key}"`:`data-placement="${m.placement}"`,
      m.tapLight?'data-tap-light':'',
      m.tapMedia?'data-tap-media':'',
      m.pressed!==null?`aria-pressed="${m.pressed}"`:'',
      m.ariaDisabled!==null?`aria-disabled="${m.ariaDisabled}"`:'',
      `aria-label="${esc(m.name)}"`,
      `title="${esc(m.title)}"`,
      m.hasPopup?'aria-haspopup="dialog"':'',
      m.keyShortcuts?`aria-keyshortcuts="${m.keyShortcuts}"`:'',
      m.disabled?'disabled':'',
    ].filter(Boolean).join(' ');
    return button(m.name,attrs,markerGlyph(m.glyph,m.fan));
  }
  function patchMarkers(f,audio){
    const items=markerItems(f,audio), box=$('gc-targets');
    const structKey=`${f.id}|${category}|${items.map(m=>m.id).join(',')}`;
    if(structKey!==markerStructureKey||box.children.length!==items.length){
      markerStructureKey=structKey;
      box.innerHTML=items.map(renderMarkerHTML).join('');
      return true;
    }
    for(let i=0;i<items.length;i++){
      const m=items[i], el=box.children[i];
      if(el.className!==m.cls)el.className=m.cls;
      if(el.title!==m.title)el.title=m.title;
      if(el.disabled!==m.disabled)el.disabled=m.disabled;
      const curColor=el.style.getPropertyValue('--gc-audio-color');
      if(m.audioColor){if(curColor!==m.audioColor)el.style.setProperty('--gc-audio-color',m.audioColor);}
      else if(curColor)el.style.removeProperty('--gc-audio-color');
      if(m.pressed!==null&&el.getAttribute('aria-pressed')!==m.pressed)el.setAttribute('aria-pressed',m.pressed);
      if(m.ariaDisabled!==null&&el.getAttribute('aria-disabled')!==m.ariaDisabled)el.setAttribute('aria-disabled',m.ariaDisabled);
      if(m.hasPopup){if(el.getAttribute('aria-haspopup')!=='dialog')el.setAttribute('aria-haspopup','dialog');}
      else if(m.tapLight&&el.hasAttribute('aria-haspopup'))el.removeAttribute('aria-haspopup');
      if(m.keyShortcuts){if(el.getAttribute('aria-keyshortcuts')!==m.keyShortcuts)el.setAttribute('aria-keyshortcuts',m.keyShortcuts);}
      else if(el.hasAttribute('aria-keyshortcuts'))el.removeAttribute('aria-keyshortcuts');
      const wantBadge=m.fan&&m.glyph!=='fan', curBadge=el.querySelector('.gc-fan-badge');
      if(wantBadge&&!curBadge)el.insertAdjacentHTML('beforeend',`<span class="gc-fan-badge" aria-hidden="true">${icon('fan')}</span>`);
      else if(!wantBadge&&curBadge)curBadge.remove();
    }
    return false;
  }
  function patchShutters(f){
    const list=placed(), box=$('gc-shutters');
    const structKey=`${f.id}|${list.map(s=>`${s.id}:${s.endpoints?'l':'r'}`).join(',')}`;
    if(structKey!==shutterStructureKey||box.children.length!==list.length){
      shutterStructureKey=structKey;
      box.innerHTML=list.map(s=>{const x=state.shutters[s.id], known=state.online&&x.ready&&x.position!==null;if(s.endpoints){const [[x1,y1],[x2,y2]]=s.endpoints, line=`x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" vector-effect="non-scaling-stroke"`;return `<svg class="gc-shade-line" data-known="${known}" viewBox="0 0 100 100" preserveAspectRatio="none"><line ${line} class="gc-shade-base"/><line ${line} class="gc-shade-fill" pathLength="100" stroke-dasharray="${known?100-x.position:0} 100"/></svg>`;}return `<span class="gc-slat" data-known="${known}" style="${point(s.x,s.y)};width:${s.width}%;height:${s.height}%;--gc-closure:${known?1-x.position/100:0}"></span>`}).join('');
      return;
    }
    for(let i=0;i<list.length;i++){
      const s=list[i], x=state.shutters[s.id], known=state.online&&x.ready&&x.position!==null, el=box.children[i], kStr=String(known);
      if(el.dataset.known!==kStr)el.dataset.known=kStr;
      if(s.endpoints){
        const dash=`${known?100-x.position:0} 100`, fill=el.querySelector('.gc-shade-fill');
        if(fill&&fill.getAttribute('stroke-dasharray')!==dash)fill.setAttribute('stroke-dasharray',dash);
      }else{
        const closure=String(known?1-x.position/100:0);
        if(el.style.getPropertyValue('--gc-closure')!==closure)el.style.setProperty('--gc-closure',closure);
      }
    }
  }
  function render(){
    const start=performance.now();
    try{return renderMap();}finally{diagnostics.slow(performance.now()-start);}
  }
  function renderMap(){
    const f=current(), focused=root.activeElement?.dataset||{};
    if(!categories().includes(category))category='lights';
    const floorChanged=last!==f.id, catChanged=lastCategory!==category;lastCategory=category;
    const status=state.online?c.connected:c.offline;
    const nextLive=`<span class="gc-network ${state.online?'up':''}" title="${status}" aria-label="${status}"><i></i><span>${status}</span></span>${counts()}`;
    if(liveMarkup!==nextLive){liveMarkup=nextLive;$('gc-live').innerHTML=nextLive;}
    const nextCats=categoryButtons(), catsChanged=categoryMarkup!==nextCats;
    if(catsChanged){categoryMarkup=nextCats;$('gc-categories').innerHTML=nextCats;}
    const useNight=Boolean(f.nightSrc)&&(display.ambient()==='night'||(display.ambient()==='auto'&&Boolean(state.isNight)));
    const artSrc=useNight?f.nightSrc:f.src;
    if(floorChanged){last=f.id;art.alt=itemName(f,'label');stage.setAttribute('aria-label',art.alt);plane.style.setProperty('--gc-day-src',f.nightSrc?`url(${f.src})`:'none');}
    if(lastSrc!==artSrc){lastSrc=artSrc;art.src=artSrc;}
    shell.dataset.gcAmbient=f.nightSrc?(useNight?'night':'day'):'default';
    const nextFloors=floors.map((x,i)=>button(itemName(x,'label'),`data-floor="${i}" aria-label="${esc(itemName(x,'label'))}" aria-current="${i===floor?'true':'false'}" title="${esc(itemName(x,'label'))}"`,String(i+1))).join('')+button(c.floor,`class="gc-rail-menu" data-open="floors" aria-haspopup="dialog" aria-label="${esc(c.floor)}" title="${esc(c.floor)}"`,icon('floor')+`<bdi>${floor+1}</bdi>`);
    const floorsChanged=floorMarkup!==nextFloors;
    if(floorsChanged){floorMarkup=nextFloors;$('gc-floors').innerHTML=nextFloors;}
    renderRoomLights(f);
    const effects=f.rooms.map(r=>deviceFanEffect(state.rooms?.[r.id],r.x,r.y,r.fx??r.x,r.fy??r.y)).join('')+
      f.placements.map(p=>deviceFanEffect(state.placements?.[p.id],p.x,p.y,...p.effect)).join('');
    if(effectMarkup!==effects){effectMarkup=effects;$('gc-effects').innerHTML=effects;}
    patchShutters(f);
    // Patch markers in place so state updates never destroy buttons or blink zoomed layers.
    const audio=computeAudioGroups(f);
    const targetsChanged=patchMarkers(f,audio);
    paintPlayer(f,audio);
    const footer=$('gc-bottom'), scenes=state.scenes?.[f.id]||[];footer.hidden=!scenes.length;footer.ariaLabel=qc.title;
    const footerChanged=lastFooterHidden!==footer.hidden;lastFooterHidden=footer.hidden;
    footer.dataset.count=scenes.length;
    const footerMarkup=scenes.map(shortcutButton).join('')+(scenes.length>2?button(qc.more,`class="gc-more-actions" data-open="shortcuts" aria-haspopup="dialog" aria-label="${esc(qc.more)}" title="${esc(qc.more)}"`,icon('more')):'');
    const shortcutsChanged=shortcutMarkup!==footerMarkup;
    if(shortcutsChanged){shortcutMarkup=footerMarkup;footer.innerHTML=footerMarkup;}
    renderZones();
    if(dialog.open&&!['display','search'].includes(panel?.kind))renderPanel();
    if(floorChanged||catChanged||footerChanged||!baseW)fit();
    if(!dialog.open){
      if(floorsChanged&&focused.floor!==undefined)$('gc-floors').querySelector($('gc-floors').classList.contains('gc-compact-rail')?'.gc-rail-menu':`[data-floor="${focused.floor}"]`)?.focus({preventScroll:true});
      else if(targetsChanged&&focused.open&&focused.key!==undefined)$('gc-targets').querySelector(`[data-open="${focused.open}"][data-key="${focused.key}"]`)?.focus({preventScroll:true});
      else if(targetsChanged&&focused.placement!==undefined)$('gc-targets').querySelector(`[data-placement="${focused.placement}"]`)?.focus({preventScroll:true});
      else if(shortcutsChanged&&focused.scene!==undefined)$('gc-bottom').querySelector(`[data-scene="${focused.scene}"]`)?.focus({preventScroll:true});
      else if(shortcutsChanged&&focused.open==='shortcuts')$('gc-bottom').querySelector('.gc-more-actions')?.focus({preventScroll:true});
      else if(catsChanged&&focused.category)($('gc-categories').querySelector(`[data-category="${focused.category}"]`)||$('gc-categories').querySelector(`[data-category="${category}"]`))?.focus({preventScroll:true});
    }
  }
  function selectFloor(i){if(i===floor){if(dialog.open)dialog.close();return;}floor=i;zoom.scale=1;zoom.tx=0;zoom.ty=0;zoom.zone='all';if(dialog.open)dialog.close();render();$('gc-floors').querySelector($('gc-floors').classList.contains('gc-compact-rail')?'.gc-rail-menu':`[data-floor="${i}"]`)?.focus({preventScroll:true});}
  function action(fn){const start=performance.now();Promise.resolve().then(fn).then(()=>{if(!controls.signal.aborted)diagnostics.action(performance.now()-start,false);}).catch(()=>{if(controls.signal.aborted)return;diagnostics.action(performance.now()-start,true);const status=$('gc-status');if(!status)return;status.textContent=c.failed;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{status.textContent=''},3500)});}
  const targets=new Map();
  function clearTarget(id){
    clearTimeout(targets.get(id)?.timeout);
    targets.delete(id);
  }
  function refreshTarget(){
    if(drawing)changesPending=true;
    else if(dialog.open&&['cover','loose'].includes(panel?.kind))renderPanel();
  }
  function coverAction(a,v){
    if(!panel||!state.online)return;
    const target=panel.kind==='loose'?loose()[panel.index]:placed()[panel.index];
    if(!target)return;
    const id=panel.kind==='loose'?target.key:state.shutters?.[target.id]?.key;
    if(!id)return;
    clearTarget(id);
    const pending={value:v};
    function rollback(){
      if(targets.get(id)!==pending)return;
      clearTarget(id);
      refreshTarget();
    }
    if(a==='position'){
      pending.timeout=setTimeout(rollback,60000);
      targets.set(id,pending);
    }
    refreshTarget();
    action(async()=>{try{await adapter.cover(id,a,v);}catch(error){rollback();throw error;}});
  }
  const lightPressTarget=e=>e.composedPath().find(n=>n?.matches?.('button[data-tap-light],button[data-tap-media]'));
  function mediaTapGesture(b,held){
    const i=+b.dataset.placement, f=current(), p=f.placements[i], x=state.placements?.[p?.id];
    if(!p||!state.online||!x?.available)return;
    if(held){action(()=>adapter.placement(p,'advanced'));return;}
    const audio=computeAudioGroups(f);
    const myGroup=audio.playerGroup.get(x.key);
    const activeStreams=audio.groups.filter(g=>g.memberRows.some(r=>['playing','buffering','paused'].includes(r.x.rawState)));
    if(myGroup&&myGroup.members.size>1&&x.key!==myGroup.leaderId&&adapter.unjoinGroup){
      action(async()=>{await adapter.unjoinGroup(x.key);showNotice(c.audioLeftToast(p.name));});
      return;
    }
    if(myGroup&&(myGroup.members.size>1||['playing','buffering','paused'].includes(x.rawState))){
      open({kind:'audioGroup',leaderId:myGroup.leaderId,placementIdx:i},b);return;
    }
    if(activeStreams.length===1){
      const target=activeStreams[0];
      action(async()=>{await adapter.joinGroup(target.leaderId,x.key);showNotice(c.audioJoinedToast(p.name,target.leaderPlacement.name));});
      return;
    }
    if(activeStreams.length>=2){
      open({kind:'audioChoose',placementIdx:i},b);return;
    }
    action(()=>adapter.placement(p,'advanced'));
  }
  function lightGesture(b,held){
    if(b.dataset.tapMedia!==undefined){mediaTapGesture(b,held);return;}
    if(b.dataset.placement!==undefined){const p=current().placements[+b.dataset.placement],s=state.placements?.[p?.id];if(state.online&&s?.available&&(!held||s.advanced))action(()=>adapter.placement(p,held?'advanced':'toggle'));return;}
    const i=+b.dataset.key,r=current().rooms[i],s=state.rooms?.[r?.id];
    if(held){if(advanced(s))open({kind:'room',index:i},b);}else if(r&&state.online&&s?.available)action(()=>adapter.light(r,'toggle'));
  }
  const endLightPress=(e,cancel=false)=>{
    const p=pressedLight;if(!p||p.id!==e.pointerId)return;pressedLight=null;
    const rect=p.button.getBoundingClientRect(), inside=e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
    lightClick={button:p.button,t:performance.now(),cancel:cancel||p.moved||!inside,long:performance.now()-p.t>=500};
    if(!lightClick.cancel)lightGesture(p.button,lightClick.long);
    if(changesPending&&!drawing){changesPending=false;requestAnimationFrame(()=>{if(!pressedLight)render();else changesPending=true;});}
  };
  on(root,'pointerdown',e=>{const b=lightPressTarget(e);if(!b||e.button!==0||e.isPrimary===false)return;lightClick=null;pressedLight={button:b,id:e.pointerId,t:performance.now(),x:e.clientX,y:e.clientY,moved:false};});
  on(window,'pointermove',e=>{const p=pressedLight;if(p&&p.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>10)p.moved=true;});
  on(window,'pointerup',e=>endLightPress(e));on(window,'pointercancel',e=>endLightPress(e,true));
  on(root,'contextmenu',e=>{if(lightPressTarget(e))e.preventDefault();});
  on(window,'keydown',e=>{if(e.key==='Escape'&&!dialog.open&&zoom.scale>1.02){e.preventDefault();resetZoom(true);}});
  on(root,'keydown',e=>{const b=lightPressTarget(e);if(!b||!(e.key==='F10'&&e.shiftKey||e.key==='Enter'&&e.altKey||e.key==='ContextMenu'))return;e.preventDefault();lightGesture(b,true);});
  const activePointers=new Map();
  let pinch=null, pan=null;
  const stageControl=t=>Boolean(t?.closest?.('#gc-floors,#gc-zones,#gc-player,dialog'));
  const stageRel=(x,y)=>{const r=stage.getBoundingClientRect();return [x-(r.left+r.width/2),y-(r.top+r.height/2+baseShift)];};
  on(stage,'pointerdown',e=>{
    armZoomReset();
    if(dialog.open||stageControl(e.target)||(e.pointerType==='mouse'&&e.button!==0))return;
    activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(activePointers.size===2){
      if(pressedLight){pressedLight.moved=true;endLightPress(e,true);}
      pan=null;stage.classList.remove('is-panning');
      const [a,b]=[...activePointers.values()];
      const [m0x,m0y]=stageRel((a.x+b.x)/2,(a.y+b.y)/2);
      pinch={d0:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),m0x,m0y,s0:zoom.scale,tx0:zoom.tx,ty0:zoom.ty};
    }else if(activePointers.size===1&&zoom.scale>1.02){
      pan={id:e.pointerId,startX:e.clientX,startY:e.clientY,startTx:zoom.tx,startTy:zoom.ty,active:false};
    }
  });
  on(window,'pointermove',e=>{
    if(!activePointers.has(e.pointerId))return;
    activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&activePointers.size===2){
      const [a,b]=[...activePointers.values()];
      const d=Math.hypot(a.x-b.x,a.y-b.y), [mx,my]=stageRel((a.x+b.x)/2,(a.y+b.y)/2);
      const nextScale=clamp(pinch.s0*(d/pinch.d0),1,3.2), ratio=nextScale/pinch.s0;
      zoom.scale=nextScale;zoom.tx=mx-(pinch.m0x-pinch.tx0)*ratio;zoom.ty=my-(pinch.m0y-pinch.ty0)*ratio;zoom.zone=nextScale<=1.01?'all':'';
      applyZoom(false);
    }else if(pan&&pan.id===e.pointerId&&zoom.scale>1.02){
      const dx=e.clientX-pan.startX, dy=e.clientY-pan.startY;
      if(!pan.active&&Math.hypot(dx,dy)>10){pan.active=true;stage.classList.add('is-panning');}
      if(pan.active){zoom.tx=pan.startTx+dx;zoom.ty=pan.startTy+dy;zoom.zone='';applyZoom(false);}
    }
  });
  const endStagePointer=e=>{
    if(!activePointers.has(e.pointerId))return;
    if(pan&&pan.id===e.pointerId){
      if(pan.active){suppressClickUntil=performance.now()+260;stage.classList.remove('is-panning');}
      pan=null;
    }
    activePointers.delete(e.pointerId);
    if(activePointers.size<2)pinch=null;
    armZoomReset();
  };
  on(window,'pointerup',endStagePointer);on(window,'pointercancel',endStagePointer);
  stage.addEventListener('wheel',e=>{
    if(dialog.open||stageControl(e.target))return;
    e.preventDefault();
    const [mx,my]=stageRel(e.clientX,e.clientY);
    const factor=Math.exp(-e.deltaY*(e.ctrlKey?.01:.0025));
    const nextScale=clamp(zoom.scale*factor,1,3.2);
    if(nextScale<=1.01){resetZoom(false);return;}
    const ratio=nextScale/zoom.scale;
    zoom.tx=mx-(mx-zoom.tx)*ratio;zoom.ty=my-(my-zoom.ty)*ratio;zoom.scale=nextScale;zoom.zone='';
    applyZoom(false);
  },{passive:false,signal:controls.signal});
  on(stage,'dblclick',e=>{
    if(zoom.scale>1.02&&!e.target.closest('button,input,select,#gc-floors,#gc-zones,#gc-player,dialog'))resetZoom(true);
  });
  on(root,'click',e=>{
    if(performance.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();return;}
    const b=e.target.closest('button'), d=b?.dataset;if(!d||!shell.contains(b))return;
    if(d.zone!==undefined){zoomToZone(d.zone,true);return;}
    if(d.zoom!==undefined){stepZoom(d.zoom);return;}
    if(d.searchPlayer!==undefined){openSearch(+d.searchPlayer,b);return;}
    if(d.groupPlayer!==undefined){
      const idx=+d.groupPlayer, f=current(), p=f.placements[idx], x=state.placements?.[p?.id];
      if(p&&state.online&&x?.available){
        const g=computeAudioGroups(f).playerGroup.get(x.key);
        open({kind:'audioGroup',leaderId:g?.leaderId||x.key,placementIdx:idx},b);
      }
      return;
    }
    if(d.audioToggle!==undefined&&adapter.joinGroup&&adapter.unjoinGroup){
      const member=d.audioToggle, leader=d.audioLeader, joined=d.audioJoined==='1', roomName=d.audioName||'';
      if(joined){action(async()=>{await adapter.unjoinGroup(member);showNotice(c.audioLeftToast(roomName));});}
      else{
        const leaderName=computeAudioGroups(current()).mediaRows.find(r=>r.x.key===leader)?.p?.name||'';
        action(async()=>{await adapter.joinGroup(leader,member);showNotice(c.audioJoinedToast(roomName,leaderName));});
      }
      return;
    }
    if(d.audioLeave!==undefined&&adapter.unjoinGroup){
      const member=d.audioLeave, roomName=d.audioName||'';
      dialog.close();
      action(async()=>{await adapter.unjoinGroup(member);showNotice(c.audioLeftToast(roomName));});
      return;
    }
    if(d.audioJoinLeader!==undefined&&adapter.joinGroup){
      const leader=d.audioJoinLeader, member=d.audioJoinMember, roomName=d.audioName||'', leaderName=d.audioLeaderName||'';
      dialog.close();
      action(async()=>{await adapter.joinGroup(leader,member);showNotice(c.audioJoinedToast(roomName,leaderName));});
      return;
    }
    if(d.audioMore!==undefined){
      const p=current().placements[+d.audioMore];
      dialog.close();
      if(p)action(()=>adapter.placement(p,'advanced'));
      return;
    }
    if(d.song!==undefined&&panel?.kind==='search'){chooseSong(panel,+d.song);return;}
    if(d.npSize!==undefined){
      minimized.set(current().id,!playerBox.classList.contains('mini'));paintPlayer(current());
      playerBox.querySelector('.np-size')?.focus({preventScroll:true});return;
    }
    if(d.np!==undefined){
      const p=current().placements[+d.player];
      if(p&&!b.disabled&&state.online)action(()=>adapter.placement(p,d.np));
      return;
    }
    if(d.floor!==undefined)selectFloor(+d.floor);
    else if(d.tapLight!==undefined||d.tapMedia!==undefined){
      if(e.detail>0)return; // Pointer release already handled; click is the keyboard/AT path.
      lightGesture(b,false);
    }
    else if(d.home!==undefined&&adapter.home){action(async()=>{await display.closeFullscreen();adapter.home();});}
    else if(d.open)open({kind:d.open,index:+d.key},b);
    else if(d.dismiss!==undefined)dialog.close();
    else if(d.category){category=d.category;if(dialog.open)dialog.close();render();}
    else if(d.coverAction)coverAction(d.coverAction);
    else if(d.light||d.color!==undefined){const r=current().rooms[panel?.index];if(r)action(()=>adapter.light(r,d.light||'color',+d.color));}
    else if(d.device!==undefined){const r=current().rooms[panel?.index];if(r){dialog.close();adapter.device(r,+d.device);}}
    else if(d.placement!==undefined){const p=current().placements[+d.placement];if(p)action(()=>adapter.placement(p));}
    else if(d.scene!==undefined&&!b.disabled){
      const index=Number(d.scene),floorId=current().id,item=state.scenes?.[floorId]?.[index];
      if(item?.available&&state.online)open({kind:'confirmShortcut',index,floorId,key:item.key,name:item.name},b);
    }
    else if(d.runShortcut!==undefined&&dialog.open&&panel?.kind==='confirmShortcut'&&validShortcut(panel)){
      const confirmed=panel,f=current();
      dialog.close();
      action(()=>validShortcut(confirmed)&&adapter.scene(f,confirmed.index));
    }
  });
  on($('gc-floors'),'keydown',e=>{const target={ArrowUp:(floor+floors.length-1)%floors.length,ArrowDown:(floor+1)%floors.length,Home:0,End:floors.length-1}[e.key];if(target!==undefined){e.preventDefault();selectFloor(target);}});
  function paintCover(range){const value=range.value+'%';$('gc-cover-position')?.style.setProperty('--gc-closed',`${100-Number(range.value)}%`);$('gc-range-value').textContent=value;range.setAttribute('aria-valuetext',value);}
  on(root,'input',e=>{if(e.target.id==='gc-cover-range')paintCover(e.target);if(e.target.id==='gc-light-range')$('gc-range-value').textContent=e.target.value+'%'});
  on(root,'pointerdown',e=>{if(['gc-cover-range','gc-light-range'].includes(e.target.id)){drawing=true;if(e.target.id==='gc-cover-range')$('gc-cover-position')?.setAttribute('data-dragging','');}});
  function requestPosition(range,value){if(value!==Number(range.dataset.reported))coverAction('position',value);}
  // Range keyboard behavior varies with writing-mode and direction across engines.
  on(root,'keydown',e=>{const range=e.target;if(range.id!=='gc-cover-range'||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;const current=Number(range.value), value={ArrowUp:current+1,ArrowRight:current+1,ArrowDown:current-1,ArrowLeft:current-1,PageUp:current+10,PageDown:current-10,Home:0,End:100}[e.key];if(value===undefined)return;e.preventDefault();requestPosition(range,Math.max(0,Math.min(100,value)));});
  const release=()=>{if(drawing){drawing=false;$('gc-cover-position')?.removeAttribute('data-dragging');if(changesPending){changesPending=false;requestAnimationFrame(render);}}};
  on(window,'pointerup',()=>{const slider=$('gc-cover-range');if(pendingCoverPosition!==null&&slider)requestPosition(slider,pendingCoverPosition);pendingCoverPosition=null;release();});
  on(window,'pointercancel',()=>{const slider=$('gc-cover-range');pendingCoverPosition=null;if(drawing&&slider){slider.value=slider.dataset.reported;paintCover(slider);}release();});
  on(root,'change',e=>{const value=+e.target.value;if(e.target.id==='gc-cover-range'){if(drawing)pendingCoverPosition=value;else requestPosition(e.target,value);}if(e.target.id==='gc-light-range'){const r=current().rooms[panel?.index];if(r)action(()=>adapter.light(r,'brightness',value));}});
  on(dialog,'click',e=>{if(e.target===dialog&&!(e.detail>0&&lightClick?.long&&performance.now()-lightClick.t<100))dialog.close();});
  on(dialog,'close',()=>{if(dialog.open)return;clearTimeout(panel?.timer);panel=null;armZoomReset();const source=opener;opener=null;(source?.isConnected?source:source?.dataset.open&&$('gc-targets').querySelector(`[data-open="${source.dataset.open}"][data-key="${source.dataset.key}"]`)||(source?.dataset.open==='shortcuts'?$('gc-bottom').querySelector('.gc-more-actions'):null)||$('gc-more'))?.focus({preventScroll:true});});
  display=mountGenieDisplay(root,{shell,dialog,language,scope:displayScope,on,fit,icon,openSettings:b=>open({kind:'display'},b),activity:()=>drawing||Boolean(pressedLight),hasNight:floors.some(f=>Boolean(f.nightSrc)),onAmbient:()=>render()});
  render();
  return {recovery:diagnostics.recovery,offline(){this.update({...state,online:false,force:true});},closeFullscreen:()=>display.closeFullscreen(),update(next){diagnostics.connection(next.online);const key=JSON.stringify([next.rooms,next.unplaced,next.shutters,next.placements,next.scenes,next.online,Boolean(next.isNight)]);if(key===snapshotKey&&!next.force)return;snapshotKey=key;state=next;
    if(targets.size){
      const covers=[...Object.values(next.shutters||{}),...Object.values(next.unplaced||{}).flat()];
      for(const [id,pending] of targets){
        const x=covers.find(entry=>entry?.key===id);
        if(!next.online||!x?.ready||x.position==null||!(x.features&4)||x.position===pending.value)clearTarget(id);
      }
    }
    if(drawing||pressedLight)changesPending=true;else render();},dispose(){for(const id of targets.keys())clearTarget(id);clearTimeout(panel?.timer);clearTimeout(zoomAnimTimer);clearTimeout(zoomIdleTimer);diagnostics.dispose();clearInterval(timer);clearTimeout(noticeTimer);observer.disconnect();controls.abort();display.dispose();}};
}
