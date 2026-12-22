'use strict';
// Reminders (22 Dec 2026). Deterministic: built only from the candidate's own marks (star, stage, dates, "Ricordamelo").
// No AI, no message or application is ever sent. The plan is shown here and, from the phone that has notifications on,
// uploaded as an encrypted `push` command so that the GitHub worker can notify it while the app is closed.
const CareerReminders=(()=>{
  const SEEN='career-reminders-seen',UPLOADED='career-reminders-plan',MORNING=[8,30],EVENING=[18,30],HORIZON=45;
  const RECENT=12*36e5,MANUAL_KEEP=7*864e5;   // a reminder the candidate timed stays listed for a week until handled
  let timer=null,uploadTimer=null,pending='',shown=new Set(),notified=new Set(),syncNote='',setupNote='',setupRun=0;
  function hash(text){let a=0x811c9dc5,b=0x1b873593;for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x5bd1e995)^(b>>>13);}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');}
  const shift=(date,days)=>new Date(date.getFullYear(),date.getMonth(),date.getDate()+days);
  const atTime=(date,[hours,minutes])=>new Date(date.getFullYear(),date.getMonth(),date.getDate(),hours,minutes);
  const isoDay=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  function dateOnly(value){if(typeof value!=='string')return null;const match=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!match)return null;const date=new Date(+match[1],+match[2]-1,+match[3]);return isoDay(date)===match[0]?date:null;}
  // A posting expiry is an instant: the last useful day is the local day 12 hours earlier, never the day after it closed.
  function expiryDay(value){const plain=dateOnly(value);if(plain)return plain;const at=Date.parse(typeof value==='string'?value:'');if(!Number.isFinite(at))return null;const date=new Date(at-RECENT);return new Date(date.getFullYear(),date.getMonth(),date.getDate());}
  const dayLabel=date=>date.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'});
  const whenLabel=value=>new Date(value).toLocaleString('it-IT',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const target=id=>/^[A-Za-z0-9_.:-]{1,150}$/.test(id)?'job='+id:'today';

  // entries: [{id,name,applied,open,wanted,active,followups,state,expiry}] — see collect(). Pure: no DOM, no storage.
  function buildPlan(entries,now=new Date()){
    const items=[],ceiling=now.getTime()+HORIZON*864e5;
    const add=(entry,kind,at,key,title,body,keep=RECENT)=>{const time=at.getTime();if(!(time>=now.getTime()-keep&&time<=ceiling))return;items.push({id:kind+':'+hash(entry.id)+':'+key,at:at.toISOString(),title:(title+': '+entry.name).slice(0,120),body:body.slice(0,240),target:target(entry.id),kind,row:entry.id});};
    for(const entry of entries){
      const state=entry.state||{};
      if(!entry.applied&&entry.open){
        const remind=Date.parse(state.remind_at||''),manual=Number.isFinite(remind)&&remind>=now.getTime()-MANUAL_KEEP,own=dateOnly(state.deadline),deadline=own||expiryDay(entry.expiry);
        if(manual)add(entry,'manual',new Date(remind),Math.floor(remind/6e4).toString(36),'Candidati',deadline?'Candidatura entro '+dayLabel(deadline)+'.':'Promemoria che hai impostato.',MANUAL_KEEP);
        if(deadline&&(own||entry.wanted||manual))for(const [days,text]of [[3,'Scade tra 3 giorni'],[1,'Scade domani'],[0,'Scade oggi']])add(entry,'deadline',atTime(shift(deadline,-days),MORNING),isoDay(deadline)+':'+days,text,'Candidatura entro '+dayLabel(deadline)+'.');
        const touched=Date.parse(state.updatedAt||'');
        // Two gentle nudges, counted from the last time the candidate touched the posting; a timed reminder replaces them.
        if(entry.wanted&&!manual&&Number.isFinite(touched))for(const days of [2,6]){const day=shift(new Date(touched),days);if(deadline&&day>deadline)continue;add(entry,'nudge',atTime(day,EVENING),isoDay(day),'Da candidare','È tra le offerte che ti interessano: candidati oppure rimanda.');}
      }
      if(entry.applied&&entry.active){
        const explicit=dateOnly(state.follow_up),sent=dateOnly(state.submitted_on);
        if(explicit)add(entry,'followup',atTime(explicit,MORNING),isoDay(explicit),'Sollecito da fare','Follow-up che hai programmato.');
        else if(sent&&!entry.followups)add(entry,'followup',atTime(shift(sent,10),MORNING),'auto:'+isoDay(sent),'Sollecito da fare','Nessuna risposta da 10 giorni dall’invio.');
        const interview=dateOnly(state.interview_on);
        if(interview){add(entry,'interview',atTime(shift(interview,-1),EVENING),isoDay(interview)+':1','Colloquio domani','Ripassa la preparazione.');add(entry,'interview',atTime(interview,[7,30]),isoDay(interview)+':0','Colloquio oggi','In bocca al lupo.');}
      }
    }
    return items.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id)).slice(0,150);
  }
  function quickTimes(now=new Date()){
    const options=[];
    if(now.getHours()<18||(now.getHours()===18&&now.getMinutes()<30))options.push(['Stasera 19:00',atTime(now,[19,0])]);
    options.push(['Domani 8:30',atTime(shift(now,1),MORNING)]);
    const toSaturday=(6-now.getDay()+7)%7,saturday=atTime(shift(now,toSaturday),[10,0]);
    options.push(['Sabato 10:00',saturday>now&&toSaturday>1?saturday:atTime(shift(now,toSaturday+7),[10,0])]);
    options.push(['Tra una settimana',atTime(shift(now,7),MORNING)]);
    return options.filter(([,date],index,all)=>date>now&&all.findIndex(([,other])=>other.getTime()===date.getTime())===index);
  }

  const postingId=posting=>posting.job_id?'job:'+posting.job_id:posting.id;
  function postingFor(row){return row.kind==='archived'?todayFavoritePostings().find(posting=>postingId(posting)===row.id)||null:null;}
  // A row whose posting is not in the loaded catalog (AI Job Agent collection not opened, posting rotated out) keeps
  // the label saved with its reminder, so a timed reminder is never dropped just because the list is not loaded.
  function nameOf(row){
    const posting=postingFor(row);if(row.kind==='archived'&&!posting)return applicationState(row).remind_label||'Offerta salvata';
    const source=posting||row;return [source.company||source.name,source.title||source.role].filter(Boolean).join(' · ')||'Offerta';
  }
  function collect(){
    if(!model.data)return [];
    return applicationRows().map(row=>{
      const state=applicationState(row);if(!state||!Number.isFinite(Date.parse(state.updatedAt||'')))return null;
      const posting=postingFor(row),unloaded=row.kind==='archived'&&!posting,source=posting?{...posting,id:row.id,kind:'job',link:posting.url}:row;
      const stage=applicationStage(row),applied=isApplied(row);
      return {id:row.id,name:nameOf(row),applied,open:!applied&&(unloaded||todayIsOpen(source)),wanted:!unloaded&&(state.favorite===true||['interested','drafted'].includes(stage)),
        active:['applied','interview'].includes(stage),followups:CareerActions.quietSummary(state).followups_sent,state,expiry:unloaded?'':source.source_expires_at||source.expires_at||''};
    }).filter(Boolean);
  }
  function seen(){try{const value=JSON.parse(localStorage.getItem(SEEN)||'{}');return value&&typeof value==='object'?value:{};}catch{return {};}}
  function acknowledge(ids){const value=seen(),cutoff=Date.now()-60*864e5;for(const id of ids)value[id]=Date.now();for(const [id,at]of Object.entries(value))if(!(at>=cutoff))delete value[id];try{localStorage.setItem(SEEN,JSON.stringify(value));}catch{}}
  function plan(){const done=seen();return buildPlan(collect()).filter(item=>!done[item.id]);}
  const due=(items,now=Date.now())=>items.filter(item=>Date.parse(item.at)<=now);
  function rowFor(id){return applicationRows().find(row=>row.state_ids.includes(id));}

  function setReminder(row,date){
    setApplicationRow(row,{remind_at:date?date.toISOString():'',remind_label:date?nameOf(row).slice(0,160):''});
    toast(date?'Promemoria: '+whenLabel(date):'Promemoria tolto');
    refresh();
  }
  function markSent(row){
    // The name is kept: the follow-up and interview reminders of this application must still say which posting it is.
    const change={checked:true,remind_at:'',remind_label:nameOf(row).slice(0,160)};if(!applicationState(row).submitted_on)change.submitted_on=todayISO();
    setApplicationRow(row,change);toast('Segnata come inviata: tra 10 giorni ti ricordo il sollecito.');refresh();if(model.view!=='today')render();
  }
  // "Domani": a timed reminder for an open posting, a new follow-up date for a sent application. Interviews keep their date.
  function snooze(item){
    const row=rowFor(item.row),tomorrow=shift(new Date(),1);acknowledge([item.id]);
    if(row&&item.kind==='followup'){setApplicationRow(row,{follow_up:isoDay(tomorrow)});toast('Sollecito rimandato a domani.');refresh();}
    else if(row&&!isApplied(row))setReminder(row,atTime(tomorrow,MORNING));
    else refresh();
  }
  const canSnooze=item=>item.kind!=='interview';
  function openItem(item){acknowledge([item.id]);open(item.target);}
  function open(value){
    if(typeof value!=='string')return;
    if(!model.data){pending=value;return;}
    if(value.startsWith('job=')){
      const row=rowFor(value.slice(4));
      if(!row){goToView('today');return;}
      acknowledge(plan().filter(item=>item.row===row.id&&Date.parse(item.at)<=Date.now()).map(item=>item.id));
      if(row.kind==='archived'){goToView(postingFor(row)?'favorite-companies':'today');rowSheet(row);}
      else{goToView('today');showDetail(row);}
      CareerDevice.badge(due(plan()).length);return;
    }
    if(Object.hasOwn(labels,value))goToView(value);
  }

  // One tap to be reminded, one tap to record the application: shared by the detail dialog and the quick sheet.
  function headText(row){const current=Date.parse(applicationState(row).remind_at||'');return Number.isFinite(current)&&current>Date.now()-MANUAL_KEEP?'Promemoria: '+whenLabel(current):'Ricordamelo';}
  function controls(row,again){
    const current=Date.parse(applicationState(row).remind_at||''),box=node('div',undefined,'reminder-controls'),chips=node('div',undefined,'reminder-chips');
    for(const [text,date]of quickTimes())chips.append(button(text,null,()=>{setReminder(row,date);again();}));
    const custom=node('input');custom.type='datetime-local';custom.setAttribute('aria-label','Scegli data e ora del promemoria');custom.onchange=()=>{const date=new Date(custom.value);if(Number.isFinite(date.getTime())&&date>new Date()){setReminder(row,date);again();}else toast('Scegli un momento futuro.');};chips.append(custom);
    if(Number.isFinite(current))chips.append(button('Togli','bell-off',()=>{setReminder(row,null);again();}));
    box.append(chips,button('Candidatura inviata oggi','check',()=>{markSent(row);again();},'primary'));
    return box;
  }
  function attach(root,row){
    if(!row||!row.id||!['job','company','agent'].includes(row.kind)||isApplied(row))return;
    const box=node('section',undefined,'reminder-box'),head=node('p',undefined,'reminder-head');box.setAttribute('aria-label','Promemoria candidatura');
    head.append(icon('bell'),node('strong',headText(row)));box.append(head,controls(row,()=>showDetail(row)));root.append(box);
  }
  function dialog(title){
    let sheet=$('reminder-sheet');
    if(!sheet){sheet=node('dialog');sheet.id='reminder-sheet';document.body.append(sheet);}
    const head=node('header',undefined,'dialog-head'),close=button('','x',()=>sheet.close(),'icon close'),body=node('div',undefined,'dialog-body');close.setAttribute('aria-label','Chiudi');
    head.append(node('h2',title),close);sheet.replaceChildren(head,body);sheet.onclose=null;
    return {sheet,body,show(){if(!sheet.open)sheet.showModal();icons();}};
  }
  // Postings that have no detail dialog (official sites of the favourite companies, rows not loaded) get the same controls here.
  function rowSheet(row,after){
    const view=dialog(nameOf(row)),url=row.link||row.url||postingFor(row)?.url;
    if(isApplied(row))view.body.append(node('p','Candidatura segnata come inviata.','muted'));
    else{const head=node('p',undefined,'reminder-head');head.append(icon('bell'),node('strong',headText(row)));view.body.append(head,controls(row,()=>rowSheet(row,after)));}
    if(url)view.body.append(safeLink(url,'Apri annuncio'));
    view.sheet.onclose=()=>{if(after)after();};view.show();
  }
  function bell(row,after){
    const on=Date.parse(applicationState(row).remind_at||'')>Date.now(),control=button('',on?'bell-ring':'bell',event=>{event.stopPropagation();rowSheet(row,after);},'icon fav-star'+(on?' on':''));
    control.setAttribute('aria-label',(on?'Cambia promemoria per ':'Ricordamelo: ')+nameOf(row));control.title=on?'Promemoria impostato':'Ricordamelo';return control;
  }

  function renderToday(part){
    const section=part('Promemoria'),items=plan(),now=Date.now(),week=now+7*864e5,visible=items.filter(item=>Date.parse(item.at)<=week).slice(0,6);
    for(const item of visible){
      const late=Date.parse(item.at)<=now,row=node('div',undefined,'compact-row reminder-row'+(late?' is-due':''));
      row.append(node('span',item.title),node('span',late?'adesso':whenLabel(item.at),'badge'+(late?' warn':'')),button('Apri',null,()=>openItem(item)));
      if(late){if(canSnooze(item))row.append(button('Domani',null,()=>snooze(item)));row.append(button('Fatto',null,()=>{acknowledge([item.id]);refresh();}));}
      section.append(row);
    }
    if(!visible.length)section.append(node('p',items.length?'Nessun promemoria nei prossimi 7 giorni.':'Nessun promemoria: apri un’offerta e tocca «Ricordamelo», oppure mettile una stella.','muted'));
    if(items.length>visible.length)section.append(node('p',`Altri ${items.length-visible.length} più avanti.`,'muted'));
    if(model.local)return;
    const setup=part('App sul telefono');setup.id='device-setup';renderSetup(setup);
  }
  async function renderSetup(root){
    const session=model.session,run=++setupRun,[remembered,push]=await Promise.all([CareerDevice.remembered(),CareerDevice.pushState()]);
    if(session!==model.session||run!==setupRun||root.isConnected===false)return;
    const steps=node('div',undefined,'setup-steps'),message=node('p',setupNote||syncNote,'muted');message.setAttribute('role','status');
    // The section on screen may have been redrawn meanwhile (a sync redraws "Oggi"): always refresh the live one.
    const rerender=()=>{const live=$('device-setup');if(live&&model.data&&model.view==='today'){live.replaceChildren(node('h2','App sul telefono'));renderSetup(live);}};
    const step=(done,text,...parts)=>{const line=node('div',undefined,'setup-step'+(done?' done':''));line.append(icon(done?'circle-check':'circle'),node('span',text),...parts);steps.append(line);};
    // The outcome is kept in setupNote so that it is still there after the section is redrawn.
    const act=(label,work,style='')=>{const control=button(label,null,async()=>{control.disabled=true;message.textContent='Un momento…';try{setupNote=await work()||'';}catch(error){setupNote=error.message;}rerender();},style);return control;};
    const installed=CareerDevice.standalone();
    step(installed,installed?'App installata':'Installa l’app sulla schermata Home',...(installed?[]:CareerDevice.canInstall?[act('Installa',async()=>await CareerDevice.install()?'Installata: aprila dalla schermata Home.':'','primary')]:[node('span','Menu ⋮ di Chrome → «Aggiungi a schermata Home»','muted')]));
    step(remembered,remembered?'Resta sbloccata su questo telefono':'Apri senza password su questo telefono',...(remembered?[]:[act('Attiva',async()=>{await CareerDevice.remember(model.config.salt,model.key);return 'Fatto: «Blocca» in alto la fa dimenticare.';})]));
    if(CareerCloud.connected)step(true,'GitHub collegato'+(remembered?' e ricordato':''));
    else{
      const input=node('input');input.type='password';input.autocomplete='off';input.placeholder='Token GitHub';input.setAttribute('aria-label','Token GitHub per i promemoria');
      step(false,'Collega GitHub (una volta)',input,act('Collega',async()=>{const value=input.value.trim();input.value='';if(!value)throw new Error('Incolla il token GitHub.');const result=await CareerDevice.connectGitHub(value);schedule(2000);return (await CareerDevice.remembered()?'Collegato e ricordato su questo telefono.':'Collegato per questa sessione: attiva «Apri senza password» per ricordarlo.')+(result.stateSync?' Le candidature si sincronizzano da sole.':'');}));
      steps.append(node('p','Token fine-grained limitato ad Auto-LinkdIn-v2.0 (Contents e Actions in lettura/scrittura); aggiungi career-desk (Contents) per sincronizzare anche le candidature.','muted'));
    }
    if(push==='active')step(true,'Notifiche attive',act('Invia prova',async()=>(await CareerDevice.testPush()).message),act('Disattiva',async()=>{await CareerDevice.disablePush();return 'Notifiche disattivate.';}));
    else if(push==='unsupported')step(false,'Notifiche non disponibili in questo browser: usa Chrome su Android.');
    else if(push==='denied')step(false,'Notifiche bloccate: riattivale in Chrome → Impostazioni sito → Notifiche.');
    else step(false,'Attiva le notifiche',act('Attiva',async()=>{message.textContent='Attivazione su GitHub: può richiedere fino a 2 minuti…';await CareerDevice.enablePush();localStorage.removeItem(UPLOADED);schedule(1000);return 'Notifiche attive. Tocca «Invia prova» per verificarle.';},'primary'));
    root.append(steps,message);icons();
  }

  // Popup inside the app for what is due now; a local notification when the app is in the background.
  function sheet(items){
    const view=dialog(items.length===1?'Promemoria':items.length+' promemoria');
    for(const item of items){
      const row=node('div',undefined,'reminder-card'),actions=node('div',undefined,'actions'),done=()=>{row.remove();if(!view.body.children.length)view.sheet.close();};
      actions.append(button('Apri',null,()=>{view.sheet.close();openItem(item);},'primary'));
      if(canSnooze(item))actions.append(button('Domani 8:30',null,()=>{snooze(item);done();}));
      actions.append(button('Fatto',null,()=>{acknowledge([item.id]);refresh();done();}));
      row.append(node('strong',item.title),node('p',item.body,'muted'),actions);view.body.append(row);
    }
    view.show();
  }
  function check(){
    if(!model.data)return;
    const items=due(plan());CareerDevice.badge(items.length);
    // In the background only what became due recently and was not already shown in the popup: no repeats at every opening.
    if(document.hidden){for(const item of items)if(!notified.has(item.id)&&!shown.has(item.id)&&Date.parse(item.at)>Date.now()-RECENT){notified.add(item.id);CareerDevice.notify(item).catch(()=>{});}return;}
    const fresh=items.filter(item=>!shown.has(item.id));
    if(fresh.length&&!document.querySelector('dialog[open]')){for(const item of items)shown.add(item.id);sheet(items.slice(0,5));}
  }
  // Only the phone that receives the notifications uploads the plan, so another browser can never replace it with an
  // older view. Uploaded when the future plan changed; a reminder due within 45 minutes starts the worker at once.
  async function upload(){
    if(model.local||!model.data||!CareerCloud.connected||await CareerDevice.pushState()!=='active')return;
    const now=Date.now(),items=plan().filter(item=>Date.parse(item.at)>now-10*6e4).map(({id,at,title,body,target})=>({id,at,title,body,target}));
    const signature=hash(JSON.stringify(items));
    if(localStorage.getItem(UPLOADED)===signature)return;
    try{await CareerCloud.queue('push',{action:'plan',generated_at:new Date().toISOString(),items},items.some(item=>Date.parse(item.at)<now+45*6e4));localStorage.setItem(UPLOADED,signature);syncNote='Promemoria inviati al telefono alle '+new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+'.';}
    catch(error){syncNote='Promemoria non ancora sincronizzati: '+error.message;}
  }
  function schedule(delay=20000){clearTimeout(uploadTimer);uploadTimer=setTimeout(()=>upload(),delay);}
  function refresh(){schedule();if(!model.data)return;if(model.view==='today')render();CareerDevice.badge(due(plan()).length);}
  function changed(){if(model.data)schedule();}
  async function start(){
    shown=new Set();notified=new Set();clearInterval(timer);timer=setInterval(check,60000);
    if(!model.local&&await CareerDevice.restore()&&model.data&&model.view==='today')render();
    if(!model.data)return;
    CareerDevice.refreshPush();
    const first=pending||(location.hash.startsWith('#job=')?location.hash.slice(1):'');pending='';
    if(first)open(first);
    check();schedule(4000);
  }
  function lock(){clearInterval(timer);clearTimeout(uploadTimer);timer=uploadTimer=null;shown=new Set();syncNote=setupNote='';CareerDevice.badge(0);const sheet=$('reminder-sheet');if(sheet){sheet.onclose=null;sheet.close();sheet.replaceChildren();}}
  if(typeof document!=='undefined'){
    document.addEventListener('career-ready',()=>{start();});
    document.addEventListener('career-open',event=>open(event.detail));
    document.addEventListener('career-device',()=>{if(model.data&&model.view==='today')render();});
    document.addEventListener('visibilitychange',()=>{if(!model.data)return;if(document.hidden){clearTimeout(uploadTimer);upload();}else check();});
  }
  return {buildPlan,quickTimes,attach,bell,renderToday,open,changed,lock,plan};
})();
