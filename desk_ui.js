'use strict';
// Career Desk display helpers (redesign of 30 Dec 2026). Pure functions: no DOM, no network, no storage of
// their own. The page loads this file before app.js; Node tests load it with require().
(function(root){
  const finite=value=>typeof value==='number'&&Number.isFinite(value);

  // Colour band of a 0-100 affinity score. A display scale only: no verdict, threshold or filter depends on it.
  function band(score){return !finite(score)||score<0||score>100?'none':score>=60?'high':score>=40?'mid':score>=20?'low':'min';}

  function ago(value,now=Date.now()){
    const at=Date.parse(value||'');if(!Number.isFinite(at))return '';
    const hours=Math.max(0,(now-at)/36e5);
    return hours<1?'meno di 1 h fa':hours<24?Math.floor(hours)+' h fa':Math.floor(hours/24)+' g fa';
  }

  // LinkedIn cards repeat the title after a screen-reader badge: 'Role (offerta di lavoro verificata) Role'.
  function cleanTitle(title){
    const parts=String(title||'').split(/\s*\((?:offerta di lavoro verificata|verified job)\)\s*/i).map(s=>s.trim()).filter(Boolean);
    return parts.length===2&&parts[0]===parts[1]?parts[0]:parts.join(' ');
  }
  // Same employer and same title under different spellings ("Chiesi Group" / "Chiesi Farmaceutici S.p.A."): used only
  // to warn "maybe already sent", never to merge or hide. Empty when the company or the title is unknown.
  const GENERIC=['the','il','la','gruppo','group','spa','srl','srls','sas','snc','sa','ag','gmbh','ltd','inc','llc','plc','societa','azienda'];
  const words=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  function applicationKey(company,title){
    const names=words(company),name=names.find(word=>word.length>1&&!GENERIC.includes(word))||names[0],role=words(cleanTitle(title)).join(' ');
    return name&&role?name+'|'+role:'';
  }
  // Which calculation a 0-100 score comes from: the same posting can have one in each list.
  const SCORE_SOURCE={list:'Punteggio dell’elenco Offerte',favorite:'Punteggio dell’analisi Aziende preferite'};

  // Only LinkedIn postings can be re-checked without signing in (job_agent/posting_liveness.py).
  function checkable(row){
    try{const url=new URL(row.link||row.url||'');return /(^|\.)linkedin\.com$/i.test(url.hostname)&&/^\/jobs\/view\/\d+\/?$/.test(url.pathname);}catch{return false;}
  }

  // What Career Desk knows about a posting still being online. "open" is claimed only after a conclusive
  // automatic check; everything else says what is missing instead of implying an open vacancy.
  // verified_at is the last conclusive check only: it never falls back to the time of an attempt.
  function liveness(row,now=Date.now()){
    if(!row||row.kind!=='job')return null;
    const state=livenessState(row,now);state.verified_at=row.liveness?.verified_at||'';return state;
  }
  function livenessState(row,now){
    const live=row.liveness&&typeof row.liveness==='object'?row.liveness:{};
    // The time of the last conclusive answer. An attempt (checked_at) counts only in catalogs written before
    // verified_at existed: with the key present and empty, nothing was verified.
    const verified=(Object.hasOwn(live,'verified_at')?live.verified_at:live.checked_at)||'';
    const when=ago(verified,now);
    if(live.status==='closed'||live.status==='removed')return {state:'closed',label:live.status==='removed'?'Rimossa':'Chiusa',when,note:when?'Verificata '+when:'',checked_at:verified,
      detail:live.status==='removed'?'L’annuncio non è più online.':'L’annuncio non accetta più candidature.'};
    const status=row.registry_lifecycle_status||row.lifecycle_status||row.job_status,expiry=Date.parse(row.source_expires_at||row.expires_at||'');
    if(['expired','closed','archived'].includes(status)||Number.isFinite(expiry)&&expiry<=now)return {state:'closed',label:'Scaduta',when:'',note:'',checked_at:'',detail:'La fonte la segna come scaduta o chiusa.'};
    if(row.historical_only||row.visibility==='historical_only')return {state:'archived',label:'Archivio',when:'',note:'',checked_at:'',detail:'Annuncio storico: apertura non verificata.'};
    if(live.status==='open'&&when){
      const fresh=(now-Date.parse(verified))/36e5<=72&&!live.suspect;
      return {state:fresh?'open':'stale',label:fresh?'Aperta':'Da riverificare',when,note:(fresh?'Verificata ':'Aperta ')+when,checked_at:verified,detail:fresh?'Controllo automatico: l’annuncio accettava candidature.':live.suspect?'L’ultimo controllo fa pensare a una chiusura non ancora confermata: nuovo tentativo al prossimo giro.':'L’ultimo controllo riuscito ha più di tre giorni.'};
    }
    if(live.suspect)return {state:'unknown',label:'Da riverificare',when,note:when?'Ultimo controllo '+when:'',checked_at:verified,detail:'Ultimo controllo non conclusivo: nuovo tentativo al prossimo giro.'};
    return checkable(row)?{state:'unknown',label:'Da verificare',when:'',note:'',checked_at:'',detail:live.checked_at?'Ultimo tentativo senza una risposta utile da LinkedIn: nuovo tentativo al prossimo giro.':'Controllo automatico non ancora eseguito.'}
      :{state:'manual',label:'Verifica a mano',when:'',note:'',checked_at:'',detail:'Il controllo automatico copre gli annunci LinkedIn: apri il link per verificare.'};
  }
  // Filter values of the "Annunci" control. Unknown or empty means no filter.
  function passesLive(state,filter){
    if(!filter||filter==='all'||!state)return true;
    if(filter==='active')return state!=='closed';
    if(filter==='open')return state==='open'||state==='stale';
    if(filter==='closed')return state==='closed';
    return true;
  }

  // Requirement labels behind the score, grouped for a one-look summary. Text fragments the matcher could
  // not map to a skill ("Unmapped requirement: ...") are counted apart and never shown as chips.
  const SUPPORT={direct:'direct',matched:'direct',supported:'direct',transferable:'transferable',partial:'transferable',training:'training',learning:'learning',missing:'missing',unsupported:'missing',unresolved:'unresolved',unknown:'unresolved'};
  const BUCKETS={mandatory:0,responsibility:1,preferred:2,optional:2};
  const unmapped=text=>/^unmapped requirement:/i.test(text);
  function requirementName(value){
    const text=String(value||'').replace(/\s+/g,' ').trim();
    if(!text||unmapped(text))return '';
    if(/^degree:/i.test(text))return 'Titolo di studio';
    if(/^experience duration:/i.test(text))return 'Anni di esperienza';
    return text.length>34?text.slice(0,33).trimEnd()+'…':text;
  }
  function names(list){const out=[];for(const item of Array.isArray(list)?list:[]){const name=requirementName(item);if(name&&!out.includes(name))out.push(name);}return out;}
  function glance(fit){
    if(!fit||typeof fit!=='object')return null;
    const counts={direct:0,transferable:0,training:0,learning:0,missing:0,unresolved:0};
    const out={matched:[],partial:[],gaps:[],open:[],counts,unmapped:0,mandatoryGaps:0};
    const g=fit.glance;let totals=null;
    // The full requirement rows win when they are loaded (PC, or the phone after opening a posting); the
    // short summary computed by the PC (job_agent/career_catalog.py, same rules) serves the phone list.
    if(Array.isArray(fit.rows)&&fit.rows.length){
      const rows=fit.rows.filter(row=>row&&typeof row==='object').map((row,index)=>({row,index})).sort((a,b)=>(BUCKETS[a.row.bucket]??3)-(BUCKETS[b.row.bucket]??3)||a.index-b.index);
      for(const {row} of rows){
        const kind=SUPPORT[row.support]||'unresolved';
        // Mandatory rows without documented support cap the score, the wording nobody mapped included.
        if((kind==='missing'||kind==='unresolved')&&row.bucket==='mandatory')out.mandatoryGaps++;
        if(unmapped(String(row.requirement||''))){out.unmapped++;continue;}
        const name=requirementName(row.requirement);counts[kind]++;
        const list=kind==='direct'?out.matched:kind==='missing'?out.gaps:kind==='unresolved'?out.open:out.partial;
        if(name&&!list.includes(name))list.push(name);
      }
    }else if(g&&typeof g==='object'){
      for(const key of Object.keys(counts)){const n=g.counts&&g.counts[key];if(Number.isInteger(n)&&n>0)counts[key]=n;}
      out.matched=names(g.matched);out.partial=names(g.partial);out.gaps=names(g.gaps);out.open=names(g.open);
      if(Number.isInteger(g.unmapped)&&g.unmapped>0)out.unmapped=g.unmapped;
      // The PC counts the wording nobody mapped inside "unresolved" and apart: here it stays apart only.
      counts.unresolved=Math.max(0,counts.unresolved-out.unmapped);
      if(Number.isInteger(g.mandatory_gaps)&&g.mandatory_gaps>0)out.mandatoryGaps=g.mandatory_gaps;
      totals=g.totals;
    }else return null;
    // Labels in each group before any cut: the short summary carries them, with the rows they are the lists.
    out.totals={};
    for(const key of ['matched','partial','gaps','open']){const n=totals&&typeof totals==='object'?totals[key]:0;out.totals[key]=Number.isInteger(n)&&n>out[key].length?n:out[key].length;}
    out.total=Object.values(counts).reduce((sum,n)=>sum+n,0);
    return out.total||out.matched.length||out.gaps.length||out.open.length||out.partial.length?out:null;
  }

  // Column header sorting kept in step with the "Ordina" menu.
  const SORTS={score:['score-desc','score-asc'],company:['company','role'],distance:['distance-asc'],date:['date-desc']};
  function nextSort(current,column){const options=SORTS[column];if(!options)return current;const at=options.indexOf(current);return options[(at+1)%options.length];}
  function sortState(current,column){
    const options=SORTS[column]||[];if(!options.includes(current))return 'none';
    return current==='score-asc'||current==='distance-asc'||current==='company'||current==='role'?'ascending':'descending';
  }

  // "60", "60+" or ">=60" keeps 60 and above; "<40", "40-59" and "=75" also work. Null: not a numeric filter.
  function numberFilter(text){
    const value=String(text||'').trim().replace(',','.').replace(/^(\d{1,3})\s*\+$/,'>=$1');
    let match=value.match(/^(\d{1,3})\s*[-–]\s*(\d{1,3})$/);
    if(match){const low=Number(match[1]),high=Number(match[2]);return n=>finite(n)&&n>=Math.min(low,high)&&n<=Math.max(low,high);}
    match=value.match(/^(>=|≥|>|<=|≤|<|=)?\s*(\d{1,3})$/);if(!match)return null;
    const limit=Number(match[2]),op=match[1]||'>=';
    return n=>finite(n)&&(op==='>'?n>limit:op==='<'?n<limit:op==='<='||op==='≤'?n<=limit:op==='='?n===limit:n>=limit);
  }

  // Filter values remembered per view on this device (never the search text).
  const FILTER_KEY='career-filters-v1',FILTER_IDS=['area','distance','status','fit-min','fit-tier','job-source','job-lifecycle','career-profile','live-filter','age-filter','sort-order'];
  // Offerte ("saved") is where the next application is chosen: it opens without the ones already sent.
  const FILTER_DEFAULTS={'live-filter':'active','sort-order':'score-desc'},VIEW_DEFAULTS={saved:{status:'unsent'}};
  function filterDefaults(view){return Object.fromEntries(FILTER_IDS.map(id=>[id,(Object.hasOwn(VIEW_DEFAULTS,view||'')&&VIEW_DEFAULTS[view][id])||FILTER_DEFAULTS[id]||'']));}
  function cleanFilters(value,view){
    const out=filterDefaults(view);
    if(value&&typeof value==='object')for(const id of FILTER_IDS)if(typeof value[id]==='string'&&value[id].length<=60)out[id]=value[id];
    return out;
  }
  function readFilters(storage,view){
    try{const all=JSON.parse(storage.getItem(FILTER_KEY)||'{}');return cleanFilters(all&&typeof all==='object'?all[view]:null,view);}catch{return filterDefaults(view);}
  }
  function writeFilters(storage,view,values){
    try{
      let all=JSON.parse(storage.getItem(FILTER_KEY)||'{}');if(!all||typeof all!=='object'||Array.isArray(all))all={};
      if(!/^[a-z-]{1,40}$/.test(view))return;
      all[view]=cleanFilters(values,view);storage.setItem(FILTER_KEY,JSON.stringify(all));
    }catch{}
  }
  function activeFilters(values,view){const defaults=filterDefaults(view);return FILTER_IDS.filter(id=>id!=='sort-order'&&(values[id]??'')!==defaults[id]);}

  root.DeskUI={band,ago,cleanTitle,applicationKey,SCORE_SOURCE,checkable,liveness,passesLive,requirementName,glance,nextSort,sortState,numberFilter,FILTER_IDS,filterDefaults,cleanFilters,readFilters,writeFilters,activeFilters};
})(typeof globalThis!=='undefined'?globalThis:this);
