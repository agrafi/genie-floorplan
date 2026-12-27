const GENIE_HOME_ID = /^[a-z][a-z0-9_-]{0,63}$/;
const GENIE_ENTITY = /^(light|switch|fan|cover|climate|media_player|vacuum|camera|lock|sensor|binary_sensor|scene|script)\.[a-z0-9_]+$/;
const HA_RGB = ['xy','hs','rgb','rgbw','rgbww'];
const HA_DIM = ['brightness','color_temp','xy','hs','rgb','rgbw','rgbww','white'];
// Fallback for a Hebrew card hosted in a non-Hebrew HA session. Owner names stay unchanged.
const HA_HE_STATES={on:'פעיל',off:'כבוי',open:'פתוח',closed:'סגור',opening:'נפתח',closing:'נסגר',locked:'נעול',unlocked:'לא נעול',locking:'ננעל',unlocking:'משתחרר',jammed:'תקוע',docked:'בתחנת העגינה',cleaning:'מנקה',returning:'בדרך לתחנת העגינה',paused:'מושהה',idle:'ממתין',playing:'מנגן',buffering:'טוען',standby:'בהמתנה',heat:'חימום',cool:'קירור',heat_cool:'חימום וקירור',auto:'אוטומטי',dry:'ייבוש',fan_only:'אוורור',recording:'מקליט',streaming:'משדר',pending:'ממתין'};
const isRecord = value => value && typeof value==='object'&&!Array.isArray(value);
const entityDomain = id => typeof id==='string'&&GENIE_ENTITY.test(id)?id.split('.')[0]:null;
const live = value => typeof value?.state==='string'&&!['unknown','unavailable'].includes(value.state);
const GENIE_QUICK_ICONS = [...GENIE_PLACE_ICONS,'script','sun','moon','shadeOpen','shadeClosed'];
const quickID = entry => typeof entry==='string'?entry:entry?.entity;
const quickDomain = id => ['scene','script'].includes(entityDomain(id));
const quickReady = (id,value) => entityDomain(id)==='scene'?sceneReady(value):live(value);
function genieHomeURL(path,origin){
  const fallback=new URL('/lovelace',origin);
  let target=fallback;
  if(typeof path==='string' && /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?(?:[?#][^\s\\]*)?$/i.test(path)) {
    const candidate=new URL(path,origin);if(candidate.origin===origin)target=candidate;
  }
  target.searchParams.set('disable_km','');return target.pathname+target.search+target.hash;
}
const sceneReady = value => typeof value?.state==='string'&&value.state!=='unavailable';
// Power/operation is decided from raw HA states, never from translated labels.
const HA_MARKER_ACTIVE = {light:['on'],switch:['on'],fan:['on'],climate:['heat','cool','heat_cool','auto','dry','fan_only'],media_player:['on','playing','buffering'],vacuum:['cleaning','returning'],camera:['streaming','recording']};
const localHomeName = value => typeof value==='string'?value.trim().slice(0,100):'';
const percent = value => Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):null;

class GenieFloorplan extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'});this._generation=0;this._retryAt=0;this._failureSince=null;this._nextPing=0;this._nextProbe=0;this._attempts=0}
  setConfig(config){
    if(!config||typeof config.home!=='string'||!GENIE_HOME_ID.test(config.home))throw Error('Set home to a local Genie Floorplan home ID');
    if(['scene','assets','images','entities','cover','bindings'].some(key=>Object.hasOwn(config,key)))throw Error('Store the home in the Genie Floorplan integration, not in dashboard YAML');
    this._synthetic=null;this._displayLanguage=null;this._config={home:config.home,language:config.language,homeName:localHomeName(config.home_name),homePath:config.home_path};this._stop();this._connect();
  }
  _setSynthetic(config,fixture){
    this._config={language:config.language,homeName:localHomeName(config.home_name)};this._stop();this._synthetic={...fixture,bindings:{lights:config.entities||{},cover:config.cover,shutters:config.shutters||{},devices:config.devices||{},scenes:config.scenes||{}}};
    this._mount(this._synthetic);this._sync();
  }
  connectedCallback(){
    if(this._synthetic&&!this._dashboard)this._mount(this._synthetic);
    if(!this._watch){
      this._watch=new AbortController();
      const wake=()=>{if(!document.hidden){this._nextPing=0;this._watchdog();}};
      for(const [target,type] of [[window,'online'],[window,'pageshow'],[document,'visibilitychange']])target.addEventListener(type,wake,{signal:this._watch.signal});
      this._watchTimer=setInterval(()=>this._watchdog(),5000);
    }
    this._connect();
  }
  disconnectedCallback(){this._watch?.abort();this._watch=null;clearInterval(this._watchTimer);this._stop()}
  getCardSize(){return 7}
  set hass(hass){this._hass=hass;this._connect()}
  _lang(){return (this._displayLanguage||this._config?.language||this._hass?.language||'en').toLowerCase().startsWith('he')?'he':'en'}
  _message(kind){
    const he=this._lang()==='he';const text=({loading:he?'מפת הבית נטענת…':'Loading floorplan…',offline:he?'אין חיבור ל־Home Assistant.':'Home Assistant is disconnected.',denied:he?'אין לך הרשאה לצפות במפה הזאת.':'You do not have permission to view this floorplan.',missing:he?'המפה אינה זמינה. בדוק את ההגדרות המקומיות.':'Floorplan unavailable. Check the local Genie Floorplan setup.'})[kind];
    const panel=document.createElement('ha-card');panel.dir=he?'rtl':'ltr';panel.style.padding='16px';panel.setAttribute('role','status');panel.textContent=text;if(this._messageKind===kind&&this.shadowRoot.firstChild?.localName==='ha-card')return;
    this._messageKind=kind;this.shadowRoot.replaceChildren(panel);
  }
  _cancelLoad(){this._generation++;clearTimeout(this._loadTimer);clearTimeout(this._pingTimer);this._loadTimer=null;this._pingTimer=null;this._attempted=false;this._pingPending=false}
  _stop(){this._cancelLoad();this._dashboard?.dispose();this._dashboard=null;this._session=null;this._wasOffline=false;this._retryAt=0;this._attempts=0;this._failureSince=null;this._terminal=false;this._nextPing=0;this._nextProbe=0;this._probe?.abort();this._probe=null;this._scene=null;this._bindings=null;this._watchedIds=null;this._lastStates=null;this._lastOnline=null;this._lastLang=null;this._messageKind=null;this.shadowRoot.replaceChildren()}
  _scope(){return [this._session?.user,this._config?.home]}
  _recoveryLog(event){
    if(!this._session)return;
    if(this._dashboard){this._dashboard.recovery(event);return;}
    const key=genieDisplayKey(this._scope())?.replace('genie.display.v1.','genie.diagnostics.v2.');
    try{if(key){const rows=JSON.parse(localStorage.getItem(key)||'[]');localStorage.setItem(key,JSON.stringify([...(Array.isArray(rows)?rows:[]).slice(-99),[Date.now(),event]]));}}catch{}
  }
  _markOffline(){
    if(!this._wasOffline){
      this._cancelLoad();this._wasOffline=true;this._failureSince??=Date.now();
      this._dashboard?.offline();this._recoveryLog('Recovery disconnected');
    }
  }
  _connect(){
    if(!this.isConnected||!this._config)return;
    const h=this._hass;if(this._synthetic){this._sync();return}
    const user=h?.user;
    // Never retain private art across user or connection changes.
    if(this._session&&(this._session.user!==user?.id||this._session.connection!==h?.connection))this._stop();
    if(!user?.id||typeof h.callWS!=='function'){this._message('loading');return;}
    if(!this._session)this._session={user:user.id,connection:h.connection};
    if(h.connected===false||h.connection?.connected===false){
      if(this._terminal){this._terminal=false;this._retryAt=0;}
      this._markOffline();if(!this._dashboard)this._message('offline');return;
    }
    if(this._terminal)return;
    if(this._dashboard&&!this._wasOffline){this._sync();return;}
    if(this._attempted||Date.now()<this._retryAt)return;
    this._attempted=true;const generation=this._generation,home=this._config.home;
    if(!this._dashboard)this._message('loading');
    if(this._failureSince!==null)this._recoveryLog('Recovery retry');
    const fail=error=>{
      if(generation!==this._generation||!this.isConnected||!this._attempted)return;
      this._cancelLoad();this._failureSince??=Date.now();
      // A denial or unavailable home is never healed by repeated reloads. Remove any old map.
      if(['unauthorized','home_unavailable'].includes(error?.code)){
        this._recoveryLog('Recovery access unavailable');this._dashboard?.dispose();this._dashboard=null;this._scene=null;this._bindings=null;this._terminal=true;
        this._message(error.code==='unauthorized'?'denied':'missing');return;
      }
      this._wasOffline=true;this._dashboard?.offline();this._attempts++;
      this._retryAt=Date.now()+Math.min(30000,2000*2**Math.min(this._attempts-1,4));
      this._recoveryLog(error?.code==='genie_timeout'?'Recovery load timeout':'Recovery load failed');
      if(!this._dashboard)this._message('offline');
    };
    this._loadTimer=setTimeout(()=>fail({code:'genie_timeout'}),12000);
    Promise.resolve().then(()=>generation===this._generation?h.callWS({type:'genie_floorplan/get_home',home_id:home}):null).then(payload=>{
      if(generation!==this._generation||!this.isConnected||!this._attempted)return;
      if(this._hass?.connected===false||this._hass?.connection?.connected===false){this._markOffline();return;}
      const recovering=this._failureSince!==null;
      this._mount(payload);
      this._wasOffline=false;
      this._sync(true);
      clearTimeout(this._loadTimer);this._loadTimer=null;this._attempted=false;this._wasOffline=false;this._failureSince=null;this._attempts=0;this._retryAt=0;this._nextPing=Date.now()+30000;
      if(recovering)this._recoveryLog('Recovery succeeded');
    }).catch(fail);
  }
  _wallMode(){
    if(this.shadowRoot.querySelector('main[data-gc-wall]'))return true;
    try{return genieDisplayPrefs(JSON.parse(localStorage.getItem(genieDisplayKey(this._scope())))).wall;}catch{return false;}
  }
  _watchdog(){
    if(!this.isConnected||!this._config||this._synthetic||document.hidden)return;
    const h=this._hass,now=Date.now();
    if(!this._dashboard||this._wasOffline||h?.connected===false||h?.connection?.connected===false||this._session?.user!==h?.user?.id||this._session?.connection!==h?.connection)this._connect();
    if(!this._session||this._terminal)return;
    // Use the host websocket's supported ping API, never a separate credential/socket.
    if(this._dashboard&&!this._wasOffline&&!this._pingPending&&now>=this._nextPing&&typeof h?.connection?.ping==='function'){
      this._pingPending=true;this._nextPing=now+30000;const generation=this._generation;
      const finish=ok=>{
        if(generation!==this._generation||!this._pingPending)return;
        clearTimeout(this._pingTimer);this._pingTimer=null;this._pingPending=false;
        if(!ok){this._markOffline();this._recoveryLog('Recovery heartbeat failed');this._connect();}
      };
      this._pingTimer=setTimeout(()=>finish(false),8000);
      Promise.resolve().then(()=>h.connection.ping()).then(()=>finish(true),()=>finish(false));
    }
    if(this._failureSince!==null&&now-this._failureSince>=30000&&now>=this._nextProbe&&this._wallMode()&&navigator.onLine!==false)this._probeReload();
  }
  async _probeReload(){
    if(this._probe)return;
    const generation=this._generation,key=genieDisplayKey(this._scope())?.replace('genie.display.v1.','genie.recovery.v1.');
    const now=Date.now();this._nextProbe=now+30000;
    // Without persistent storage there is no safe way to enforce a reload cooldown.
    try{if(!key||now-Number(localStorage.getItem(key)||0)<300000)return;}catch{return;}
    const controller=new AbortController();this._probe=controller;
    const timer=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetch('/',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
      void response.body?.cancel().catch(()=>{});
      if(!response.ok||generation!==this._generation||!this.isConnected||document.hidden||this._terminal||this._failureSince===null||!this._wallMode()||this.shadowRoot.getElementById('gc-dialog')?.open)return;
      try{localStorage.setItem(key,String(Date.now()));}catch{return;}
      this._recoveryLog('Recovery page reload');window.location.reload();
    }catch{}finally{clearTimeout(timer);if(this._probe===controller)this._probe=null;}
  }
  _collectWatched(bindings){
    const watched=new Set(['sun.sun']);
    const add=id=>{if(entityDomain(id))watched.add(id);};
    add(bindings?.cover);
    for(const section of ['lights','covers','shutters','devices','placements']){
      const entries=bindings?.[section];
      if(!isRecord(entries))continue;
      for(const val of Object.values(entries))for(const id of Array.isArray(val)?val:[val])add(id);
    }
    if(isRecord(bindings?.scenes)){
      for(const list of Object.values(bindings.scenes))if(Array.isArray(list))for(const entry of list)add(quickID(entry));
    }
    return watched;
  }
  _watchSnapshot(v){
    const a=v?.attributes;
    return {ref:v,s:v?.state,u:v?.last_updated,b:a?.brightness,r:a?.rgb_color,p:a?.current_position,f:a?.supported_features,m:a?.supported_color_modes,n:a?.friendly_name,t:a?.media_title,mp:a?.media_position,gm:a?.group_members,ml:a?.matrix_leader};
  }
  _watchSame(p,v){
    if(!p||v!==p.ref)return false;
    const a=v?.attributes;
    return v?.state===p.s&&v?.last_updated===p.u&&a?.brightness===p.b&&a?.rgb_color===p.r&&a?.current_position===p.p&&a?.supported_features===p.f&&a?.supported_color_modes===p.m&&a?.friendly_name===p.n&&a?.media_title===p.t&&a?.media_position===p.mp&&a?.group_members===p.gm&&a?.matrix_leader===p.ml;
  }
  _mount(payload){
    const scene=parseScene(payload?.scene,payload?.assets), bindings=payload?.bindings;
    if(!isRecord(bindings))throw Error('Invalid Genie Floorplan bindings');
    this._dashboard?.dispose();this._dashboard=null;this._messageKind=null;
    this._scene=scene;this._bindings=bindings;
    this._watchedIds=this._collectWatched(bindings);this._lastStates=new Map();this._lastOnline=null;this._lastLang=null;
    this.shadowRoot.innerHTML=GENIE_COMPACT_STYLES+genieCardLayout;
    this._dashboard=mountCompactGenie(this.shadowRoot,{floors:scene.floors,language:this._lang(),homeName:this._config.homeName,displayScope:this._synthetic?['genie-fictional','demo']: [this._session?.user,this._config.home],adapter:{
      search:(p,key,q)=>this._searchSongs(p,key,q),playSong:(p,key,item)=>this._playSong(p,key,item),
      joinGroup:(leaderId,memberId)=>this._joinAudio(leaderId,memberId),unjoinGroup:memberId=>this._unjoinAudio(memberId),
      light:(r,a,v)=>this._act(r,a,v), cover:(id,a,v)=>this._actCover(id,a,v), device:(r,i)=>this._device(r,i), placement:(p,a)=>this._actPlacement(p,a), scene:(f,i)=>this._quick(f,i),
      home:this._synthetic||!this._hass?.panels?null:()=>this.ownerDocument.defaultView.location.assign(genieHomeURL(this._config.homePath,this.ownerDocument.defaultView.location.origin))
    }});
  }
  _id(section,id){const values=this._bindings?.[section];return isRecord(values)&&Object.hasOwn(values,id)?values[id]:undefined}
  _entity(id){const states=this._hass?.states;return entityDomain(id)&&states&&Object.hasOwn(states,id)?states[id]:undefined}
  _lights(r){const raw=this._id('lights',r.id), list=Array.isArray(raw)?raw:typeof raw==='string'?[raw]:[];return [...new Set(list.filter(id=>['light','switch'].includes(entityDomain(id))))].slice(0,8)}
  _light(r){return this._lights(r)[0]??null}
  _coverID(f){const id=this._id('covers',f.id)??(this._scene.coverFloor===f.id?this._bindings.cover:null);return entityDomain(id)==='cover'?id:null}
  _shutterID(shutter){const id=this._id('shutters',shutter.id);return entityDomain(id)==='cover'?id:null}
  _actCover(id,action,value){
    if(entityDomain(id)!=='cover'||!this._canAct())return;
    const v=this._entity(id), features=Number(v?.attributes?.supported_features);
    const service={open:['open_cover',1],close:['close_cover',2],position:['set_cover_position',4],stop:['stop_cover',8]}[action];
    if(!live(v)||!service||!(features&service[1]))return;
    const data={entity_id:id};if(action==='position'){const pos=percent(value);if(pos===null)return;data.position=pos}
    return this._hass.callService('cover',service[0],data);
  }
  _coverState(id){
    const v=this._entity(id);return {key:id,name:this._format(id,v).name,ready:live(v),state:v?.state,position:percent(v?.attributes?.current_position),features:Number(v?.attributes?.supported_features)||0};
  }
  _devices(r){const list=this._id('devices',r.id);return Array.isArray(list)?[...new Set(list.filter(x=>['climate','media_player','vacuum','camera','lock','sensor','binary_sensor','cover'].includes(entityDomain(x))))].slice(0,12):[]}
  _scenes(f){
    const list=this._id('scenes',f.id), seen=new Set();if(!Array.isArray(list))return [];
    return list.flatMap(entry=>{const id=quickID(entry);if(!quickDomain(id)||seen.has(id))return [];seen.add(id);return [{id,name:localHomeName(entry?.name),icon:GENIE_QUICK_ICONS.includes(entry?.icon)?entry.icon:entityDomain(id)}];}).slice(0,8);
  }
  _format(id,value){
    const name=value?.attributes?.friendly_name;
    let state;const he=this._lang()==='he', nativeLang=this._hass?.language?.toLowerCase().startsWith('he');
    try{state=live(value)&&he===Boolean(nativeLang)?this._hass.formatEntityState?.(value):null}catch{}
    if(live(value)&&he&&!['sensor'].includes(entityDomain(id))&&(!state||state===value.state)&&Object.hasOwn(HA_HE_STATES,value.state))state=HA_HE_STATES[value.state];
    if(!state&&live(value)){const unit=value?.attributes?.unit_of_measurement;state=value.state+(typeof unit==='string'&&unit?' '+unit:'')}
    const domain=entityDomain(id);
    return {name:typeof name==='string'&&name?name.slice(0,150):id, state:String(state??'').slice(0,120), available:live(value), domain, active:HA_MARKER_ACTIVE[domain]?.includes(value?.state)??false};
  }
  async _more(id){if(!live(this._entity(id))||!this._canAct())return;const generation=this._generation;await this._dashboard?.closeFullscreen();if(generation===this._generation&&this._canAct())this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:id},bubbles:true,composed:true}));}
  _canAct(){return this._hass?.connected!==false&&this._hass?.connection?.connected!==false&&!this._wasOffline&&!this._terminal&&!!(this._synthetic||this._dashboard&&this._session?.user===this._hass?.user?.id)}
  _device(r,i){const id=this._devices(r)[i];if(!['sensor','binary_sensor'].includes(entityDomain(id)))this._more(id)}
  _quick(f,i){
    const id=this._scenes(f)[i]?.id,d=entityDomain(id);
    if(!quickDomain(id)||!quickReady(id,this._entity(id))||!this._canAct())return;
    if(d==='script'&&!this._synthetic)return this._hass.callWS({type:'genie_floorplan/run_script',home_id:this._config.home,floor_id:f.id,entity_id:id});
    return this._hass.callService(d,'turn_on',{entity_id:id});
  }
  _actPlacement(p,action){
    const id=this._id('placements',p.id), v=this._entity(id), d=entityDomain(id);if(!this._canAct())return;
    if(d==='scene'&&sceneReady(v))return this._hass.callService(d,'turn_on',{entity_id:id});
    if(!live(v))return;
    if(d==='media_player'&&action){
      const cmd={previous:'media_previous_track',next:'media_next_track',play:'media_play',pause:'media_pause'}[action];
      if(typeof cmd==='string')return this._hass.callService(d,cmd,{entity_id:id});
    }
    if(action==='advanced'){this._more(id);return;}
    if(['light','switch','fan'].includes(d)&&['on','off'].includes(v.state))return this._hass.callService(d,'toggle',{entity_id:id});
    this._more(id);
  }
  _songTarget(p,key){
    const id=this._id('placements',p.id);
    if(!this._canAct()||id!==key||entityDomain(id)!=='media_player'||!live(this._entity(id)))throw Error('Player unavailable');
    return id;
  }
  async _searchSongs(p,key,query){
    const entity_id=this._songTarget(p,key);
    const response=await this._hass.callWS({type:'media_player/search_media',entity_id,search_query:query,
      media_content_type:'track',media_content_id:'tracks'});
    return response.result.filter(t=>t?.can_play&&typeof t.title==='string'&&typeof t.media_content_id==='string'&&t.media_content_id&&
      typeof t.media_content_type==='string'&&(!t.media_class||['track','music'].includes(t.media_class))).slice(0,20);
  }
  _playSong(p,key,item){
    const entity_id=this._songTarget(p,key);
    return this._hass.callService('media_player','play_media',{entity_id,
      media_content_type:item.media_content_type,media_content_id:item.media_content_id});
  }
  _placedMediaIds(){
    const values=this._bindings?.placements;
    return new Set(isRecord(values)?Object.values(values).filter(id=>entityDomain(id)==='media_player'):[]);
  }
  _audioGroupMeta(id,v){
    const a=v?.attributes||{};
    const canGroup=Boolean(Number(a.supported_features)&524288); // MediaPlayerEntityFeature.GROUPING
    const groupMembers=Array.isArray(a.group_members)?a.group_members.filter(x=>typeof x==='string'&&entityDomain(x)==='media_player'):[];
    const groupLeader=groupMembers.length>0?groupMembers[0]
      :(typeof a.matrix_leader==='string'&&entityDomain(a.matrix_leader)==='media_player'?a.matrix_leader
        :(['playing','paused','buffering','on'].includes(v?.state)?id:null));
    return {canGroup,groupMembers,groupLeader};
  }
  _joinAudio(leaderId,memberId){
    if(!this._canAct()||leaderId===memberId)return;
    const allowed=this._placedMediaIds();
    if(!allowed.has(leaderId)||!allowed.has(memberId))return;
    const leader=this._entity(leaderId), member=this._entity(memberId);
    if(!live(leader)||!live(member))return;
    if(!(Number(leader.attributes?.supported_features)&524288)||!(Number(member.attributes?.supported_features)&524288))return;
    return this._hass.callService('media_player','join',{entity_id:leaderId,group_members:[memberId]});
  }
  _unjoinAudio(memberId){
    if(!this._canAct())return;
    const allowed=this._placedMediaIds();
    if(!allowed.has(memberId))return;
    const member=this._entity(memberId);
    if(!live(member)||!(Number(member.attributes?.supported_features)&524288))return;
    return this._hass.callService('media_player','unjoin',{entity_id:memberId});
  }
  _nowPlaying(v,id){
    const a=v?.attributes||{},text=x=>typeof x==='string'?x.slice(0,180):'';
    const url=a.entity_picture;
    const art=typeof url==='string'&&/^\/api\/(media_player_proxy|image_proxy|image|media_source_proxy)\//.test(url)?url:'';
    return {status:v?.state,title:text(a.media_title),artist:text(a.media_artist),art,
      searchable:Boolean(Number(a.supported_features)&4194304), // MediaPlayerEntityFeature.SEARCH_MEDIA
      ...this._audioGroupMeta(id,v),
      flags:Number(a.supported_features)||0,duration:Number(a.media_duration)||0,
      position:Number.isFinite(a.media_position)?Math.max(0,a.media_position):null,
      updated:Date.parse(a.media_position_updated_at)||0};
  }
  _sync(force=false){
    if(!this._dashboard)return;
    if(this._wasOffline){this._dashboard.offline();return;}
    const states=this._hass?.states, online=Boolean(this._hass&&this._hass.connected!==false), lang=this._lang();
    if(!force&&this._watchedIds&&this._lastStates?.size){
      let changed=online!==this._lastOnline||lang!==this._lastLang;
      if(!changed){
        for(const id of this._watchedIds){
          const v=states&&Object.hasOwn(states,id)?states[id]:undefined;
          if(!this._watchSame(this._lastStates.get(id),v)){changed=true;break;}
        }
      }
      if(!changed)return;
    }
    if(this._watchedIds&&this._lastStates){
      this._lastOnline=online;this._lastLang=lang;
      for(const id of this._watchedIds){
        const v=states&&Object.hasOwn(states,id)?states[id]:undefined;
        this._lastStates.set(id,this._watchSnapshot(v));
      }
    }
    const rooms=Object.create(null),unplaced=Object.create(null),shutters=Object.create(null),placements=Object.create(null),scenes=Object.create(null);
    const positioned=new Set(this._scene.floors.flatMap(f=>f.shutters.map(s=>this._shutterID(s)).filter(Boolean)));
    for(const f of this._scene.floors){
      const coverIDs=new Set([this._coverID(f)]);
      for(const r of f.rooms){
        const ids=this._lights(r), configured=ids.length>0;
        const modesOf=v=>Array.isArray(v?.attributes?.supported_color_modes)?v.attributes.supported_color_modes:[];
        const liveEntries=ids.map(id=>({id,v:this._entity(id)})).filter(({v})=>['on','off'].includes(v?.state));
        const onEntries=liveEntries.filter(({v})=>v.state==='on');
        const available=liveEntries.length>0, on=onEntries.length>0;
        const lightEntries=liveEntries.filter(({id})=>entityDomain(id)==='light');
        const onLightEntries=lightEntries.filter(({v})=>v.state==='on');
        const dimmer=lightEntries.some(({v})=>modesOf(v).some(x=>HA_DIM.includes(x)));
        const rgb=lightEntries.some(({v})=>modesOf(v).some(x=>HA_RGB.includes(x)));
        const dimLevels=onLightEntries.filter(({v})=>modesOf(v).some(x=>HA_DIM.includes(x))&&Number.isFinite(v.attributes?.brightness)).map(({v})=>percent(v.attributes.brightness/255*100)).filter(n=>n!==null);
        const level=dimLevels.length?Math.round(dimLevels.reduce((s,n)=>s+n,0)/dimLevels.length):(!on&&ids.length===1?percent(liveEntries[0]?.v?.attributes?.brightness/255*100)??76:76);
        const hasRgb=v=>Array.isArray(v?.attributes?.rgb_color)&&v.attributes.rgb_color.length===3&&v.attributes.rgb_color.every(Number.isFinite);
        const rgbSource=(onLightEntries.find(({v})=>hasRgb(v))||lightEntries.find(({v})=>hasRgb(v)))?.v?.attributes?.rgb_color;
        const actualRgb=rgbSource?rgbSource.map(x=>Math.max(0,Math.min(255,Math.round(x)))):null;
        const color=actualRgb?GENIE_SHADES.map(x=>x[1].slice(1).match(/../g).map(v=>parseInt(v,16))).map(c=>c.reduce((sum,x,i)=>sum+(x-actualRgb[i])**2,0)).reduce((min,n,i,all)=>n<all[min]?i:min,0):0;
        const devices=this._devices(r);
        devices.filter(d=>entityDomain(d)==='cover').forEach(d=>coverIDs.add(d));
        rooms[r.id]={kind:r.kind==='fan'?'fan':'light',key:ids.length?ids.join(','):null,configured,on,available,level,color,actualRgb,rgb,dimmer,devices:devices.map(id=>this._format(id,this._entity(id)))};
      }
      unplaced[f.id]=[...coverIDs].filter(id=>id&&!positioned.has(id)).map(id=>this._coverState(id));
      for(const s of f.shutters){const id=this._shutterID(s);if(id)shutters[s.id]=this._coverState(id);}
      for(const p of f.placements){const id=this._id('placements',p.id), d=entityDomain(id);if(!GENIE_PLACE_DOMAINS.includes(d))continue;const v=this._entity(id);placements[p.id]={...this._format(id,v),...(d==='media_player'?{rawState:v?.state,...this._audioGroupMeta(id,v)}:{}),...(f.nowPlaying&&d==='media_player'?{music:this._nowPlaying(v,id)}:{}),key:id,kind:genieKind(p.kind,d),advanced:d==='light'&&v?.attributes?.supported_color_modes?.some?.(m=>HA_DIM.includes(m)||HA_RGB.includes(m))===true,available:d==='scene'?sceneReady(v):live(v),on:d==='cover'?['open','opening'].includes(v?.state):v?.state==='on'};}
      scenes[f.id]=this._scenes(f).map(({id,name,icon})=>{const v=this._entity(id), formatted=this._format(id,v);return {...formatted,key:id,name:name||formatted.name,icon,available:quickReady(id,v)}});
    }
    const isNight=this._hass?.states?.['sun.sun']?.state==='below_horizon';
    this._dashboard.update({rooms,unplaced,shutters,placements,scenes,isNight,online:Boolean(this._hass&&this._hass.connected!==false),force});
  }
  async _act(r,action,value){
    const ids=this._lights(r), liveEntries=ids.map(id=>({id,v:this._entity(id),domain:entityDomain(id)})).filter(({v})=>['on','off'].includes(v?.state));
    if(!this._canAct()||!liveEntries.length)return;
    if(action==='toggle'){
      if(ids.length===1)return this._hass.callService(liveEntries[0].domain,'toggle',{entity_id:liveEntries[0].id});
      const onEntries=liveEntries.filter(({v})=>v.state==='on');
      const service=onEntries.length?'turn_off':'turn_on', targets=onEntries.length?onEntries:liveEntries;
      const byDomain=new Map();
      for(const {id,domain} of targets){const list=byDomain.get(domain)||[];list.push(id);byDomain.set(domain,list);}
      await Promise.all([...byDomain].map(([domain,list])=>this._hass.callService(domain,service,{entity_id:list.length===1?list[0]:list})));
      return;
    }
    const modesOf=v=>Array.isArray(v.attributes?.supported_color_modes)?v.attributes.supported_color_modes:[];
    if(action==='color'&&GENIE_SHADES[value]){
      const targets=liveEntries.filter(({domain,v})=>domain==='light'&&modesOf(v).some(x=>HA_RGB.includes(x))).map(({id})=>id);
      if(targets.length)return this._hass.callService('light','turn_on',{entity_id:targets.length===1?targets[0]:targets,rgb_color:GENIE_SHADES[value][1].slice(1).match(/../g).map(x=>parseInt(x,16))});
    }
    if(action==='brightness'&&percent(value)!==null){
      const targets=liveEntries.filter(({domain,v})=>domain==='light'&&modesOf(v).some(x=>HA_DIM.includes(x))).map(({id})=>id);
      if(targets.length)return this._hass.callService('light','turn_on',{entity_id:targets.length===1?targets[0]:targets,brightness_pct:Math.max(1,percent(value))});
    }
  }
}
if(!customElements.get('genie-floorplan'))customElements.define('genie-floorplan',GenieFloorplan);
