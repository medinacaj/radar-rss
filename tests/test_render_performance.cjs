'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('web/app.js','utf8');
function extract(name){const a=source.indexOf('function '+name+'(');assert.ok(a>=0,`Missing behavior: ${name}`);let depth=0,started=false;for(let i=source.indexOf('{',a);i<source.length;i++){if(source[i]==='{'){depth++;started=true;}else if(source[i]==='}'&&!--depth&&started)return source.slice(a,i+1);}}
let scans=0;const state={mode:'all',feed:'',category:'all',search:'',sort:'newest',maxAge:0,hideRead:false,onlyNew:false};
const context={state,Map,applyFilters:(mode=state.mode)=>{scans++;return [mode,state.feed];}};
vm.createContext(context);vm.runInContext(extract('withRenderFilterCache'),context);
const base=context.applyFilters;
context.withRenderFilterCache(()=>{assert.strictEqual(context.applyFilters('all'),context.applyFilters('all'));state.feed='source';assert.deepEqual(context.applyFilters('all'),['all','source']);assert.strictEqual(context.applyFilters('all'),context.applyFilters('all'));});
assert.equal(scans,2,'one scan per mode/source scope inside a render');assert.equal(context.applyFilters,base);
context.withRenderFilterCache(()=>context.applyFilters());assert.equal(scans,3,'a new render observes new reading/filter state');
assert.throws(()=>context.withRenderFilterCache(()=>{throw Error('render failed');}),/render failed/);assert.equal(context.applyFilters,base,'failure must restore module filter chain');
console.log('Render filtering: bounded scans, scope changes and restoration verified.');

// The largest supported archive must not normalize article text unless a
// search or a muted word actually needs it. Test the real base, library and
// dashboard filters without timing thresholds that depend on hosted hardware.
const library=fs.readFileSync('web/library.js','utf8');
const filterState={items:Array.from({length:5000},(_,i)=>({
  id:String(i),title:i===4999?'Título único':'Noticia de muestra',publisher:'Medio de prueba',
  categories:['carpeta'],source_ids:['feed'],published_at:'2026-12-04T12:00:00Z'
})),mode:'all',category:'all',feed:'',search:'',sort:'newest',maxAge:0,hideRead:false,
  hiddenSources:new Set(),autoPausedSources:new Set(),saved:new Set(['4999']),read:new Set(['0']),mutedKeywords:''};
const normalize=value=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
let normalizations=0,activeTag='',tags={'4999':['Etiqueta única']};
const filterContext={state:filterState,window:{},stripAccents:normalize,
  newsSearchText:(item,labels=[])=>{normalizations++;return normalize([item.title,...labels].join(' '));},
  savedNews:()=>filterState.items.slice(-1),folderSources:()=>['feed'],activeFolder:'',folders:{},activeTag,tags};
vm.createContext(filterContext);vm.runInContext(['isSourceHidden','applyFilters','dashboardEligible'].map(extract).join('\n'),filterContext);
const start=library.indexOf('applyFilters=function(mode=state.mode){');
const end=library.indexOf('const oldCard=card;',start);
assert.ok(start>=0&&end>start);
const baseFilter=filterContext.applyFilters;
vm.runInContext(library.slice(start,end),filterContext);
const libraryFilter=filterContext.applyFilters;
for(const filter of [baseFilter,libraryFilter]){
  assert.equal(filter('all').length,5000);
  assert.equal(filter('unread').length,4999);
  assert.equal(filter('saved').length,1);
}
assert.equal(filterContext.dashboardEligible().length,5000);
assert.equal(normalizations,0,'no article text work when no text filters are enabled');
filterState.search='titulo unico';
assert.deepEqual(Array.from(baseFilter(),item=>item.id),['4999']);
assert.deepEqual(Array.from(libraryFilter(),item=>item.id),['4999']);
filterState.search='etiqueta unica';
assert.deepEqual(Array.from(libraryFilter('saved'),item=>item.id),['4999']);
filterState.mutedKeywords='TÍTULO ÚNICO';
assert.equal(libraryFilter('saved').length,0,'muted words still apply with a search');
filterState.search='';
assert.equal(baseFilter().length,4999);
assert.equal(libraryFilter().length,4999);
assert.equal(filterContext.dashboardEligible().length,4999);
assert.ok(normalizations>0,'real text filters still normalize');
filterState.mutedKeywords='';
filterContext.activeTag='Etiqueta única';
assert.deepEqual(Array.from(libraryFilter(),item=>item.id),['4999']);
console.log('Archive filtering: no redundant text scans across 5,000 articles; active search, muted words and tags preserved.');
