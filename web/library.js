"use strict";
/* Radar RSS library v1 — local only: source folders, tags, saved metadata.
   Runs after app.js without replacing the RSS collector or changing the 5-min checker.
   Browser storage is not a cloud backup. */
(function(){
const ARCHIVE_KEY='radar-saved-archive-v1';
const FOLDER_KEY='radar-source-folders-v1';
const TAG_KEY='radar-article-tags-v1';
const LIMIT=350;
const SOURCE_LIMIT=4000;
VECTOR_PATHS.folder='<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z"/>';
VECTOR_PATHS['folder-plus']='<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3zM12 11v6M9 14h6"/>';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}};
const write=(key,value)=>{
  try{localStorage.setItem(key,JSON.stringify(value));return true;}
  catch(error){console.warn('Radar RSS: no se pudo guardar',key,error);return false;}
};
const snapshot=item=>{
  if(!item||typeof item.id!=='string'||!safeURL(item.url))return null;
  return {
    id:item.id.slice(0,150),url:safeURL(item.url),
    title:String(item.title||'Sin título').slice(0,250),
    image:safeURL(item.image)||null,
    summary:String(item.summary||'').slice(0,900),
    published_at:String(item.published_at||'').slice(0,40),
    first_seen_at:String(item.first_seen_at||'').slice(0,40),
    publisher:String(item.publisher||'').slice(0,90),
    source:String(item.source||'').slice(0,120),
    source_ids:Array.isArray(item.source_ids)?item.source_ids.filter(x=>typeof x==='string').slice(0,20):[],
    categories:Array.isArray(item.categories)?item.categories.filter(x=>typeof x==='string').slice(0,10):[],
    ...(['news','opinion','analysis','press_release'].includes(item.content_type)?{content_type:item.content_type,content_type_label:String(item.content_type_label||'').slice(0,40)}:{}),
    coverage:Math.max(1,Math.min(1000,Math.trunc(Number(item.coverage)||1))),
    editorial_member_ids:Array.isArray(item.editorial_member_ids)?[...new Set(item.editorial_member_ids.filter(x=>typeof x==='string'&&x.length<=150))].slice(0,100):[],
    also_in:(Array.isArray(item.also_in)?item.also_in:[]).filter(x=>x&&typeof x==='object'&&safeURL(x.url)&&typeof x.source_id==='string').slice(0,20).map(x=>({
      id:typeof x.id==='string'?x.id.slice(0,150):'',url:safeURL(x.url),
      title:String(x.title||'').slice(0,250),publisher:String(x.publisher||'').slice(0,90),
      source:String(x.source||'').slice(0,120),source_id:x.source_id.slice(0,150),
      category:String(x.category||'').slice(0,150),published_at:String(x.published_at||'').slice(0,40),
      ...(['news','opinion','analysis','press_release'].includes(x.content_type)?{content_type:x.content_type}:{}),
      is_radar:Boolean(x.is_radar)
    })),
    is_radar:Boolean(item.is_radar)
  };
};
const rawArchive=read(ARCHIVE_KEY,[]);
let archive=new Map((Array.isArray(rawArchive)?rawArchive:[]).slice(-LIMIT).map(snapshot).filter(Boolean).map(x=>[x.id,x]));
const rawFolders=read(FOLDER_KEY,{});
let folders=Object.create(null);
function readFolders(data){
  const result=Object.create(null);
  if(!data||typeof data!=='object'||Array.isArray(data))return result;
  for(const [name,ids] of Object.entries(data).slice(0,25)){
    if(!name.trim()||name.length>45||!Array.isArray(ids)||name==='__proto__')continue;
    result[name]=[...new Set(ids.filter(x=>typeof x==='string'&&x.length<150))].slice(0,SOURCE_LIMIT);
  }
  return result;
}
folders=readFolders(rawFolders);
const rawTags=read(TAG_KEY,{});
let tags=Object.create(null);
function readTags(data){
  const output=Object.create(null);
  if(!data||typeof data!=='object'||Array.isArray(data))return output;
  for(const [id,values] of Object.entries(data).slice(-3000)){
    if(!id||id.length>150||!Array.isArray(values))continue;
    output[id]=[...new Set(values.filter(x=>typeof x==='string').map(x=>x.trim()).filter(x=>x&&x.length<=30))].slice(0,8);
  }
  return output;
}
tags=readTags(rawTags);
let activeFolder=null,activeTag='',pendingSourceNavigation=null;
// Registered local preference modules participate in the existing v3 backup.
const backupExtensions=new Map();
function registerBackupModule(name,module){
 const reserved=['__proto__','prototype','constructor','agendaPreferences','followedTopics','v12Preferences','savedSearches'];
 if(typeof name!=='string'||!/^[a-z][a-zA-Z0-9]{0,50}$/.test(name)||reserved.includes(name)||backupExtensions.has(name)||
    !module||!['validate','export','restore','reset'].every(key=>typeof module[key]==='function'))return false;
 backupExtensions.set(name,module);return true;
}
function cleanExtensionModules(input){
 const result=Object.create(null);
 if(!input||typeof input!=='object'||Array.isArray(input))return result;
 for(const [name,module] of backupExtensions)if(Object.hasOwn(input,name))result[name]=module.validate(input[name]);
 return result;
}
function exportExtensionModules(){
 const result=Object.create(null);
 for(const [name,module] of backupExtensions)result[name]=module.validate(module.export());
 return result;
}
function restoreExtensionModules(input,options={}){
 const clean=cleanExtensionModules(input),before=new Map(),applied=[];
 for(const name of Object.keys(clean)){const module=backupExtensions.get(name);before.set(name,module.validate(module.export()));}
 try{for(const name of Object.keys(clean)){applied.push(name);backupExtensions.get(name).restore(clean[name],options);}}
 catch(error){for(const name of applied.reverse()){try{backupExtensions.get(name).restore(before.get(name),{persist:false});}catch{}}throw error;}
}
function resetBackupModules(){
 let failure=null;
 for(const module of backupExtensions.values()){try{module.reset();}catch(error){failure=error;}}
 if(failure)throw failure;
}
function beginPreferenceImport(){
 const previous={...state},domain={archive:new Map(archive),folders,defaults,tags,activeFolder,activeTag};
 const modules=backupModules(),storage=new Map();
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith('radar-'))storage.set(key,localStorage.getItem(key));}
 return function rollback(){
  let failure=null;
  try{
   const current=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith('radar-'))current.push(key);}
   for(const key of current)if(!storage.has(key))localStorage.removeItem(key);
   for(const [key,value] of storage)if(localStorage.getItem(key)!==value)localStorage.setItem(key,value);
  }catch(error){failure=error;}
  Object.assign(state,previous);archive=domain.archive;folders=domain.folders;defaults=domain.defaults;tags=domain.tags;activeFolder=domain.activeFolder;activeTag=domain.activeTag;
  restoreModules(modules,{persist:false});
  if(failure)throw failure;
 };
}
// Read-only snapshot for the feed's visible filter summary; no library data is removed.
window.RadarLibrary=Object.freeze({
 registerBackupModule,resetBackupModules,
 getSavedStories(){return savedNews().map(snapshot).filter(Boolean);},
 getSourceGroups(){return sourceGroups();},
 getFeedFilters(){return {
  folder:activeFolder?{id:activeFolder,label:activeFolder,kind:'manual'}:
   state.category!=='all'?{id:state.category,label:folderName('default',state.category),kind:'default'}:null,
  tag:activeTag
 };},
 clearTagFilter(){activeTag='';const select=document.getElementById('libraryTagFilter');if(select)select.value='';}
});

// Keep the backup schema independent of module closures; old v2/v3 backups may omit modules.
const cleanStrings=(value,limit,maxLength)=>Array.isArray(value)?[...new Set(value.filter(x=>typeof x==='string').map(x=>x.trim().slice(0,maxLength)).filter(Boolean))].slice(0,limit):[];
function cleanModules(data){
 const input=data&&typeof data==='object'&&!Array.isArray(data)?data:{};
 const result={};
 if(Object.hasOwn(input,'agendaPreferences'))result.agendaPreferences=window.RadarAgenda.validatePreferences(input.agendaPreferences);
 if(Object.hasOwn(input,'followedTopics'))result.followedTopics=cleanStrings(input.followedTopics,12,40);
 if(Object.hasOwn(input,'v12Preferences')){
  const p=input.v12Preferences&&typeof input.v12Preferences==='object'?input.v12Preferences:{};
  const categories=cleanStrings(p.categories,Math.max(state.categories.length,12),150).filter(cat=>state.categories.includes(cat));
  const scope=typeof p.briefing==='string'?p.briefing:'';
  result.v12Preferences={mine:p.mine===true,categories,briefing:['all','mine','latam','chile','venezuela','region'].includes(scope)||(scope.startsWith('cat:')&&state.categories.includes(scope.slice(4)))?scope:'all'};
 }
 if(Object.hasOwn(input,'savedSearches'))result.savedSearches=(Array.isArray(input.savedSearches)?input.savedSearches:[])
  .filter(x=>x&&typeof x==='object'&&typeof x.label==='string'&&typeof x.query==='string'&&['all','latam','chile','venezuela','region'].includes(x.geo)).slice(0,12)
  .map(x=>({label:x.label.trim().slice(0,65),query:x.query.slice(0,90),geo:x.geo,age:[0,1,7,30,90].includes(Number(x.age))?Number(x.age):0,
   category:state.categories.includes(x.category)?x.category:'all',feed:typeof x.feed==='string'&&state.sources.some(source=>source.id===x.feed)?x.feed:''}));
 Object.assign(result,cleanExtensionModules(input));
 return result;
}
function backupModules(){return cleanModules({followedTopics:read('radar-followed-topics',[]),v12Preferences:read('radar-v12-preferences',{}),savedSearches:read('radar-v12-saved-searches',[]),agendaPreferences:window.RadarAgenda.exportPreferences(),...exportExtensionModules()});}
function restoreModules(data,options={}){
 const modules=cleanModules(data);
 for(const [field,key] of [['followedTopics','radar-followed-topics'],['v12Preferences','radar-v12-preferences'],['savedSearches','radar-v12-saved-searches']])
  if(options.persist!==false&&Object.hasOwn(modules,field)&&!write(key,modules[field]))throw Error('No se pudo guardar '+field);
 if(Object.hasOwn(modules,'agendaPreferences'))window.RadarAgenda.restorePreferences(modules.agendaPreferences,options);
 restoreExtensionModules(modules,options);
}


const FOLDER_OVERLAY_KEY='radar-default-folders-v1';
let defaults=(()=>{try{const obj=JSON.parse(localStorage.getItem(FOLDER_OVERLAY_KEY)||'{}');
 const result=Object.create(null);
 if(obj&&typeof obj==='object'&&!Array.isArray(obj))
  for(const [id,v] of Object.entries(obj).slice(0,40)){
   if(id.length>150||!v||typeof v!=='object')continue;
   result[id]={name:typeof v.name==='string'?v.name.slice(0,45):'',
    hidden:v.hidden===true,sources:Array.isArray(v.sources)?[...new Set(v.sources.filter(x=>typeof x==='string'))].slice(0,SOURCE_LIMIT):null,
    excluded:Array.isArray(v.excluded)?v.excluded.filter(x=>typeof x==='string').slice(0,SOURCE_LIMIT):null};
  }
 return result;
}catch{return Object.create(null);}})();
const saveDefaults=()=>write(FOLDER_OVERLAY_KEY,defaults);
const folderName=(kind,id)=>kind==='default'?(defaults[id]?.name||categoryLabel(id)):id;
const originalSourceIds=id=>state.sources.filter(source=>source.category===id).map(source=>source.id);
function defaultSourceIds(id,preference){
 const original=originalSourceIds(id);
 if(!Array.isArray(preference?.sources))return original;
 const selected=new Set(preference.sources.filter(value=>typeof value==='string'));
 const excluded=new Set(Array.isArray(preference.excluded)?preference.excluded:original.filter(value=>!selected.has(value)));
 return [...new Set([...selected,...original.filter(value=>!excluded.has(value))])];
}
function defaultSourceSelection(id,ids,previous=defaults[id]||{}){
 const sources=[...new Set(ids)],selected=new Set(sources);
 return {...previous,sources,excluded:originalSourceIds(id).filter(value=>!selected.has(value))};
}
function folderSources(kind,id){
 if(kind!=='default')return folders[id]||[];
 const preference=defaults[id];
 // Migrate old explicit selections once the catalogue is available. Preserve
 // their current exclusions, then allow later published IDs to inherit a folder.
 if(Array.isArray(preference?.sources)&&!Array.isArray(preference.excluded)&&state.sources.length){
  preference.excluded=originalSourceIds(id).filter(value=>!preference.sources.includes(value));
  saveDefaults();
 }
 return defaultSourceIds(id,preference);
}
function sourceGroups(){
 return [...state.categories.map(id=>({key:'default:'+id,name:folderName('default',id),ids:folderSources('default',id)})),
   ...Object.entries(folders).map(([name,ids])=>({key:'manual:'+name,name,ids}))];
}
const sourceFolderNames=source=>sourceGroups().filter(group=>group.ids.includes(source.id)).map(group=>group.name);
function folderNameTaken(name,kind,id){
 const key=name.toLocaleLowerCase('es');
 return state.categories.some(x=>!(kind==='default'&&x===id)&&folderName('default',x).toLocaleLowerCase('es')===key)
  ||Object.keys(folders).some(x=>!(kind==='manual'&&x===id)&&x.toLocaleLowerCase('es')===key);
}
let folderSelection=null,folderEditor=null;
function hideFolderMenu(focus=false){
 const menu=document.getElementById('folderMenu');if(!menu||menu.hidden)return;
 menu.hidden=true;
 if(focus&&folderSelection?.anchor?.isConnected)folderSelection.anchor.focus();
 folderSelection=null;
}
function showFolderMenu(kind,id,x,y,anchor){
 hideFolderMenu();folderSelection={kind,id,anchor};
 const el=$('folderMenu');
 const forAll=kind==='all',forSection=kind==='section';
 el.setAttribute('aria-label',forSection?'Acciones de Carpetas y categorías':forAll?'Acciones de Todas las noticias':'Acciones de carpeta');
 for(const button of el.querySelectorAll('[data-folder-action]')){
  const command=button.dataset.folderAction;
  button.hidden=forSection?command!=='create':forAll?!['read','unread','view','sources'].includes(command):['unread','view'].includes(command);
  if(command==='read')button.textContent=forAll?'Marcar todas como leídas':'Marcar como leída';
  if(command==='sources')button.textContent=forAll?'Gestionar fuentes RSS':'Administrar fuentes';
 }
 el.hidden=false;
 el.style.left=Math.max(8,Math.min(x,window.innerWidth-el.offsetWidth-8))+'px';
 el.style.top=Math.max(8,Math.min(y,window.innerHeight-el.offsetHeight-8))+'px';
 [...el.querySelectorAll('[data-folder-action]')].find(button=>!button.hidden)?.focus({preventScroll:true});
}
function equipFolder(row,button,kind,id){
 if(kind!=='all'&&kind!=='section'){
  row.classList.add('folder-entry');
  row.dataset.radarSourceIds=JSON.stringify(folderSources(kind,id));
 }
 button.setAttribute('aria-keyshortcuts','Shift+F10');
 button.setAttribute('aria-description','Clic derecho o Shift+F10 para opciones. En pantallas táctiles, mantén pulsado.');
 let touchTimer=null,touchStart=null,blockClickUntil=0;
 const stopLongPress=()=>{
  if(touchTimer!==null){window.clearTimeout(touchTimer);touchTimer=null;}
  touchStart=null;
 };
 row.addEventListener('contextmenu',e=>{
  e.preventDefault();
  if(Date.now()<blockClickUntil)return;
  stopLongPress();
  showFolderMenu(kind,id,e.clientX,e.clientY,button);
 });
 row.addEventListener('keydown',e=>{
  if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){
   e.preventDefault();const r=button.getBoundingClientRect();
   showFolderMenu(kind,id,r.left+20,r.top+22,button);
  }
 });
 button.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||!e.isPrimary)return;
  stopLongPress();
  touchStart={x:e.clientX,y:e.clientY,pointerId:e.pointerId};
  touchTimer=window.setTimeout(()=>{
   if(!touchStart)return;
   blockClickUntil=Date.now()+1250;
   const {x,y}=touchStart;
   stopLongPress();
   showFolderMenu(kind,id,x,y,button);
  },550);
 });
 button.addEventListener('pointermove',e=>{
  if(touchStart&&e.pointerId===touchStart.pointerId&&
      Math.hypot(e.clientX-touchStart.x,e.clientY-touchStart.y)>12)stopLongPress();
 });
 for(const eventName of ['pointerup','pointercancel','pointerleave']){
  button.addEventListener(eventName,stopLongPress);
 }
 // La pulsación prolongada abre el menú, no navega a la carpeta.
 button.addEventListener('click',e=>{
  if(Date.now()<blockClickUntil){
   e.preventDefault();e.stopImmediatePropagation();
   blockClickUntil=0;
  }
 },true);
}
function equipDefaults(){
 const list=$('libraryFolderNav');
 [...list.querySelectorAll('.system-folder-link')].forEach((button,i)=>{
  const id=state.categories[i];if(!id)return;
  const row=mk('div','folder-default-row');
  button.replaceWith(row);row.append(button);
  row.hidden=defaults[id]?.hidden===true;
  button.querySelector('.nav-label').textContent=folderName('default',id);
  const ids=folderSources('default',id),count=unread(ids);
  button.querySelector('.nav-count').textContent=newsCountText(count);
  button.title=newsUnreadText(count)+' · '+ids.length+' fuentes';
  equipFolder(row,button,'default',id);
 });
 $('folderRestore').hidden=!state.categories.some(id=>defaults[id]?.hidden);
}
function openFolderEditor(kind,id,create=false,sources=false){
 hideFolderMenu();
 folderEditor={kind,id,create,sources,selected:new Set(create?[]:folderSources(kind,id))};
 const dialog=$('folderDialog');
 $('folderDialogTitle').textContent=create?'Nueva carpeta de fuentes':
   sources?'Administrar fuentes · '+folderName(kind,id):'Renombrar carpeta';
 $('folderNamePane').hidden=sources;
 $('folderSourcesPane').hidden=!sources;
 $('folderNameInput').value=create?'':folderName(kind,id);
 $('folderError').textContent='';
 if(sources){$('folderSourceSearch').value='';listFolderSources();}
 dialog.showModal();(sources?$('folderSourceSearch'):$('folderNameInput')).focus();
}
function listFolderSources(){
 if(!folderEditor)return;
 const filter=stripAccents($('folderSourceSearch').value.trim());
 const list=$('folderSourceList');list.replaceChildren();
 for(const source of state.sources.slice().sort((a,b)=>a.name.localeCompare(b.name,'es'))){
  if(filter&&!stripAccents(source.name+' '+categoryLabel(source.category)).includes(filter))continue;
  const row=mk('label','folder-source-row-option');
  const input=mk('input');input.type='checkbox';
  input.checked=folderEditor.selected.has(source.id);
  input.addEventListener('change',()=>{
   if(input.checked)folderEditor.selected.add(source.id);else folderEditor.selected.delete(source.id);
   $('folderSelectedCount').textContent=folderEditor.selected.size+' fuentes seleccionadas';
  });
  const info=mk('span','folder-source-text');
  info.append(mk('strong','',sourceLabel(source.name)),mk('small','',categoryLabel(source.category)));
  row.append(input,info);list.append(row);
 }
 $('folderSelectedCount').textContent=folderEditor.selected.size+' fuentes seleccionadas';
}
function saveFolderEditor(){
 const e=folderEditor;if(!e)return;
 if(e.sources){
  const ids=[...e.selected];
  if(e.kind==='default'){
   const old=defaults[e.id]||{};defaults[e.id]=defaultSourceSelection(e.id,ids,old);
   if(!saveDefaults()){defaults[e.id]=old;return $('folderError').textContent='No se pudieron guardar las fuentes.';}
  }else{
   const old=folders[e.id];folders[e.id]=ids;
   if(!write(FOLDER_KEY,folders)){folders[e.id]=old;return $('folderError').textContent='No se pudieron guardar las fuentes.';}
  }
 }else{
  const name=$('folderNameInput').value.trim().replace(/\s+/g,' ').slice(0,45);
  if(!name||name==='__proto__'||folderNameTaken(name,e.kind,e.id))
   return $('folderError').textContent='Elige un nombre diferente al de las carpetas existentes.';
  if(e.create){
   if(Object.keys(folders).length>=25)return $('folderError').textContent='Máximo de 25 carpetas.';
   folders[name]=[];
   if(!write(FOLDER_KEY,folders)){delete folders[name];return $('folderError').textContent='No se pudo guardar.';}
  }else if(e.kind==='default'){
   const old=defaults[e.id]||{};defaults[e.id]={...old,name};
   if(!saveDefaults()){defaults[e.id]=old;return $('folderError').textContent='No se pudo guardar.';}
  }else{
   const old=folders[e.id];delete folders[e.id];folders[name]=old;
   if(!write(FOLDER_KEY,folders)){delete folders[name];folders[e.id]=old;return $('folderError').textContent='No se pudo guardar.';}
   if(activeFolder===e.id)window.location.hash='#carpeta/'+encodeURIComponent(name);
  }
 }
 $('folderDialog').close();
 buildNav();renderSettingsSources();fillSelect();render();
 if(e.kind==='default'&&state.category===e.id){$('feedHeading').textContent=folderName('default',e.id);$('topbarSection').textContent=folderName('default',e.id);}
 actionToast('Carpeta actualizada.');
}
function deleteFolder(kind,id){
 hideFolderMenu();
 const warning=kind==='default'
  ?'¿Ocultar la carpeta «'+folderName(kind,id)+'»? Solo desaparece de este navegador y podrás restaurarla. Las fuentes y noticias no se borran.'
  :'¿Eliminar la carpeta «'+folderName(kind,id)+'»? No se borrarán las fuentes ni noticias.';
 if(!confirm(warning))return;
 if(kind==='default'){
  const old=defaults[id]||{};defaults[id]={...old,hidden:true};
  if(!saveDefaults()){defaults[id]=old;return actionToast('No se pudo guardar.');}
  if(state.category===id)window.location.hash='#noticias';
 }else{
  const old=folders[id];delete folders[id];
  if(!write(FOLDER_KEY,folders)){folders[id]=old;return actionToast('No se pudo eliminar.');}
  if(activeFolder===id)window.location.hash='#noticias';
 }
 buildNav();render();actionToast('Carpeta retirada de la lista.');
}
async function bulkReadHistoryReady(){
 if(hasHistory())await loadHistory();
 if(!newsCountsComplete()){
  actionToast('No se pudo verificar todo el historial. Actualiza y vuelve a intentarlo. No se cambió la lectura.');
  return false;
 }
 return true;
}
async function markAllNewsRead(){
 // Esta acción explícita incluye el historial publicado, no solo una página.
 if(!confirm('¿Marcar como leídas todas las noticias disponibles de las fuentes activas, incluido el historial?'))return;
 if(!await bulkReadHistoryReady())return;
 const active=new Set(state.sources.filter(x=>!isSourceHidden(x.id)).map(x=>x.id));
 markArticlesRead(state.items.filter(item=>(item.source_ids||[]).some(id=>active.has(id))));
}
async function markFolderRead(kind,id){
 const ids=new Set(folderSources(kind,id));
 hideFolderMenu();
 if(!await bulkReadHistoryReady())return;
 markArticlesRead(state.items.filter(item=>(item.source_ids||[]).some(source=>ids.has(source))));
}
function runFolderAction(command){
 if(!folderSelection)return;
 const {kind,id}=folderSelection;
 if(kind==='section'){
  if(command==='create')createFolder();
  else hideFolderMenu();
  return;
 }
 if(kind==='all'){
  hideFolderMenu();
  if(command==='read')void markAllNewsRead();
  else if(command==='unread'){state.mode='unread';state.page=1;goTo('all');}
  else if(command==='view'){state.mode='all';state.page=1;goTo('all');}
  else if(command==='sources'){
   setNavOpen(false,false);
   openSettings('sources');
  }
  return;
 }
 if(command==='create')createFolder();
 else if(command==='rename')openFolderEditor(kind,id);
 else if(command==='sources')openFolderEditor(kind,id,false,true);
 else if(command==='delete')deleteFolder(kind,id);
 else if(command==='read')void markFolderRead(kind,id);
}
function installFolderUI(){
 VECTOR_PATHS['rotate-ccw']='<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7"/>';
 const menu=mk('div','folder-popup-menu');menu.id='folderMenu';menu.hidden=true;
 menu.setAttribute('role','menu');menu.setAttribute('aria-label','Acciones de carpeta');
 for(const [action,label] of [['create','Crear carpeta'],['rename','Renombrar'],['sources','Administrar fuentes'],['read','Marcar como leída'],['delete','Eliminar carpeta'],['view','Ver todas las noticias'],['unread','Mostrar solo las no leídas']]){
  const b=mk('button','folder-popup-option',label);b.type='button';b.setAttribute('role','menuitem');b.dataset.folderAction=action;
  b.addEventListener('click',()=>runFolderAction(action));menu.append(b);
 }
 document.body.append(menu);
 document.addEventListener('pointerdown',event=>{
  if(!menu.hidden&&!event.target.closest('#folderMenu'))hideFolderMenu();
 });
 document.addEventListener('keydown',event=>{
  if(menu.hidden)return;
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();hideFolderMenu(true);}
  else if(['ArrowDown','ArrowUp'].includes(event.key)){
   event.preventDefault();const buttons=[...menu.querySelectorAll('button:not([hidden])')],i=buttons.indexOf(document.activeElement);
   buttons[(i+(event.key==='ArrowDown'?1:buttons.length-1))%buttons.length].focus();
  }else if(event.key==='Tab')hideFolderMenu();
 });
 window.addEventListener('resize',()=>hideFolderMenu());
 const dialog=mk('dialog','folder-manage-dialog');dialog.id='folderDialog';
 const header=mk('div','folder-dialog-top');
 const title=mk('h2','');title.id='folderDialogTitle';
 dialog.setAttribute('aria-labelledby',title.id);
 const x=mk('button','folder-dialog-close','×');x.type='button';x.setAttribute('aria-label','Cerrar');x.addEventListener('click',()=>dialog.close());
 header.append(title,x);
 const name=mk('div');name.id='folderNamePane';
 const input=mk('input','folder-dialog-input');input.id='folderNameInput';input.maxLength=45;
 input.placeholder='Nombre de carpeta';input.setAttribute('aria-label','Nombre de carpeta');
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveFolderEditor();}});
 name.append(input);
 const sources=mk('div');sources.id='folderSourcesPane';sources.hidden=true;
 const search=mk('input','folder-dialog-input');search.id='folderSourceSearch';search.type='search';
 search.placeholder='Buscar fuente RSS';search.setAttribute('aria-label','Buscar fuente RSS');
 search.addEventListener('input',listFolderSources);
 const count=mk('p','folder-source-count');count.id='folderSelectedCount';
 const list=mk('div','folder-source-choices');list.id='folderSourceList';
 sources.append(search,count,list);
 const err=mk('p','folder-dialog-error');err.id='folderError';
 const buttons=mk('div','folder-dialog-buttons');
 const cancel=mk('button','folder-dialog-cancel','Cancelar');cancel.type='button';cancel.addEventListener('click',()=>dialog.close());
 const save=mk('button','folder-dialog-save','Guardar');save.type='button';save.addEventListener('click',saveFolderEditor);
 buttons.append(cancel,save);
 dialog.append(header,name,sources,err,buttons);document.body.append(dialog);
}

const saveArchive=()=>write(ARCHIVE_KEY,[...archive.values()].slice(-LIMIT));
const savedNews=()=>{
  const found=new Map(state.items.filter(x=>state.saved.has(x.id)).map(x=>[x.id,x]));
  for(const [id,item] of archive)if(state.saved.has(id)&&!found.has(id))found.set(id,item);
  return [...found.values()];
};
function syncArchive(){
  let changed=false;
  for(const item of state.items){
    if(!state.saved.has(item.id))continue;
    const s=snapshot(item);
    if(!s)continue;
    const previous=archive.get(s.id);
    if(!previous||JSON.stringify(previous)!==JSON.stringify(s)){
      archive.delete(s.id);archive.set(s.id,s);changed=true;
    }
  }
  if(changed)saveArchive();
}
function toggleBookmark(item){
  if(state.saved.has(item.id)){
    state.saved.delete(item.id);archive.delete(item.id);
  }else{
    if(archive.size>=LIMIT){actionToast('Máximo de '+LIMIT+' noticias archivadas. Exporta un respaldo y libera espacio antes de seguir.');return;}
    const s=snapshot(item);
    if(!s){actionToast('La noticia no tiene enlace válido.');return;}
    archive.delete(s.id);archive.set(s.id,s);state.saved.add(s.id);
  }
  const saved=saveArchive();
  const restoreFocus=document.activeElement?.classList?.contains('article-save')===true;
  persist('radar-saved',state.saved);
  render();
  // Guardar vuelve a pintar las tarjetas: devolver el foco al botón equivalente
  // evita perderse en lectores de pantalla y durante la navegación con teclado.
  if(restoreFocus){
    const article=[...document.querySelectorAll('#articleGrid .article-card')].find(el=>el.dataset.articleId===item.id);
    const button=article?.querySelector('.article-save');
    if(button)button.focus({preventScroll:true});
  }
  if(!saved)actionToast('Espacio local insuficiente: exporta un respaldo desde Configuración.');
  else actionToast(state.saved.has(item.id)?'Guardada en tu biblioteca local.':'Quitada de guardadas.');
}
function unread(ids){
  const sourceIds=new Set(ids);
  return state.items.reduce((acc,item)=>acc+Number(!state.read.has(item.id)&&(item.source_ids||[]).some(id=>sourceIds.has(id)&&!isSourceHidden(id))),0);
}
const oldBuildNav=buildNav;
buildNav=function(){
  oldBuildNav();
  const buttons=[
    ...$('categoryNav').querySelectorAll(':scope > .nav-link'),
    ...$('libraryFolderNav').querySelectorAll('.system-folder-link')
  ];
  buttons.forEach(button=>{
    const destination=button.dataset.destination;
    if(!destination||['home','agenda','all'].includes(destination))return;
    const ids=folderSources('default',destination);
    const count=unread(ids);
    const label=button.querySelector('.nav-count');if(label)label.textContent=newsCountText(count);
    button.title=newsUnreadText(count)+' · '+ids.length+' fuentes';
  });
  equipDefaults();
  renderFolderNav();
  // Reutilizar los gestos de las carpetas sin transformar el botón general
  // en una carpeta editable (ni ocultar ninguna carpeta OPML).
  const allButton=$('categoryNav').querySelectorAll(':scope > .nav-link')[1];
  if(allButton)equipFolder(allButton,allButton,'all','all');
};
function renderFolderNav(){
  const nav=$('libraryFolderNav');
  // Actualiza solo las carpetas manuales; las del catálogo permanecen intactas.
  nav.querySelectorAll('.library-folder-row,.library-personal-heading').forEach(row=>row.remove());
  const entries=Object.entries(folders);
  if(entries.length)nav.append(mk('h4','library-personal-heading','MIS CARPETAS'));
  entries.forEach(([name,ids])=>{
    const wrapper=mk('div','library-folder-row');
    const b=mk('button','nav-link'+(activeFolder===name?' active':''));
    b.type='button';b.setAttribute('aria-current',activeFolder===name?'page':'false');
    const icon=mk('span','nav-glyph');icon.append(svgIcon('folder'));
    const left=mk('span','nav-left');left.append(icon,mk('span','nav-label',name));
    b.append(left,mk('span','nav-count',newsCountText(unread(ids))));
    b.title=ids.length+' fuentes · '+newsUnreadText(unread(ids));
    b.addEventListener('click',()=>navigateToRoute('#carpeta/'+encodeURIComponent(name)));
    wrapper.append(b);equipFolder(wrapper,b,'manual',name);nav.append(wrapper);
  });
}
function createFolder(){openFolderEditor('manual',null,true);}
function showSourceDetails(source){
 let dialog=document.getElementById('librarySourceDetailsDialog');
 if(!dialog){
  dialog=mk('dialog','library-source-details-dialog');
  dialog.id='librarySourceDetailsDialog';
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  document.body.append(dialog);
 }
 dialog.replaceChildren();
 const heading=mk('h2','',sourceLabel(source.name));heading.id='sourceDetailsTitle';dialog.setAttribute('aria-labelledby',heading.id);
 const description=mk('p','', 'Información del catálogo público de Radar-RSS.');
 const close=mk('button','settings-secondary','Cerrar');close.type='button';close.addEventListener('click',()=>dialog.close());
 const health=state.health.find(row=>row.id===source.id),kind=RadarSourceTools.sourceKind(source);
 const entries=[['Nombre en catálogo',source.name],['Categoría original',categoryLabel(source.category)],['Carpetas asignadas',sourceFolderNames(source).join(', ')||'Sin carpeta'],['Identificador',source.id],['Tipo de canal',kind==='radar'?'RADAR · Google Noticias (intermediario)':'RSS directo'],['Estado',RadarSourceTools.statusLabels[RadarSourceTools.healthState(health)]],['Último chequeo',state.healthCheckedAt?shortDate(state.healthCheckedAt):'Sin fecha disponible'],['Última lectura correcta',health?.last_success_at?shortDate(health.last_success_at):'Sin fecha disponible'],['Dirección RSS',source.url],['Sitio del medio',source.website]];
 const dl=mk('dl','library-source-details-list');
 for(const [label,value] of entries){
  const dt=mk('dt','',label),dd=mk('dd');
  if((label==='Dirección RSS'||label==='Sitio del medio')&&RadarSourceTools.feedKey(value)){
   const link=mk('a','',value);link.href=RadarSourceTools.feedKey(value);link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';dd.append(link);
   const copy=mk('button','library-source-copy','Copiar');copy.type='button';copy.addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(value);actionToast('Dirección copiada.');}
    catch{actionToast('No se pudo copiar la dirección.');}
   });dd.append(copy);
  }else dd.textContent=value||'No disponible en el catálogo';
  dl.append(dt,dd);
 }
 if(health&&health.state!=='ok')description.textContent=friendlyFeedProblem(health);
 dialog.append(heading,description,dl,close);
 dialog.showModal();close.focus();
}
function decorateSources(){
 const list=$('settingsSources');
 const byId=new Map(state.sources.map(source=>[source.id,source]));
 const healthById=new Map(state.health.map(row=>[row.id,row]));
 for(const label of [...list.querySelectorAll('.settings-source-row')]){
  if(label.closest('.library-source-row'))continue;
  const source=byId.get(label.dataset.sourceId);
  if(!source)continue;
  const name=sourceLabel(source.name);
  const wrapper=mk('div','library-source-row'),select=mk('select','library-source-folder');
  wrapper.dataset.sourceId=source.id;
  select.setAttribute('aria-label','Mover '+name+' a otra carpeta');
  select.title='Mover a una carpeta de este navegador';
  const unassigned=new Option('Sin carpeta asignada','');unassigned.disabled=true;select.append(unassigned);
  for(const id of state.categories)select.append(new Option(folderName('default',id),'default:'+id));
  for(const folder of Object.keys(folders))select.append(new Option(folder,'manual:'+folder));
  const currentManual=Object.entries(folders).find(([,ids])=>ids.includes(source.id))?.[0];
  const currentDefault=state.categories.find(id=>folderSources('default',id).includes(source.id));
  select.value=currentManual?'manual:'+currentManual:currentDefault?'default:'+currentDefault:'';
  select.addEventListener('change',()=>{
   const target=select.value;
   if(!target.startsWith('default:')&&!target.startsWith('manual:'))return;
   const oldFolders=JSON.stringify(folders),oldDefaults=JSON.stringify(defaults);
   for(const id of state.categories){
    defaults[id]=defaultSourceSelection(id,folderSources('default',id).filter(x=>x!==source.id));
   }
   for(const ids of Object.values(folders)){
    const pos=ids.indexOf(source.id);if(pos>=0)ids.splice(pos,1);
   }
   if(target.startsWith('default:')){
    const id=target.slice(8);
    if(!state.categories.includes(id))return;
    defaults[id]=defaultSourceSelection(id,[...defaults[id].sources,source.id]);
   }else{
    const name=target.slice(7);
    if(!Object.prototype.hasOwnProperty.call(folders,name))return;
    folders[name].push(source.id);
   }
   if(!saveDefaults()||!write(FOLDER_KEY,folders)){
    defaults=JSON.parse(oldDefaults);folders=readFolders(JSON.parse(oldFolders));
    saveDefaults();write(FOLDER_KEY,folders);
    actionToast('No se pudo guardar el cambio de carpeta.');
    return;
   }
   buildNav();renderSettingsSources();render();
   actionToast('Fuente movida a la carpeta seleccionada.');
  });
  const checkbox=label.querySelector('input[type="checkbox"]');
  const body=mk('div','source-body'),heading=mk('div','source-row-heading');
  const kind=RadarSourceTools.sourceKind(source),health=healthById.get(source.id),status=RadarSourceTools.healthState(health);
  const type=mk('span','source-kind',kind==='radar'?'RADAR · Google Noticias':'RSS directo');
  const badge=mk('span','source-health',RadarSourceTools.statusLabels[status]);badge.dataset.state=status;
  badge.title=health&&status!=='ok'?friendlyFeedProblem(health):'Estado de la última recopilación publicada';
  heading.append(mk('strong','settings-source-name',name),type,badge);
  if(state.autoPausedSources.has(source.id)){
   const pause=mk('span','source-health','Pausada por inactividad');pause.dataset.state='stale';heading.append(pause);
  }
  const assignedNames=sourceFolderNames(source);
  const caption=mk('small','source-folder-caption','Carpetas: '+(assignedNames.join(', ')||'Sin carpeta'));
  const original=mk('small','source-original-category','Categoría original: '+categoryLabel(source.category));
  body.append(heading,caption);
  if(!assignedNames.includes(categoryLabel(source.category)))body.append(original);
  for(const [title,value,className] of [['RSS',source.url,'source-rss-url'],['Web',source.website,'source-website-url']]){
   const address=mk('div','source-address');address.append(mk('span','',title));
   const url=RadarSourceTools.feedKey(value);
   if(url){const a=mk('a',className,value);a.href=url;a.title=value;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';address.append(a);}
   else address.append(mk('span','','No disponible en el catálogo'));
   body.append(address);
  }
  const actions=mk('div','source-row-actions');
  const open=mk('button','library-source-details-trigger','Detalles');open.type='button';
  open.setAttribute('aria-label','Ver detalles de '+name);open.title='Ver nombre, RSS, web y carpeta';
  open.addEventListener('click',()=>showSourceDetails(source));
  const copy=mk('button','source-copy-rss','Copiar RSS');copy.type='button';copy.setAttribute('aria-label','Copiar RSS de '+name);
  copy.addEventListener('click',async()=>{
   try{await navigator.clipboard.writeText(source.url);actionToast('Dirección RSS copiada.');}catch{actionToast('No se pudo copiar. Puedes seleccionar la dirección RSS del listado.');}
  });
  const news=mk('button','source-view-news','Ver noticias');news.type='button';
  news.addEventListener('click',()=>{
   if(state.hiddenSources.has(source.id))return actionToast('Activa esta fuente para ver sus noticias.');
   if(state.autoPausedSources.has(source.id))return actionToast('Esta fuente está en pausa por inactividad.');
   $('settingsDialog').close();pendingSourceNavigation=source.id;state.page=1;state.mode='all';goTo('all');
  });
  actions.append(open,copy,news);body.append(actions);
  const move=mk('label','source-move');move.append(mk('span','','Mover a carpeta'),select);body.append(move);
  label.replaceWith(wrapper);
  if(checkbox){label.replaceChildren(checkbox);label.removeAttribute('data-source-id');label.classList.add('library-source-check');wrapper.append(label);}
  wrapper.append(body);
 }
}
const oldSources=renderSettingsSources;
renderSettingsSources=function(){oldSources();decorateSources();};
function mountSourceImport(){
 let pending=null,sequence=0;
 const preview=$('sourceImportPreview'),notice=$('sourceImportNotice');
 function clear(){sequence++;pending=null;preview.hidden=true;$('importOPML').value='';}
 $('cancelSourceImport').addEventListener('click',()=>{clear();notice.textContent='Importación cancelada. No se han cambiado tus fuentes.';$('importOPML').previousElementSibling.focus();});
 const upload=document.querySelector('label[for="importOPML"]');
 upload.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();$('importOPML').click();}});
 $('importOPML').addEventListener('change',async event=>{
  const file=event.target.files?.[0];clear();const token=sequence;
  if(!file)return;
  notice.textContent='';
  try{
   if(file.size>1_000_000)throw Error('El archivo supera 1 MB.');
   const records=RadarSourceTools.readOPML(await file.text());
   if(token!==sequence)return;
   const result=RadarSourceTools.matchOPML(records,state.sources);
   pending={result,records,generation:state.generated};
   $('sourceImportSummary').textContent=`${result.knownCount} fuentes reconocidas · ${result.unknown.length} sin incorporar · ${result.duplicates} apariciones repetidas de la misma URL. Las pertenencias a varias carpetas se conservan.`;
   const groups=new Map();
   for(const row of result.matched){if(!groups.has(row.folder))groups.set(row.folder,new Set());groups.get(row.folder).add(row.id);}
   $('sourceImportFolders').replaceChildren(...[...groups].map(([name,ids])=>mk('li','',name+' · '+ids.size+' fuentes')));
   const missing=$('sourceImportUnknown');missing.replaceChildren();
   for(const row of result.unknown.slice(0,100))missing.append(mk('li','',`${row.name||row.url} · ${row.url} · ${row.reason}`));
   if(result.unknown.length>100)missing.append(mk('li','',`Se muestran 100 de ${result.unknown.length}. Descarga el informe para ver todas.`));
   if(!result.unknown.length)missing.append(mk('li','','Todas las fuentes están reconocidas.'));
   $('applySourceImport').disabled=!result.knownCount;
   preview.hidden=false;
   notice.textContent=result.knownCount?'Revisa las carpetas antes de aplicar.':'Ninguna URL coincide con el catálogo. Descarga el informe para revisar las fuentes pendientes de incorporar al OPML público.';
  }catch(error){if(token===sequence){pending=null;preview.hidden=true;notice.textContent='No se pudo importar. '+error.message;}}
 });
 $('exportSourceImportReport').addEventListener('click',()=>{
  if(!pending)return;
  const result=pending.result;
  const rows=[...result.matched.map(row=>{
   const source=state.sources.find(s=>s.id===row.id);
   return {id:row.id,name:source?.name,rss:source?.url,website:source?.website,folders:row.folder,type:source&&RadarSourceTools.sourceKind(source)==='radar'?'RADAR · Google Noticias':'RSS directo',visible:!state.hiddenSources.has(row.id),status:'unknown',reason:'Reconocida en el catálogo'};
  }),...result.unknown.map(row=>({name:row.name,rss:row.url,folders:row.folder,type:'Sin incorporar',visible:false,status:'unknown',reason:row.reason}))];
  downloadText('radar-rss-importacion-opml.csv',RadarSourceTools.buildCSV(rows),'text/csv;charset=utf-8');
 });
 $('applySourceImport').addEventListener('click',()=>{
  if(!pending||!pending.result.knownCount)return;
  if(pending.generation!==state.generated||pending.result.matched.some(row=>!state.sources.some(s=>s.id===row.id))){notice.textContent='El catálogo se actualizó. Vuelve a importar el archivo para revisar las coincidencias.';return;}
  const nextFolders=readFolders(folders),nextDefaults=JSON.parse(JSON.stringify(defaults));
  const nextHidden=new Set(state.hiddenSources),groups=sourceGroups();
  try{
   for(const row of pending.result.matched){
    const existing=groups.find(group=>group.name.toLocaleLowerCase('es')===row.folder.toLocaleLowerCase('es'));
    if(existing?.key.startsWith('default:')){
     const id=existing.key.slice(8),old=nextDefaults[id]||{};
     nextDefaults[id]=defaultSourceSelection(id,[...defaultSourceIds(id,old),row.id],old);
    }else{
     const name=existing?.name||row.folder;
     if(!Object.hasOwn(nextFolders,name)&&Object.keys(nextFolders).length>=25)throw Error('Máximo de 25 carpetas personales. Libera una carpeta o ajusta el OPML.');
     nextFolders[name]=[...new Set([...(nextFolders[name]||[]),row.id])];
    }
    nextHidden.delete(row.id);
   }
   // Persist all keys before changing live state; roll back only successful writes.
   const writes=[[FOLDER_KEY,nextFolders],[FOLDER_OVERLAY_KEY,nextDefaults],['radar-hidden-sources',[...nextHidden]]];
   const committed=[];
   try{
    for(const [key,value] of writes){const previous=localStorage.getItem(key);localStorage.setItem(key,JSON.stringify(value));committed.push([key,previous]);}
   }catch(error){
    let recovered=true;
    for(const [key,previous] of committed.reverse())try{if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous);}catch{recovered=false;}
    throw Error(recovered?'No se pudo guardar. No se aplicó la importación.':'No se pudo guardar ni restaurar todo el almacenamiento. Revisa tus carpetas antes de recargar.');
   }
   folders=nextFolders;defaults=nextDefaults;state.hiddenSources=nextHidden;
   const count=pending.result.knownCount,unknown=pending.result.unknown.length;
   clear();state.page=1;refreshFeedUI();renderSettingsSources();
   notice.textContent=`Importación aplicada: ${count} fuentes reconocidas activadas. ${unknown} entradas sin incorporar al catálogo.`;
   upload.focus({preventScroll:true});
  }catch(error){notice.textContent=error.message;}
 });
}
const oldNavigate=navigateFromHash;
navigateFromHash=function(){
  const hash=decodeRouteHash();
  activeFolder=hash.startsWith('carpeta/')&&Object.prototype.hasOwnProperty.call(folders,hash.slice(8))?hash.slice(8):null;
  if(activeFolder)state.mode='all';
  oldNavigate();
  if(!activeFolder&&state.pageView==='feed'&&state.category!=='all'){
    const name=folderName('default',state.category);
    $('topbarSection').textContent=name;$('feedHeading').textContent=name;
    $('sectionEyebrow').textContent='CARPETA DE FUENTES';
    $('feedDescription').textContent='Noticias agrupadas de las fuentes de esta carpeta.';
  }
  if(activeFolder){
    $('topbarSection').textContent=activeFolder;
    $('feedHeading').textContent=activeFolder;
    $('feedDescription').textContent='Noticias de los medios que agrupaste en esta carpeta.';
    $('sectionEyebrow').textContent='CARPETA DE FUENTES';
  }
  if(pendingSourceNavigation){
    const id=pendingSourceNavigation;pendingSourceNavigation=null;
    if(state.pageView==='feed'&&state.category==='all'&&state.sources.some(source=>source.id===id&&!isSourceHidden(id))){
      state.feed=id;fillSelect();render();$('feedHeading').focus({preventScroll:true});
    }
  }
  // oldNavigate ya reconstruyó el menú antes de renderizar sus contadores.
};
const oldFillSelect=fillSelect;
fillSelect=function(){
  oldFillSelect();
  if(!activeFolder&&state.category!=='all'){
    const ids=new Set(folderSources('default',state.category)),sel=$('sourceSelect'),current=state.feed;
    sel.replaceChildren(new Option('Todas las fuentes',''));
    state.sources.filter(s=>ids.has(s.id)&&!isSourceHidden(s.id))
      .sort((a,b)=>a.name.localeCompare(b.name,'es')).forEach(s=>sel.append(new Option(s.name,s.id)));
    sel.value=current&&[...sel.options].some(o=>o.value===current)?current:'';
    state.feed=sel.value;
  }
  if(activeFolder){
    for(const option of [...$('sourceSelect').options].slice(1)){
      if(!folders[activeFolder]?.includes(option.value))option.remove();
    }
    if($('sourceSelect').value&&!folders[activeFolder]?.includes($('sourceSelect').value)){
      $('sourceSelect').value='';state.feed='';
    }
  }
  filterSourceOptions();
};
const oldApplyFilters=applyFilters;
applyFilters=function(mode=state.mode){
  // Same filter semantics, with archived saved items, tags, and source folders.
  const blocked=state.mutedKeywords.split(',').map(x=>stripAccents(x.trim())).filter(x=>x.length>1).slice(0,30);
  const query=stripAccents(state.search.trim());
  const needsText=Boolean(query||blocked.length);
  const input=mode==='saved'?savedNews():state.items;
  const categoryIds=state.category==='all'?null:new Set(folderSources('default',state.category));
  const manualIds=activeFolder?new Set(folders[activeFolder]||[]):null;
  const filtered=input.filter(item=>{
    if(categoryIds&&!(item.source_ids||[]).some(id=>categoryIds.has(id)))return false;
    if(mode!=='saved'&&!(item.source_ids||[]).some(id=>!isSourceHidden(id)))return false;
    if(manualIds&&!(item.source_ids||[]).some(id=>manualIds.has(id)))return false;
    if(state.feed&&!(item.source_ids||[]).includes(state.feed))return false;
    if(state.maxAge&&mode!=='saved'){
      const t=new Date(item.published_at).getTime();
      if(!Number.isFinite(t)||(Date.now()-t)>state.maxAge*86400000)return false;
    }
    if(mode==='saved'&&!state.saved.has(item.id))return false;
    if(mode==='unread'&&state.read.has(item.id))return false;
    if(state.hideRead&&mode!=='saved'&&state.read.has(item.id))return false;
    if(activeTag&&!(tags[item.id]||[]).includes(activeTag))return false;
    if(!needsText)return true;
    const text=newsSearchText(item,tags[item.id]||[]);
    return(!query||text.includes(query))&&!blocked.some(w=>text.includes(w));
  });
  if(state.sort==='oldest')filtered.sort((a,b)=>new Date(a.published_at||a.first_seen_at||0)-new Date(b.published_at||b.first_seen_at||0));
  else if(state.sort==='source')filtered.sort((a,b)=>String(a.publisher||a.source||'').localeCompare(String(b.publisher||b.source||''),'es'));
  return filtered;
};
const oldCard=card;
card=function(item){
  const el=oldCard(item);
  const prev=el.querySelector('.article-save');
  if(prev){
    const replacement=prev.cloneNode(true);
    prev.replaceWith(replacement);
    replacement.addEventListener('click',()=>toggleBookmark(item));
  }
  return el;
};
const oldRead=markRead;
markRead=function(...args){oldRead(...args);updateUnreadCounts();};
function updateUnreadCounts(){
  const buttons=[
    ...$('categoryNav').querySelectorAll(':scope > .nav-link'),
    ...$('libraryFolderNav').querySelectorAll('.system-folder-link')
  ];
  buttons.forEach(button=>{
    const destination=button.dataset.destination;
    if(!destination||['home','agenda','all'].includes(destination))return;
    const ids=folderSources('default',destination);
    const total=unread(ids),count=button.querySelector('.nav-count');
    if(count)count.textContent=newsCountText(total);
    button.title=newsUnreadText(total);
  });
  renderFolderNav();
}
const oldRender=render;
render=function(){
  syncArchive();
  oldRender();
  refreshTagFilter();
  updateUnreadCounts();
};
const oldOpen=openArticleReader;
openArticleReader=function(item,e,...rest){
  oldOpen(item,e,...rest);
  if(e&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0))return;
  $('libraryTagInput').value='';
  renderTags();
};
function allTags(){return [...new Set(Object.values(tags).flat())].sort((a,b)=>a.localeCompare(b,'es'));}
function refreshTagFilter(){
  const select=$('libraryTagFilter'),names=allTags();
  select.replaceChildren(new Option('Todas las etiquetas',''),...names.map(x=>new Option(x,x)));
  if(activeTag&&!names.includes(activeTag))activeTag='';
  select.value=activeTag;
  const wrapper=select.closest('.library-tag-filter-wrap');
  wrapper.hidden=!names.length;
  wrapper.style.display=names.length?'':'none';
}
function renderTags(){
  const el=$('libraryReaderTags');el.replaceChildren();
  if(!activeReaderItem)return;
  for(const name of (tags[activeReaderItem.id]||[])){
    const b=mk('button','library-tag-chip',name+' ×');b.type='button';b.title='Eliminar etiqueta '+name;
    b.addEventListener('click',()=>{
      const remaining=(tags[activeReaderItem.id]||[]).filter(x=>x!==name);
      if(remaining.length)tags[activeReaderItem.id]=remaining;else delete tags[activeReaderItem.id];
      write(TAG_KEY,tags);renderTags();refreshTagFilter();render();
    });
    el.append(b);
  }
}
function addTag(){
  if(!activeReaderItem)return;
  const input=$('libraryTagInput');
  const name=input.value.trim().replace(/\s+/g,' ').slice(0,30);
  if(!name)return;
  const current=tags[activeReaderItem.id]||[];
  if(current.some(x=>x.toLocaleLowerCase('es')===name.toLocaleLowerCase('es')))return;
  if(current.length>=8){actionToast('Máximo 8 etiquetas por noticia.');return;}
  tags[activeReaderItem.id]=[...current,name];
  if(!write(TAG_KEY,tags))actionToast('No se pudieron guardar las etiquetas.');
  input.value='';renderTags();refreshTagFilter();render();
}
function mount(){
  installFolderUI();
  const foldersSection=mk('section','source-folders-section');
  foldersSection.setAttribute('aria-labelledby','sourceFoldersHeading');
  const header=mk('div','folder-group-head');
  const titleWrap=mk('div','sidebar-folder-title');
  const toggle=mk('button','sidebar-section-toggle');
  toggle.id='sourceFoldersToggle';toggle.type='button';
  toggle.setAttribute('aria-controls','libraryFolderNav');
  toggle.setAttribute('aria-expanded','true');
  const heading=mk('span','','CARPETAS Y CATEGORÍAS');
  heading.id='sourceFoldersHeading';
  const arrow=mk('span','sidebar-section-chevron');
  arrow.setAttribute('aria-hidden','true');
  toggle.append(heading,arrow);titleWrap.append(toggle);header.append(titleWrap);
  // Right-clicking the section heading must open our menu, not the browser menu.
  // Share the same keyboard and long-press behavior as category rows.
  equipFolder(header,toggle,'section',null);
  const restore=mk('button','folder-restore');restore.id='folderRestore';
  restore.type='button';restore.hidden=true;restore.title='Restaurar carpetas ocultas';
  restore.setAttribute('aria-label','Restaurar carpetas ocultas');
  restore.append(svgIcon('rotate-ccw'));header.append(restore);
  restore.addEventListener('click',()=>{
    for(const id of state.categories)if(defaults[id]?.hidden)defaults[id].hidden=false;
    if(!saveDefaults())return actionToast('No se pudieron restaurar.');
    buildNav();render();
  });
  const nav=mk('nav','library-folder-nav library-system-folders');
  nav.id='libraryFolderNav';
  nav.hidden=false;
  nav.setAttribute('aria-label','Categorías del catálogo y carpetas personales');
  const actions=mk('div','library-folder-actions');
  const create=mk('button','','Nueva carpeta');create.type='button';
  create.setAttribute('aria-haspopup','dialog');
  create.addEventListener('click',createFolder);
  const manage=mk('button','','Gestionar fuentes');manage.type='button';
  manage.setAttribute('aria-haspopup','dialog');
  manage.addEventListener('click',()=>openSettings('sources'));
  actions.append(create,manage);
  foldersSection.append(header,actions,nav);
  $('sidebarCoreSection').after(foldersSection);
  const setExpanded=expanded=>{
    nav.hidden=!expanded;
    toggle.setAttribute('aria-expanded',String(expanded));
  };
  toggle.addEventListener('click',()=>setExpanded(nav.hidden));
  const wrapper=mk('label','library-tag-filter-wrap'),filter=mk('select','library-tag-filter');
  filter.id='libraryTagFilter';filter.setAttribute('aria-label','Filtrar por etiqueta');wrapper.append(filter);
  $('sourceSelect').closest('.source-filter').after(wrapper);
  filter.addEventListener('change',()=>{activeTag=filter.value;state.page=1;render();});
  const section=mk('section','reader-organize');
  section.append(mk('strong','','Etiquetas personales'));
  const inputRow=mk('div','reader-tag-create');const input=mk('input');input.id='libraryTagInput';input.type='text';input.maxLength=30;input.placeholder='Ej.: Investigación';input.setAttribute('aria-label','Nueva etiqueta');
  const btn=mk('button','','Añadir');btn.type='button';inputRow.append(input,btn);section.append(inputRow);
  const names=mk('div','reader-tags');names.id='libraryReaderTags';section.append(names);
  section.append(mk('p','','Etiquetas disponibles en este navegador. Para conservar el artículo fuera del RSS, utiliza Guardar.'));
  $('readerNote').after(section);
  btn.addEventListener('click',addTag);
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addTag();}});
  mountSourceImport();
  $('readerSave').addEventListener('click',e=>{
    if(!activeReaderItem)return;
    e.preventDefault();e.stopImmediatePropagation();
    toggleBookmark(activeReaderItem);syncReaderActions();
  },true);
  $('clearSaved').addEventListener('click',e=>{
    e.preventDefault();e.stopImmediatePropagation();
    if(!confirm('¿Vaciar las noticias guardadas y sus copias locales?'))return;
    state.saved.clear();archive.clear();saveArchive();persist('radar-saved',state.saved);render();updateDataCounts();$('dataNotice').textContent='Guardadas vaciadas.';
  },true);
  $('clearAgendaSaved').addEventListener('click',()=>{
    if(!confirm('¿Vaciar las actividades guardadas en este navegador?'))return;
    window.RadarAgenda.clearPreferences();
    $('dataNotice').textContent='Actividades guardadas vaciadas.';
  });
  $('exportData').addEventListener('click',e=>{
    e.preventDefault();e.stopImmediatePropagation();syncArchive();
    const obj={format:'radar-rss-settings-v3',exported_at:new Date().toISOString(),
      preferences:{theme:state.theme,layout:state.layout,columns:state.columns,density:state.density,pageSize:state.pageSize,maxAge:state.maxAge,fontSize:state.fontSize,cardTitleSize:state.cardTitleSize,showHero:state.showHero,showImages:state.showImages,showSummaries:state.showSummaries,hideRead:state.hideRead,newTab:state.newTab,lite:state.lite,sort:state.sort,startMode:state.startMode,mutedKeywords:state.mutedKeywords,pauseInactiveSources:state.pauseInactiveSources,sidebarWidth:Number(storeGet('radar-sidebar-width'))||310},
      saved:[...state.saved],read:[...state.read],hiddenSources:[...state.hiddenSources],
      modules:backupModules(),savedArchive:[...archive.values()],sourceFolders:folders,folderDefaults:defaults,articleTags:tags};
    downloadText('radar-rss-respaldo-completo.json',JSON.stringify(obj,null,2),'application/json;charset=utf-8');
    $('dataNotice').textContent='Respaldo completo generado con noticias, actividades, etiquetas y carpetas.';
  },true);
  $('importData').addEventListener('change',async e=>{
    e.stopImmediatePropagation();
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    if(file.size>5_000_000){$('dataNotice').textContent='Respaldo mayor de 5 MB.';return;}
    let rollback=null;
    try{
      const d=JSON.parse(await file.text());
      if(!['radar-rss-settings-v2','radar-rss-settings-v3'].includes(d.format)||!d.preferences||typeof d.preferences!=='object'||Array.isArray(d.preferences))throw Error('Formato incompatible');
      // Validate the entire agenda module before changing any live preference.
      const modules=cleanModules(d.modules);
      rollback=beginPreferenceImport();
      const p=d.preferences,choose=(key,options,def)=>options.includes(p[key])?p[key]:def;
      state.theme=choose('theme',['system','light','dark'],'system');
      state.layout=choose('layout',['cards','list'],'cards');
      state.columns=choose('columns',['auto','2','3','4','5','6'],'auto');
      state.density=choose('density',['comfortable','compact'],'comfortable');
      state.pageSize=choose('pageSize',[12,24,36,60],36);
      state.maxAge=choose('maxAge',[0,1,7,30,90],0);
      state.fontSize=choose('fontSize',['normal','large'],'normal');
      state.cardTitleSize=Number.isInteger(p.cardTitleSize)&&p.cardTitleSize>=14&&p.cardTitleSize<=22?p.cardTitleSize:16;
      for(const key of ['showHero','showImages','showSummaries','hideRead','newTab','lite'])if(typeof p[key]==='boolean')state[key]=p[key];
      state.sort=choose('sort',['newest','oldest','source'],'newest');
      state.startMode=choose('startMode',['all','unread','saved'],'all');
      state.mutedKeywords=typeof p.mutedKeywords==='string'?p.mutedKeywords.slice(0,600):'';
      const known=new Set(state.sources.map(s=>s.id));
      state.saved=new Set((Array.isArray(d.saved)?d.saved:[]).filter(x=>typeof x==='string'&&x.length<150).slice(-4000));
      state.read=new Set((Array.isArray(d.read)?d.read:[]).filter(x=>typeof x==='string'&&x.length<150).slice(-20000));
      state.hiddenSources=new Set((Array.isArray(d.hiddenSources)?d.hiddenSources:[]).filter(x=>known.has(x)));
      if(!write('radar-saved',[...state.saved].slice(-4000))||!write('radar-read',[...state.read].slice(-5000))||!write('radar-hidden-sources',[...state.hiddenSources]))throw Error('No se pudieron guardar las lecturas importadas');
      archive=new Map((Array.isArray(d.savedArchive)?d.savedArchive:[]).slice(-LIMIT).map(snapshot).filter(Boolean).filter(x=>state.saved.has(x.id)).map(x=>[x.id,x]));
      folders=readFolders(d.sourceFolders);defaults=(d.folderDefaults&&typeof d.folderDefaults==='object'&&!Array.isArray(d.folderDefaults))?d.folderDefaults:Object.create(null);tags=readTags(d.articleTags);
      if(!write(ARCHIVE_KEY,[...archive.values()].slice(-LIMIT))||!write(FOLDER_KEY,folders)||!saveDefaults()||!write(TAG_KEY,tags))throw Error('No se pudo guardar la biblioteca importada');
      syncArchive();
      if(Number.isFinite(Number(p.sidebarWidth))&&Number(p.sidebarWidth)>=240&&Number(p.sidebarWidth)<=480){
        try{localStorage.setItem('radar-sidebar-width',String(Math.round(Number(p.sidebarWidth))));}catch{}
        window.dispatchEvent(new Event('radar-sidebar-pref-sync'));
      }
      for(const [key,value] of [['layout',state.layout],['columns',state.columns],['theme',state.theme],['density',state.density],['font',state.fontSize],['card-title-size',state.cardTitleSize],['page-size',state.pageSize],['max-age',state.maxAge],['show-hero',state.showHero],['show-images',state.showImages],['show-summaries',state.showSummaries],['hide-read',state.hideRead],['new-tab',state.newTab],['lite',state.lite],['sort',state.sort],['start-mode',state.startMode],['keywords',state.mutedKeywords]])localStorage.setItem('radar-'+key,String(value));
      restoreModules(modules);
      if(typeof p.pauseInactiveSources==='boolean'&&!setSourceInactivityPreference(p.pauseInactiveSources))throw Error('No se pudo guardar la pausa de fuentes');
      document.body.classList.toggle('lite',state.lite);
      window.dispatchEvent(new Event('radar-preferences-imported'));
      state.mode=state.startMode;state.page=1;
      setTheme(state.theme,true);applyDisplaySettings();refreshFeedUI();syncSettings();selectedTab('data');
      $('dataNotice').textContent='Respaldo importado correctamente.';
    }catch(err){
      console.warn('Importación Radar RSS',err);
      if(rollback){
        let restored=true;try{rollback();}catch(error){restored=false;console.warn('Restauración local:',error);}
        document.body.classList.toggle('lite',state.lite);setTheme(state.theme);applyDisplaySettings();refreshFeedUI();syncSettings();selectedTab('data');
        window.dispatchEvent(new Event('radar-preferences-imported'));window.dispatchEvent(new Event('radar-sidebar-pref-sync'));
        $('dataNotice').textContent=restored?'No se pudo importar. Se conservaron tus preferencias y lecturas anteriores. Revisa el almacenamiento del navegador.':'No se pudo importar. Se restauró la vista anterior, pero el almacenamiento del navegador sigue bloqueado.';
      }else $('dataNotice').textContent='Archivo inválido o incompatible.';
    }
  },true);
  refreshTagFilter();renderFolderNav();
}
// UI is ready: deferred script executes after DOM is parsed, before boot resolves.
mount();
})();
