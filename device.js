'use strict';
// Phone app layer (22 Dec 2026): installation, "stay unlocked on this phone", remembered GitHub link and push subscription.
// Opt-in only. The dashboard key is kept as a non-extractable CryptoKey in IndexedDB; the GitHub token is stored
// encrypted with that key. "Blocca" forgets both. Nothing here is sent anywhere except the typed, encrypted push command.
const CareerDevice=(()=>{
  const PUSH_ENDPOINT='career-push-endpoint';
  let database=null,installEvent=null,registration=null;
  function open(){
    if(!database)database=new Promise((resolve,reject)=>{const request=indexedDB.open('career-desk-device',1);request.onupgradeneeded=()=>request.result.createObjectStore('kv');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    return database;
  }
  async function run(mode,action){const db=await open();return new Promise((resolve,reject)=>{const transaction=db.transaction('kv',mode),request=action(transaction.objectStore('kv'));transaction.oncomplete=()=>resolve(request.result);transaction.onerror=transaction.onabort=()=>reject(transaction.error);});}
  const read=key=>run('readonly',store=>store.get(key)).catch(()=>undefined);
  const write=(key,value)=>run('readwrite',store=>store.put(value,key));
  const supported=()=>typeof indexedDB!=='undefined'&&typeof CryptoKey!=='undefined';

  async function rememberedKey(salt){if(!supported())return null;const row=await read('key');return row&&row.salt===salt&&row.key instanceof CryptoKey?row.key:null;}
  async function remember(salt,key){if(!supported())throw new Error('Questo browser non può ricordare lo sblocco.');await write('key',{salt,key,at:new Date().toISOString()});}
  async function remembered(){return !!(supported()&&model.config&&await rememberedKey(model.config.salt));}
  async function forget(){if(!supported())return;try{await run('readwrite',store=>store.clear());}catch{}}
  // The token is useful only together with the remembered key: without "stay unlocked" it stays in memory as before.
  async function saveToken(token){if(await remembered())await write('token',await encrypt(token));}
  async function savedToken(){try{const value=await read('token');return value&&await remembered()?JSON.parse(dec.decode(await decrypt(value))):'';}catch{return '';}}

  async function connectGitHub(token,{save=true}={}){
    await CareerCloud.connect(token);
    if(save)await saveToken(token);
    // The same fine-grained token may also cover the public dashboard repository: then tracker changes sync by themselves.
    try{const response=await fetch('https://api.github.com/repos/'+model.config.repository,{cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});if(response.ok&&(await response.json()).permissions?.push===true)model.token=token;}catch{}
    return {stateSync:!!model.token};
  }
  async function restore(){
    if(model.local||CareerCloud.connected)return false;
    const token=await savedToken();if(!token)return false;
    try{await connectGitHub(token,{save:false});return true;}catch{return false;}
  }

  function start(){
    window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;document.dispatchEvent(new Event('career-device'));});
    window.addEventListener('appinstalled',()=>{installEvent=null;document.dispatchEvent(new Event('career-device'));});
    if(!('serviceWorker' in navigator))return;
    navigator.serviceWorker.register('sw.js').then(value=>{registration=value;}).catch(()=>{});
    navigator.serviceWorker.addEventListener('message',event=>{if(event.data&&event.data.type==='career-open'&&typeof event.data.target==='string')document.dispatchEvent(new CustomEvent('career-open',{detail:event.data.target}));});
  }
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  async function install(){if(!installEvent)return false;const event=installEvent;installEvent=null;event.prompt();const choice=await event.userChoice;document.dispatchEvent(new Event('career-device'));return choice.outcome==='accepted';}

  const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const fromBase64url=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  function label(){const agent=navigator.userAgent;return (/Android/.test(agent)?'Android':/iPhone|iPad/.test(agent)?'iPhone':'Computer')+(standalone()?' · app':' · browser');}
  async function subscription(){if(!pushSupported())return null;try{const ready=registration||await navigator.serviceWorker.getRegistration();return ready?await ready.pushManager.getSubscription():null;}catch{return null;}}
  async function pushState(){
    if(!pushSupported())return 'unsupported';
    if(Notification.permission==='denied')return 'denied';
    const current=await subscription();
    return current&&Notification.permission==='granted'&&localStorage.getItem(PUSH_ENDPOINT)===current.endpoint?'active':'off';
  }
  async function enablePush(){
    if(!pushSupported())throw new Error('Questo browser non supporta le notifiche: su Android usa Chrome.');
    if(!CareerCloud.connected)throw new Error('Collega prima GitHub: serve per inviare i promemoria quando l’app è chiusa.');
    await CareerCloud.load();
    const key=CareerCloud.push&&CareerCloud.push.public_key;
    if(typeof key!=='string'||!/^[A-Za-z0-9_-]{80,100}$/.test(key))throw new Error('Il servizio notifiche si sta preparando su GitHub: riprova tra qualche minuto.');
    if(await Notification.requestPermission()!=='granted')throw new Error('Permesso negato: abilita le notifiche per Career Desk nelle impostazioni di Chrome.');
    const ready=await navigator.serviceWorker.ready;
    let current=await ready.pushManager.getSubscription();
    if(current&&(!current.options.applicationServerKey||base64url(current.options.applicationServerKey)!==key)){await current.unsubscribe();current=null;}
    current=current||await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:fromBase64url(key)});
    const value=current.toJSON();
    await CareerCloud.request('push',{action:'subscribe',subscription:{endpoint:value.endpoint,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}},label:label()});
    localStorage.setItem(PUSH_ENDPOINT,value.endpoint);
  }
  async function disablePush(){
    const current=await subscription();localStorage.removeItem(PUSH_ENDPOINT);if(!current)return;
    const endpoint=current.endpoint;await current.unsubscribe();
    if(CareerCloud.connected)await CareerCloud.queue('push',{action:'unsubscribe',endpoint},true);
  }
  // The browser may rotate the subscription: register the new endpoint the next time the app is open and connected.
  async function refreshPush(){
    const current=await subscription(),known=localStorage.getItem(PUSH_ENDPOINT);
    if(!known||!CareerCloud.connected||Notification.permission!=='granted')return;
    if(!current||current.endpoint!==known){try{await enablePush();}catch{}}
  }
  const testPush=()=>CareerCloud.request('push',{action:'test'});
  async function notify(item){
    if(!pushSupported()||Notification.permission!=='granted')return false;
    const ready=registration||await navigator.serviceWorker.getRegistration();if(!ready)return false;
    await ready.showNotification(item.title,{body:item.body||'',tag:item.id,icon:'icon.png',badge:'badge.png',lang:'it',data:{target:item.target||'today'}});return true;
  }
  function badge(count){try{if(count>0&&navigator.setAppBadge)navigator.setAppBadge(count);else if(navigator.clearAppBadge)navigator.clearAppBadge();}catch{}}
  return {start,rememberedKey,remember,remembered,forget,saveToken,connectGitHub,restore,install,standalone,pushSupported,pushState,enablePush,disablePush,refreshPush,testPush,notify,badge,get canInstall(){return !!installEvent;}};
})();
