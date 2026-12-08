"use strict";
/* Reading preferences use the existing settings schema. Only pinned destinations
   add browser-local data; no requests, duplicated navigation tree or telemetry. */
(() => {
  function effectiveColumns(width,titleSize,fontSize,requested,gap=20){
    const size=Math.max(14,Math.min(22,Number(titleSize)||16));
    const chosen=requested==='auto'?6:Math.max(1,Math.min(6,Number(requested)||1));
    // Five/six are explicit dense layouts. The former 280px minimum made these
    // selections practically impossible with the normal 310px sidebar open.
    // Keep full-size reading cards for Auto/2-4; never shrink a dense card below
    // its three 44px action targets plus padding and borders. Larger chosen
    // titles are clamped to two lines in dense mode, so they need only a small
    // increase to the width instead of preventing five/six columns entirely.
    const dense=requested!=='auto'&&chosen>=5;
    const minimum=dense
      ? 152+Math.max(0,size-16)+(fontSize==='large'?8:0)
      : 280+Math.max(0,size-16)*14+(fontSize==='large'?40:0);
    const fitting=Math.max(1,Math.floor((Math.max(0,Number(width)||0)+gap)/(minimum+gap)));
    // Do not carry an ultra-dense desktop preference into a cramped phone/tablet.
    const smallScreenCap=dense?(width<560?1:width<800?2:6):6;
    return Math.min(chosen,fitting,smallScreenCap);
  }
  const profiles={
    visual:{layout:'cards',density:'comfortable',showImages:true,showSummaries:true},
    compact:{layout:'cards',density:'compact',showImages:false,showSummaries:true},
    headlines:{layout:'list',density:'compact',showImages:false,showSummaries:false}
  };
  function profileSettings(profile,current){return {...current,...(profiles[profile]||{})};}
  function normalizePreferences(value){
    const input=value&&typeof value==='object'&&!Array.isArray(value)?value.pinnedDestinations:null;
    return {pinnedDestinations:Array.isArray(input)?[...new Set(input.filter(item=>
      typeof item==='string'&&item.trim()===item&&item.length>0&&item.length<=150&&
      !['__proto__','prototype','constructor'].includes(item)&&!/[\u0000-\u001f]/.test(item)
    ))].slice(0,25):[]};
  }
  if(typeof module!=='undefined'&&module.exports){
    module.exports={effectiveColumns,profileSettings,normalizePreferences};
    return;
  }
  const get=id=>document.getElementById(id);
  if(!get('articleGrid')||get('readingProfile'))return;
  const KEY='radar-experience-v1';
  const read=()=>{try{return normalizePreferences(JSON.parse(localStorage.getItem(KEY)||'null'));}catch{return normalizePreferences(null);}};
  let preferences=read();
  const groups=()=>window.RadarLibrary?.getSourceGroups?.()||[];
  const destination=group=>group.key.startsWith('manual:')?'carpeta/'+group.key.slice(7):group.key.slice(8);
  const validDestinations=()=>new Set(groups().map(destination));
  function getPinnedDestinations(){
    const valid=validDestinations();
    return preferences.pinnedDestinations.filter(item=>valid.has(item));
  }
  function storePreferences(value){
    const clean=normalizePreferences(value);
    // A failed write leaves both the saved and live preferences unchanged.
    localStorage.setItem(KEY,JSON.stringify(clean));
    preferences=clean;
  }
  window.RadarExperience=Object.freeze({getPinnedDestinations});
  window.RadarLibrary?.registerBackupModule?.('experiencePreferences',{
    validate:normalizePreferences,
    export:()=>({pinnedDestinations:getPinnedDestinations()}),
    restore(value,options={}){if(options.persist===false)preferences=normalizePreferences(value);else storePreferences(value);decorateNavigation();},
    reset(){
      localStorage.removeItem(KEY);
      preferences=normalizePreferences(null);decorateNavigation();
    }
  });

  const profileLabel=mk('label','experience-profile');
  profileLabel.append(mk('span','','Lectura'));
  const profile=mk('select');profile.id='readingProfile';profile.setAttribute('aria-label','Perfil de lectura');
  for(const [id,label] of [['visual','Visual'],['compact','Compacto'],['headlines','Solo titulares'],['custom','Personalizado']]){
    profile.append(new Option(label,id));
  }
  profileLabel.append(profile);
  document.querySelector('.display-controls')?.prepend(profileLabel);
  const sizeLabel=mk('label','experience-title-size');sizeLabel.append(mk('span','','Tamaño del titular'));
  const titleSize=mk('select');titleSize.id='presentationTitleSize';titleSize.setAttribute('aria-label','Tamaño de títulos');
  for(let size=14;size<=22;size++)titleSize.append(new Option(size+' px',String(size)));
  sizeLabel.append(titleSize);document.querySelector('.display-controls')?.append(sizeLabel);
  titleSize.addEventListener('change',()=>{
    const original=get('settingCardTitleSize');original.value=titleSize.value;
    original.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const columnStatus=mk('output','experience-column-status');columnStatus.id='effectiveColumns';
  columnStatus.setAttribute('aria-live','polite');columnStatus.setAttribute('aria-atomic','true');
  columnStatus.setAttribute('aria-label','Columnas visibles');
  get('cardsColumnsControl')?.after(columnStatus);
  const columnToggle=get('columnsToggle');
  const columnNumber=get('columnsCurrent');
  if(columnToggle&&!columnToggle.querySelector('.experience-columns-label')){
    const label=mk('span','experience-columns-label','Tarjetas');
    columnToggle.prepend(label);
  }
  const listButton=document.querySelector('[data-view="list"]');
  if(listButton)listButton.append(mk('span','experience-action-label','Lista'));

  profile.addEventListener('change',()=>{
    if(!profiles[profile.value])return;
    Object.assign(state,profileSettings(profile.value,state));
    for(const [key,field] of [['layout','layout'],['density','density'],['show-images','showImages'],['show-summaries','showSummaries']])savePref(key,state[field]);
    state.page=1;applyDisplaySettings();render();syncSettings();
  });
  function syncProfile(){
    titleSize.value=String(state.cardTitleSize);
    profile.value=Object.entries(profiles).find(([,value])=>
      Object.entries(value).every(([key,setting])=>state[key]===setting))?.[0]||'custom';
    profile.querySelector('[value="custom"]').disabled=true;
    const isList=state.layout==='list';
    listButton?.setAttribute('aria-pressed',String(isList));
    columnToggle?.setAttribute('data-active',String(!isList));
    if(columnNumber)columnNumber.hidden=isList;
    if(isList&&columnToggle){
      columnToggle.title='Cambiar a tarjetas · columnas guardadas: '+(state.columns==='auto'?'automáticas':state.columns);
      columnToggle.setAttribute('aria-label',columnToggle.title);
    }
  }
  function syncColumns(){
    const grid=get('articleGrid');
    if(!grid)return;
    const width=grid.getBoundingClientRect().width;
    if(!width)return;
    const gap=parseFloat(getComputedStyle(grid).columnGap)||20;
    const isList=state.layout==='list'||enabled;
    const count=isList?1:effectiveColumns(width,state.cardTitleSize,state.fontSize,state.columns,gap);
    const raw=String(count);
    if(grid.style.getPropertyValue('--experience-columns')!==raw)grid.style.setProperty('--experience-columns',raw);
    document.body.dataset.effectiveColumns=raw;
    columnStatus.hidden=false;
    const constrained=!isList&&state.columns!=='auto'&&Number(state.columns)>count;
    const text=enabled?'Panel de lectura · 1 columna':isList?'Lista · 1 columna':count+' '+(count===1?'columna':'columnas')+
      (state.columns==='auto'?' · Auto':constrained?' · de '+state.columns+' solicitadas':'');
    if(columnStatus.textContent!==text)columnStatus.textContent=text;
    columnStatus.title=isList?'Lista de una columna; la configuración de tarjetas se conserva.':constrained
      ? 'No caben '+state.columns+' columnas con este ancho y tamaño de letra. Amplía la ventana, reduce el ancho del menú lateral o el tamaño de los títulos.'
      : 'Se adaptan al espacio y al tamaño de letra. Tu elección de columnas se conserva.';
    const header=document.querySelector('.topbar');
    if(header){
      const style=getComputedStyle(header);
      const top=style.position==='sticky'?header.getBoundingClientRect().height+(parseFloat(style.top)||0)+8:8;
      document.body.style.setProperty('--experience-sticky-top',top+'px');
    }
  }
  const baseDisplay=applyDisplaySettings;
  applyDisplaySettings=function(...args){const result=baseDisplay.apply(this,args);syncWorkspaceLayout();syncProfile();syncColumns();return result;};


  /* Optional three-pane reader. It is a session workspace, not a new stored
     reading preference. Only the separate Preview button selects a story;
     title and cover retain their original native publisher links. */
  const articleGrid=get('articleGrid');
  const workspace=mk('div','rss-workspace');workspace.id='rssWorkspace';
  const list=mk('div','rss-workspace-list');
  const moreWrap=get('loadMore')?.parentElement;
  const pane=mk('section','rss-preview-pane');pane.id='rssPreviewPane';pane.hidden=true;
  pane.setAttribute('aria-label','Panel de lectura');
  workspace.append(list,pane);
  const toggle=mk('button','rss-workspace-toggle','Panel de lectura');toggle.id='rssWorkspaceToggle';toggle.type='button';
  toggle.setAttribute('aria-controls',pane.id);toggle.setAttribute('aria-pressed','false');
  document.querySelector('.display-controls')?.append(toggle);
  let enabled=false,selectedItem=null;
  function paneButton(label,icon,action){
    const button=mk('button','rss-preview-action');button.type='button';
    button.append(svgIcon(icon),mk('span','',label));button.addEventListener('click',action);
    return button;
  }
  function syncPreviewButtons(){
    const selected=selectedItem?.id;
    for(const row of articleGrid.querySelectorAll('.article-card')){
      const button=row.querySelector('.rss-preview-select');
      if(button)button.setAttribute('aria-pressed',String(enabled&&selected===row.dataset.articleId));
      row.classList.toggle('rss-preview-selected',Boolean(enabled&&selected===row.dataset.articleId));
    }
  }
  function syncWorkspaceLayout(){
    const isList=enabled||state.layout==='list';
    articleGrid.classList.toggle('list-view',isList);
    document.body.classList.toggle('layout-list',isList);
  }
  function closeWorkspace(restore=false,redraw=true){
    if(!enabled)return;
    const returnId=selectedItem?.id;
    enabled=false;selectedItem=null;pane.hidden=true;pane.replaceChildren();
    workspace.classList.remove('rss-workspace-active');toggle.setAttribute('aria-pressed','false');
    if(workspace.isConnected){workspace.before(articleGrid);if(moreWrap)workspace.before(moreWrap);workspace.remove();}
    document.querySelectorAll('.rss-preview-select').forEach(node=>node.remove());
    syncWorkspaceLayout();syncPreviewButtons();
    if(redraw)render();
    if(restore){
      const row=[...articleGrid.querySelectorAll('.article-card')].find(node=>node.dataset.articleId===returnId);
      const target=row?.querySelector('.article-title a')||articleGrid.querySelector('.article-title a')||get('feedHeading');
      target?.focus();
    }
  }
  function renderPreview(){
    const header=mk('div','rss-preview-header');
    header.append(mk('span','rss-preview-kicker','Vista previa RSS'),paneButton('Cerrar','x',()=>closeWorkspace(true)));
    pane.replaceChildren(header);
    if(!selectedItem){
      const empty=mk('div','rss-preview-empty');empty.append(svgIcon('newspaper'),mk('h2','','Selecciona una noticia'),mk('p','','Usa el botón de vista previa para consultar el extracto. Los titulares siguen abriendo el medio original.'));
      pane.append(empty);return;
    }
    const item=selectedItem;
    const body=mk('div','rss-preview-body');
    const heading=mk('h2','rss-preview-title',item.title||'Noticia sin título');heading.tabIndex=-1;
    const meta=mk('div','rss-preview-meta');
    meta.append(mk('strong','',sourceLabel(item.publisher||item.source)),mk('span','',ageDate(item.published_at)));
    body.append(meta,heading);
    const actions=mk('div','rss-preview-actions');
    const original=link(item.url,'Abrir noticia completa','rss-preview-action rss-preview-original');
    if(safeURL(item.url)){
      original.target=state.newTab?'_blank':'_self';
      original.prepend(svgIcon('external'));
      original.addEventListener('click',event=>visitArticle(item,event));
      actions.append(original);
    }
    const readButton=paneButton(state.read.has(item.id)?'Marcar no leída':'Marcar leída','check',()=>{
      markRead(item.id,!state.read.has(item.id));syncPaneActions();
    });readButton.id='rssPreviewRead';
    const saveButton=paneButton(state.saved.has(item.id)?'Quitar de guardadas':'Guardar','bookmark',()=>{
      if(state.saved.has(item.id))state.saved.delete(item.id);else state.saved.add(item.id);
      persist('radar-saved',state.saved);render();syncPaneActions();
    });saveButton.id='rssPreviewSave';
    actions.append(readButton,saveButton,paneButton('Compartir','share',()=>void shareArticle(item)));
    if(coverageOf(item)>1)actions.append(paneButton('Comparar','layers',()=>openArticleReader(item,null,'compare')));
    body.append(actions);
    if(state.showImages&&!state.lite&&safeURL(item.image)){
      const image=mk('img','rss-preview-image');image.src=safeURL(item.image);image.alt='';
      image.referrerPolicy='no-referrer';image.addEventListener('error',()=>image.remove(),{once:true});body.append(image);
    }
    const summary=mk('p','rss-preview-summary',String(item.summary||'').trim()||'Esta fuente no proporciona un extracto.');
    body.append(summary,mk('p','rss-preview-note','Extracto proporcionado por el RSS. Consulta el sitio original para leer el contenido íntegro.'));
    pane.append(body);syncPaneActions();
  }
  function syncPaneActions(){
    if(!selectedItem)return;
    if(!state.showImages||state.lite)pane.querySelector('.rss-preview-image')?.remove();
    for(const [id,pressed,on,off] of [['rssPreviewRead',state.read.has(selectedItem.id),'Marcar no leída','Marcar leída'],['rssPreviewSave',state.saved.has(selectedItem.id),'Quitar de guardadas','Guardar']]){
      const button=get(id);if(button){button.setAttribute('aria-pressed',String(pressed));button.querySelector('span').textContent=pressed?on:off;}
    }
  }
  function openWorkspace(){
    if(state.pageView!=='feed')return;
    enabled=true;selectedItem=null;pane.hidden=false;
    articleGrid.before(workspace);list.append(articleGrid);if(moreWrap)list.append(moreWrap);
    workspace.classList.add('rss-workspace-active');toggle.setAttribute('aria-pressed','true');
    renderPreview();applyDisplaySettings();render();syncSettings();
  }
  toggle.addEventListener('click',()=>enabled?closeWorkspace():openWorkspace());
  pane.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();closeWorkspace(true);}
  });
  // Leave the temporary panel when a reader explicitly picks another layout.
  document.addEventListener('click',event=>{
    if(enabled&&event.target.closest('.view-button[data-view],#columnsMenu [data-columns]'))closeWorkspace(false,false);
  },true);
  document.addEventListener('change',event=>{
    if(enabled&&event.target.matches('#readingProfile,#settingLayout'))closeWorkspace(false,false);
  },true);
  function selectPreview(item){
    if(!enabled)return;
    selectedItem=item;
    renderPreview();syncPreviewButtons();
    pane.querySelector('.rss-preview-title')?.focus({preventScroll:true});
    if(pane.getBoundingClientRect().left<list.getBoundingClientRect().right-1)pane.scrollIntoView({block:'start',behavior:'instant'});
  }
  function decoratePreview(node,item){
    if(!item||!enabled||state.pageView!=='feed')return node;
    const button=mk('button','rss-preview-select');button.type='button';
    button.append(svgIcon('newspaper'));button.title='Ver extracto en el panel';
    button.setAttribute('aria-label','Vista previa: '+(item.title||'Noticia'));
    button.setAttribute('aria-pressed',String(enabled&&selectedItem?.id===item.id));
    button.addEventListener('click',()=>selectPreview(item));
    node.querySelector('.article-actions')?.prepend(button);
    return node;
  }

  function labelAction(button,text){
    if(!button||button.querySelector('.experience-action-label'))return;
    button.append(mk('span','experience-action-label',text));
  }
  function decorateCard(node){
    labelAction(node.querySelector('.article-save'),state.saved.has(node.dataset.articleId)?'Guardada':'Guardar');
    labelAction(node.querySelector('.article-more'),'Más');
    labelAction(node.querySelector('.article-read-toggle'),state.read.has(node.dataset.articleId)?'Sin leer':'Marcar leída');
    if(state.read.has(node.dataset.articleId)&&!node.querySelector('.experience-read-state')){
      node.querySelector('.article-kicker')?.append(mk('span','experience-read-state','Leída'));
    }
    return node;
  }
  const baseCard=card;
  card=function(...args){return decoratePreview(decorateCard(baseCard.apply(this,args)),args[0]);};
  // Cards already rendered while the deferred scripts were being loaded.
  document.querySelectorAll('.article-card').forEach(decorateCard);

  const nav=get('libraryFolderNav');
  const searchWrap=mk('div','experience-library-search');
  const searchLabel=mk('label','','Buscar carpetas y fuentes');searchLabel.htmlFor='sidebarLibrarySearch';
  const searchRow=mk('div','experience-search-row');
  const search=mk('input');search.id='sidebarLibrarySearch';search.type='search';
  search.placeholder='Nombre de carpeta o medio';search.autocomplete='off';search.maxLength=90;
  search.setAttribute('aria-controls','libraryFolderNav sidebarSourceResults');
  const clearSearch=mk('button','','Borrar');clearSearch.type='button';clearSearch.hidden=true;
  clearSearch.setAttribute('aria-label','Borrar búsqueda de carpetas y fuentes');
  searchRow.append(search,clearSearch);
  const results=mk('div','experience-source-results');results.id='sidebarSourceResults';results.hidden=true;
  const searchStatus=mk('p','experience-search-status');searchStatus.id='sidebarLibrarySearchStatus';
  searchStatus.setAttribute('role','status');searchStatus.hidden=true;
  search.setAttribute('aria-describedby',searchStatus.id);
  searchWrap.append(searchLabel,searchRow,results,searchStatus);
  nav?.before(searchWrap);
  let searchExpanded=null;
  let pendingSource=null;
  const fold=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
  function selectSource(id){
    pendingSource=id;state.mode='all';state.page=1;
    // Route before applying the existing source selector, since route changes reset it.
    if(location.hash==='#noticias'){goTo('all');applyPendingSource();}
    else goTo('all');
  }
  function applyPendingSource(){
    if(!pendingSource)return;
    const id=pendingSource;pendingSource=null;
    if(!state.sources.some(source=>source.id===id&&!state.hiddenSources.has(id)))return;
    state.feed=id;fillSelect();render();
    get('feedHeading')?.focus({preventScroll:true});
  }
  window.addEventListener('hashchange',applyPendingSource);
  function filterNavigation(){
    if(!nav)return;
    const query=fold(search.value.trim());
    clearSearch.hidden=!query;
    const toggle=get('sourceFoldersToggle');
    if(query&&searchExpanded===null){
      searchExpanded=!nav.hidden;
      if(nav.hidden)toggle?.click();
    }else if(!query&&searchExpanded!==null){
      const restore=searchExpanded;searchExpanded=null;
      if(nav.hidden===restore)toggle?.click();
    }
    let folders=0;
    for(const row of nav.querySelectorAll(':scope > .folder-entry')){
      const ownName=row.querySelector('.nav-label')?.textContent||'';
      const matches=!query||fold(ownName).includes(query);
      row.classList.toggle('experience-search-hidden',!matches);
      if(matches&&!row.hidden)folders+=1;
    }
    results.hidden=!query;
    searchStatus.hidden=!query;
    if(!query){results.replaceChildren();return;}
    const sources=state.sources.filter(source=>!state.hiddenSources.has(source.id)&&fold(source.name).includes(query));
    const existing=[...results.children],byId=new Map(existing.map(button=>[button.dataset.sourceId,button])),next=[];
    for(const source of sources.slice(0,30)){
      let button=byId.get(source.id);
      if(!button){
        button=mk('button','experience-source-result');button.type='button';button.dataset.sourceId=source.id;
        button.append(mk('span'),mk('small','','Ver noticias'));
        button.addEventListener('click',()=>selectSource(source.id));
      }
      button.querySelector('span').textContent=sourceLabel(source.name);next.push(button);
    }
    // Count updates and pin reordering must not replace a keyboard user's target.
    if(next.length!==existing.length||next.some((button,index)=>button!==existing[index])){
      const active=document.activeElement;results.replaceChildren(...next);
      if(next.includes(active))active.focus({preventScroll:true});
    }
    searchStatus.textContent=folders+' '+(folders===1?'carpeta':'carpetas')+' · '+sources.length+' '+(sources.length===1?'fuente':'fuentes')+(sources.length>30?' · Se muestran 30 fuentes. Afina la búsqueda.':'');
  }
  search.addEventListener('input',filterNavigation);
  clearSearch.addEventListener('click',()=>{search.value='';filterNavigation();search.focus({preventScroll:true});});
  search.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&search.value){event.preventDefault();event.stopPropagation();clearSearch.click();}
  });
  function togglePinned(value,button){
    const pinned=getPinnedDestinations();
    const next=pinned.includes(value)?pinned.filter(item=>item!==value):[...pinned,value];
    if(next.length>25){actionToast('Puedes priorizar hasta 25 carpetas.');return;}
    try{storePreferences({pinnedDestinations:next});}
    catch{actionToast('No se pudieron guardar los favoritos. Revisa el espacio de este navegador.');return;}
    decorateNavigation();button.focus({preventScroll:true});
    window.dispatchEvent(new Event('radar-experience-changed'));
  }
  function decorateNavigation(){
    if(!nav)return;
    const currentGroups=groups(),pinned=new Set(getPinnedDestinations());
    const rows=[...nav.querySelectorAll(':scope > .folder-entry')];
    for(const row of rows){
      const link=row.querySelector('.nav-link');
      const group=link?.dataset.destination?currentGroups.find(group=>group.key==='default:'+link.dataset.destination):
        currentGroups.find(group=>group.key==='manual:'+link?.querySelector('.nav-label')?.textContent);
      if(!group)continue;
      const value=destination(group);
      let pin=row.querySelector('.experience-pin');
      if(!pin){
        pin=mk('button','experience-pin');pin.type='button';pin.append(svgIcon('folder-priority'));
        pin.addEventListener('click',event=>{event.stopPropagation();togglePinned(pin.dataset.destination,pin);});
        row.append(pin);
      }
      pin.dataset.destination=value;
      const selected=pinned.has(value);
      pin.setAttribute('aria-pressed',String(selected));
      pin.setAttribute('aria-label','Priorizar carpeta: '+group.name);
      pin.title=(selected?'Quitar prioridad: ':'Subir al inicio: ')+group.name;
      row.classList.toggle('experience-pinned',selected);
    }
    // Move existing nodes, retaining their listeners, menus and current navigation.
    const sorted=[...rows].sort((a,b)=>Number(b.classList.contains('experience-pinned'))-Number(a.classList.contains('experience-pinned')));
    sorted.forEach((row,index)=>{if(nav.children[index]!==row)nav.insertBefore(row,nav.children[index]||null);});
    filterNavigation();
  }
  let navigationFrame=0;
  function scheduleNavigation(){
    if(navigationFrame)return;
    navigationFrame=requestAnimationFrame(()=>{navigationFrame=0;decorateNavigation();});
  }
  // Library read counters can replace manual rows independently of a full render.
  if(nav)new MutationObserver(scheduleNavigation).observe(nav,{childList:true});
  const baseBuildNav=buildNav;
  buildNav=function(...args){const result=baseBuildNav.apply(this,args);decorateNavigation();return result;};
  const baseRender=render;
  render=function(...args){
    if(enabled&&state.pageView!=='feed')closeWorkspace(false,false);
    const result=baseRender.apply(this,args);
    syncWorkspaceLayout();syncProfile();syncColumns();decorateNavigation();syncPreviewButtons();syncPaneActions();
    return result;
  };
  const baseMarkRead=markRead;
  markRead=function(...args){
    const result=baseMarkRead.apply(this,args);
    for(const node of document.querySelectorAll('.article-card')){
      const label=node.querySelector('.article-read-toggle .experience-action-label');
      if(label)label.textContent=state.read.has(node.dataset.articleId)?'Sin leer':'Marcar leída';
    }
    return result;
  };
  let columnFrame=0;
  const scheduleColumns=()=>{if(!columnFrame)columnFrame=requestAnimationFrame(()=>{columnFrame=0;syncColumns();});};
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(scheduleColumns);
    observer.observe(get('articleGrid'));
    const header=document.querySelector('.topbar');if(header)observer.observe(header);
  }
  window.addEventListener('resize',scheduleColumns,{passive:true});
  window.addEventListener('radar-sidebar-visibility-change',scheduleColumns);
  window.addEventListener('radar-preferences-imported',()=>{syncProfile();syncColumns();decorateNavigation();});
  window.addEventListener('storage',event=>{if(event.key===KEY){preferences=read();decorateNavigation();}});
  syncProfile();syncColumns();decorateNavigation();
})();
