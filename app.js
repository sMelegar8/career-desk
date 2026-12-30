'use strict';
const $ = id => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
const AAD = enc.encode('career-desk-v1');
const model = {data:null,key:null,config:null,checks:{version:2,rows:{}},view:'today',page:0,local:false,csrf:'',token:'',save:Promise.resolve(),agentRows:[],session:0,newsletter:{draft:null,revision:'',loaded:false,dirty:false}};
const labels = {notifications:'Notifiche candidature',connections:'Connessioni e configurazione',integrations:'Integrazioni',intelligence:'Job Intelligence','parma-research':'Parma · opportunità ottobre 2026',saved:'Salvati LinkedIn e Indeed',agent:'Salvati da AI Job Agent',tracker:'Tracker candidature',sheet:'Foglio candidature',newsletter:'Newsletter / Brief',jobs:'Tutti gli annunci',companies:'Aziende e recruiter',documents:'Libreria CV',reviews:'Revisioni ATS','linkedin-profile':'Profilo LinkedIn','linkedin-cv':'LinkedIn: da integrare o correggere','portfolio-review':'Revisione portfolio',impact:'Impatto CV'};
labels['favorite-companies']='Aziende preferite';
labels['application-profile']='Profilo candidatura';
labels.spotlight='Spotlight';
Object.assign(labels,{today:'Oggi',saved:'Offerte',tracker:'Candidature',documents:'CV'});
const stages = {planned:'Da valutare',interested:'Mi interessa',drafted:'Bozza non inviata',applied:'Inviata',interview:'Colloquio',offer:'Offerta',hired:'Assunto',rejected:'Esito negativo',withdrawn:'Ritirata',no_response:'Chiusa: nessuna risposta',offer_declined:'Offerta rifiutata'};
const applicationStages = ['applied','interview','offer','hired','rejected','withdrawn','no_response','offer_declined'];
const newsletterAreas = ['R&D','Project Management','Software Development','Chimica e laboratorio','Data Analysis e Data Engineering','AI e LLM','Qualita e Compliance','Altre opportunita'];
const newsletterNumbers = {max_jobs:[1,100],max_per_section:[1,50],min_score:[0,100]};
const newsletterToggles = ['include_bridge','show_summary','show_distance_summary','show_strengths','show_gaps'];
const statuses = {cv_generation_paused:'Generazione CV in pausa',not_started:'Da analizzare',running:'Analisi in corso',awaiting_visual_review:'Verifica visiva',ready:'CV verificato',needs_correction:'Da correggere',needs_attention:'Da verificare',waiting_claude:'Claude in attesa (accesso o limite abbonamento)',waiting_local_ai:'AI locale in attesa',waiting_local_resources:'In attesa di memoria',resource_deferred:'In attesa di memoria',failed:'Da riprovare',interrupted:'Da riprendere',service_paused:'Claude da verificare',budget_paused:'Vecchio ciclo sospeso',incomplete_posting:'Testo incompleto'};
Object.assign(statuses,{cv_da_scegliere:'CV da scegliere',base_cv_pending:'CV base da consegnare',replaced_by_base_cv:'Sostituito da CV base'});
const baseCVLabels={1:'Dati e digitalizzazione R&D',2:'Software scientifico e AI',3:'Processi e materiali R&D',4:'Progetti R&D'};
const unb64 = text => Uint8Array.from(atob(text), c=>c.charCodeAt(0));
function b64(bytes){let text='';for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(text);}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function icon(name){const n=document.createElement('i');n.dataset.lucide=name;n.setAttribute('aria-hidden','true');return n;}
function button(text,iconName,fn,cls=''){const n=node('button',undefined,cls);n.type='button';if(iconName)n.append(icon(iconName));if(text)n.append(document.createTextNode(text));n.addEventListener('click',fn);return n;}
function icons(){if(window.lucide&&document.querySelector('i[data-lucide]'))lucide.createIcons({attrs:{width:17,height:17}});}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,4500);}
function safeLink(url,text){try{if(new URL(url).protocol!=='https:')return node('span',text);}catch{return node('span',text);}const a=node('a',text,'button');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
async function fetchJSON(url,opts={}){const r=await fetch(url,{cache:'no-store',...opts});if(!r.ok){let body={};try{body=await r.json();}catch{}const error=new Error(body.message||body.error||'Richiesta non riuscita ('+r.status+')');error.status=r.status;throw error;}return r.json();}
async function derive(password){const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:unb64(model.config.salt),iterations:model.config.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function decrypt(value){return crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(value.iv),additionalData:AAD},model.key,unb64(value.data));}
async function encrypt(value){const iv=crypto.getRandomValues(new Uint8Array(12));const result=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:AAD},model.key,enc.encode(JSON.stringify(value)));return{iv:b64(iv),data:b64(new Uint8Array(result))};}
function sanitizeContacts(value){
  if(!Array.isArray(value))return [];
  const contacts=[];
  for(const entry of value){
    if(!entry||typeof entry!=='object')continue;
    const {name,role,link='',note='',contacted_on=''}=entry;
    if(typeof name!=='string'||!name.trim()||name.length>80||!['recruiter','hiring_manager','peer','altro'].includes(role)||typeof note!=='string'||note.length>200||typeof link!=='string'||link.length>300||typeof contacted_on!=='string')continue;
    if(link){try{const url=new URL(link);if(!/^https:\/\//i.test(link)||!url.hostname||/[\s\x00-\x20\x7f\\]/.test(link))continue;}catch{continue;}}
    if(contacted_on&&(!/^\d{4}-\d{2}-\d{2}$/.test(contacted_on)||!Number.isFinite(Date.parse(contacted_on))||new Date(contacted_on).toISOString().slice(0,10)!==contacted_on||contacted_on.startsWith('0000-')))continue;
    contacts.push({name:name.trim(),role,link,note,contacted_on});if(contacts.length===10)break;
  }
  return contacts;
}
function merge(...states){
  const out={version:2,rows:{}};
  for(const state of states)for(const [id,row]of Object.entries(state?.rows||{})){
    if(!row||typeof row.checked!=='boolean'||!Number.isFinite(Date.parse(row.updatedAt))||['__proto__','constructor','prototype'].includes(id))continue;
    const clean={checked:row.checked,updatedAt:row.updatedAt};
    for(const field of ['note','stage','deadline','submitted_on','follow_up','channel','cv_version','cv_sha256','outcome','matched_cv_id','matched_cv_sha256','cover_letter','cover_letter_language','cover_letter_cv_sha256','recruiter','interview_on','remind_at','remind_label'])if(Object.hasOwn(row,field))clean[field]=String(row[field]??'').slice(0,field==='cover_letter'?16000:field==='note'?8000:512);
    if(typeof row.favorite==='boolean')clean.favorite=row.favorite;
    if(Object.hasOwn(row,'contacts'))clean.contacts=sanitizeContacts(row.contacts);
    if(Number.isInteger(row.base_cv_override)&&row.base_cv_override>=1&&row.base_cv_override<=4&&Number.isFinite(Date.parse(row.base_cv_override_at||row.updatedAt))){clean.base_cv_override=row.base_cv_override;clean.base_cv_override_at=row.base_cv_override_at||row.updatedAt;}
    const previous=out.rows[id];
    // Older clients omit new fields; an explicit empty string still clears a field.
    out.rows[id]=!previous||Date.parse(clean.updatedAt)>=Date.parse(previous.updatedAt)?{...previous,...clean}:{...clean,...previous};
    if(Array.isArray(previous?.activity_events)||Array.isArray(row.activity_events)){
      const events=new Map();
      for(const event of [...previous?.activity_events||[],...row.activity_events||[]])if(event&&/^[A-Za-z0-9_:-]{1,160}$/.test(event.id)&&['applied','interview','hired','rejected','no_response','offer_declined','withdrawn','offer','assessment','reply','action_required','followup_sent','tracker_update'].includes(event.kind)&&['manual','application-email','claude-gmail-inbox','tracker'].includes(event.source)&&Number.isFinite(Date.parse(event.at)))events.set(event.id,{id:event.id,kind:event.kind,at:new Date(event.at).toISOString(),source:event.source});
      out.rows[id].activity_events=[...events.values()].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id)).slice(-200);
    }
    if(previous?.base_cv_override_at&&(!clean.base_cv_override_at||Date.parse(previous.base_cv_override_at)>Date.parse(clean.base_cv_override_at))){out.rows[id].base_cv_override=previous.base_cv_override;out.rows[id].base_cv_override_at=previous.base_cv_override_at;}
  }
  return out;
}
function applicationIdentity(row){
  if(row.kind==='company')return row.id;
  const link=row.link||row.url||'';
  try{const url=new URL(link),job=url.hostname.match(/(^|\.)linkedin\.com$/i)&&url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/);if(job)return 'job:'+job[1];if(!row.job_id)return url.origin+url.pathname.replace(/\/$/,'');}catch{}
  return row.job_id?'job:'+row.job_id:row.id;
}
let applicationCache=null;
function applicationRows(){
  if(applicationCache&&applicationCache.data===model.data&&applicationCache.agents===model.agentRows&&applicationCache.checks===model.checks)return applicationCache.rows;
  const grouped=new Map(),d=model.data;
  const catalogAgent=Array.isArray(d.agent)?d.agent:(d.agent?.jobs||[]);
  for(const row of [...d.jobs,...d.companies,...catalogAgent,...model.agentRows]){
    if(!row.id)continue;
    const identity=applicationIdentity(row),existing=grouped.get(identity);
    if(existing){if(!existing.state_ids.includes(row.id))existing.state_ids.push(row.id);if(!existing.sources.includes(row.kind))existing.sources.push(row.kind);}
    else grouped.set(identity,{...row,state_ids:[row.id],sources:[row.kind]});
  }
  const known=new Set([...grouped.values()].flatMap(r=>r.state_ids));
  const byState=new Map([...grouped.values()].flatMap(r=>r.state_ids.map(id=>[id,r])));
  for(const id of Object.keys(model.checks.rows)){if(known.has(id))continue;const target=byState.get(CareerApplicationMail.alias(id));if(target){target.state_ids.push(id);known.add(id);}}
  for(const [id,state]of Object.entries(model.checks.rows))if(!known.has(id)&&!id.startsWith('impact:')&&!id.startsWith('cv:')&&(state.favorite===true||state.checked||applicationStages.includes(state.stage)||['interested','drafted'].includes(state.stage)||state.matched_cv_id||state.contacts?.length||state.remind_at))grouped.set('archived:'+id,{id,kind:'archived',name:'Record archiviato',role:id,state_ids:[id],sources:['archived']});
  const rows=[...grouped.values()],byId=new Map();
  for(const row of rows)for(const id of row.state_ids)byId.set(id,row);
  applicationCache={data:model.data,agents:model.agentRows,checks:model.checks,rows,byId,states:new Map()};
  return rows;
}
function applicationRecord(row){if(row.state_ids)return row;applicationRows();return applicationCache.byId.get(row.id)||row;}
function applicationState(row){
  applicationRows();const record=applicationRecord(row);
  if(applicationCache.states.has(record.id))return applicationCache.states.get(record.id);
  const states=(record.state_ids||[row.id]).map(id=>model.checks.rows[id]).filter(state=>state&&typeof state.checked==='boolean'&&Number.isFinite(Date.parse(state.updatedAt)));
  const state=merge(...states.map(state=>({rows:{[record.id]:state}}))).rows[record.id]||{};
  // A sent check is historical evidence, even if another source only has notes.
  if(states.length)state.checked=states.some(state=>state.checked);
  applicationCache.states.set(record.id,state);return state;
}
function applicationStage(row){const state=applicationState(row);return state.stage||(state.checked?'applied':'planned');}
function setApplicationRow(row,change){
  const record=applicationRecord(row),state={...applicationState(record),...change},updatedAt=new Date().toISOString();
  if(Object.hasOwn(change,'checked')&&!Object.hasOwn(change,'stage'))state.stage=change.checked?(applicationStages.includes(state.stage)?state.stage:'applied'):'planned';
  for(const id of record.state_ids||[])if(id!==record.id&&model.checks.rows[id])model.checks.rows[id]={...model.checks.rows[id],...state,updatedAt};
  // The tracker sheet refreshes its own cells; a full render here would drop the cursor while typing.
  setRow(record.id,state);
}
const storageKey=()=> 'career-desk-state-'+model.config.salt;
async function localAPI(path,body){if(!model.local&&CareerCloud.connected)return CareerCloud.request(path,body);return fetchJSON('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Desk-Client':'1','X-CSRF-Token':model.csrf},...(body?{body:JSON.stringify(body)}:{})});}
function catalogData(value){if(!value||!Array.isArray(value.jobs)||!Array.isArray(value.documents)||!Array.isArray(value.companies)||!value.audit||typeof value.audit!=='object')throw new Error('Catalogo incompleto: aggiorna la copia locale o riprova.');return value;}
async function readCatalog(){
  if(model.local)return catalogData(await localAPI('catalog'));
  const compressed=model.config.catalog?.compression==='gzip'&&typeof DecompressionStream!=='undefined';
  const bytes=await decrypt(await fetchJSON(compressed?model.config.catalog.url:'catalog.enc'));
  if(!compressed)return catalogData(JSON.parse(dec.decode(bytes)));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return catalogData(JSON.parse(await new Response(stream).text()));
}
// Job evidence details are a separate file (catalog split, Nov 2026): lists open at once, details load after.
async function readDetails(){
  if(model.local)return localAPI('catalog-details');
  const info=model.config.details;if(!info)return {version:1,jobs:{}};
  const bytes=await decrypt(await fetchJSON(info.url));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}
function ensureDetails(){
  if(!model.detailsPromise){const session=model.session;model.detailsPromise=readDetails().then(value=>{if(session===model.session)model.details=value?.jobs||{};}).catch(()=>{model.details={};toast('Dettagli degli annunci non disponibili.');});}
  return model.detailsPromise;
}
function applyDetail(row){
  const detail=model.details?.[row.id];if(!detail||row.detail_applied)return;
  if(detail.fit)row.fit=Object.assign(row.fit||{},detail.fit);
  for(const profile of row.profile_matches?.profiles||[])if(detail.profiles?.[profile.id])Object.assign(profile,detail.profiles[profile.id]);
  row.detail_applied=true;
}
async function unlock(password,key){
  model.config=await fetchJSON('config.json');model.key=key||await derive(password);
  model.data=await readCatalog();
  let local={},remote={};
  try{const stored=localStorage.getItem(storageKey());if(stored)local=JSON.parse(dec.decode(await decrypt(JSON.parse(stored))));}catch{toast('Le spunte locali non sono leggibili; conservate senza sovrascriverle.');}
  if(!model.local)try{remote=JSON.parse(dec.decode(await decrypt(await fetchJSON('state.enc'))));}catch{}
  model.checks=merge(model.data.state,remote,local);$('password').value='';
  $('login').hidden=true;$('workspace').hidden=false;
  $('run-all').hidden=!model.local;$('publish').hidden=!model.local;
  $('linkedin-login').hidden=!model.local;
  $('agent-mode').textContent=model.local?'Agenti locali collegati':'Agenti sul PC';
  $('agent-count').textContent=model.local?'Stato in aggiornamento':'Consultazione da web';
  populateAreas();render();ensureDetails();await persist(false);
  document.dispatchEvent(new Event('career-ready'));
  if(['agent','tracker','sheet'].includes(model.view)&&AgentSaved.available())await loadAgentCollection();
  if(model.view==='newsletter'&&canConfigure())await loadNewsletterConfig();
  if(model.local)refreshWorker();
}
async function refreshWorker(){if(!model.local||!model.data||document.hidden||refreshWorker.pending)return;refreshWorker.pending=true;const session=model.session;try{const state=await localAPI('status');if(session!==model.session||!model.data)return;$('agent-count').textContent=state.running?'Ciclo di revisione in corso':'Nessun ciclo in esecuzione';model.running=state.running;renderSystem(state.system);if(model.revision!==undefined&&model.revision!==state.revision){model.revision=state.revision;const data=await readCatalog();if(session!==model.session||!model.data)return;model.data=data;model.details=null;model.detailsPromise=null;ensureDetails();model.checks=merge(model.data.state,model.checks);render();}model.revision=state.revision;}catch{$('agent-count').textContent='Connessione locale da verificare';}finally{refreshWorker.pending=false;}}
async function persist(sync=true){
  const snapshot=structuredClone(model.checks),version=dirtyVersion;
  model.save=model.save.catch(()=>{}).then(async()=>{
    localStorage.setItem(storageKey(),JSON.stringify(await encrypt(snapshot)));savedVersion=version;
    if(model.local)await localAPI('state',snapshot);
    $('sync-status').textContent=model.local?'Salvato sul PC':'Salvato sul dispositivo';
    if(sync&&model.token)await githubSync();
  }).catch(e=>{toast('Salvataggio da riprovare: '+e.message);$('sync-status').textContent='Salvataggio non riuscito';});
  return model.save;
}
let saveTimer,dirtyVersion=0,savedVersion=0;
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;persist();},200);$('sync-status').textContent='Salvataggio…';}
function setRow(id,change){dirtyVersion++;model.checks={...model.checks,rows:{...model.checks.rows,[id]:{checked:false,note:'',...model.checks.rows[id],...change,updatedAt:new Date().toISOString()}}};renderMetrics();scheduleSave();if(typeof CareerReminders!=='undefined')CareerReminders.changed();}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&model.key){clearTimeout(saveTimer);persist(false);}else if(model.local)refreshWorker();});
window.addEventListener('beforeunload',event=>{if(model.key&&dirtyVersion>savedVersion){clearTimeout(saveTimer);persist(false);event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{if(model.key){clearTimeout(saveTimer);persist(false);}});
function impactId(question){return 'impact:'+question.id;}
function renderImpact(){
  const questions=model.data.impact_questions||[],root=$('impact-questions');root.replaceChildren();
  const answered=questions.filter(q=>(model.checks.rows[impactId(q)]?.note||'').trim()).length;
  $('count-impact').textContent=`${answered}/${questions.length}`;
  $('impact-progress').textContent=`${answered} risposte su ${questions.length}`;
  let group='';
  for(const [index,q] of questions.entries()){
    if(q.group!==group){group=q.group;root.append(node('h2',group,'impact-group'));}
    const item=node('div',undefined,'impact-item'),label=node('label',`${index+1}. ${q.text}`),area=node('textarea');
    area.id='impact-'+q.id;label.htmlFor=area.id;area.value=model.checks.rows[impactId(q)]?.note||'';
    area.rows=3;area.maxLength=8000;area.placeholder='Risposta, dato iniziale e finale, periodo, fonte di verifica';
    const save=button('Salva risposta','save',()=>{setRow(impactId(q),{checked:false,note:area.value});renderImpactProgress();toast('Risposta salvata sul dispositivo');},'primary');
    item.append(label,area,save);root.append(item);
  }
  icons();
}
function renderImpactProgress(){const questions=model.data.impact_questions||[];const answered=questions.filter(q=>(model.checks.rows[impactId(q)]?.note||'').trim()).length;$('count-impact').textContent=`${answered}/${questions.length}`;$('impact-progress').textContent=`${answered} risposte su ${questions.length}`;}
function renderLinkedInProfile(kind='linkedin'){
  const portfolio=kind==='portfolio',root=$(portfolio?'portfolio-review-panel':'linkedin-profile-panel'),review=portfolio?model.data.portfolio_review:model.data.linkedin_profile_review;root.replaceChildren();
  if(!review){root.append(node('p',portfolio?'Nessuna revisione del portfolio disponibile.':'Nessuna revisione del profilo LinkedIn disponibile.','linkedin-empty'));return;}
  const addSection=title=>{const s=node('section',undefined,'linkedin-section');s.append(node('h2',title));root.append(s);return s;};
  const fields=(parent,values)=>{
    const dl=node('dl',undefined,'linkedin-fields');
    for(const [label,text]of values)if(text!==undefined&&text!==null&&text!=='')dl.append(node('dt',label),node('dd',text));
    parent.append(dl);
  };
  const list=(title,values)=>{const s=addSection(title),ul=node('ul',undefined,'linkedin-list');for(const text of values||[])ul.append(node('li',text));s.append(ul);};
  const summary=addSection(review.title||'Revisione del profilo');
  summary.append(node('p',`Revisione ${review.reviewed_at||''} · Versione ${review.version}`,'muted'));
  if(review.profile_url){const link=safeLink(review.profile_url,review.profile_url);link.className='linkedin-link';summary.append(link);}
  fields(summary,[['Valutazione',review.verdict],['Posizionamento',review.positioning]]);
  list('Punti di forza',review.strengths);
  const findings=addSection('Criticita e priorita');
  for(const finding of review.findings||[]){
    const item=node('article',undefined,'linkedin-item'),heading=node('div',undefined,'linkedin-item-heading');
    const priority=node('span','Priorita '+finding.priority,'badge '+(finding.priority==='Alta'?'linkedin-high':'linkedin-medium'));
    heading.append(node('h3',finding.section),priority);item.append(heading);
    if(finding.quote)item.append(node('blockquote',finding.quote));
    fields(item,[['Diagnosi',finding.diagnosis],['Rischio',finding.risk],['Azione',finding.action],['Evidenza',finding.evidence]]);
    findings.append(item);
  }
  const rewrites=addSection('Riscritture');
  for(const rewrite of review.rewrites||[]){
    const item=node('article',undefined,'linkedin-item'),heading=node('div',undefined,'linkedin-item-heading');
    const text=node('p',rewrite.text,'linkedin-rewrite');if(rewrite.language)text.lang=rewrite.language;
    const copy=button('', 'copy',async()=>{
      copy.disabled=true;
      try{await navigator.clipboard.writeText(rewrite.text);toast('Testo copiato');}
      catch{toast('Copia non riuscita. Seleziona il testo e copialo manualmente.');}
      finally{copy.disabled=false;}
    },'icon');
    copy.title='Copia '+rewrite.label;copy.setAttribute('aria-label',copy.title);
    heading.append(node('h3',rewrite.label),copy);item.append(heading,node('p',rewrite.language||'','muted'),text);
    if(rewrite.note)item.append(node('p',rewrite.note,'linkedin-note'));rewrites.append(item);
  }
  const standout=addSection('Elementi distintivi');
  for(const entry of review.standout||[]){
    const item=node('article',undefined,'linkedin-item');item.append(node('h3',entry.title));
    fields(item,[['Problema',entry.problem],['Prova',entry.proof],['Deliverable',entry.deliverable],['Salvaguardia',entry.safeguard]]);standout.append(item);
  }
  const plan=addSection('Piano di intervento'),progress=node('p',undefined,'muted'),planRows=review.plan||[];
  progress.setAttribute('aria-live','polite');plan.append(progress);
  const updateProgress=()=>{progress.textContent=`${planRows.filter(step=>model.checks.rows['impact:'+kind+':'+step.id]?.checked).length} di ${planRows.length} interventi completati`;};
  for(const step of planRows){
    const item=node('div',undefined,'linkedin-plan-item'),label=node('label',undefined,'check-label'),check=node('input'),body=node('div');
    check.type='checkbox';check.checked=!!model.checks.rows['impact:'+kind+':'+step.id]?.checked;
    check.onchange=()=>{setRow('impact:'+kind+':'+step.id,{checked:check.checked});updateProgress();};
    label.append(check,node('span',step.title));body.append(label,node('p',step.phase||'','muted'),node('p',step.detail));item.append(body);plan.append(item);
  }
  updateProgress();list('Domande aperte',review.questions);
  list('Copertura della revisione',review.coverage);
  const sources=addSection('Fonti'),sourceList=node('ul',undefined,'linkedin-list');
  for(const source of review.sources||[]){
    const item=node('li'),link=safeLink(source.url,source.title);link.className='linkedin-link';
    item.append(link,node('p',source.url,'muted'));sourceList.append(item);
  }
  sources.append(sourceList);icons();
}
function linkedinCvKey(item){return 'impact:linkedin-cv:'+item.id;}
function linkedinCvOpen(){const items=model.data?.linkedin_cv_alignment?.items||[];return items.filter(item=>!model.checks.rows[linkedinCvKey(item)]?.checked).length;}
function renderLinkedInCv(){
  const root=$('linkedin-cv-panel'),data=model.data.linkedin_cv_alignment;root.replaceChildren();
  if(!data){root.append(node('p','Nessun confronto tra CV base e LinkedIn disponibile.','linkedin-empty'));return;}
  const date=value=>{const d=new Date(value);return value&&!isNaN(d)?d.toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}):'';};
  const addSection=title=>{const s=node('section',undefined,'linkedin-section');s.append(node('h2',title));root.append(s);return s;};
  const fields=(parent,values)=>{const dl=node('dl',undefined,'linkedin-fields');for(const [label,text]of values)if(text)dl.append(node('dt',label),node('dd',text));parent.append(dl);};
  const head=addSection(data.title||'LinkedIn: da integrare o correggere'),cvSet=data.cv_set||{},baseline=data.linkedin_baseline||{};
  if(data.summary)head.append(node('p',data.summary));
  const basis=[cvSet.label,baseline.read_at?'profilo letto il '+date(baseline.read_at):'',data.generated_at?'aggiornata il '+date(data.generated_at):''].filter(Boolean).join(' · ');
  head.append(node('p',basis,'muted'));
  if(cvSet.cvs?.length)head.append(node('p','CV considerati: '+cvSet.cvs.map(cv=>cv.key+' '+cv.label).join(' · '),'muted'));
  if(data.pending){
    const cv=folder=>'CV '+folder.replace(/_/g,' ');const what=[...(data.pending.changed||[]).map(f=>cv(f)+' modificato'),...(data.pending.added||[]).map(f=>cv(f)+' nuovo'),...(data.pending.removed||[]).map(f=>cv(f)+' tolto')];
    if(data.pending.review_changed)what.push('revisione LinkedIn aggiornata');
    head.append(node('p',`CV cambiati dal ${date(data.pending.detected_at)}${what.length?' ('+what.join(', ')+')':''}: le voci qui sotto sono ancora quelle precedenti. Il PC riprova al prossimo giro.`,'notice linkedin-cv-pending'));
  }
  head.append(node('p','Si aggiorna da sola quando un CV base viene modificato, approvato di nuovo o aggiunto, e quando la revisione del profilo LinkedIn cambia.','muted'));
  if(baseline.note)head.append(node('p',baseline.note,'linkedin-note'));
  const progress=node('p',undefined,'linkedin-cv-progress');progress.setAttribute('aria-live','polite');head.append(progress);
  const items=data.items||[];
  const update=()=>{const done=items.filter(item=>model.checks.rows[linkedinCvKey(item)]?.checked).length;progress.textContent=`${done} di ${items.length} voci fatte`;$('count-linkedin-cv').textContent=items.length-done||'';};
  const groups=[['correggere','Da correggere','LinkedIn dice qualcosa che i CV non sostengono.'],['integrare','Da integrare','Nei CV c\'è, su LinkedIn manca.']];
  for(const [kind,title,hint] of groups){
    const rows=items.filter(item=>item.kind===kind);if(!rows.length)continue;
    const section=addSection(`${title} (${rows.length})`);section.append(node('p',hint,'muted'));
    for(const item of rows){
      const article=node('article',undefined,'linkedin-item linkedin-cv-item'),heading=node('div',undefined,'linkedin-item-heading'),label=node('label',undefined,'check-label'),check=node('input'),body=node('div',undefined,'linkedin-cv-body');
      check.type='checkbox';check.checked=!!model.checks.rows[linkedinCvKey(item)]?.checked;
      const refresh=()=>{article.classList.toggle('done',check.checked);body.hidden=check.checked;};
      check.onchange=()=>{setRow(linkedinCvKey(item),{checked:check.checked});refresh();update();};
      label.append(check,node('h3',item.section));
      const badges=node('div',undefined,'linkedin-cv-badges');
      badges.append(node('span','Priorità '+item.priority,'badge '+(item.priority==='Alta'?'linkedin-high':'linkedin-medium')));
      if(item.cv_refs?.length)badges.append(node('span','CV '+item.cv_refs.join(' · '),'badge'));
      heading.append(label,badges);article.append(heading);
      fields(body,[['Su LinkedIn',item.linkedin],['Nei CV',item.cv],['Cosa fare',item.action],['Dove',item.path]]);
      for(const entry of item.texts||[]){
        const box=node('div',undefined,'linkedin-cv-text'),top=node('div',undefined,'linkedin-item-heading');
        const copy=button('','copy',async()=>{copy.disabled=true;try{await navigator.clipboard.writeText(entry.text);toast('Testo copiato');}catch{toast('Copia non riuscita. Seleziona il testo e copialo manualmente.');}finally{copy.disabled=false;}},'icon');
        copy.title='Copia '+entry.label;copy.setAttribute('aria-label',copy.title);
        top.append(node('h4',`${entry.label} · ${entry.text.length} caratteri`),copy);
        const text=node('p',entry.text,'linkedin-rewrite');text.lang='en';box.append(top,text);body.append(box);
      }
      article.append(body);refresh();section.append(article);
    }
  }
  const list=(title,values)=>{if(!values?.length)return;const s=addSection(title),ul=node('ul',undefined,'linkedin-list');for(const text of values)ul.append(node('li',text));s.append(ul);};
  list('Da non mettere su LinkedIn',data.do_not_add);list('Domande aperte',data.questions);
  update();icons();
}
const favoriteCompanyFilters={onlyNew:false,verdict:'',showDiscouraged:false};
try{const saved=JSON.parse(localStorage.getItem('career-favorite-filters')||'{}');favoriteCompanyFilters.onlyNew=saved.onlyNew===true;favoriteCompanyFilters.showDiscouraged=saved.showDiscouraged===true;}catch{}
const favoriteVerdicts={consigliata:'Consigliata',da_valutare:'Da valutare',sconsigliata:'Sconsigliata'};
function scoreOutOfFive(score100){return (score100/20).toFixed(1).replace('.',',');}
function favoriteScore(posting){const score=posting.score;return posting.score_status!=='pending'&&score&&Number.isInteger(score.score)&&score.score>=0&&score.score<=100&&favoriteVerdicts[score.verdict]?score:null;}
function appendFavoritePostingHints(parent,posting){
  if(posting.stale_posting&&Number.isInteger(posting.age_days)){const badge=node('span',`Online da ${posting.age_days} giorni`,'badge warn');badge.title='Annuncio pubblicato da più di 60 giorni: verifica che sia ancora aperto prima di candidarti.';parent.append(badge);}
  if(posting.closed_signals?.length){const badge=node('span','Chiusura da verificare','badge warn');badge.title='Il testo riporta: '+posting.closed_signals.join(' · ')+'. Verifica sul sito ufficiale.';parent.append(badge);}
  if(posting.reposted){const badge=node('span','Possibile ripubblicazione','badge');badge.title='Una posizione con lo stesso titolo e luogo era già stata vista e poi chiusa sullo stesso sito.';parent.append(badge);}
}
function favoriteCompaniesNew(){return (model.data?.favorite_companies?.companies||[]).reduce((total,company)=>total+(company.postings||[]).filter(p=>p.active!==false&&p.is_new).length,0);}
function renderFavoriteCompanies(){
  const root=$('favorite-companies-panel'),data=model.data.favorite_companies;root.replaceChildren();
  if(!data){root.append(node('p','Nessuna scansione delle aziende preferite disponibile.','linkedin-empty'));return;}
  const date=(value,time=false)=>{const d=new Date(value);return value&&!isNaN(d)?(time?d.toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'}):d.toLocaleDateString('it-IT')):'non disponibile';};
  const cvLabel=key=>{const cv=(data.cv_options||[]).find(c=>String(c.key)===String(key));return cv?[cv.code,cv.label,cv.manual?'(scelta manuale)':''].filter(Boolean).join(' · '):key?'CV '+key:'In attesa di suggerimento';};
  const good=p=>['consigliata','da_valutare'].includes(favoriteScore(p)?.verdict);
  // A starred posting is the candidate's own choice: no verdict filter hides it.
  const starred=p=>!!p.job_id&&isFavorite({...p,id:'job:'+p.job_id,kind:'job',link:p.url});
  const sort=(a,b)=>(favoriteScore(b)?.score??-1)-(favoriteScore(a)?.score??-1)||String(a.title).localeCompare(String(b.title),'it');
  const head=node('div',undefined,'favorite-company-intro');
  head.append(node('p','Siti ufficiali · Parma, oppure Nord Italia dove indicato · aggiornamento ogni 3 giorni.','muted'),node('p',"Il valore su 5 è lo stesso punteggio in un'altra scala: è una stima, non una previsione.",'muted'),node('p',`Ultimo aggiornamento: ${date(data.last_scan_at,true)} · Prossimo: ${date(data.next_scan_due_at,true)}`,'muted'));
  const filters=node('div',undefined,'favorite-company-filters'),label=node('label'),onlyNew=node('input');onlyNew.type='checkbox';onlyNew.id='favorite-company-new';onlyNew.checked=favoriteCompanyFilters.onlyNew;label.append(onlyNew,document.createTextNode('Solo nuove'));
  const discouragedLabel=node('label'),discouraged=node('input');discouraged.type='checkbox';discouraged.id='favorite-company-discouraged';discouraged.checked=favoriteCompanyFilters.showDiscouraged;
  const count=(data.companies||[]).flatMap(c=>c.postings||[]).filter(p=>p.active!==false&&favoriteScore(p)?.verdict==='sconsigliata').length;
  discouragedLabel.append(discouraged,document.createTextNode(`Mostra anche le sconsigliate (${count})`));
  const verdictLabel=node('label','Esito '),verdict=node('select');verdict.id='favorite-company-verdict';
  for(const [value,text]of [['','Tutti gli esiti'],...Object.entries(favoriteVerdicts),['pending','In attesa di analisi']]){const option=node('option',text);option.value=value;verdict.append(option);}verdict.value=favoriteCompanyFilters.verdict;verdictLabel.append(verdict);filters.append(label,discouragedLabel,verdictLabel);head.append(filters);root.append(head);
  const body=node('div');root.append(body);
  const draw=()=>{
    body.replaceChildren();let visibleCount=0;
    const watch=(data.companies||[]).flatMap(company=>(company.postings||[]).filter(p=>p.active!==false&&(good(p)||starred(p))&&(!favoriteCompanyFilters.onlyNew||p.is_new)).map(p=>({...p,company_name:company.name}))).sort((a,b)=>starred(b)-starred(a)||sort(a,b)).slice(0,10);
    const strip=node('section',undefined,'favorite-watch');strip.append(node('h2','Da guardare'));
    if(!watch.length)strip.append(node('p','Nessuna posizione da guardare con questi filtri.','muted'));
    for(const posting of watch){const row=node('div',undefined,'compact-row'),score=favoriteScore(posting),points=score?node('span',`${score.score}/100 · ${scoreOutOfFive(score.score)}/5`,'badge score-pill band-'+DeskUI.band(score.score)):node('span','Analisi in attesa','badge');points.title=score?DeskUI.SCORE_SOURCE.favorite:'';row.append(node('span',(starred(posting)?'★ ':'')+posting.company_name+' · '+posting.title),points,safeLink(posting.url,'Apri'));appendFavoritePostingHints(row,posting);strip.append(row);}body.append(strip);
    for(const company of data.companies||[]){
      const section=node('details',undefined,'linkedin-section favorite-company'),postings=(company.postings||[]).filter(p=>p.active!==false),look=postings.filter(good).length,fresh=postings.filter(p=>p.is_new).length;
      section.open=look>0||fresh>0||postings.some(starred);const header=node('summary');const area=company.area_label&&company.area_label!=='Parma'?` · ${company.area_label}`:'';header.append(node('strong',`${company.name}${area} · ${postings.length} posizioni · ${look} da guardare · ${fresh} nuove`));
      if(company.status!=='ok')header.append(node('span',postings.length?'Dati del '+date(company.last_success_at)+' · aggiornamento da verificare':'Elenco non leggibile in automatico','notice'));
      section.append(header);
      if(company.status!=='ok'&&!postings.length){if(company.careers_url)header.append(safeLink(company.careers_url,'Apri il sito ufficiale'));}
      else section.append(node('p','Aggiornato '+date(company.last_success_at),'muted'));
      const visible=postings.filter(p=>(favoriteCompanyFilters.showDiscouraged||starred(p)||favoriteScore(p)?.verdict!=='sconsigliata')&&(!favoriteCompanyFilters.onlyNew||p.is_new)&&(!favoriteCompanyFilters.verdict||(favoriteScore(p)?.verdict||'pending')===favoriteCompanyFilters.verdict)).sort(sort);
      visibleCount+=visible.length;
      for(const posting of visible){
        const card=node('article',undefined,'linkedin-item favorite-company-posting'),heading=node('div',undefined,'linkedin-item-heading'),title=node('h3'),link=safeLink(posting.url,posting.title),badges=node('div',undefined,'linkedin-cv-badges'),score=favoriteScore(posting);
        const row=posting.job_id?{...posting,id:'job:'+posting.job_id,kind:'job',job_id:posting.job_id,link:posting.url,complete:true,career_documents:posting.career_documents||{artifacts:[]}}:null;
        if(row)heading.append(favoriteButton(row,draw));
        if(typeof CareerReminders!=='undefined'&&(posting.job_id||posting.id))heading.append(CareerReminders.bell({...posting,company:company.name,id:posting.job_id?'job:'+posting.job_id:posting.id,kind:'job',link:posting.url},draw));
        link.className='favorite-company-title';title.append(link);heading.append(title,badges);card.append(heading);
        if(score){const points=node('span',`${score.score}/100 · ${scoreOutOfFive(score.score)}/5`,'badge score-pill band-'+DeskUI.band(score.score));points.title=DeskUI.SCORE_SOURCE.favorite;badges.append(points,node('span',favoriteVerdicts[score.verdict],'badge '+(score.verdict==='consigliata'?'ready':score.verdict==='da_valutare'?'warn':'')));}
        else badges.append(node('span','Analisi in attesa','badge'));
        if(posting.is_new)badges.append(node('span','Nuova','badge ready'));
        appendFavoritePostingHints(badges,posting);
        card.append(node('p',[posting.location,posting.posted_at?'Pubblicata il '+date(posting.posted_at):'',(score?'CV: ':'CV suggerito (provvisorio): ')+cvLabel(score?.cv_key||posting.provisional_cv_key)].filter(Boolean).join(' · '),'favorite-company-cv'));
        if(score?.verdict!=='sconsigliata'&&score?.summary_it)card.append(node('p',score.summary_it,'favorite-company-summary'));
        if(row)CareerActions.autoApplyButton(card,row);
        const details=node('details',undefined,'favorite-company-gaps');details.append(node('summary',`Dettagli e lacune (${(score?.gaps||[]).length})`));
        if(score){
          if(score.verdict==='sconsigliata'&&score.summary_it)details.append(node('p',score.summary_it));
          if(score.alt_cv_key)details.append(node('p','Alternativa: '+cvLabel(score.alt_cv_key)));
          if(score.why?.length){const why=node('ul');for(const text of score.why)why.append(node('li',text));details.append(why);}
          if(score.gaps?.length){const list=node('ul');for(const text of score.gaps)list.append(node('li',text));details.append(list);}else details.append(node('p','Nessuna lacuna segnalata nell’analisi.'));
        }else details.append(node('p','Punteggio, motivazioni e lacune saranno disponibili dopo l’analisi.','muted'));
        details.append(node('p','Verificata sul sito il '+date(posting.last_verified_at||posting.last_seen_at,true),'muted'));card.append(details);
        if(row){CareerActions.renderAutoApply(details,row);CareerActions.renderDocuments(score?.verdict==='sconsigliata'?details:card,row,{tailoredOnly:true});}
        section.append(card);
      }
      if(!visible.length&&postings.length)section.append(node('p','Nessuna posizione corrisponde ai filtri.','muted'));
      if(!postings.length&&company.status==='ok')section.append(node('p',`Nessuna posizione aperta nell’area ${area?'del Nord Italia':'di Parma'}.`,'muted'));
      const fieldSales=(company.notes||[]).filter(n=>n.kind==='field_sales').length;if(fieldSales)section.append(node('p',`Annunci per informatori scientifici e vendite sul territorio, esclusi dall’elenco: ${fieldSales}.`,'muted'));body.append(section);
    }
    const summary=node('p',`${visibleCount} posizioni mostrate`,'favorite-company-count');summary.setAttribute('role','status');body.prepend(summary);icons();
  };
  const remember=()=>{try{localStorage.setItem('career-favorite-filters',JSON.stringify(favoriteCompanyFilters));}catch{}draw();};
  onlyNew.onchange=()=>{favoriteCompanyFilters.onlyNew=onlyNew.checked;remember();};discouraged.onchange=()=>{favoriteCompanyFilters.showDiscouraged=discouraged.checked;remember();};verdict.onchange=()=>{favoriteCompanyFilters.verdict=verdict.value;draw();};draw();
}

function renderParmaResearch(){
  const root=$('parma-research-panel'),research=model.data.parma_research;root.replaceChildren();
  if(!research){root.append(node('p','Ricerca Parma non disponibile in questo snapshot.'));return;}
  root.append(node('p',research.summary,'notice'));
  root.append(node('p','Verifica: '+research.researched_at+' · '+research.scope+' · Riapri l’annuncio prima di candidarti.','muted'));
  const addList=(parent,title,items)=>{if(!items?.length)return;const details=node('details');details.append(node('summary',title));const list=node('ul');for(const item of items)list.append(node('li',item));details.append(list);parent.append(details);};
  root.append(node('h2','Opportunità prioritarie'));
  for(const row of research.opportunities||[]){
    const card=section(root,row.company+' — '+row.title);card.dataset.researchId=row.id;
    card.append(node('p',row.priority_label+' · '+row.fit_label),node('p',row.location+' · '+row.contract));
    card.append(node('span',row.verification_status,'badge ready'),node('p',row.verification_evidence,'muted'));
    if(row.conditions)card.append(node('p',row.conditions));
    addList(card,'Perché è in linea',row.profile_evidence);addList(card,'Requisiti richiesti',row.required);addList(card,'Preferenze dell’annuncio',row.preferred);addList(card,'Gap e punti da chiarire',row.gaps);
    card.append(safeLink(row.official_url,'Apri annuncio ufficiale'));
  }
  root.append(node('h2','Altre aziende: opportunità meno aderenti o da monitorare'));
  for(const company of research.companies||[]){
    const card=section(root,company.name);card.dataset.researchId=company.id;
    card.append(node('p',company.location,'muted'),node('p',company.finding));
    addList(card,'Posizioni esaminate e limiti',company.roles_considered);
    for(const source of company.sources||[])card.append(safeLink(source.url,source.label));
  }
  icons();
}
let documentCache=null;
function getDoc(row,delivery=false){const documents=model.data.documents;if(documentCache?.source!==documents)documentCache={source:documents,byId:new Map(documents.map(d=>[d.id,d]))};const selected=row.kind==='document'||delivery?row.cv_id:applicationState(row).matched_cv_id||row.cv_id;const doc=documentCache.byId.get(selected);return delivery&&row.kind==='job'&&doc?.base_id!==baseCVInfo(row).id?undefined:doc;}
function baseCVInfo(row){
  const state=applicationState(row),manual=state.base_cv_override,base=row.base_cv||{};
  const override=Number.isInteger(manual)&&manual>=1&&manual<=4;
  const id=override?manual:base.base_id;
  return {id,override:override||base.override===true,label:id?`CV ${id} · ${override?baseCVLabels[id]:base.label_it||baseCVLabels[id]}`:'CV da scegliere'};
}
// Favourites and the suggested CV (candidate request 6 Nov 2026): shown first in every card/row.
function isFavorite(row){return applicationState(row).favorite===true;}
function isApplied(row){const state=applicationState(row);return !!state.checked||applicationStages.includes(state.stage);}
function suggestedCV(row){
  const record=applicationRecord(row),source=record.base_cv?record:row,base=source.base_cv;
  if(!base)return null;
  const info=baseCVInfo(source),id=info.id||base.suggested_base_id;
  if(!id)return null;
  const library=(model.data.base_cvs||[]).find(item=>String(item.id)===String(id));
  return {id,label:`CV ${id} · ${baseCVLabels[id]||library?.label_it||''}`,confirmed:!!info.id,manual:!!info.override,url:library?.drive_folder_url||''};
}
function suggestedCVBadge(row){
  const cv=suggestedCV(row);if(!cv)return null;
  const box=node('div',undefined,'cv-suggest');box.append(node('span','CV suggerito','cv-suggest-label'));
  let name=node('strong',cv.label);
  try{if(cv.url&&new URL(cv.url).protocol==='https:'){name=node('a',cv.label);name.href=cv.url;name.target='_blank';name.rel='noopener noreferrer';name.title='Apri la cartella del CV su Drive';name.addEventListener('click',event=>event.stopPropagation());}}catch{}
  box.append(name);
  if(cv.manual)box.append(node('span','scelta manuale','cv-suggest-note'));else if(!cv.confirmed)box.append(node('span','da confermare','cv-suggest-note'));
  box.title=cv.confirmed?'CV base scelto in modo deterministico (o manuale) tra quelli approvati.':'Punteggi vicini: è il CV più vicino, conferma la scelta nella scheda.';
  return box;
}
function favoriteButton(row,after){
  const on=isFavorite(row),name=row.company||row.name||'';
  const b=button('','star',event=>{event.stopPropagation();setApplicationRow(row,{favorite:!isFavorite(row)});toast(isFavorite(row)?'Aggiunto ai preferiti.':'Tolto dai preferiti.');(after||render)();},'icon fav-star'+(on?' on':''));
  b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Togli dai preferiti ':'Aggiungi ai preferiti ')+name);b.title=on?'Preferito: tocca per togliere':'Aggiungi ai preferiti';
  return b;
}
function rowLead(row,after){
  const lead=node('div',undefined,'row-lead');lead.append(favoriteButton(row,after));
  if(!isApplied(row)){const badge=suggestedCVBadge(row);if(badge)lead.append(badge);}
  CareerActions.autoApplyButton(lead,row);
  return lead;
}
function baseCVChoice(parent,row){
  if(row.kind!=='job')return;
  const s=section(parent,'CV base'),info=baseCVInfo(row);
  s.append(node('p',info.label+(info.override?' · Scelta manuale':'')));
  if(!info.id&&row.base_cv?.suggested_base_id)s.append(node('p','Suggerito: CV '+row.base_cv.suggested_base_id+' · '+baseCVLabels[row.base_cv.suggested_base_id],'muted'));
  const label=node('label','Scelta del CV base'),select=node('select');select.setAttribute('aria-label','Scelta del CV base');
  const empty=node('option','Scegli un CV');empty.value='';select.append(empty);
  for(const [id,text]of Object.entries(baseCVLabels)){const option=node('option',`CV ${id} · ${text}`);option.value=id;select.append(option);}
  select.value=info.id?String(info.id):'';label.append(select);s.append(label);
  const status=node('p');status.setAttribute('role','status');
  const save=button('Salva scelta manuale','save',async()=>{
    const base_id=Number(select.value);if(!Number.isInteger(base_id)||base_id<1||base_id>4){status.textContent='Scegli un CV da 1 a 4.';return;}
    save.disabled=true;
    try{
      if(model.local)await localAPI('base-cv',{job_id:row.job_id,base_id});else await AgentSaved.queueBaseCV(row.job_id,base_id);
      setApplicationRow(row,{base_cv_override:base_id,base_cv_override_at:new Date().toISOString()});
      status.textContent=model.local?'Scelta salvata sul PC; verrà usata alla prossima consegna.':'Scelta accodata al PC; consegna in attesa del worker.';
      render();
    }catch(error){status.textContent=error.message;}finally{save.disabled=false;}
  });
  s.append(save,status);
}
function populateAreas(){const select=$('area'),current=select.value;select.replaceChildren(node('option','Tutte le aree'));select.firstChild.value='';for(const area of ['Parma','Reggio','Modena','Bologna','Milano','Piacenza','Monza','Remoto']){const o=node('option',area);o.value=area.toLowerCase();select.append(o);}select.value=current;}
function renderMetrics(){
  const d=model.data,a=d.audit;
  $('count-saved').textContent=a.saved_jobs;$('count-jobs').textContent=a.all_jobs;$('count-companies').textContent=a.companies;$('count-documents').textContent=(model.data.base_cvs||[]).length;
  $('count-agent').textContent=model.agentRows.length;
  $('count-favorite-companies').textContent=favoriteCompaniesNew()||'';$('count-spotlight').textContent=spotlightOffers().length||'';
  const applications=applicationRows();$('count-tracker').textContent=applications.filter(r=>tracked(r)).length;
  const reviewed=[...d.jobs,...d.companies].filter(j=>j.review).length;$('count-reviews').textContent=reviewed;$('count-linkedin-cv').textContent=linkedinCvOpen()||'';
  $('metric-total').textContent=a.complete_jobs;$('metric-cvs').textContent=d.documents.filter(x=>x.ready).length;
  $('metric-sent').textContent=applications.filter(r=>applicationState(r).checked).length;$('metric-review').textContent=reviewed;
  const questions=d.impact_questions||[];$('count-impact').textContent=`${questions.filter(q=>(model.checks.rows[impactId(q)]?.note||'').trim()).length}/${questions.length}`;
  const metricLabels=document.querySelectorAll('.metrics>div>span:last-child');
  const metricText=model.view==='agent'?['pacchetti conservati','CV da verificare','candidature inviate','revisioni AI eseguite']:['annunci completi','CV verificati','candidature inviate','revisioni analizzate'];
  metricLabels.forEach((label,i)=>label.textContent=metricText[i]);
  if(model.view==='agent'){
    $('metric-total').textContent=model.agentRows.length;
    $('metric-cvs').textContent=model.agentRows.filter(r=>!r.cv_ready).length;
    $('metric-sent').textContent=model.agentRows.filter(r=>applicationState(r).checked).length;
    $('metric-review').textContent=model.agentRows.filter(r=>r.ai_reviewed).length;
  }
  $('budget-info').textContent='Claude · abbonamento, nessuna API a consumo';
  renderSystem(d.system);renderSyncAlert(d.linkedin_sync);
  $('budget-info').title='Claude Code sul PC con il token dell’abbonamento; chiavi API escluse';
}
function allRows(){const d=model.data;switch(model.view){case'tracker':return applicationRows().filter(r=>tracked(r));case'agent':return model.agentRows;case'saved':return d.jobs.filter(j=>j.saved);case'companies':return d.companies;case'documents':return (d.base_cvs||[]).map(base=>({...base,id:'base:'+base.id,base_id:base.id,name:`CV ${base.id} · ${base.label_it}`,role:(base.target_role_families||[]).join(' · '),kind:'base'}));case'reviews':return [...d.companies.filter(c=>c.review),...d.jobs.filter(j=>j.complete)];default:return d.jobs;}}
const fitLabels={apply_now:'Candidatura diretta',bridge:'Ruolo affine con gap',insufficient_information:'Da verificare',not_aligned:'Non allineato',gate_failed:'Requisito linguistico o professionale non soddisfatto'};
function alignmentScore(row){const selected=applicationState(row).matched_cv_id;if(selected&&typeof CareerMatching!=='undefined'&&model.data?.documents){const doc=getDoc(row);if(doc)return CareerMatching.evaluate(row,doc).score;}const score=row.fit?.score;return typeof score==='number'&&Number.isFinite(score)&&score>=0&&score<=100?score:null;}
function compareRows(a,b,order){
  const missingLast=(x,y,direction=1)=>x===null?(y===null?0:1):y===null?-1:direction*(x-y);
  const distance=row=>row.location_verification==='verified'&&Number.isFinite(row.distance_from_parma_km)&&row.distance_from_parma_km>=0?row.distance_from_parma_km:null;
  const observed=row=>{const time=Date.parse(row.first_seen_at||row.first_seen||row.captured_at||row.posted_at||'');return Number.isFinite(time)?time:null;};
  let result=0;
  if(order==='score-desc'||order==='score-asc')result=missingLast(alignmentScore(a),alignmentScore(b),order==='score-desc'?-1:1);
  else if(order==='date-desc')result=missingLast(observed(a),observed(b),-1);
  else if(order==='distance-asc')result=missingLast(distance(a),distance(b));
  else if(order==='company')result=String(a.company||a.name||'').localeCompare(String(b.company||b.name||''),'it');
  else if(order==='role')result=String(a.title||a.role||'').localeCompare(String(b.title||b.role||''),'it');
  return result||String(a.id||'').localeCompare(String(b.id||''),'it');
}
function alignmentTier(row){return applicationState(row).matched_cv_id?'cv_comparison':row.fit?.application_tier;}
// Postings confirmed closed are hidden by default ("Annunci" filter); this counts them for the "mostra" hint.
// The same goes for the applications already sent, which "Non inviati" (on by default in Offerte) leaves out.
let closedHidden=0,sentHidden=0;
// Rows ticked "Inviata" in this visit stay listed until the view changes: the date button and the way back
// (untick) must not vanish with the tick. In memory only.
const justSent=new Set();
// Company-and-title keys of the applications already sent, refreshed by each list render (see listRow).
let sentKeys=new Set();
function visibleRows(){const q=$('search').value.toLocaleLowerCase('it'),area=$('area').value,status=$('status').value,distance=$('distance').value,minScore=$('fit-min').value,tier=$('fit-tier').value,live=$('live-filter').value,age=Number($('age-filter').value)||0;closedHidden=0;sentHidden=0;return allRows().filter(r=>{
  const score=alignmentScore(r);
  if(!integrationFilter(r))return false;
  if(minScore!==''&&(score===null||score<Number(minScore)))return false;
  if(tier&&(tier==='unscored'?score!==null:alignmentTier(r)!==tier))return false;
  if(distance){const km=r.distance_from_parma_km,verified=r.location_verification==='verified'&&Number.isFinite(km);if(distance==='unknown'?verified:!verified||km>Number(distance))return false;}
  const state=applicationState(r);
  if(q&&!`${r.company||r.name} ${r.title||r.role} ${r.location||r.place} ${r.activity||''} ${r.description||''} ${model.view==='tracker'?[state.channel,state.cv_version,state.note,state.outcome].join(' '):''}`.toLocaleLowerCase('it').includes(q))return false;
  if(area&&!`${r.location||r.place||''} ${r.g||''}`.toLowerCase().includes(area))return false;
  const checked=!!state.checked;
  if(model.view==='tracker'){const stage=$('tracker-stage').value;return !stage||(stage==='sent'?checked:stage==='due'?isFollowUpDue(r):stage==='stale'?CareerActions.quietSummary(state).stale:applicationStage(r)===stage);}
  if(status==='favorite'&&state.favorite!==true||status==='sent'&&!checked||status==='ready'&&!(state.matched_cv_id?getDoc(r)?.ready:r.cv_ready)||status==='complete'&&!r.complete||status==='incomplete'&&(r.complete||r.kind!=='job'))return false;
  // Recency: a posting first seen within the chosen number of days (same date as the "Più recenti" order).
  if(age&&r.kind==='job'){const seen=Date.parse(r.first_seen_at||r.first_seen||r.captured_at||r.posted_at||'');if(!Number.isFinite(seen)||Date.now()-seen>age*864e5)return false;}
  // A closed posting stays listed when the application was sent: it is part of the history.
  // Asking for the expired ones ("Ciclo di vita") is asking for closed postings.
  if(live&&live!=='all'&&r.kind==='job'&&!DeskUI.passesLive(DeskUI.liveness(r).state,live)&&!(live==='active'&&(isApplied(r)||$('job-lifecycle').value==='expired'))){if(live==='active')closedHidden++;return false;}
  // Last test, so that the hint counts only the applications this filter alone leaves out.
  if(status==='unsent'&&checked&&!justSent.has(r.id)){sentHidden++;return false;}
  return true;
}).sort((a,b)=>compareRows(a,b,$('sort-order').value));}
const LIST_VIEWS=['saved','jobs','agent','companies','documents','reviews'],SCORED_VIEWS=['saved','jobs','agent','reviews'];
function render(){
  CareerApplicationMail.apply(model.data.application_mail);renderExplorerFilters();
  renderMetrics();$('view-title').textContent=labels[model.view];
  const view=model.view,today=view==='today',list=LIST_VIEWS.includes(view);
  $('today-panel').hidden=!today;$('connections-tools').hidden=view!=='connections';$('list-view').hidden=!list;
  const unread=Number($('count-notifications').textContent)||0;$('count-more').textContent=String(unread);$('count-more').hidden=!unread;$('count-notifications').classList.toggle('has-unread',unread>0);
  $('expand-work').hidden=view!=='connections';
  $('agent-panel').hidden=view!=='agent';
  const favoriteCompanies=view==='favorite-companies';$('favorite-companies-panel').hidden=!favoriteCompanies;
  const spotlight=view==='spotlight';$('spotlight-panel').hidden=!spotlight;
  const extra=['connections','integrations','intelligence','notifications','application-profile'].includes(view);$('application-profile-panel').hidden=view!=='application-profile';$('notifications-panel').hidden=view!=='notifications';$('connections-panel').hidden=view!=='connections';$('integrations-panel').hidden=view!=='integrations';$('intelligence-panel').hidden=view!=='intelligence';
  // Since 4 Nov 2026 the tracker is the colour-coded sheet; the old 'sheet' view is an alias.
  const sheet=view==='sheet'||view==='tracker';$('sheet-panel').hidden=!sheet;
  const parma=view==='parma-research',impact=view==='impact',newsletter=view==='newsletter',linkedin=view==='linkedin-profile',linkedinCv=view==='linkedin-cv',portfolioReview=view==='portfolio-review';
  $('parma-research-panel').hidden=!parma;$('impact-panel').hidden=!impact;$('newsletter-panel').hidden=!newsletter;$('linkedin-profile-panel').hidden=!linkedin;$('linkedin-cv-panel').hidden=!linkedinCv;$('portfolio-review-panel').hidden=!portfolioReview;
  const subtitles={saved:'Offerte salvate su LinkedIn e Indeed: affinità con i tuoi CV a colpo d’occhio, apertura ricontrollata in automatico dove possibile.',jobs:'Archivio di tutti gli annunci visti: verifica l’apertura prima della candidatura.',reviews:'Annunci completi e aziende con una revisione: verifica l’apertura prima della candidatura.',companies:'Target e candidature spontanee, non vacancy confermate',documents:'I CV nelle cartelle di Drive (CV Base 2026-10): la lista si aggiorna da sola quando cambiano i file.',agent:'Pacchetti conservati tramite Mi interessa: accesso privato e verifica prima dell\'invio',impact:'Dati verificabili per riscrivere i CV con risultati concreti','parma-research':'Nove aziende, priorità motivate e stato verificato al 14 ottobre 2026.','favorite-companies':'Fonti ufficiali · area di Parma · affinità con i CV base approvati',spotlight:'Offerte con analisi dettagliata · affinità di Career Desk e copertura dei requisiti',tracker:'Le tue candidature: affinità, colori per fase, filtri per colonna, ordinamento ed export in Excel.',sheet:'Le tue candidature: affinità, colori per fase, filtri per colonna, ordinamento ed export in Excel.'};
  $('view-subtitle').textContent=subtitles[view]||'';
  if(newsletter)$('view-subtitle').textContent=canConfigure()?'Configurazione del prossimo ciclo; nessuna email inviata al salvataggio.':'Newsletter in sola lettura. Collega GitHub in Connessioni per modificarla.';
  $('updated').textContent='Aggiornato '+new Date(model.data.updated_at).toLocaleDateString('it-IT');
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===model.view);b.setAttribute('aria-current',b.dataset.view===model.view?'page':'false');});
  document.body.dataset.screen=view;
  if(today){renderToday();return;}
  if(extra){if(view==='application-profile')CareerActions.renderProfile($('application-profile-panel'));else if(view==='notifications')CareerApplicationMail.render();else if(view==='connections')renderConnections();else if(view==='integrations')renderIntegrations();else renderJobIntelligence();return;}
  if(sheet){CareerSheet.render($('sheet-panel'));return;}
  if(parma){renderParmaResearch();return;}
  if(impact){renderImpact();return;}
  if(newsletter){renderNewsletter();return;}
  if(favoriteCompanies){renderFavoriteCompanies();return;}
  if(spotlight){renderSpotlight();return;}
  if(linkedinCv){renderLinkedInCv();return;}
  if(linkedin){renderLinkedInProfile();return;}
  if(portfolioReview){renderLinkedInProfile('portfolio');return;}
  if(list)renderList();
}
// The table of offers (and of companies, CV folders, saved packages): always the same columns, filters and sort.
function renderList(){
  const scored=SCORED_VIEWS.includes(model.view),table=$('list-table');
  table.classList.toggle('no-score',!scored);document.querySelector('.metrics').hidden=model.view==='documents';
  for(const el of [document.querySelector('#quick-filters .chip-group'),$('live-filter'),$('age-filter'),$('fit-tier'),$('quick-direct')])el.hidden=!scored;
  // Saved packages carry neither a first-seen date nor an online check: these two filters would do nothing.
  if(model.view==='agent')$('live-filter').hidden=$('age-filter').hidden=true;
  // The CV library is searched by name only; companies have no star.
  const library=model.view==='documents';for(const el of [$('quick-filters'),$('sort-order'),$('filters-toggle'),$('list-filters')])el.hidden=library;
  $('quick-favorite').hidden=model.view==='companies';
  const heads={documents:['CV base','Cartella','Dove','Stato'],companies:['Azienda','CV','Sede','Stato']}[model.view]||['Offerta','CV','Sede','Stato annuncio'];
  ['main-cell','cv-cell','location-cell','status-cell'].forEach((cls,index)=>{const th=table.querySelector('thead .'+cls);(th.querySelector('button')||th).textContent=heads[index];});
  rememberFilters();updateQuickFilters();
  const rows=visibleRows(),pages=Math.max(1,Math.ceil(rows.length/30));model.page=Math.min(model.page,pages-1);
  sentKeys=SCORED_VIEWS.includes(model.view)?sentApplicationKeys():new Set();
  const fragment=document.createDocumentFragment(),status=$('results-status');$('rows').replaceChildren();
  status.replaceChildren(node('strong',String(rows.length)),document.createTextNode(rows.length===1?' risultato':' risultati'));
  if(closedHidden)status.append(' · ',button(closedHidden===1?'1 chiusa nascosta: mostra':closedHidden+' chiuse nascoste: mostra',null,()=>{$('live-filter').value='all';model.page=0;render();},'link-button'));
  if(sentHidden&&model.view==='saved')status.append(' · ',button(sentHidden===1?'1 già inviata nascosta: mostra':sentHidden+' già inviate nascoste: mostra',null,()=>{$('status').value='';model.page=0;render();},'link-button'));
  const driveRoot=model.view==='documents'&&model.data.base_cvs?.[0]?.drive_root_url;if(driveRoot)status.append(' · ',safeLink(driveRoot,'Cartella Drive dei CV base'));
  const empty=$('empty');empty.hidden=rows.length!==0;
  if(!empty.hidden){empty.replaceChildren(node('p','Nessun risultato con questi filtri.'));if(activeFilterCount()||$('search').value)empty.append(button('Azzera i filtri','rotate-ccw',resetFilters));}
  for(const row of rows.slice(model.page*30,(model.page+1)*30))fragment.append(row.kind==='base'?baseCVRow(row):listRow(row));
  $('rows').append(fragment);
  document.querySelector('.pagination').hidden=pages<2;
  $('previous').disabled=model.page===0;$('next').disabled=model.page>=pages-1;$('page-count').textContent=`${model.page+1} / ${pages}`;
  renderLivenessStatus();icons();
}
// One row: affinity first, then what matches, the CV to send, where, whether it is still online, and the actions.
function listRow(row){
  const state=applicationState(row),tr=node('tr'),job=row.kind==='job',fitted=job||!!row.fit,name=row.company||row.name||'',score=fitted?alignmentScore(row):null;
  // A closed or archived posting is never dressed as a vacancy to apply to: no green level, no new Auto Apply.
  const ended=job&&['archived','closed'].includes(DeskUI.liveness(row)?.state);
  tr.dataset.id=row.id;tr.classList.toggle('sent',!!state.checked);tr.classList.toggle('closed',job&&DeskUI.liveness(row)?.state==='closed');
  const where=row.location||row.place||'',near=row.location_verification==='verified'&&Number.isFinite(row.distance_from_parma_km)?(row.distance_from_parma_km<1?'Parma':'≈ '+Math.round(row.distance_from_parma_km)+' km da Parma'):'';
  const scoreCell=node('td',undefined,'score-cell');
  if(fitted){
    const box=node('div',undefined,'score'),ring=scoreRing(score),side=node('div',undefined,'score-side');
    ring.title=score===null?'Affinità non disponibile per questo annuncio.':`${state.matched_cv_id?'CV selezionato':'Allineamento'} ${score}/100 · ${scoreOutOfFive(score)}/5. Affinità delle competenze documentate con l’annuncio; non probabilità di assunzione.`;
    side.append(node('span',score===null?'—':scoreOutOfFive(score)+'/5','score-five'));
    const bar=evidenceBar(DeskUI.glance(row.fit));if(bar)side.append(bar);
    box.append(ring,side);scoreCell.append(box);
  }
  const main=node('td',undefined,'main-cell'),head=node('div',undefined,'row-head'),names=node('div',undefined,'row-names');
  if(job||row.kind==='agent')head.append(favoriteButton(row));
  names.append(node('div',name,'company'),node('div',row.title||row.role||'','role'));
  // The place column is hidden on narrower screens: the same text is repeated here and shown only there.
  if(where)names.append(node('div',where+(near&&near!==where?' · '+near:''),'row-place'));
  head.append(names);main.append(head);
  if(fitted){const chips=glanceChips(row.fit,3,2);if(chips)main.append(chips);}
  const meta=node('div',undefined,'row-meta');
  if(fitted){if(state.matched_cv_id)meta.append(node('span','Confronto del CV associato','tag'));else if(row.fit?.application_tier)meta.append(node('span',fitLabels[row.fit.application_tier]||'Da verificare','tag'+(ended?'':' tier-'+row.fit.application_tier)));}
  if(job){
    if(row.saved){
      const platform=row.saved_platform||(/indeed/i.test(row.source||'')?'Indeed':'LinkedIn');
      meta.append(node('span',platform,'tag'));
      if(row.also_saved_on?.includes('Indeed'))meta.append(node('span','anche su Indeed','tag'));
    }else meta.append(node('span','Ricerca archiviata','tag'));
    if(row.platform_save){
      const save=row.platform_save,platform=String(save.platform||'').toLowerCase()==='indeed'?'Indeed':'LinkedIn';
      const labels={pending:'In attesa del PC',saved:'Salvato su '+platform,already_saved:'Gi\u00e0 salvato su '+platform,no_match:'Non trovato su LinkedIn n\u00e9 Indeed',ambiguous:'Pi\u00f9 offerte simili: salva tu',closed:'Offerta chiusa: non salvabile',blocked:'Indeed blocca il salvataggio automatico',login_required:'Accesso richiesto su '+platform,challenge:'Verifica richiesta dalla piattaforma',failed:'Salvataggio da verificare'};
      if(labels[save.status])meta.append(node('span',labels[save.status],'tag'));
    }
  }
  // The same job can be on two sites or republished: warn before a second application, never hide.
  if(job&&!isApplied(row)&&sentKeys.has(DeskUI.applicationKey(name,row.title||row.role))){const flag=node('span','Forse già inviata: controlla','badge warn');flag.title=MAYBE_SENT_HINT;meta.append(flag);}
  if(job&&(!ended||CareerActions.autoApplyState(row).status))CareerActions.autoApplyButton(meta,row);
  if(meta.childNodes.length)main.append(meta);
  if(job)CareerActions.badges(main,row);
  // CV: the base CV to send first (suggested while not sent, the one chosen afterwards), then the files.
  const cv=node('td',undefined,'cv-cell'),actions=node('div',undefined,'file-actions'),doc=getDoc(row,true);
  if(job){
    if(isApplied(row)){const base=baseCVInfo(row);cv.append(node('div',base.label+(base.override?' · Scelta manuale':''),'cv-used'));}
    else{const badge=suggestedCVBadge(row);if(badge)cv.append(badge);else cv.append(node('div',baseCVInfo(row).label,'cv-used'));}
    if(state.matched_cv_id)cv.append(node('div','CV associato: '+(getDoc(row)?.folder||'non disponibile'),'subline'));
  }
  if(row.kind==='agent'){for(const kind of ['cv','posting','company'])if(row.files[kind])actions.append(button(row.files[kind].label,'download',()=>downloadAgent(row,kind)));}
  else if(doc){if(doc.pending_revision)actions.append(node('span','Revisione da verificare','muted'));for(const fmt of ['pdf','docx'])if(doc.files[fmt])actions.append(button(fmt==='pdf'?'PDF':'Word',fmt==='pdf'?'file-text':'file-pen-line',()=>download(doc.files[fmt],doc.id,fmt),doc.ready?'ready':''));}
  else if(!job)actions.append(node('span',row.complete?'CV da preparare':'CV non disponibile','muted'));
  if(actions.childNodes.length)cv.append(actions);
  if(job&&row.review_status)cv.append(node('span',statuses[row.review_status]||row.review_status,'cv-state '+(row.review_status==='ready'?'ready':row.review?'review':!row.complete?'warn':'')));
  const place=node('td',undefined,'location-cell');place.append(node('div',where||'—','place'));
  if(near)place.append(node('div',near,'subline'));
  // Annuncio: is it still online (only what a check established) and when it was first seen.
  const status=node('td',undefined,'status-cell');
  if(job){
    const live=livenessBadge(row,true),note=rowLiveness(row)?.note;if(live)status.append(live);if(note)status.append(node('div',note,'subline'));
    if(isApplied(row)&&Number.isFinite(Date.parse(state.submitted_on||'')))status.append(node('div','Inviata il '+new Date(state.submitted_on).toLocaleDateString('it-IT'),'subline sent-on'));
    // Without a date no follow-up reminder can start; the date is saved only by this tap, never guessed.
    else if(isApplied(row)&&!state.submitted_on){const mark=button('Segna la data di oggi',null,()=>{setApplicationRow(row,{submitted_on:todayISO()});toast('Data di invio: oggi.');render();},'mark-date');mark.title='Solo se l’hai inviata oggi: la data fa partire il promemoria del sollecito dopo 10 giorni.';status.append(mark);}
    const observed=row.first_seen_at||row.captured_at||row.posted_at;
    if(observed&&Number.isFinite(Date.parse(observed)))status.append(node('div',(row.saved?'Rilevata il ':'Acquisita il ')+new Date(observed).toLocaleDateString('it-IT'),'subline'));
  }
  else status.append(node('span',row.kind==='agent'?(row.status==='needs_visual_review'?'Verifica visiva':'Da verificare'):row.cv_ready?'CV pronto':'Da verificare','badge '+(row.cv_ready?'ready':'warn')));
  // Actions: the details button stays the first <button> of the cell; the posting opens in one click.
  const open=node('td',undefined,'open-cell'),bar=node('div',undefined,'row-actions'),url=row.link||row.url;
  const details=button('','chevron-right',()=>showDetail(row),'icon details-button');details.title='Apri dettagli';details.setAttribute('aria-label','Apri '+name);
  if(url){const link=safeLink(url,job?'Annuncio':'Sito');if(link.tagName==='A'){link.classList.add('go');link.append(icon('arrow-up-right'));link.title=job?'Apri l’annuncio originale in una nuova scheda':'Apri il sito in una nuova scheda';bar.append(link);}}
  if(row.kind!=='document')bar.append(sentToggle(row));
  bar.append(details);open.append(bar);
  tr.append(scoreCell,main,cv,place,status,open);
  tr.addEventListener('click',event=>{if(event.target.closest('a,button,input,select,label,summary')||String(window.getSelection()||''))return;showDetail(row);});
  return tr;
}
// Affinity as a ring: the arc is the 0-100 score; the colour band is a display scale only (no verdict depends on it).
function scoreRing(score,size=''){
  const known=typeof score==='number',ring=node('span',undefined,'score-ring'+(size?' '+size:'')+' band-'+DeskUI.band(known?score:null));
  ring.style.setProperty('--p',String(known?score:0));ring.append(node('b',known?String(score):'—'));
  ring.setAttribute('role','img');ring.setAttribute('aria-label',known?`Affinità ${score} su 100, ${scoreOutOfFive(score)} su 5`:'Affinità non disponibile');
  return ring;
}
// Thin bar beside the score: how the recognised requirements split between documented, partial, missing and to verify.
function evidenceBar(glance){
  if(!glance||!glance.total)return null;
  const counts=glance.counts,partial=counts.transferable+counts.training+counts.learning,bar=node('span',undefined,'evidence-bar');
  for(const [key,count]of [['ok',counts.direct],['part',partial],['gap',counts.missing],['open',counts.unresolved]])if(count){const part=node('span',undefined,'ev-'+key);part.style.flexGrow=String(count);bar.append(part);}
  // What the matcher could not read stays visible, but never takes more than half of the bar.
  if(glance.unmapped){const unread=node('span',undefined,'ev-unread');unread.style.flexGrow=String(Math.min(glance.unmapped,glance.total));bar.append(unread);}
  bar.title=`Requisiti riconosciuti: ${counts.direct} documentati · ${partial} parziali · ${counts.missing} non documentati · ${counts.unresolved} da verificare`+(glance.unmapped?glance.unmapped===1?' · 1 frase dell’annuncio non letta':` · ${glance.unmapped} frasi dell’annuncio non lette`:'');
  bar.setAttribute('role','img');bar.setAttribute('aria-label',bar.title);
  return bar;
}
function renderLivenessStatus(){const el=$('liveness-status'),text=model.view==='saved'?livenessLine():'';el.textContent=text;el.hidden=!text;}
// "Inviata" keeps the meaning of the old checkbox: it marks the application as sent, with no invented date.
function sentToggle(row){
  const label=node('label',undefined,'sent-toggle'),input=node('input');
  input.type='checkbox';input.checked=!!applicationState(row).checked;input.setAttribute('aria-label','Candidatura già inviata a '+(row.company||row.name));
  input.addEventListener('change',()=>{setApplicationRow(row,{checked:input.checked});if(input.checked)justSent.add(row.id);else justSent.delete(row.id);toast(input.checked?'Segnata come inviata.':'Segnata come non inviata.');render();});
  label.append(input,node('span','Inviata'));label.title='Segna la candidatura come già inviata';
  return label;
}
// Top of the detail dialog: the decision at one look (affinity, what matches, what is missing, still online?).
function detailHero(row,after){
  const hero=node('section',undefined,'detail-hero'),score=alignmentScore(row),state=applicationState(row),glance=DeskUI.glance(row.fit);
  hero.setAttribute('aria-label','Riepilogo dell’offerta');
  const gauge=node('div',undefined,'hero-score');gauge.append(scoreRing(score,'big'),node('strong',score===null?'Affinità non disponibile':`${score}/100 · ${scoreOutOfFive(score)}/5`,'hero-score-text'));
  const tier=state.matched_cv_id?'Confronto del CV associato':fitLabels[row.fit?.application_tier];if(tier)gauge.append(node('span',tier,'tag'));
  const body=node('div',undefined,'hero-body'),facts=node('div',undefined,'hero-facts'),live=livenessBadge(row);
  if(live)facts.append(live);
  if(row.location_verification==='verified'&&Number.isFinite(row.distance_from_parma_km))facts.append(node('span',row.distance_from_parma_km<1?'Parma':'≈ '+Math.round(row.distance_from_parma_km)+' km da Parma','tag'));
  if(isApplied(row))facts.append(node('span',stages[applicationStage(row)]||'Inviata','tag sent-tag'));
  const lead=rowLead(row,after);if(lead.children.length===1){facts.prepend(lead.firstElementChild);body.append(facts);}else body.append(facts,lead);
  if(glance){
    const groups=node('div',undefined,'hero-lists');
    for(const [key,title,cls,symbol,hint]of [['matched','Combacia con il CV','ok','✓','Documentato nel CV'],['partial','Parziale','part','≈','Parziale (trasferibile o da formazione)'],['gaps','Non documentato','gap','✕','Non documentato nel CV'],['open','Da verificare','open','?','Da verificare']]){
      const names=glance[key],total=glance.totals[key];if(!names.length)continue;
      const group=node('div',undefined,'hero-list'),chips=node('div',undefined,'glance');group.append(node('h4',title+' · '+total));
      for(const name of names)chips.append(glanceChip(name,cls,symbol,hint));
      // Until the full rows arrive (phone) only the first names are known.
      if(total>names.length){const more=node('span','+'+(total-names.length),'gchip more '+cls);more.title=hint+': '+glanceRest(names,names.length,total);chips.append(more);}
      group.append(chips);groups.append(group);
    }
    body.append(groups);
    if(glance.unmapped)body.append(node('p',glance.unmapped===1?'Un’altra frase dell’annuncio non è ricondotta a una competenza: è in «Requisiti e fonti».':`Altre ${glance.unmapped} frasi dell’annuncio non sono ricondotte a una competenza: sono in «Requisiti e fonti».`,'muted'));
  }
  hero.append(gauge,body);return hero;
}
// Library row for a CV folder on Drive: files live in that Drive folder.
function baseCVRow(row){
  const tr=node('tr'),main=node('td');tr.dataset.id=row.id;main.append(node('div',row.name,'company'),node('div',row.label_en,'role'),node('div',row.role,'subline'));
  const files=node('td'),actions=node('div',undefined,'file-actions');
  if(row.drive_folder_url)actions.append(safeLink(row.drive_folder_url,'Apri su Drive'));else actions.append(node('span','Link Drive mancante','muted'));
  files.append(actions,node('div',Object.values(row.files||{}).map(f=>f.name).join(' · '),'subline'));
  const status=node('td'),when=row.modified_at?new Date(row.modified_at).toLocaleDateString('it-IT'):'';
  // Drive is the source of truth (4 Nov 2026): the badge says whether the file there matches the approval.
  if(row.status==='not_registered')status.append(node('span','Su Drive · non nel registro','badge review'),node('div','Non usato per la scelta automatica del CV','subline'));
  else if(row.status==='changed')status.append(node('span','Modificato su Drive dopo l’approvazione','badge warn'),node('div','Approvazione del '+new Date(row.approved_at+'T00:00:00').toLocaleDateString('it-IT')+': da registrare','subline'));
  else status.append(node('span','Approvato '+new Date(row.approved_at+'T00:00:00').toLocaleDateString('it-IT')+(row.version_label?' · '+row.version_label:''),'badge ready'));
  if(when)files.append(node('div','Su Drive: '+when,'subline'));
  const open=node('td',undefined,'open-cell'),bar=node('div',undefined,'row-actions');const b=button('','chevron-right',()=>showBaseDetail(row),'icon details-button');b.title='Keyword del CV';b.setAttribute('aria-label','Keyword di '+row.name);bar.append(b);open.append(bar);
  main.className='main-cell';files.className='cv-cell';status.className='status-cell';
  tr.append(node('td',undefined,'score-cell'),main,files,node('td','Drive','location-cell'),status,open);
  tr.addEventListener('click',event=>{if(event.target.closest('a,button,input,select,label,summary')||String(window.getSelection()||''))return;showBaseDetail(row);});return tr;
}
// Keywords from the archived-postings pool that the base CV contains, with where they appear, and frequent gaps.
function showBaseDetail(row){
  $('detail-company').textContent=row.name;$('detail-title').textContent=row.label_en;$('detail-location').textContent=row.role||'';
  const root=$('detail-content');root.replaceChildren();const actions=node('div',undefined,'actions');
  if(row.drive_folder_url)actions.append(safeLink(row.drive_folder_url,'Apri su Drive'));root.append(actions);
  const k=row.keywords;
  if(!k){root.append(node('p','Analisi delle keyword non disponibile per questa versione.','notice'));$('detail').showModal();icons();return;}
  const date=k.pool_generated_at?new Date(k.pool_generated_at).toLocaleDateString('it-IT'):'data non disponibile';
  root.append(node('p',`Pool: ${k.area_postings} annunci archiviati di ${k.area_companies} aziende nell'area ${k.area}, conteggio deterministico del ${date}. Percentuale = annunci che citano la keyword; non è una statistica di mercato.`,'notice'));
  const present=section(root,`Keyword inserite nel CV (${k.in_cv.length})`);
  for(const item of k.in_cv){present.append(node('h4',`${item.keyword} · ${item.postings}/${k.area_postings} annunci (${item.share_pct}%)`),node('p','Dove: '+item.sections.map(s=>s.charAt(0)+s.slice(1).toLowerCase()).join(', '),'muted'));if(item.excerpt)present.append(node('blockquote',item.excerpt));}
  const gaps=section(root,'Keyword frequenti non presenti');gaps.append(node('p','Non inserite perché non documentate: restano lacune da valutare per ogni annuncio.','muted'));
  gaps.append(node('p',k.gaps.map(g=>`${g.keyword} ${g.share_pct}%`).join(' · ')||'Nessuna'));
  $('detail').showModal();icons();
}
function section(parent,title){const s=node('section',undefined,'detail-section');s.append(node('h3',title));parent.append(s);return s;}
function goToView(view){history.replaceState(null,'',location.pathname+location.search+'#'+view);selectView(view);}
function syncSummary(sync){
  const reference=Date.now(),problems=[],hours=value=>value?(reference-Date.parse(value))/36e5:Infinity;
  const day=value=>{const parsed=Date.parse(value);return Number.isFinite(parsed)?new Date(parsed).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit'}):'mai';};
  if(!sync)return {problems:['Aggiornamento da verificare'],action:'Accendi il PC: l’aggiornamento parte da solo ogni ora',view:'connections'};
  if(hours(sync.saved_complete_at)>36)problems.push(sync.saved_complete_at?`Offerte salvate ferme al ${day(sync.saved_complete_at)}`:'Offerte salvate mai aggiornate');
  if(sync.applications_checked_at&&!sync.applications_ok)problems.push(`Candidature LinkedIn non lette dal ${day(sync.applications_checked_at)}`);
  if(sync.indeed_state==='login_required')problems.push('Indeed richiede di nuovo l’accesso');
  if('email_checked_at' in sync&&hours(sync.email_checked_at)>24)problems.push(sync.email_checked_at?`Email delle candidature non lette dal ${day(sync.email_checked_at)}`:'Email delle candidature mai lette');
  return {problems,action:sync.indeed_state==='login_required'?'Ricollega Indeed in Connessioni':'Accendi il PC: l’aggiornamento parte da solo ogni ora',view:'connections'};
}
function renderSyncAlert(sync){
  const el=$('sync-alert');if(!el)return;const {problems}=syncSummary(sync);el.replaceChildren();el.hidden=model.view==='today'||!problems.length;
  if(!el.hidden)el.append(node('span','Aggiornamenti da controllare · '),button('Vedi Oggi',null,()=>goToView('today')));
}
// Shared by the offers table, the detail dialog and Oggi (kept here so the offline checks of Oggi load them).
// What matches the CV and what is missing, by name, at one look. Symbols carry the meaning without the colour.
function glanceChip(name,cls,symbol,hint){const chip=node('span',undefined,'gchip '+cls),mark=node('span',symbol,'gmark');mark.setAttribute('aria-hidden','true');chip.append(mark,node('span',hint+': ','sr-only'),node('span',name));chip.title=hint;return chip;}
// Names from position `from` on; the phone list knows only the first ones and how many there are in all.
function glanceRest(names,from,total){const known=names.slice(from),hidden=total-names.length;return known.join(', ')+(hidden>0?(known.length?' e ':'')+(hidden===1?'un altro':'altri '+hidden):'');}
function glanceChips(fit,maxMatched=4,maxGaps=3){
  const glance=DeskUI.glance(fit);if(!glance)return null;
  const box=node('div',undefined,'glance');let shown=0;
  const add=(key,cls,symbol,limit,hint)=>{
    const names=glance[key],total=glance.totals[key];
    for(const name of names.slice(0,limit)){box.append(glanceChip(name,cls,symbol,hint));shown++;}
    if(total>limit){const more=node('span','+'+(total-limit),'gchip more '+cls);more.title=hint+': '+glanceRest(names,limit,total);box.append(more);shown++;}
  };
  add('matched','ok','✓',maxMatched,'Documentato nel CV');
  add('partial','part','≈',1,'Parziale (trasferibile o da formazione)');
  add('gaps','gap','✕',maxGaps,'Non documentato nel CV');
  if(glance.totals.open){const open=node('span',undefined,'gchip open'),mark=node('span','?','gmark');mark.setAttribute('aria-hidden','true');open.append(mark,node('span',glance.totals.open+' da verificare'));open.title='Da verificare: '+glanceRest(glance.open,0,glance.totals.open);box.append(open);shown++;}
  return shown?box:null;
}
// Is the posting still online? Only what an automatic check established; otherwise it says what is missing.
// The recurring check reads postings not acted on yet: on a sent application only a conclusive answer is shown.
function rowLiveness(row){const live=DeskUI.liveness(row);return live&&isApplied(row)&&!['open','closed','archived'].includes(live.state)?null:live;}
function livenessBadge(row,compact){
  const live=rowLiveness(row);if(!live)return null;
  const badge=node('span',undefined,'live live-'+live.state),dot=node('span',undefined,'live-dot');dot.setAttribute('aria-hidden','true');
  badge.append(dot,node('span',live.label,'live-label'));if(live.when&&!compact)badge.append(node('span',live.when,'live-when'));
  badge.title=live.detail+(live.checked_at?' Ultimo controllo: '+new Date(live.checked_at).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'})+'.':'');
  return badge;
}
// Recurring check of the saved postings, in one line: counts by state and the last check that got an answer.
function livenessLine(){
  const counts={open:0,stale:0,closed:0,unknown:0,manual:0,archived:0};let last=0;
  for(const row of model.data.jobs||[]){if(!row.saved||isApplied(row))continue;const live=DeskUI.liveness(row);if(!live)continue;counts[live.state]++;const at=Date.parse(live.verified_at||'');if(Number.isFinite(at)&&at>last)last=at;}
  const summary=model.data.liveness_summary,parts=[];
  if(counts.open)parts.push(counts.open+(counts.open===1?' aperta':' aperte'));
  if(counts.stale)parts.push(counts.stale+' da riverificare');
  if(counts.unknown)parts.push(counts.unknown+' da verificare');
  if(counts.manual)parts.push(counts.manual+' da verificare a mano');
  if(counts.closed)parts.push(counts.closed+(counts.closed===1?' chiusa':' chiuse'));
  if(!parts.length)return '';
  const pause=Date.parse(summary?.cooldown_until||'');
  return 'Controllo offerte salvate non inviate: '+parts.join(' · ')+(last?' · ultima verifica riuscita '+DeskUI.ago(new Date(last).toISOString()):' · nessuna verifica ancora riuscita')
    +(summary?.last_run?.stopped==='offline'?' · ultimo tentativo senza rete':'')
    +(summary?.run_alert?' · ultimo controllo con risposte anomale: nessun annuncio è stato segnato chiuso':'')
    +(Number.isFinite(pause)&&pause>Date.now()?' · controllo in pausa, LinkedIn ha chiesto di rallentare: riprende da solo':'');
}
function todayFavoritePostings(){return (model.data.favorite_companies?.companies||[]).flatMap(company=>(company.postings||[]).filter(p=>p.active!==false).map(p=>({...p,company:company.name,company_status:company.status})));}
function todayIsOpen(row){
  const state=applicationState(row),status=row.registry_lifecycle_status||row.lifecycle_status||row.job_status;
  const expiry=Date.parse(row.source_expires_at||row.expires_at||'');
  return !isApplied(row)&&!['dismissed','rejected','withdrawn','no_response','offer_declined'].includes(state.stage)&&!state.dismissed&&!['dismissed','irrelevant'].includes(row.feedback)&&row.active!==false&&!row.historical_only&&row.visibility!=='historical_only'&&!['expired','closed','archived','dismissed'].includes(status)&&!['closed','removed'].includes(row.liveness?.status)&&(!Number.isFinite(expiry)||expiry>Date.now());
}
const MAYBE_SENT_HINT='In Candidature c’è un invio alla stessa azienda con lo stesso titolo: controlla prima di candidarti.';
function sentApplicationKeys(){return new Set(applicationRows().filter(r=>isApplied(r)&&(r.title||r.role)).map(r=>DeskUI.applicationKey(r.company||r.name,r.title||r.role)).filter(Boolean));}
function todayCandidates(){
  const seen=new Set(),candidates=[];
  // The same job can be on two sites: a pick that looks like an application already sent is flagged and goes last.
  const sent=sentApplicationKeys();
  const cvCode=key=>(model.data.favorite_companies?.cv_options||[]).find(cv=>String(cv.key)===String(key))?.code||({1:'dd',2:'sd','2a':'ds',3:'cm',4:'pm',5:'hy'})[key]||'da scegliere';
  for(const row of model.data.jobs.filter(r=>r.saved))if(todayIsOpen(row)&&alignmentScore(row)!==null){const cv=suggestedCV(row);candidates.push({row,company:row.company,title:row.title,score:alignmentScore(row),cv:cvCode(cv?.id),url:row.link});}
  for(const posting of todayFavoritePostings()){
    const score=favoriteScore(posting),row={...posting,id:posting.job_id?'job:'+posting.job_id:posting.id,kind:'job',link:posting.url};
    if(score&&['consigliata','da_valutare'].includes(score.verdict)&&todayIsOpen(row))candidates.push({row,company:posting.company,title:posting.title,score:score.score,cv:cvCode(score.cv_key),url:posting.url,official:true});
  }
  return candidates.sort((a,b)=>b.score-a.score).filter(item=>{const key=applicationIdentity({...item.row,job_id:null,link:item.url||item.row.link});if(seen.has(key))return false;seen.add(key);return true;})
    .map(item=>({...item,maybeSent:sent.has(DeskUI.applicationKey(item.company,item.title))})).sort((a,b)=>a.maybeSent-b.maybeSent).slice(0,5);
}
// Spotlight, 20 Dec 2026: postings with a detailed analysis. Read-only: no tracker changes, no requests.
const spotlightLevels=[['guidato','Ho guidato'],['applicato','Ho applicato'],['conosco','Conosco'],['gap','Gap']];
function spotlightOffers(){return (model.data?.spotlight?.offers||[]).filter(offer=>offer&&offer.id&&offer.title);}
function spotlightNext(offer){const today=todayISO();return (offer.next_actions||[]).find(action=>action.date>=today)||null;}
function spotlightDay(value){const d=new Date(value+'T12:00:00');return value&&!isNaN(d)?d.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'}):'';}
function spotlightDesk(offer){
  const ref=offer.career_desk;if(!ref)return null;
  if(ref.kind==='job'){const row=(model.data.jobs||[]).find(r=>r.id===ref.row_id);if(!row)return null;return {row,score:alignmentScore(row),cv:suggestedCV(row)?.label||'',source:'Offerte',hint:DeskUI.SCORE_SOURCE.list};}
  if(ref.kind==='favorite'){
    const code=key=>(model.data.favorite_companies?.cv_options||[]).find(cv=>String(cv.key)===String(key))?.code||'';
    for(const company of model.data.favorite_companies?.companies||[]){const posting=(company.postings||[]).find(p=>p.id===ref.posting_id);if(!posting)continue;const score=favoriteScore(posting);return {score:score?score.score:null,verdict:score?favoriteVerdicts[score.verdict]:'',cv:score?[code(score.cv_key),score.alt_cv_key?'alternativa '+code(score.alt_cv_key):''].filter(Boolean).join(' · '):'',source:'Aziende preferite',hint:DeskUI.SCORE_SOURCE.favorite};}
  }
  return null;
}
function renderSpotlight(){
  const root=$('spotlight-panel'),data=model.data.spotlight,offers=spotlightOffers();root.replaceChildren();
  if(!offers.length){root.append(node('p','Nessuna offerta in Spotlight. Un annuncio entra qui quando gli prepariamo un’analisi dettagliata.','linkedin-empty'));return;}
  const intro=node('div',undefined,'favorite-company-intro');
  intro.append(node('p','Offerte con un’analisi dettagliata. I valori sono due: l’affinità calcolata da Career Desk e la copertura dei requisiti ricavata dall’analisi.','muted'),node('p',"Il valore su 5 è lo stesso punteggio in un'altra scala: è una stima, non una previsione.",'muted'));
  if(data.updated_at)intro.append(node('p','Aggiornato '+spotlightDay(data.updated_at),'muted'));root.append(intro);
  const list=(parent,items,tag='ul')=>{if(!items?.length)return;const el=node(tag);for(const item of items)el.append(node('li',item));parent.append(el);};
  const sorted=[...offers].sort((a,b)=>String(spotlightNext(a)?.date||'9999').localeCompare(String(spotlightNext(b)?.date||'9999')));
  for(const offer of sorted){
    const card=node('article',undefined,'linkedin-item spotlight-offer'),heading=node('div',undefined,'linkedin-item-heading'),badges=node('div',undefined,'linkedin-cv-badges'),desk=spotlightDesk(offer),coverage=offer.coverage,next=spotlightNext(offer),scored=desk&&desk.score!==null;
    heading.append(node('h3',offer.company+' · '+offer.title),badges);card.append(heading);
    const affinity=node('span',scored?`Affinità Career Desk ${desk.score}/100 · ${scoreOutOfFive(desk.score)}/5`:'Affinità Career Desk: non disponibile','badge'+(scored?' score-pill band-'+DeskUI.band(desk.score):''));if(scored)affinity.title=desk.hint;badges.append(affinity);
    if(coverage)badges.append(node('span',`Copertura requisiti ${coverage.percent}/100 · ${scoreOutOfFive(coverage.percent)}/5`,'badge'));
    if(offer.blocker)badges.append(node('span','Bloccante sulla carta','badge warn'));
    const place=[offer.location,offer.salary].filter(Boolean).join(' · ');if(place)card.append(node('p',place,'favorite-company-cv'));
    if(offer.posting_status)card.append(node('p',offer.posting_status,'muted'));
    card.append(node('p',desk?['In Career Desk: '+desk.source,desk.verdict,desk.cv?'CV: '+desk.cv:''].filter(Boolean).join(' · '):'Questa offerta non è ancora nel catalogo di Career Desk: salvala sulla piattaforma e l’affinità comparirà al prossimo aggiornamento.','muted'));
    const codes=[offer.cv_codes?.recommended,offer.cv_codes?.alternative?'alternativa '+offer.cv_codes.alternative:''].filter(Boolean).join(' · ');if(codes)card.append(node('p','CV base secondo l’analisi: '+codes,'muted'));
    if(coverage){
      const bar=node('div',undefined,'spotlight-bar');bar.setAttribute('aria-hidden','true');
      for(const [key]of spotlightLevels){const part=node('span',undefined,'spotlight-'+key);part.style.width=(100*(coverage.levels?.[key]||0)/coverage.requirements)+'%';bar.append(part);}
      card.append(bar,node('p',spotlightLevels.map(([key,label])=>label+' '+(coverage.levels?.[key]||0)).join(' · ')+' · su '+coverage.requirements+' requisiti','spotlight-legend'));
    }
    if(offer.blocker)card.append(node('p','Bloccante sulla carta: '+offer.blocker,'notice'));
    if(next){const line=node('p',undefined,'spotlight-next');line.append(node('strong','Prossima azione, '+spotlightDay(next.date)+': '),document.createTextNode(next.text));card.append(line);}
    if(offer.status_note||offer.rehearsal)card.append(node('p',[offer.status_note,offer.rehearsal].filter(Boolean).join(' '),'muted'));
    const fit=node('details');fit.append(node('summary',`Punti forti e gap (${(offer.gaps||[]).length})`));
    if(offer.strengths?.length){fit.append(node('p','Punti forti'));list(fit,offer.strengths);}
    if(offer.gaps?.length){fit.append(node('p','Gap'));list(fit,offer.gaps.map(gap=>gap.weight?gap.text+' — peso: '+gap.weight:gap.text));}
    if(offer.to_confirm?.length){fit.append(node('p','Da confermare'));list(fit,offer.to_confirm);}
    card.append(fit);
    const plan=node('details');plan.append(node('summary','Selezione e prossime azioni'));
    if(offer.selection_steps?.length){list(plan,offer.selection_steps,'ol');if(offer.selection_note)plan.append(node('p',offer.selection_note,'muted'));}
    list(plan,(offer.next_actions||[]).map(action=>spotlightDay(action.date)+': '+action.text));card.append(plan);
    const links=node('div',undefined,'spotlight-links');
    if(offer.kb_url)links.append(safeLink(offer.kb_url,'Apri la Knowledge Base'));
    if(offer.posting_url)links.append(safeLink(offer.posting_url,'Apri l’annuncio'));
    if(desk?.row)links.append(button('Apri in Career Desk',null,()=>showDetail(desk.row)));
    card.append(links);
    if(offer.analysed_on)card.append(node('p','Analisi del '+spotlightDay(offer.analysed_on),'muted'));
    root.append(card);
  }
  icons();
}
function renderToday(){
  const root=$('today-panel'),tail=[];root.replaceChildren();
  // The stylesheet lays the sections out in two columns; "App sul telefono" (reminders.js) always goes last.
  let host=root;
  const part=(title,layout='')=>{const section=node('section',undefined,'today-section'+(layout?' '+layout:''));section.append(node('h2',title));if(title==='App sul telefono')tail.push(section);else host.append(section);return section;};
  const status=part('Stato','today-wide today-state'),summary=syncSummary(model.data.linkedin_sync),line=node('p',undefined,'today-status'),dot=node('span',undefined,'dot '+(summary.problems.length?'warn':'ready'));dot.setAttribute('aria-hidden','true');line.append(dot,node('span',summary.problems.join(' · ')||'Tutto aggiornato'));status.append(line);
  if(summary.problems.length)status.append(node('p',summary.action,'muted'),button('Apri Connessioni',null,()=>goToView(summary.view)));
  const checks=livenessLine();if(checks)status.append(node('p',checks,'muted live-status'));
  // With postings to evaluate, reminders and tasks sit in a side column beside them (same order in the page).
  const candidates=todayCandidates(),columns=node('div',undefined,'today-columns today-wide'),side=node('div',undefined,'today-col'),main=node('div',undefined,'today-col');
  if(candidates.length){columns.append(side,main);root.append(columns);host=side;}
  if(typeof CareerReminders!=='undefined')CareerReminders.renderToday(part);
  const todo=[],applications=applicationRows(),openRow=row=>()=>{goToView('tracker');showDetail(row);};
  for(const row of applications){
    const autoApply=CareerActions.autoApplyState(row);if(['awaiting_review','needs_intervention'].includes(autoApply.status))todo.push({priority:-1,at:autoApply.updated_at||'',text:(autoApply.status==='awaiting_review'?'Candidatura da rivedere: ':'Intervento per candidatura: ')+(row.company||row.name),open:openRow(row)});
    const state=applicationState(row),quiet=CareerActions.quietSummary(state),name=(row.company||row.name)+' · '+(row.title||row.role||'candidatura');
    if(isFollowUpDue(row))todo.push({priority:0,at:state.follow_up||state.submitted_on||'',text:'Sollecito da fare: '+name,open:openRow(row)});
    else if(quiet.stale)todo.push({priority:1,at:state.submitted_on||'',text:'Nessuna notizia da '+quiet.days_quiet+' giorni: '+name,open:openRow(row)});
  }
  for(const notice of model.data.application_mail?.notifications||[])if(notice.status==='needs_review')todo.push({priority:2,at:notice.received_at||'',text:notice.title||'Controlla una notifica sulle candidature',open:()=>goToView('notifications')});
  const draftRows=[...applications,...todayFavoritePostings().map(p=>({...p,id:p.job_id?'job:'+p.job_id:p.id,kind:'job',link:p.url,complete:true}))],drafts=new Set();
  for(const row of draftRows)if(row.draft&&!drafts.has(row.id)){drafts.add(row.id);todo.push({priority:3,at:'',text:'Bozza CV da verificare: '+(row.company||row.name),open:openRow(row)});}
  for(const row of draftRows)for(const artifact of row.career_documents?.artifacts||[])if(artifact.kind==='tailored_cv'&&artifact.status==='awaiting_approval'&&!drafts.has(artifact.request_id||row.id)){drafts.add(artifact.request_id||row.id);todo.push({priority:3,at:'',text:'CV adattato da approvare: '+(row.company||row.name),open:openRow(row)});}
  const tasks=part('Da fare');
  for(const item of todo.sort((a,b)=>a.priority-b.priority||a.at.localeCompare(b.at)).slice(0,6)){const row=node('div',undefined,'compact-row');row.append(node('span',item.text),button('Apri',null,item.open));tasks.append(row);}
  if(!todo.length)tasks.append(node('p','Niente da fare oggi.','muted'));
  // The shortest way to an application: the best open postings first, each with its score, CV and direct link.
  if(candidates.length){host=main;const section=part('Migliori da valutare','today-picks');host=root;for(const item of candidates){
    const row=node('div',undefined,'compact-row pick'),meta=node('span',undefined,'pick-meta'),acts=node('span',undefined,'pick-actions'),cv=node('span','CV: '+item.cv,'muted');cv.title='CV base suggerito (sigla dei file su Drive)';
    const points=node('span',`${item.score}/100 · ${scoreOutOfFive(item.score)}/5`,'badge score-pill band-'+DeskUI.band(item.score));points.title=DeskUI.SCORE_SOURCE[item.official?'favorite':'list'];
    row.append(node('span',item.company+' · '+item.title,'pick-name'),points,meta,acts);
    if(item.maybeSent){const flag=node('span','Forse già inviata: controlla','badge warn');flag.title=MAYBE_SENT_HINT;meta.append(flag);}
    meta.append(cv);
    if(item.official){acts.append(safeLink(item.url,'Apri'));appendFavoritePostingHints(meta,item.row);}
    else{const live=livenessBadge(item.row);if(live)meta.append(live);if(item.url)acts.append(safeLink(item.url,'Annuncio'));acts.append(button('Apri',null,()=>showDetail(item.row)));const chips=glanceChips(item.row.fit,3,2);if(chips)row.append(chips);}
    // Its sheet also records "Candidatura inviata oggi", with the date.
    if(typeof CareerReminders!=='undefined'&&item.row.id)acts.append(CareerReminders.bell(item.row,render));
    section.append(row);}section.append(button('Apri Offerte',null,()=>goToView('saved')));}
  const spotlight=spotlightOffers();if(spotlight.length){const section=part('Spotlight');for(const offer of spotlight){const desk=spotlightDesk(offer),next=spotlightNext(offer),scored=desk&&desk.score!==null,row=node('div',undefined,'compact-row'),points=node('span',scored?`${desk.score}/100 · ${scoreOutOfFive(desk.score)}/5`:offer.coverage?`copertura ${offer.coverage.percent}/100 · ${scoreOutOfFive(offer.coverage.percent)}/5`:'in analisi','badge'+(scored?' score-pill band-'+DeskUI.band(desk.score):''));if(scored)points.title=desk.hint;row.append(node('span',offer.company+' · '+offer.title+(next?' — '+spotlightDay(next.date)+': '+next.text:'')),points);section.append(row);}section.append(button('Apri Spotlight',null,()=>goToView('spotlight')));}
  const fresh=todayFavoritePostings().filter(p=>p.is_new&&favoriteScore(p)?.verdict!=='sconsigliata').sort((a,b)=>(favoriteScore(b)?.score??-1)-(favoriteScore(a)?.score??-1)).slice(0,5);
  if(fresh.length){const section=part('Nuove dalle aziende preferite');for(const posting of fresh){const score=favoriteScore(posting),row=node('div',undefined,'compact-row'),points=node('span',score?`${score.score}/100 · ${scoreOutOfFive(score.score)}/5`:'Analisi in attesa','badge'+(score?' score-pill band-'+DeskUI.band(score.score):''));if(score)points.title=DeskUI.SCORE_SOURCE.favorite;row.append(node('span',posting.company+' · '+posting.title),points,safeLink(posting.url,'Apri'));if(typeof CareerReminders!=='undefined'&&(posting.job_id||posting.id))row.append(CareerReminders.bell({...posting,id:posting.job_id?'job:'+posting.job_id:posting.id,kind:'job',link:posting.url},render));appendFavoritePostingHints(row,posting);section.append(row);}section.append(button('Vedi tutte',null,()=>goToView('favorite-companies')));}
  const sent=applications.filter(r=>isApplied(r));if(sent.length){const section=part('Le mie candidature','today-wide'),numbers=node('div',undefined,'today-numbers');for(const [label,count]of [['Inviate',sent.length],['Colloqui',sent.filter(r=>applicationStage(r)==='interview').length],['Offerte',sent.filter(r=>applicationStage(r)==='offer').length],['Esiti negativi',sent.filter(r=>applicationStage(r)==='rejected').length]]){const value=node('div');value.append(node('strong',String(count)),node('span',label));numbers.append(value);}section.append(numbers,button('Apri candidature',null,()=>goToView('tracker')));}
  root.append(...tail);
  icons();
}

function renderSystem(system){
  const el=$('system-health');if(!el)return;
  const q=system?.queue?.counts||{},sync=system?.linkedin||{};
  const date=system?.updated_at?new Date(system.updated_at).toLocaleString('it-IT'):'non disponibile';
  el.textContent=`In coda: ${q.queued||0} · Da verificare: ${q.needs_attention||0} · LinkedIn: ${sync.status||'non verificato'} · Ultimo stato PC: ${date}`;
}
function stageSelect(row){
  const select=node('select');select.setAttribute('aria-label','Fase candidatura '+(row.company||row.name));
  for(const [value,text]of Object.entries(stages)){const option=node('option',text);option.value=value;select.append(option);}
  select.value=applicationStage(row);
  select.onchange=()=>setApplicationRow(row,{stage:select.value,checked:applicationStages.includes(select.value)});
  return select;
}
function applicationFields(parent,row,doc){
  const state=applicationState(row),s=section(parent,'Candidatura'),grid=node('div',undefined,'application-fields');
  const checkLabel=node('label',undefined,'check-label'),check=node('input');check.type='checkbox';check.checked=!!state.checked;check.onchange=()=>{setApplicationRow(row,{checked:check.checked});select.value=applicationStage(row);if(model.view!=='tracker')render();};checkLabel.append(check,document.createTextNode('Candidatura già inviata'));s.append(checkLabel);
  const label=node('label','Fase'),select=stageSelect(row);select.addEventListener('change',()=>{check.checked=!!applicationState(row).checked;});label.append(select);grid.append(label);
  for(const [key,text]of [['recruiter','Recruiter'],['interview_on','Data colloquio'],['submitted_on','Data invio'],['deadline','Scadenza'],['follow_up','Follow-up'],['channel','Canale'],['cv_version','Versione CV'],['cv_sha256','Hash CV (SHA256)'],['outcome','Esito']]){
    const l=node('label',text),input=node('input'),date=['submitted_on','deadline','follow_up','interview_on'].includes(key);input.type=date?'date':'text';input.value=state[key]||'';input.setAttribute('aria-label',text);input.maxLength=key==='cv_sha256'?64:512;
    if(key==='cv_sha256')input.pattern='[a-fA-F0-9]{64}';
    input.addEventListener(date||key==='cv_sha256'?'change':'input',()=>{if(!input.checkValidity()){input.reportValidity();return;}setApplicationRow(row,{[key]:key==='cv_sha256'?input.value.toLowerCase():input.value});if(key==='submitted_on')unknown.hidden=!!input.value;});
    l.append(input);grid.append(l);
  }
  s.append(grid);const unknown=node('p','Data invio non registrata: sconosciuta.','muted');unknown.hidden=!!state.submitted_on;s.append(unknown);
  if(doc?.files?.pdf?.sha256)s.append(button('Registra questo CV','file-check',()=>{setApplicationRow(row,{cv_sha256:doc.files.pdf.sha256,cv_version:doc.files.pdf.name||doc.folder||''});grid.querySelector('input[aria-label="Versione CV"]').value=applicationState(row).cv_version;grid.querySelector('input[aria-label="Hash CV (SHA256)"]').value=applicationState(row).cv_sha256;}));
  const notes=node('label','Note personali','application-notes'),area=node('textarea');area.value=state.note||'';area.maxLength=8000;area.rows=4;area.setAttribute('aria-label','Note personali');area.oninput=()=>setApplicationRow(row,{note:area.value});notes.append(area);s.append(notes);
  renderContacts(parent,row);
}
function renderContacts(parent,row){
  const s=section(parent,'Persone da contattare'),list=node('div'),form=node('form'),grid=node('div',undefined,'application-fields'),status=node('p','','muted');
  const roles={recruiter:'Recruiter',hiring_manager:'Responsabile del team',peer:'Collega',altro:'Altro'},inputs={};let editing=null;
  for(const [key,label,type,limit]of [['name','Nome','text',80],['role','Ruolo','select'],['link','Link HTTPS','url',300],['note','Nota','text',200],['contacted_on','Contattato il','date']]){
    const field=node('label',label),input=node(type==='select'?'select':'input');inputs[key]=input;input.setAttribute('aria-label',label);input.name=key;
    if(type==='select'){for(const [value,text]of Object.entries(roles)){const option=node('option',text);option.value=value;input.append(option);}}
    else input.type=type;
    if(limit)input.maxLength=limit;if(key==='name')input.required=true;
    field.append(input);grid.append(field);
  }
  const save=node('button','Salva contatto');save.type='submit';
  form.append(grid,save,button('Annulla',null,()=>{editing=null;form.hidden=true;status.textContent='';}));form.hidden=true;
  const add=button('Aggiungi contatto','plus',()=>edit(null));
  function contacts(){return sanitizeContacts(applicationState(row).contacts);}
  function edit(index){editing=index;const contact=index===null?{role:'recruiter'}:contacts()[index];for(const [key,input]of Object.entries(inputs))input.value=contact?.[key]||'';form.hidden=false;status.textContent='';inputs.name.focus();}
  function draw(){
    const entries=contacts();list.replaceChildren();
    if(!entries.length)list.append(node('p','Nessun contatto annotato.','muted'));
    entries.forEach((contact,index)=>{
      const item=node('article',undefined,'linkedin-item');item.append(node('strong',contact.name),node('p',roles[contact.role],'muted'));
      if(contact.link)item.append(safeLink(contact.link,'Apri profilo'));if(contact.note)item.append(node('p',contact.note));if(contact.contacted_on)item.append(node('p','Contattato il '+new Date(contact.contacted_on+'T00:00:00').toLocaleDateString('it-IT'),'muted'));
      item.append(button('Modifica',null,()=>edit(index)),button('Rimuovi',null,()=>{const current=contacts();current.splice(index,1);setApplicationRow(row,{contacts:current});editing=null;form.hidden=true;draw();render();}));list.append(item);
    });
    add.disabled=entries.length>=10;
  }
  form.onsubmit=event=>{
    event.preventDefault();if(!form.reportValidity())return;
    const contact=Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value]));
    const clean=sanitizeContacts([contact]);if(!clean.length){status.textContent='Verifica nome, ruolo, data e link: sono ammessi solo link HTTPS.';return;}
    const current=contacts();if(editing===null){if(current.length>=10)return;current.push(clean[0]);}else current[editing]=clean[0];
    setApplicationRow(row,{contacts:current});editing=null;form.hidden=true;status.textContent='Contatto salvato.';draw();render();
  };
  s.append(list,add,form,status,node('h3','Cerca tu'));
  const company=String(row.company||row.name||'').trim(),title=String(row.title||row.role||'').trim();
  if(company){
    const links=node('div',undefined,'actions'),people='https://www.linkedin.com/search/results/people/?keywords=';
    for(const [label,query]of [['Recruiter',`"${company}" recruiter`],['Talent acquisition',`"${company}" talent acquisition`],['Responsabile del team',`"${company}" ${title} manager`]])links.append(safeLink(people+encodeURIComponent(query),label));
    links.append(safeLink('https://www.linkedin.com/search/results/companies/?keywords='+encodeURIComponent(company),'Pagina aziendale'));s.append(links);
  }
  s.append(node('p','Career Desk non cerca persone in automatico e non scrive messaggi: apri tu i link e annota qui chi contattare.','muted'));draw();
}
function tracked(row){const state=applicationState(row);return !!(state.favorite===true||state.checked||applicationStages.includes(state.stage)||['interested','drafted'].includes(state.stage)||state.matched_cv_id||state.contacts?.length);}
function todayISO(){const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;}
function isFollowUpDue(row){const state=applicationState(row);return CareerActions.quietSummary(state).needs_followup||!!(state.follow_up&&state.follow_up<=todayISO()&&['applied','interview'].includes(applicationStage(row)));}
function renderTrackerSummary(visible){
  let root=$('tracker-summary');if(!root){root=node('section',undefined,'tracker-summary');root.id='tracker-summary';root.setAttribute('aria-label','Avanzamento candidature');document.querySelector('.search').before(root);}root.hidden=!visible;if(!visible)return;
  root.replaceChildren();const rows=applicationRows().filter(tracked),counts=new Map();for(const row of rows){const stage=applicationStage(row);counts.set(stage,(counts.get(stage)||0)+1);}
  for(const [value,label]of [['','Tutte'],['interested','Da preparare'],['applied','Inviate'],['interview','Colloqui'],['offer','Offerte'],['due','Da sollecitare'],['stale','Ferme da 60+ giorni']]){const count=value==='due'?rows.filter(isFollowUpDue).length:value==='stale'?rows.filter(row=>CareerActions.quietSummary(applicationState(row)).stale).length:value?counts.get(value)||0:rows.length;const b=button('',null,()=>{$('tracker-stage').value=value;model.page=0;render();},'tracker-stat');b.append(node('strong',String(count)),node('span',label));b.setAttribute('aria-pressed',String($('tracker-stage').value===value));root.append(b);}
}
function renderWorkbench(parent,row){
  const s=section(parent,'Prepara la candidatura');s.classList.add('application-workbench');
  if(typeof CareerMatching==='undefined'){s.append(node('p','Motore di confronto non disponibile. Aggiorna la pagina.','notice'));return;}
  const state=applicationState(row),documents=model.data.documents,ranked=CareerMatching.rank(row,documents);
  const controls=node('div',undefined,'match-controls'),label=node('label','CV da associare'),select=node('select');select.setAttribute('aria-label','CV da associare');
  const none=node('option','Scegli un CV dalla libreria');none.value='';select.append(none);
  for(const {document:cv,evaluation}of ranked){const option=node('option',`${cv.folder} · ${evaluation.score===null?'n.d.':`${evaluation.score}/100 · ${scoreOutOfFive(evaluation.score)}/5`}${cv.ready?' · verificato':' · da verificare'}`);option.value=cv.id;select.append(option);}
  select.value=state.matched_cv_id||'';label.append(select);controls.append(label);
  const best=ranked.find(item=>item.evaluation.score!==null&&item.document.ready);
  const recommend=button('Associa il migliore verificato','sparkles',()=>associate(best.document.id));recommend.disabled=!best;controls.append(recommend);s.append(controls);
  const content=node('div');s.append(content);
  function associate(id){const cv=documents.find(doc=>doc.id===id);setApplicationRow(row,{matched_cv_id:id,matched_cv_sha256:cv?.files?.pdf?.sha256||cv?.files?.docx?.sha256||'',...(applicationStage(row)==='planned'?{stage:'interested'}:{})});select.value=id;render();draw();const stage=parent.querySelector('select[aria-label^="Fase candidatura"]');if(stage)stage.value=applicationStage(row);}
  select.onchange=()=>associate(select.value);
  function draw(){
    content.replaceChildren();const current=applicationState(row),cv=documents.find(doc=>doc.id===current.matched_cv_id);
    if(!cv){content.append(node('p',current.matched_cv_id?'Il CV associato non è più nella libreria. Scegli una versione disponibile.':'Associa un CV per ricalcolare il confronto e preparare la lettera.','muted'));return;}
    const evaluation=CareerMatching.evaluate(row,cv),hash=cv.files?.pdf?.sha256||cv.files?.docx?.sha256||'';
    const summary=node('div',undefined,'match-summary');summary.append(node('strong',evaluation.score===null?'Confronto non disponibile':`${evaluation.score}/100 · ${scoreOutOfFive(evaluation.score)}/5`),node('p',evaluation.score===null?({ 'Posting is incomplete':'Annuncio incompleto: integra il testo prima del confronto.', 'CV evidence is unavailable':'Testo del CV non disponibile.', 'No supported requirement could be identified':'Nessun requisito riconosciuto dal confronto locale.', 'Posting lists example skills only':'Sono stati riconosciuti solo esempi, senza requisiti da valutare.' }[evaluation.reason]||evaluation.reason):'Copertura delle competenze riconosciute nel testo dell’annuncio da parte di questo CV.'));
    content.append(summary,node('p','Euristica locale basata sul testo: non è un punteggio ATS né una probabilità di colloquio.','muted'));
    if(!cv.ready)content.append(node('p','Questo CV richiede ancora verifica prima dell’invio.','notice'));
    if(current.matched_cv_sha256&&hash!==current.matched_cv_sha256)content.append(node('p','La versione del CV è cambiata dopo l’associazione: ricontrolla lettera e documento.','notice'));
    const downloads=node('div',undefined,'actions');for(const fmt of ['pdf','docx'])if(cv.files?.[fmt])downloads.append(button('Apri CV '+(fmt==='pdf'?'PDF':'Word'),'download',()=>download(cv.files[fmt],cv.id,fmt)));content.append(downloads);
    const details=node('details',undefined,'match-evidence');details.append(node('summary',`Evidenze e gap · ${evaluation.matched.length} coperti · ${evaluation.partial.length} parziali · ${evaluation.missing.length} non documentati`));
    for(const [items,title]of [[evaluation.matched,'Coperto'],[evaluation.partial,'Parziale / formazione'],[evaluation.missing,'Non documentato'],[evaluation.optional||[],'Esempio: escluso dal punteggio']])for(const item of items){const article=node('article');article.append(node('h4',title+': '+item.requirement),node('p',({mandatory:'Obbligatorio nel testo',mentioned:'Competenza o attività citata: verifica il livello richiesto',preferred:'Preferenziale',optional:'Esempio non vincolante'}[item.bucket]||'Requisito da verificare'),'muted'));for(const quote of item.evidence||[])article.append(node('blockquote',quote.text),node('p',`${cv.cv_evidence?.source?.name||cv.folder} · paragrafo ${quote.paragraph}`,'muted'));details.append(article);}content.append(details);
    const letter=section(content,'Lettera di presentazione'),langLabel=node('label','Lingua'),lang=node('select');lang.setAttribute('aria-label','Lingua della lettera');for(const [value,text]of [['en','English']]){const option=node('option',text);option.value=value;lang.append(option);}lang.value='en';langLabel.append(lang);letter.append(langLabel);
    const area=node('textarea',undefined,'letter-editor');area.rows=15;area.maxLength=16000;area.setAttribute('aria-label','Testo della lettera di presentazione');area.value=current.cover_letter||'';area.placeholder='Genera una bozza dalle evidenze del CV selezionato e rivedila prima di usarla.';
    const status=node('p','','muted');status.setAttribute('role','status');
    if(current.cover_letter&&current.cover_letter_cv_sha256!==hash)status.textContent='La lettera salvata si riferisce a un’altra versione del CV. Ricontrollala o rigenerala.';
    const generate=button(current.cover_letter?'Rigenera bozza':'Genera bozza','file-pen-line',()=>{if(area.value.trim()){confirmReplace.hidden=false;return;}generateDraft();},'primary');generate.disabled=evaluation.score===null;
    function generateDraft(){const draft=CareerMatching.coverLetter(row,cv,lang.value);if(draft.status!=='ready'&&draft.status!=='draft'){status.textContent=draft.reason||'Evidenze insufficienti per una lettera affidabile.';return;}area.value=draft.text;setApplicationRow(row,{cover_letter:area.value,cover_letter_language:lang.value,cover_letter_cv_sha256:hash});status.textContent='Bozza salvata. Rivedi contenuti, motivazione e destinatario prima dell’invio.';confirmReplace.hidden=true;}
    area.oninput=()=>{setApplicationRow(row,{cover_letter:area.value,cover_letter_language:lang.value,cover_letter_cv_sha256:hash});status.textContent='Salvataggio automatico in corso…';};
    const actions=node('div',undefined,'actions');actions.append(generate,button('Salva lettera','save',async()=>{clearTimeout(saveTimer);await persist();status.textContent=$('sync-status').textContent;}),button('Copia testo','copy',async()=>{try{await navigator.clipboard.writeText(area.value);toast('Lettera copiata');}catch{area.focus();area.select();toast('Seleziona e copia il testo.');}}),button('Scarica testo','download',()=>saveBlob(area.value,`Lettera_${String(row.company||'candidatura').replace(/[^\p{L}\p{N}_-]/gu,'_')}.txt`,'text/plain;charset=utf-8')));
    const confirmReplace=node('div',undefined,'notice');confirmReplace.hidden=true;confirmReplace.append(node('p','Rigenerare sostituirà il testo modificato.'),button('Sostituisci la bozza',null,generateDraft),button('Mantieni il testo',null,()=>confirmReplace.hidden=true));
    letter.append(actions,confirmReplace,area,status);
  }
  draw();
}
function renderFit(parent,fit){
  if(!fit||typeof fit!=='object')return;
  const s=section(parent,'Affinità documentata /100'),heading=node('div',undefined,'fit-heading');
  const score=Number.isFinite(fit.score)&&fit.score>=0&&fit.score<=100?`${fit.score}/100 · ${scoreOutOfFive(fit.score)}/5`:'Non disponibile';
  const tiers={apply_now:'Candidatura diretta',bridge:'Ruolo ponte',insufficient_information:'Informazioni insufficienti',not_aligned:'Non allineato'},tier=node('span',tiers[fit.application_tier]||'Tier non disponibile','badge');tier.title=fit.application_tier||'';
  heading.append(node('strong',score,'fit-score'),tier);s.append(heading,node('p','Valutazione delle evidenze, non probabilità di successo.','muted'));
  if(fit.rationale)s.append(node('p',Array.isArray(fit.rationale)?fit.rationale.join('\n'):fit.rationale));
  if(Array.isArray(fit.unknown_mandatory)&&fit.unknown_mandatory.length)s.append(node('p','Requisiti obbligatori da verificare: '+fit.unknown_mandatory.join('; '),'notice'));
  else if(!Array.isArray(fit.unknown_mandatory)&&fit.unknown_mandatory)s.append(node('p','Requisiti obbligatori da verificare: '+fit.unknown_mandatory,'notice'));
  const rows=Array.isArray(fit.rows)?fit.rows:[],details=node('details',undefined,'fit-requirements');details.append(node('summary','Requisiti e fonti ('+rows.length+')'));
  const list=node('ul',undefined,'fit-list'),supports={direct:'Documentato',transferable:'Trasferibile',training:'Formazione',learning:'In apprendimento',missing:'Non documentato',unresolved:'Da verificare',matched:'Documentato',supported:'Documentato',unsupported:'Non documentato',partial:'Parziale',unknown:'Da verificare'},buckets={mandatory:'Obbligatorio',responsibility:'Mansione',optional:'Preferenziale',preferred:'Preferenziale'};
  for(const row of rows){
    if(!row||typeof row!=='object')continue;
    const item=node('li'),head=node('div',undefined,'fit-heading');head.append(node('strong',row.requirement||'Requisito'),node('span',buckets[row.bucket]||row.bucket||'Tipo non specificato','badge'),node('span',supports[row.support]||row.support||'Da verificare','badge '+(['direct','matched','supported'].includes(row.support)?'ready':'warn')));item.append(head);
    if(row.posting_quote)item.append(node('blockquote',row.posting_quote));
    if(row.reason)item.append(node('p',row.reason));
    const quotes=Array.isArray(row.evidence_quotes)?row.evidence_quotes.filter(q=>q&&typeof q.text==='string'&&q.text.trim()):[];
    if(quotes.length)for(const quote of quotes)item.append(node('p','Evidenza'+(quote.id?' '+quote.id:'')+(quote.source?' · Fonte: '+quote.source:''),'muted'),node('blockquote',quote.text));
    else item.append(node('p','Evidenze: '+(Array.isArray(row.evidence_ids)&&row.evidence_ids.length?row.evidence_ids.join(', '):'nessuna fonte indicata'),'muted'));
    list.append(item);
  }
  details.append(list);s.append(details);
}
function validateNewsletter(config){
  if(!config||config.version!==1||!['area_then_distance','distance_then_area'].includes(config.grouping))throw new Error('Configurazione newsletter non valida (versione 1 richiesta).');
  if(!Array.isArray(config.sections)||config.sections.length!==newsletterAreas.length||new Set(config.sections.map(s=>s?.id)).size!==newsletterAreas.length||config.sections.some(s=>!s||!newsletterAreas.includes(s.id)||typeof s.label!=='string'||!s.label.trim()||s.label.length>80||typeof s.enabled!=='boolean'))throw new Error('Le sezioni devono contenere tutte le aree, una sola volta, con un nome da 1 a 80 caratteri.');
  for(const [key,[min,max]]of Object.entries(newsletterNumbers))if(!Number.isInteger(config[key])||config[key]<min||config[key]>max)throw new Error(key+': valore richiesto tra '+min+' e '+max+'.');
  for(const key of newsletterToggles)if(typeof config[key]!=='boolean')throw new Error('Opzione non valida: '+key);
}
function newsletterResponse(result){
  const config=structuredClone(result?.config);if(config&&config.include_bridge===undefined)config.include_bridge=false;validateNewsletter(config);
  if(typeof result.revision!=='string'||!result.revision)throw new Error('Revisione newsletter mancante. Nessun salvataggio confermato.');
  return {config,revision:result.revision};
}
function newsletterStatus(){
  const n=model.newsletter;
  $('newsletter-mode').textContent=model.local?'PC locale: le modifiche salvate valgono dal prossimo ciclo.':canConfigure()?'GitHub Actions: modifica la newsletter da telefono; il PC può restare spento. L’anteprima è disponibile nella versione locale.':'Newsletter in sola lettura. Collega GitHub in Connessioni per modificarla da web o telefono.';
  $('newsletter-status').textContent=n.loading?'Lettura configurazione...':n.saving?'Salvataggio configurazione...':n.message||(n.dirty?'Modifiche non salvate':n.draft?'Configurazione '+(model.local?'letta dal PC':canConfigure()?'letta da GitHub':'esportata'):'Nessuna configurazione esportata disponibile.');
  $('newsletter-error').textContent=n.error||'';
  $('newsletter-fields').disabled=!canConfigure()||!n.loaded||n.loading||n.saving;
  $('newsletter-save').hidden=!canConfigure();$('newsletter-reload').hidden=!canConfigure();
  $('newsletter-save').disabled=!canConfigure()||!n.loaded||!n.dirty||n.loading||n.saving||n.previewLoading||n.conflict;
  $('newsletter-reload').disabled=n.loading||n.saving||n.previewLoading;
  $('newsletter-preview').hidden=!model.local;$('newsletter-preview').disabled=!!n.previewLoading||!!n.saving||!!n.loading;
}
function markNewsletterDirty(){const n=model.newsletter;n.dirty=true;n.message='Modifiche non salvate';n.githubSync='';if(!$('newsletter-preview-frame').hidden)$('newsletter-preview-status').textContent='Configurazione salvata; modifiche non salvate escluse. Nessun invio.';newsletterStatus();}
function renderNewsletter(fill=false){
  const n=model.newsletter;
  if(!n.draft&&model.data.newsletter){try{const saved=newsletterResponse(model.data.newsletter);n.draft=structuredClone(saved.config);n.revision=saved.revision;fill=true;}catch(e){n.error=e.message;}}
  $('newsletter-form').hidden=!n.draft&&!canConfigure();$('newsletter-fields').hidden=!n.draft;
  if(n.draft&&(fill||!$('newsletter-sections').childElementCount)){
    const root=$('newsletter-sections');root.replaceChildren();
    for(const [index,section]of n.draft.sections.entries()){
      const item=node('div',undefined,'newsletter-section'),check=node('input'),name=node('input'),order=node('div',undefined,'section-order');
      check.type='checkbox';check.checked=section.enabled;check.id='newsletter-section-enabled-'+index;check.setAttribute('aria-label','Abilita sezione '+section.id);check.onchange=()=>{section.enabled=check.checked;markNewsletterDirty();};
      const enabled=node('label',undefined,'section-enabled');enabled.htmlFor=check.id;enabled.append(check,node('span',section.id));
      name.type='text';name.value=section.label;name.required=true;name.minLength=1;name.maxLength=80;name.setAttribute('aria-label','Nome sezione '+section.id);name.oninput=()=>{section.label=name.value;markNewsletterDirty();};
      for(const [offset,symbol,title]of [[-1,'arrow-up','Sposta su'],[1,'arrow-down','Sposta giù']]){
        const move=button('',symbol,()=>{const next=index+offset;[n.draft.sections[index],n.draft.sections[next]]=[n.draft.sections[next],n.draft.sections[index]];markNewsletterDirty();renderNewsletter(true);const target=$('newsletter-sections').children[next].querySelector('button[data-direction="'+offset+'"]');(target.disabled?$('newsletter-sections').children[next].querySelector('input[type=text]'):target).focus();},'icon');
        move.title=title;move.setAttribute('aria-label',title+' '+section.id);move.dataset.direction=offset;move.disabled=index+offset<0||index+offset>=n.draft.sections.length;order.append(move);
      }
      item.append(enabled,name,order);root.append(item);
    }
    $('newsletter-grouping').value=n.draft.grouping;
    for(const key of Object.keys(newsletterNumbers))$('newsletter-'+key).value=n.draft[key];
    for(const key of newsletterToggles)$('newsletter-'+key).checked=n.draft[key];
    icons();
  }
  newsletterStatus();
}
async function loadNewsletterConfig(){
  if(!canConfigure()||model.newsletter.loading||model.newsletter.saving||model.newsletter.previewLoading)return;
  const n=model.newsletter,session=model.session;n.loading=true;n.error='';newsletterStatus();
  try{
    const result=await localAPI('newsletter-config');if(session!==model.session||!model.data)return;
    const saved=newsletterResponse(result);n.confirmOverwrite=!!n.dirty&&(n.confirmOverwrite||n.revision!==saved.revision);
    if(!n.dirty)n.draft=structuredClone(saved.config);
    n.revision=saved.revision;n.loaded=true;n.conflict=false;model.data.newsletter=saved;
    n.message=n.dirty?'Configurazione riletta; modifiche non salvate conservate.':model.local?'Configurazione letta dal PC.':'Configurazione letta da GitHub.';
    renderNewsletter(true);
  }catch(e){if(session===model.session)n.error=e.message;}
  finally{if(session===model.session){n.loading=false;newsletterStatus();}}
}
async function saveNewsletter(event){
  event.preventDefault();const n=model.newsletter;
  if(!canConfigure()||!n.loaded||!n.dirty||n.saving||n.loading||n.previewLoading||n.conflict||!$('newsletter-form').reportValidity())return;
  try{validateNewsletter(n.draft);}catch(e){n.error=e.message;newsletterStatus();return;}
  if(n.confirmOverwrite&&!confirm('La configurazione condivisa è cambiata. Sostituirla con le tue modifiche conservate?'))return;
  const session=model.session,config=structuredClone(n.draft),expected_revision=n.revision;n.saving=true;n.error='';newsletterStatus();
  try{
    const result=await localAPI('newsletter-config',{config,expected_revision});if(session!==model.session||!model.data)return;
    const saved=newsletterResponse(result);n.draft=structuredClone(saved.config);n.revision=saved.revision;n.dirty=false;n.conflict=false;n.confirmOverwrite=false;n.githubSync=result.github_sync;model.data.newsletter=saved;
    const sync=result.github_sync==='updated'?'GitHub aggiornato.':result.github_sync==='pending'?(model.local?'Salvato sul PC; sincronizzazione GitHub in attesa.':'Aggiornamento GitHub in attesa.'):model.local?'Stato sincronizzazione GitHub non confermato.':'';
    n.message=(result.message||(model.local?'Configurazione salvata sul PC.':'Configurazione salvata su GitHub.'))+' '+sync;
    $('newsletter-preview-frame').hidden=true;$('newsletter-preview-frame').removeAttribute('srcdoc');$('newsletter-preview-status').textContent='';renderNewsletter(true);
  }catch(e){if(session===model.session){n.conflict=[409,412].includes(e.status);n.error=n.conflict?'Conflitto di revisione: '+e.message+' Le modifiche non salvate sono conservate. Rileggi la configurazione prima di salvare.':e.message;}}
  finally{if(session===model.session){n.saving=false;newsletterStatus();}}
}
async function previewNewsletter(){
  if(!model.local||model.newsletter.previewLoading||model.newsletter.saving||model.newsletter.loading)return;
  const n=model.newsletter,session=model.session;n.previewLoading=true;newsletterStatus();$('newsletter-preview-status').textContent='Caricamento anteprima salvata...';
  try{
    const response=await fetch('/api/newsletter-preview',{cache:'no-store',headers:{'X-Desk-Client':'1'}});
    if(!response.ok)throw new Error('Anteprima non disponibile ('+response.status+')');
    const html=await response.text();if(session!==model.session||!model.data)return;
    $('newsletter-preview-frame').srcdoc=html;$('newsletter-preview-frame').hidden=false;
    $('newsletter-preview-status').textContent=n.dirty?'Configurazione salvata; modifiche non salvate escluse. Nessun invio.':'Configurazione salvata. Nessun invio.';
  }catch(e){if(session===model.session)$('newsletter-preview-status').textContent=e.message;}
  finally{if(session===model.session){n.previewLoading=false;newsletterStatus();}}
}
function showDetail(row){
  if(row.detail_split&&!row.detail_applied){if(model.details){applyDetail(row);}else{toast('Caricamento dettagli…');ensureDetails().then(()=>{applyDetail(row);row.detail_applied=true;showDetail(row);});return;}}
  $('detail-company').textContent=row.company||row.name;$('detail-title').textContent=row.title||row.role;$('detail-location').textContent=row.location||row.place||'';
  const root=$('detail-content');root.replaceChildren();const actions=node('div',undefined,'actions');
  const remind=()=>{if(typeof CareerReminders!=='undefined')CareerReminders.attach(root,row);};
  if(row.kind==='agent'){
    if(row.link)actions.append(safeLink(row.link,'Annuncio originale'));
    for(const [kind,file]of Object.entries(row.files))actions.append(button(file.label,'download',()=>downloadAgent(row,kind)));
    root.append(actions,node('p',row.note,'notice'));remind();
    section(root,'Stato della revisione').append(node('p',row.automated_checks_passed?'Controlli automatici superati. Resta necessaria la verifica dei contenuti e delle pagine.':'Controlli da completare: non considerare questo CV pronto per l\'invio.'),node('p',row.ai_reviewed?'Revisione AI eseguita.':'Revisione AI non confermata.'));
    applicationFields(root,row,getDoc(row));
    $('detail').showModal();icons();return;
  }
  const url=row.link||row.url;if(url){const link=safeLink(url,row.kind==='job'?'Annuncio originale':'Sito / candidature');if(link.tagName==='A'){link.classList.add('primary');link.append(icon('arrow-up-right'));}actions.append(link);}
  const doc=getDoc(row,true);if(doc){for(const fmt of ['pdf','docx'])if(doc.files[fmt])actions.append(button(fmt==='pdf'?'CV PDF':'CV Word','download',()=>download(doc.files[fmt],doc.id,fmt),'ready'));if(doc.drive_url)actions.append(safeLink(doc.drive_url,'Cartella Drive'));}
  if(row.posting)actions.append(button(row.posting.complete===false?'Annuncio PDF (parziale)':'Job posting PDF','file-text',()=>download(row.posting,row.job_id,'posting')));
  if(row.company_website)actions.append(safeLink(row.company_website,'Sito aziendale'));
  else if(row.kind==='job')actions.append(node('span','Sito aziendale da verificare','muted'));
  root.append(actions);remind();
  if(row.kind==='job')root.prepend(detailHero(row,()=>{render();showDetail(row);}));
  baseCVChoice(root,row);
  for(const item of CareerActions.gateNotes(row)){const s=section(root,item.label+' · '+item.verdict);s.append(node('p',item.reason||''),node('blockquote',item.quote));}
  CareerActions.renderAutoApply(root,row);
  CareerActions.renderDocuments(root,row);
  if(model.view==='tracker'&&row.kind!=='document')applicationFields(root,row,doc);
  if(row.draft&&model.local){const s=section(root,'Bozza da verificare');s.append(button('Controlla le due pagine','eye',()=>showPreview(row,s)));}
  if(row.kind==='job'){renderJobSourceDetails(root,row);renderWorkbench(root,row);}
  if(!applicationState(row).matched_cv_id){if(row.kind==='job')renderFit(root,row.fit);}
  else if(row.kind==='job'){const historical=node('details');historical.append(node('summary','Analisi generale archiviata del profilo'));renderFit(historical,row.fit);root.append(historical);}
  if(row.kind==='job'){
    const observed=row.first_seen_at||row.captured_at;
    const date=observed?new Date(observed).toLocaleString('it-IT',{dateStyle:'long',timeStyle:'short'}):'non disponibile';
    const note=row.saved?'Prima rilevazione nei tuoi annunci salvati: '+date+'. La data originale del salvataggio non è disponibile.':'Annuncio acquisito il '+date+'.';
    // Only a conclusive automatic check may say the posting is open; everything else stays "not verified".
    const live=DeskUI.liveness(row),opening=live.state==='open'?`Apertura verificata ${live.when}: l’annuncio accettava candidature.`:live.state==='stale'?`Ultima verifica riuscita ${live.when}: ricontrolla l’annuncio prima di candidarti.`:live.state==='closed'?live.detail+(live.when?' Verificato '+live.when+'.':''):'Apertura attuale non verificata.'+(live.state==='manual'?' Il controllo automatico copre solo gli annunci LinkedIn.':'');
    root.append(node('p',note+' '+opening,'notice'));
  }
  else if(row.note)root.append(node('p',row.note,'notice'));
  if(row.review){
    const review=row.review;
    if(review.source_url)root.append(safeLink(review.source_url,'Fonte della review'));
    if(review.status)root.append(node('p',review.status,'notice'));
    if(review.verdict&&review.verdict!==row.note)root.append(node('p',review.verdict));
    if(row.review_scores)root.append(node('p',`Affinità documentata ${row.review_scores.candidate_fit}/10 · Qualità del testo ${row.review_scores.writing_quality}/10 · Valutazioni interne, non punteggi ATS universali`,'muted'));
    let s=section(root,'1. Keyword e gap');
    for(const k of review.keywords){s.append(node('h4',k.keyword+' · '+k.support),node('blockquote',k.posting_quote));if(k.cv_quote)s.append(node('p','CV: '+k.cv_quote));s.append(node('p',k.action));}
    s=section(root,'2. Riscritture delle esperienze');for(const [i,r]of review.rewrites.entries()){s.append(node('h4','R'+(i+1)),node('blockquote',r.original_quote),node('p',r.rewrite));if(r.missing_evidence_question)s.append(node('p','Da confermare: '+r.missing_evidence_question,'question'));}
    s=section(root,'3. Profilo professionale');s.append(node('p',review.summary.text));
    s=section(root,'4. Struttura e leggibilità');for(const r of review.structure){if(r.cv_quote)s.append(node('blockquote',r.cv_quote));s.append(node('p',r.issue+' '+r.action));}
    s=section(root,'Evidenze da integrare');for(const [i,q]of review.questions.entries())s.append(node('p',`${i+1}. ${q}`,'question'));
  }
  if(row.description){const s=section(root,row.complete?'Testo dell’annuncio':'Testo parziale disponibile');s.append(node('div',row.description,'posting'));}
  if(row.status&&row.kind==='company')section(root,'Stato del target').append(node('p',row.status));
  if(row.kind!=='document'&&model.view!=='tracker')applicationFields(root,row,doc);
  if(!$('detail').open)$('detail').showModal();icons();
}
async function showPreview(row,parent){
  parent.replaceChildren(node('h3','Controllo finale'));
  const checks=[],approveButton=button('Approva e salva su Drive','check',async()=>{
    approveButton.disabled=true;
    try{const result=await localAPI('approve',{job_id:row.job_id,docx_sha:row.draft.docx_sha,pdf_sha:row.draft.pdf_sha,reviewed_pages:[1,2]});toast(result.message);$('detail').close();model.data=await readCatalog();render();}
    catch(e){toast(e.message);approveButton.disabled=false;}
  },'primary');approveButton.disabled=true;
  try{for(const page of [1,2]){
    const response=await fetch(`/api/preview?job_id=${encodeURIComponent(row.job_id)}&page=${page}&pdf_sha=${row.draft.pdf_sha}`,{headers:{'X-Desk-Client':'1'}});
    if(!response.ok)throw new Error('Anteprima cambiata o non disponibile. Aggiorna la dashboard.');
    const url=URL.createObjectURL(await response.blob()),img=node('img');img.src=url;img.alt='Anteprima CV pagina '+page;img.className='cv-preview';img.onload=()=>URL.revokeObjectURL(url);parent.append(img);
    const label=node('label',undefined,'review-confirmation'),check=node('input');check.type='checkbox';checks.push(check);label.append(check,document.createTextNode('Pagina '+page+' verificata: contenuti corretti e impaginazione leggibile'));parent.append(label);
    check.onchange=()=>{approveButton.disabled=checks.length!==2||!checks.every(c=>c.checked);};
  }parent.append(approveButton);icons();}catch(e){parent.append(node('p',e.message,'notice'));}
}
function saveBlob(value,name,type){const url=URL.createObjectURL(new Blob([value],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function download(file,id,format){try{toast('Apertura documento…');let data;if(model.local){const r=await fetch(`/api/file?id=${encodeURIComponent(id)}&format=${format}`,{headers:{'X-Desk-Client':'1'}});if(!r.ok)throw new Error('Documento non disponibile');data=await r.arrayBuffer();}else data=await decrypt(await fetchJSON(file.encrypted_url));saveBlob(data,file.name,format==='docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/pdf');toast('Documento pronto');}catch(e){toast(e.message);}}
async function loadAgentCollection(value){
  const session=model.session;
  $('agent-message').textContent='Caricamento della raccolta privata...';
  try{const rows=await AgentSaved.load(value);if(session!==model.session||!model.data)return;model.agentRows=rows;$('agent-message').textContent=rows.length+' pacchetti conservati. Le spunte indicano candidature inviate, non interesse.';render();}
  catch(e){if(session===model.session&&model.data)$('agent-message').textContent=e.message;}
}
async function downloadAgent(row,kind){const session=model.session;try{const data=await AgentSaved.file(row,kind);if(session!==model.session||!model.data)return;saveBlob(data,row.files[kind].name,'application/octet-stream');toast('Documento scaricato: verifica la bozza prima dell\'invio.');}catch(e){if(session===model.session&&model.data)toast(e.message);}}
async function githubSync(){
  if(model.local&&!model.token){await localAPI('sync',{});$('sync-status').textContent='Sincronizzato con GitHub';return;}
  if(!model.token||!/^[-\w.]+\/[-\w.]+$/.test(model.config.repository))throw new Error('Inserisci un token limitato al repository della dashboard');
  const url=`https://api.github.com/repos/${model.config.repository}/contents/state.enc`;
  const headers={Authorization:'Bearer '+model.token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
  for(let attempt=0;attempt<3;attempt++){
    const current=await fetchJSON(url+'?ref='+encodeURIComponent(model.config.branch),{headers});
    const remote=JSON.parse(dec.decode(await decrypt(JSON.parse(dec.decode(unb64(current.content.replace(/\s/g,'')))))));
    model.checks=merge(remote,model.checks);const encrypted=await encrypt(model.checks);
    const r=await fetch(url,{method:'PUT',headers,body:JSON.stringify({message:'Update encrypted application state',branch:model.config.branch,sha:current.sha,content:b64(enc.encode(JSON.stringify(encrypted)))})});
    if(r.status===409)continue;if(!r.ok)throw new Error('Sincronizzazione GitHub non riuscita ('+r.status+')');
    localStorage.setItem(storageKey(),JSON.stringify(encrypted));render();$('sync-status').textContent='Sincronizzato con GitHub';return;
  }throw new Error('Conflitto di sincronizzazione: riprova');
}
async function runReviews(ids=[]){if(!model.local)return;const text=ids.length?'Accodare la revisione di questo annuncio?':'Accodare le revisioni mancanti di tutti gli annunci completi?';if(!confirm(text+' Claude con il tuo abbonamento (consuma i limiti del piano), nessuna API a consumo. Pubblicazione su Drive solo dopo tutti i controlli. Non invia candidature.'))return;try{const r=await localAPI('review',{ids});toast(r.message);}catch(e){toast(e.message);}}
$('unlock-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;$('login-error').textContent='';try{await unlock($('password').value);if($('remember-device').checked&&!model.local)await CareerDevice.remember(model.config.salt,model.key).catch(()=>toast('Sblocco non ricordato: il browser non lo consente.'));}catch{$('login-error').textContent='Accesso non riuscito. Controlla password e connessione.';model.key=null;}finally{b.disabled=false;}});
function viewFromHash(){const view=location.hash.slice(1);return view==='agent-saved'?'agent':view==='sheet'?'tracker':Object.hasOwn(labels,view)?view:null;}
function closeNavigation(){const open=!$('navigation-more').hidden;$('navigation-more').hidden=true;$('navigation-toggle').setAttribute('aria-expanded','false');if(open)$('navigation-toggle').focus();}
$('navigation-toggle').onclick=()=>{const open=$('navigation-more').hidden;$('navigation-more').hidden=!open;$('navigation-toggle').setAttribute('aria-expanded',String(open));};
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeNavigation();});
document.addEventListener('click',event=>{if(!$('career-navigation').contains(event.target)&&!$('navigation-more').hidden)closeNavigation();});
function selectView(view){if(!Object.hasOwn(labels,view))return;closeNavigation();model.view=view;model.page=0;filterView=null;justSent.clear();if(!model.data)return;render();window.scrollTo({top:0,behavior:'instant'});if(['agent','tracker','sheet'].includes(model.view)&&AgentSaved.available())loadAgentCollection();if(model.view==='newsletter'&&canConfigure()&&!model.newsletter.loaded)loadNewsletterConfig();}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{history.replaceState(null,'',location.pathname+location.search+'#'+b.dataset.view);selectView(b.dataset.view);}));
window.addEventListener('hashchange',()=>selectView(viewFromHash()));
$('agent-connect').onclick=()=>{const value=$('agent-token').value.trim();$('agent-token').value='';loadAgentCollection(value||undefined);};
let filterTimer,filterView=null;
const quickFilters=[['quick-favorite','status','favorite'],['quick-unsent','status','unsent'],['quick-sent','status','sent'],['quick-direct','fit-tier','apply_now']];
function filterStore(){try{return localStorage;}catch{return null;}}
function filterValues(){return Object.fromEntries(DeskUI.FILTER_IDS.map(id=>[id,$(id).value]));}
function activeFilterCount(){return DeskUI.activeFilters(filterValues(),model.view).length;}
function applyFilters(values){const defaults=DeskUI.filterDefaults(model.view);for(const id of DeskUI.FILTER_IDS){const control=$(id);control.value=values[id]??defaults[id];if(control.tagName==='SELECT'&&control.selectedIndex<0)control.value=defaults[id];}}
// Each list remembers its own filters and sort on this device: entering it restores them, every change stores them.
function rememberFilters(){
  if(model.view==='documents'){applyFilters({...DeskUI.filterDefaults(),'sort-order':filterView==='documents'?$('sort-order').value:'company'});filterView='documents';return;}
  if(filterView===null)applyFilters(DeskUI.readFilters(filterStore(),model.view));
  filterView=model.view;DeskUI.writeFilters(filterStore(),model.view,filterValues());
}
function resetFilters(){applyFilters(DeskUI.filterDefaults(model.view));$('search').value='';model.page=0;render();}
function updateQuickFilters(){
  const values=filterValues(),active=DeskUI.activeFilters(values,model.view);
  const drawer=active.filter(id=>['area','distance','job-source','job-lifecycle','career-profile'].includes(id)||id==='status'&&values.status&&!quickFilters.some(([,target,value])=>target==='status'&&value===values.status)).length;
  $('filter-count').textContent=String(active.length);$('filters-reset').hidden=!active.length&&!$('search').value;
  $('drawer-count').textContent=String(drawer);$('drawer-count').hidden=!drawer;
  for(const [id,target,value]of quickFilters)$(id).setAttribute('aria-pressed',String($(target).value===value));
  for(const chip of document.querySelectorAll('#quick-filters [data-min]'))chip.setAttribute('aria-pressed',String($('fit-min').value===chip.dataset.min));
  for(const heading of document.querySelectorAll('#list-table th[data-sort]'))heading.setAttribute('aria-sort',DeskUI.sortState(values['sort-order'],heading.dataset.sort));
}
// Releasing a chip goes back to the default of the view; releasing the default itself (Non inviati) switches it off.
for(const [id,target,value]of quickFilters)$(id).onclick=()=>{const rest=DeskUI.filterDefaults(model.view)[target];$(target).value=$(target).value===value?(rest===value?'':rest):value;model.page=0;render();};
for(const chip of document.querySelectorAll('#quick-filters [data-min]'))chip.onclick=()=>{$('fit-min').value=$('fit-min').value===chip.dataset.min?'':chip.dataset.min;model.page=0;render();};
for(const control of document.querySelectorAll('#list-table thead button[data-sort]'))control.onclick=()=>{$('sort-order').value=DeskUI.nextSort($('sort-order').value,control.dataset.sort);model.page=0;render();};
$('filters-reset').onclick=resetFilters;
try{$('list-filters').open=localStorage.getItem('career-filter-drawer')==='open';}catch{}
// The bar is pinned, the drawer is not: bring it into view when it opens from further down the list.
$('filters-toggle').onclick=()=>{const drawer=$('list-filters');drawer.open=!drawer.open;if(drawer.open){drawer.style.scrollMarginTop=$('filter-bar').offsetHeight+'px';drawer.scrollIntoView({block:'nearest'});}};
$('list-filters').addEventListener('toggle',()=>{$('filters-toggle').setAttribute('aria-expanded',String($('list-filters').open));try{localStorage.setItem('career-filter-drawer',$('list-filters').open?'open':'closed');}catch{}});
for(const id of ['search','area','status','distance','tracker-stage','fit-min','fit-tier','sort-order','live-filter','age-filter'])$(id).addEventListener(['search','fit-min'].includes(id)?'input':'change',()=>{model.page=0;clearTimeout(filterTimer);if(['search','fit-min'].includes(id))filterTimer=setTimeout(render,120);else render();});
{const option=node('option','Confronto CV associato');option.value='cv_comparison';$('fit-tier').append(option);}
{const option=node('option','Follow-up da fare');option.value='due';$('tracker-stage').append(option);}
{const option=node('option','Ferme da 60+ giorni');option.value='stale';$('tracker-stage').append(option);}
for(const [value,text]of Object.entries(stages)){const option=node('option',text);option.value=value;$('tracker-stage').append(option);}
$('newsletter-grouping').onchange=e=>{model.newsletter.draft.grouping=e.target.value;markNewsletterDirty();};
for(const key of Object.keys(newsletterNumbers))$('newsletter-'+key).oninput=e=>{model.newsletter.draft[key]=e.target.value===''?null:Number(e.target.value);markNewsletterDirty();};
for(const key of newsletterToggles)$('newsletter-'+key).onchange=e=>{model.newsletter.draft[key]=e.target.checked;markNewsletterDirty();};
$('newsletter-form').onsubmit=saveNewsletter;$('newsletter-reload').onclick=loadNewsletterConfig;$('newsletter-preview').onclick=previewNewsletter;
$('previous').onclick=()=>{model.page--;render();};$('next').onclick=()=>{model.page++;render();};
document.querySelectorAll('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('settings').onclick=()=>{$('sync-dialog').showModal();};
$('sync-now').onclick=async()=>{model.token=$('github-token').value.trim();$('github-token').value='';try{await githubSync();$('sync-message').textContent='Candidature, CV associati e lettere sincronizzati.';}catch(e){$('sync-message').textContent=e.message;}};
$('export-state').onclick=async()=>saveBlob(JSON.stringify(await encrypt(model.checks)),'Career_Desk_Candidature.enc','application/json');
$('import-state').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const incoming=JSON.parse(dec.decode(await decrypt(JSON.parse(await file.text()))));model.checks=merge(model.checks,incoming);await persist();render();toast('Spunte importate');}catch{toast('File non valido o cifrato con un’altra password');}e.target.value='';};
$('lock').onclick=async()=>{CareerReminders.lock();await CareerDevice.disablePush({notify:false}).catch(()=>{});await CareerDevice.forget();CareerApplicationMail.lock();CareerCloud.lock();for(const input of document.querySelectorAll('#connections-panel input'))input.value='';$('connections-panel').replaceChildren();clearTimeout(saveTimer);await persist(false);await model.save;applicationCache=null;documentCache=null;model.session++;AgentSaved.lock();model.agentRows=[];$('agent-token').value='';$('agent-message').textContent='';$('count-agent').textContent='0';model.data=null;model.details=null;model.detailsPromise=null;model.key=null;model.token='';model.checks={version:2,rows:{}};model.newsletter={draft:null,revision:'',loaded:false,dirty:false};$('newsletter-form').reset();$('newsletter-sections').replaceChildren();$('newsletter-preview-frame').removeAttribute('srcdoc');$('newsletter-preview-frame').hidden=true;$('workspace').hidden=true;$('today-panel').replaceChildren();$('application-profile-panel').replaceChildren();$('rows').replaceChildren();$('detail-content').replaceChildren();$('linkedin-profile-panel').replaceChildren();$('linkedin-cv-panel').replaceChildren();$('favorite-companies-panel').replaceChildren();$('parma-research-panel').replaceChildren();$('integrations-panel').replaceChildren();$('intelligence-panel').replaceChildren();$('connections-panel').replaceChildren();connectionsData=null;connectionsDirty=false;document.querySelectorAll('dialog').forEach(d=>d.close());$('login').hidden=false;};
$('refresh').onclick=async()=>{if(model.view==='notifications'&&canConfigure()){await CareerApplicationMail.refresh();return;}if(model.view==='connections'&&canConfigure()){await loadConnections(true);return;}if(model.view==='integrations'&&!model.local&&CareerCloud.connected){try{await refreshIntegrationData();toast('Configurazione aggiornata');}catch(e){toast(e.message);}return;}if(model.view==='newsletter'&&canConfigure()){await loadNewsletterConfig();return;}if(model.view==='agent'){await loadAgentCollection();return;}try{if(model.local){model.data=await readCatalog();model.checks=merge(model.data.state,model.checks);}else{model.config=await fetchJSON('config.json');model.data=await readCatalog();const shared=JSON.parse(dec.decode(await decrypt(await fetchJSON('state.enc'))));model.checks=merge(model.data.state,shared,model.checks);model.newsletter={draft:null,revision:'',loaded:false,dirty:false};$('newsletter-sections').replaceChildren();if(CareerCloud.connected)connectionsData=await CareerCloud.load();}render();toast('Dashboard aggiornata');}catch(e){toast(e.message);}};
$('run-all').onclick=()=>runReviews();$('publish').onclick=async()=>{try{toast('Pubblicazione in corso…');const result=await localAPI('publish',{});toast(result.message);}catch(e){toast(e.message);}};
$('linkedin-login').onclick=async()=>{try{const result=await localAPI('linkedin-login',{});toast(result.message);}catch(e){toast(e.message);}};
(async()=>{model.view=viewFromHash()||model.view;icons();try{if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){const runtime=await localAPI('runtime');model.local=runtime.local;model.csrf=runtime.csrf;if(runtime.password){await unlock(runtime.password);return;}}}catch(e){console.warn('Local dashboard access failed:',e.name,e.message);$('login-error').textContent='Accesso locale non riuscito: '+e.message;}if(!model.local)CareerDevice.start();const params=new URLSearchParams(location.hash.slice(1));const password=params.get('key');if(password){history.replaceState(null,'',location.pathname+location.search);try{await unlock(password);}catch{$('login-error').textContent='Accesso automatico non riuscito.';}}
// Opt-in "stay unlocked on this phone" (22 Dec 2026): the non-extractable key kept by CareerDevice opens the app without the password.
else if(!model.local){try{const config=await fetchJSON('config.json'),key=await CareerDevice.rememberedKey(config.salt);if(key)await unlock(null,key);}catch(error){model.key=null;
// Only a key that no longer decrypts (password changed) is forgotten; a network fault keeps it for the next try.
if(error&&error.name==='OperationError'){await CareerDevice.forget();$('login-error').textContent='Sblocco automatico non più valido: inserisci la password.';}else $('login-error').textContent='Connessione non riuscita: riprova, oppure inserisci la password.';}}})();
setInterval(refreshWorker,10000);
// Edits made in a job's detail dialog show in the tracker sheet as soon as the dialog closes.
$('detail').addEventListener('close',()=>{if(model.data&&['tracker','sheet'].includes(model.view))CareerSheet.render();});
