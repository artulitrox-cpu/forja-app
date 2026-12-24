/* Forja: sincronización con Supabase. Script clásico: comparte variables globales con el resto de js/*.js e index.html. */

/* ============ Supabase: configuración ============ */
// Pega aquí la Project URL de Supabase (Project Settings > Data API). Ej: https://abcd1234.supabase.co
const SB_URL_DEFAULT='https://cctbebzsroxjhtlaraws.supabase.co';
// Clave publicable: pensada para el navegador; la seguridad la dan las políticas RLS. NUNCA pongas aquí la secret key.
const SB_KEY='sb_publishable_o_7aXOIdrTJDFirkk86hog_cCV0RbbA';
/* ============ Sincronización con Supabase ============ */
// sb y sbUser: el cliente y el usuario de la cuenta del perfil activo (los usa también js/push.js).
let sb=null,sbUser=null,pushT=null,pulling=false;const sync={state:'off',last:0,err:''};
/* ---- Varias cuentas en el mismo teléfono ----
   Cada perfil puede estar ligado a su propia cuenta (u.acct = id de la cuenta); los perfiles sin cuenta propia van con la
   principal (la primera). Cada cuenta guarda su sesión aparte (key: 'forja.auth' la principal, 'forja.auth.<x>' las demás),
   así que todas siguen iniciadas a la vez y cambiar de perfil cambia de cuenta sin cerrar ninguna. Cada cuenta guarda en la
   nube solo sus perfiles. */
const ACCTS_KEY='forja.accounts';let accts=[];const clients={};
function acctsLoad(){try{accts=JSON.parse(localStorage.getItem(ACCTS_KEY)||'[]').filter(a=>a&&a.id&&a.key)}catch(e){accts=[]}}
function acctsSave(){try{localStorage.setItem(ACCTS_KEY,JSON.stringify(accts.map(({id,email,key})=>({id,email,key}))))}catch(e){}}
const mkClient=key=>clients[key]||(clients[key]=window.supabase.createClient(sbUrl(),SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:key==='forja.auth',storageKey:key}}));
const primaryId=()=>accts[0]&&accts[0].id;
// Cuenta de un perfil: la suya si está iniciada en este teléfono (si no, ninguna: se queda solo en el teléfono);
// los perfiles sin cuenta propia van con la principal.
const acctOf=u=>u&&u.acct?(accts.some(a=>a.id===u.acct)?u.acct:null):primaryId();
const acctById=id=>accts.find(a=>a.id===id);
// Los perfiles que se guardan en una cuenta.
const stateFor=id=>{const users=Object.fromEntries(Object.entries(S.users).filter(([,u])=>acctOf(u)===id));return {...S,users,activeUser:users[S.activeUser]?S.activeUser:(Object.keys(users)[0]||null)}};
// Usa la cuenta del perfil activo (o la principal para iniciar sesión si no hay ninguna).
function activateAcct(){if(!window.supabase||!sbUrl())return;const a=acctById(acctOf(typeof U==='function'?U():null));
 if(!a){sb=mkClient('forja.auth');sbUser=null;sync.state='out';updSyncDot();return}
 const c=mkClient(a.key);sb=c;c.auth.getSession().then(({data})=>{const was=sbUser&&sbUser.id;sbUser=data&&data.session?data.session.user:null;
  sync.state=sbUser?'pending':'out';updSyncDot();if(sbUser&&was!==sbUser.id)pull(true)})}
// Cambios de sesión de cada cuenta: alta al entrar, baja al salir o caducar.
function watchAcct(key){mkClient(key).auth.onAuthStateChange((ev,session)=>{const nu=session?session.user:null;
 if(nu){const a=acctById(nu.id);if(!a){if(key==='forja.auth')accts.unshift({id:nu.id,email:nu.email||'',key});else accts.push({id:nu.id,email:nu.email||'',key})}else{a.email=nu.email||a.email;a.key=key}acctsSave();
  if(acctOf(typeof U==='function'?U():null)===nu.id||!sbUser)setTimeout(activateAcct,0)}
 else if(ev==='SIGNED_OUT'){const a=accts.find(x=>x.key===key);if(a){accts=accts.filter(x=>x!==a);acctsSave()}setTimeout(()=>{activateAcct();softRender()},0)}})}
function sbUrl(){if(SB_URL_DEFAULT)return SB_URL_DEFAULT;try{return localStorage.getItem('forja.sburl')||''}catch(e){return ''}}
function sbErr(e){const m=(e&&(e.message||e.error_description))||String(e||'');
 if(/Invalid login/i.test(m))return 'Correo o contraseña incorrectos.';
 if(/not confirmed/i.test(m))return 'Confirma tu correo antes de entrar (revisa la bandeja de entrada).';
 if(/already registered|already been registered/i.test(m))return 'Ese correo ya tiene cuenta: pulsa Entrar.';
 if(/app_state|42P01|PGRST205|schema cache/i.test(m))return 'Falta la tabla app_state en Supabase: ejecuta supabase/schema.sql.';
 if(/Failed to fetch|NetworkError|Load failed/i.test(m))return 'Sin conexión con Supabase. Tus datos siguen guardados en este dispositivo.';
 if(/at least 6/i.test(m))return 'La contraseña necesita al menos 6 caracteres.';
 return m}
function sbInit(){const url=sbUrl();if(!url){sync.state='off';return}
 if(!window.supabase){sync.state='error';sync.err='No se pudo cargar la librería de Supabase.';return}
 acctsLoad();
 try{sb=mkClient('forja.auth')}catch(e){sync.state='error';sync.err=sbErr(e);return}
 sync.state='out';
 ['forja.auth',...accts.map(a=>a.key).filter(k=>k!=='forja.auth')].forEach(watchAcct);
 activateAcct()}
// Entrar con otra cuenta sin cerrar la actual (por ejemplo, la de tu hijo en tu teléfono). Trae sus perfiles; si no tiene, se crea uno.
let pendingAcct=null;
async function addAccount(f,mode){if(!window.supabase||!sbUrl())return;const fd=new FormData(f),email=String(fd.get('email')||'').trim(),password=String(fd.get('password')||'');
 const key='forja.auth.'+Date.now().toString(36),c=mkClient(key),drop=()=>{try{c.auth.stopAutoRefresh()}catch(e){}delete clients[key];try{localStorage.removeItem(key)}catch(e){}};
 f.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{const r=mode==='up'?await c.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):await c.auth.signInWithPassword({email,password});
  if(r.error)throw r.error;
  if(!r.data.session){drop();toast('Cuenta creada. Confirma el correo que te hemos enviado y luego entra.');f.querySelectorAll('button').forEach(b=>b.disabled=false);return}
  const nu=r.data.session.user;
  if(acctById(nu.id)){drop();toast('Esa cuenta ya está iniciada en este teléfono.');f.querySelectorAll('button').forEach(b=>b.disabled=false);return}
  accts.push({id:nu.id,email:nu.email||email,key});acctsSave();watchAcct(key);
  await pullAcct(acctById(nu.id),false);
  const mine=Object.values(S.users).filter(u=>acctOf(u)===nu.id);closeModal();
  if(mine.length){S.activeUser=mine[0].id;saveLocal();activateAcct();view='home';render();scrollTo(0,0);toast(`Cuenta añadida: ${mine.map(u=>u.profile.name).join(', ')}`)}
  else{pendingAcct=nu.id;view='onboard';render();scrollTo(0,0);toast('Cuenta añadida. Crea el perfil de esta cuenta.')}}
 catch(e){drop();toast(sbErr(e));f.querySelectorAll('button').forEach(b=>b.disabled=false)}}
// acct: cuenta de la que vienen los datos; sus perfiles sin cuenta propia quedan ligados a ella (salvo en la principal).
function mergeState(r,acct=null){if(!r||!r.users)return false;let changed=false;const del={...(S.deleted||{})};
 if(acct&&acct!==primaryId())Object.values(r.users).forEach(ru=>{if(!ru.acct)ru.acct=acct});
 Object.entries(r.deleted||{}).forEach(([id,t])=>{if(!(del[id]>=t))del[id]=t});
 // Cada usuario se combina por partes (js/merge.js): historial, actividades, lesiones y check-ins se unen.
 Object.entries(r.users).forEach(([id,ru])=>{if(del[id]>=(ru.updatedAt||0))return;migrateUser(ru);const lu=S.users[id];
  if(!lu){S.users[id]=ru;changed=true;return}const m=mergeUser(lu,ru);if(JSON.stringify(m)!==JSON.stringify(lu)){S.users[id]=m;changed=true}});
 Object.keys(S.users).forEach(id=>{if(del[id]>=(S.users[id].updatedAt||0)){delete S.users[id];changed=true}});
 S.deleted=del;
 if(!S.users[S.activeUser]){S.activeUser=S.users[r.activeUser]?r.activeUser:(Object.keys(S.users)[0]||null);changed=true}
 Object.values(S.users).forEach(u=>{if(migrateUser(u))changed=true;if(upgradePlan(u))changed=true});
 return changed}
function schedulePush(){if(!accts.length)return;clearTimeout(pushT);sync.state='pending';updSyncDot();pushT=setTimeout(push,1500)}
// Sube cada cuenta con sus perfiles (así un cambio no se pierde aunque cambies de perfil antes de que suba).
async function push(){if(!accts.length)return;clearTimeout(pushT);sync.state='syncing';updSyncDot();
 try{for(const a of [...accts]){const {error}=await mkClient(a.key).from('app_state').upsert({user_id:a.id,data:stateFor(a.id),updated_at:new Date().toISOString()});if(error)throw error}
  sync.state='ok';sync.last=Date.now();sync.err='';if(typeof pushSyncReminders==='function')pushSyncReminders()}catch(e){sync.state='error';sync.err=sbErr(e)}
 updSyncDot();if(view==='profile')softRender()}
async function pullAcct(a,first){const {data,error}=await mkClient(a.key).from('app_state').select('data').eq('user_id',a.id).maybeSingle();if(error)throw error;
 const changed=data?mergeState(data.data,a.id):false;if(changed){saveLocal();if(view==='onboard'&&U()&&!pendingAcct)view='home';softRender();if(first)toast('Datos sincronizados desde la nube')}return changed}
async function pull(first){if(!accts.length||pulling)return;pulling=true;sync.state='syncing';updSyncDot();
 try{for(const a of [...accts])await pullAcct(a,first&&a.id===(sbUser&&sbUser.id));pulling=false;await push()}
 catch(e){pulling=false;sync.state='error';sync.err=sbErr(e);updSyncDot();if(first)toast(sync.err)}}
function softRender(){const a=document.activeElement;if(a&&a.matches&&a.matches('#app input, #app select, #app textarea'))return;if($('#layer').innerHTML)return;render()}
const SYNC_TXT={off:'Sin cuenta: datos solo en este dispositivo',out:'Sin sesión iniciada',pending:'Cambios pendientes de subir',syncing:'Sincronizando…',ok:'Sincronizado',error:'Error de sincronización'};
const SYNC_COL={off:'var(--line)',out:'var(--dim)',pending:'var(--accent)',syncing:'var(--accent)',ok:'var(--easy)',error:'var(--hard)'};
function updSyncDot(){const d=$('#syncdot');if(d){d.style.background=SYNC_COL[sync.state];d.title=SYNC_TXT[sync.state];d.setAttribute('aria-label',SYNC_TXT[sync.state])}const t=$('#synctxt');if(t)t.textContent=syncStatus()}
function syncStatus(){return sync.state==='ok'&&sync.last?`Sincronizado a las ${hhmm(sync.last)}`:sync.state==='error'?sync.err:SYNC_TXT[sync.state]}
function syncCard(compact){
 if(!sbUrl())return `<form data-sbcfg class="flex flex-col gap-3"><p class="text-sm text-dim">Conecta tu proyecto de Supabase para guardar tus datos en la nube y verlos desde cualquier dispositivo.</p><div><label class="lbl" for="sb-url">Project URL de Supabase</label><input id="sb-url" name="url" type="url" class="field" placeholder="https://xxxx.supabase.co" required></div><button class="btn-ghost" type="submit">Guardar conexión</button></form>`;
 if(!sb)return `<p style="color:var(--hard)">${esc(sync.err||'Supabase no disponible.')}</p>`;
 if(!sbUser)return `<form data-auth class="flex flex-col gap-3">${compact?'':'<p class="text-sm text-dim">Entra con la misma cuenta en el móvil y el ordenador para compartir tus datos.</p>'}
  <div><label class="lbl" for="au-email">Correo</label><input id="au-email" name="email" type="email" autocomplete="email" class="field" required></div>
  <div><label class="lbl" for="au-pass">Contraseña</label><input id="au-pass" name="password" type="password" autocomplete="current-password" minlength="6" class="field" required></div>
  <div class="flex gap-2"><button class="btn-primary flex-1" style="min-height:50px" type="submit" value="in">Entrar</button><button class="btn-ghost flex-1" style="min-height:50px" type="submit" value="up">Crear cuenta</button></div></form>`;
 return `<div class="flex items-center gap-3"><span class="dot" id="syncdot2" style="background:${SYNC_COL[sync.state]}"></span><span class="flex-1 min-w-0"><span class="block font-semibold truncate">${esc(sbUser.email||'')}</span><span class="block text-sm text-dim" id="synctxt">${esc(syncStatus())}</span></span></div>
  <div class="flex gap-2 mt-4"><button class="btn-ghost flex-1" data-a="syncnow">Sincronizar ahora</button><button class="btn-text" data-a="logout">Cerrar sesión</button></div>`}
// Con otra cuenta ya iniciada en el teléfono, entrar añade una cuenta (nunca reemplaza la sesión de otra persona).
async function doAuth(f,mode){if(!sb)return;if(accts.length)return addAccount(f,mode);const fd=new FormData(f),email=String(fd.get('email')||'').trim(),password=String(fd.get('password')||'');
 f.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{const r=mode==='up'?await sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):await sb.auth.signInWithPassword({email,password});
  if(r.error)throw r.error;if(mode==='up'&&!r.data.session)toast('Cuenta creada. Confirma el correo que te hemos enviado y luego entra.');else toast('Sesión iniciada')}
 catch(e){toast(sbErr(e))}
 f.querySelectorAll('button').forEach(b=>b.disabled=false)}
/* ---- Quitar de este teléfono ----
   Solo para perfiles con copia en otra parte: los de otra cuenta iniciada aquí ('acct': se cierra esa sesión y se borran sus
   perfiles de este teléfono) y los de una cuenta con la sesión ya cerrada ('local': se borra la copia de aquí). La nube no
   se toca (sin marcas de borrado). Los perfiles de la cuenta principal o sin cuenta no se pueden quitar así: volverían con la
   sincronización o no existen en otro sitio; para ellos está "Borrar". */
function removable(x){const a=acctOf(x);if(x.acct&&!a)return 'local';return a&&a!==primaryId()?'acct':null}
function phoneGroup(x){const k=removable(x);return k==='acct'?Object.values(S.users).filter(u=>acctOf(u)===acctOf(x)):k==='local'?Object.values(S.users).filter(u=>u.acct===x.acct&&!acctOf(u)):[]}
async function removeFromPhone(id){const x=S.users[id];if(!x)return false;const kind=removable(x);if(!kind)return false;
 const group=phoneGroup(x),names=group.map(u=>u.profile.name).join(', ');
 if(!confirm(`Se quitarán de este teléfono: ${names}. Sus datos siguen guardados en su cuenta${kind==='acct'?' y su sesión se cierra en este teléfono':''}. ¿Continuar?`))return false;
 if(kind==='acct'){const a=acctById(acctOf(x));if(a){try{await mkClient(a.key).auth.signOut({scope:'local'})}catch(e){}accts=accts.filter(y=>y.id!==a.id);acctsSave();
  if(a.key!=='forja.auth'){try{mkClient(a.key).auth.stopAutoRefresh()}catch(e){}delete clients[a.key];try{localStorage.removeItem(a.key)}catch(e){}}}}
 group.forEach(u=>delete S.users[u.id]);if(!S.users[S.activeUser])S.activeUser=Object.keys(S.users)[0]||null;
 saveLocal();activateAcct();return true}
// Cierra solo la cuenta del perfil activo; las demás siguen iniciadas.
async function logout(){if(!sb||!sbUser)return;const id=sbUser.id,mine=Object.values(S.users).filter(u=>acctOf(u)===id);
 const wipe=confirm(`¿Borrar también de este teléfono los datos de ${mine.map(u=>u.profile.name).join(', ')||'esta cuenta'}? Pulsa Cancelar para conservarlos.`);
 const a=acctById(id);await sb.auth.signOut({scope:'local'});accts=accts.filter(x=>x.id!==id);acctsSave();sbUser=null;
 if(a&&a.key!=='forja.auth'){try{mkClient(a.key).auth.stopAutoRefresh()}catch(e){}delete clients[a.key];try{localStorage.removeItem(a.key)}catch(e){}}
 // Si se conservan, quedan ligados a esta cuenta (solo en el teléfono) y no pasan a otra cuenta iniciada.
 if(wipe){mine.forEach(u=>delete S.users[u.id]);if(!S.users[S.activeUser])S.activeUser=Object.keys(S.users)[0]||null;if(!U())view='onboard'}else mine.forEach(u=>{u.acct=id});
 saveLocal();
 activateAcct();render();toast('Sesión cerrada')}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull()});
setInterval(()=>{if(accts.length&&document.visibilityState==='visible')pull()},90000);
