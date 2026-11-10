/* Forja: ventana flotante (picture-in-picture) en la app de Android. Script clásico: comparte variables globales.
   Con un temporizador guiado (cardio, movilidad, estiramientos), un descanso entre series o una grabación en vivo, al ir
   a inicio Forja queda en una ventana pequeña con el tiempo, el pulso y la zona. Mientras está ahí (o en segundo plano),
   los avisos también llegan como notificación emergente. Plugin nativo: android/.../PipPlugin.java. */
let pipPlugin,pipMode=false,pipAutoOn=null,pipInt=null,pipCan=false,pipAlertN=0,pipChannel=false;
const nativePip=()=>{if(pipPlugin!==undefined)return pipPlugin;
 pipPlugin=typeof isNativeApp==='function'&&isNativeApp()&&window.Capacitor&&Capacitor.registerPlugin?Capacitor.registerPlugin('ForjaPip'):null;
 if(pipPlugin)pipPlugin.isSupported().then(r=>{pipCan=!!(r&&r.supported)}).catch(()=>{pipPlugin=null});return pipPlugin};
const pipWanted=()=>!!(SEQ.phases||T||(typeof U==='function'&&U()&&U().live));
// Cada segundo: le dice a Android si al ir a inicio debe abrir la ventana flotante (solo cuando cambia).
function pipSync(){const P=nativePip();if(!P)return;const w=pipWanted();if(w===pipAutoOn)return;pipAutoOn=w;P.setAuto({enabled:w}).catch(()=>{pipAutoOn=null})}
async function pipEnter(){const P=nativePip();if(!P)return;try{await P.setAuto({enabled:true});pipAutoOn=true;await P.enter()}catch(e){}}
window.addEventListener('forjapip',e=>{pipMode=!!e.pip;document.body.classList.toggle('pip',pipMode);clearInterval(pipInt);pipRender();if(pipMode)pipInt=setInterval(pipRender,500);
 else{pipViewport();setTimeout(()=>pipCheckScale(0),700)}});
setInterval(pipSync,1000);
// Botón para minimizar a mano (solo en la app de Android con ventana flotante disponible).
const pipBtn=(cls='',style='')=>nativePip()&&pipCan?`<button class="${cls}" ${style?`style="${style}"`:''} data-a="pipenter">${typeof ic==='function'?ic('pip',18):''}Ventana flotante</button>`:'';

// Contenido de la ventana: tiempo grande, pulso y zona, y la zona objetivo del tramo.
function pipRender(){const el=$('#pip');if(!el)return;if(!pipMode){el.innerHTML='';return}
 const u=U(),on=typeof HR!=='undefined'&&HR.state==='on',z=on&&u?hrZoneOf(HR.bpm,u.profile):null,hr=on?`♥ ${HR.bpm||'--'}${z?` · Z${z.z}`:''}`:'';
 let title='Forja',time='',sub='',bg='var(--bg)',ink='var(--fg)';
 if(SEQ.phases){const ph=SEQ.phases[SEQ.i],rem=SEQ.paused??(SEQ.end-Date.now());title=ph.label;time=fmtDur(Math.max(0,rem)+999);
  sub=ph.zt&&u?`Objetivo ${zoneTxt(ph.zt[0],ph.zt[1],u.profile)}`:ph.sub||'';if(SEQ.paused!=null)sub='En pausa';
  if(ph.kind!=='neutral'){bg=ph.kind==='work'?'var(--hard)':'var(--easy)';ink='#0b0f16'}}
 else if(T){title=T.title||'Descanso';time=fmtDur(Math.max(0,T.end-Date.now())+999);sub=T.next||''}
 else if(u&&u.live){title=sportName(u.live);time=fmtDur(Date.now()-u.live.start);sub=on||!hrSaved()?'':'Buscando pulsómetro…'}
 el.innerHTML=`<div class="pipbox" style="background:${bg};color:${ink}"><b class="pip-t">${esc(title)}</b>${time?`<span class="pip-time tabular-nums">${time}</span>`:''}${hr?`<span class="pip-hr" style="color:${z&&ph0()?ZONE_COL[z.z]:'inherit'}">${esc(hr)}</span>`:''}${sub?`<span class="pip-sub">${esc(sub)}</span>`:''}</div>`}
// El color de zona solo sobre fondo neutro (en los intervalos el fondo ya es de color).
const ph0=()=>!SEQ.phases||SEQ.phases[SEQ.i].kind==='neutral';

// Aviso fuera de la pantalla de Forja: notificación emergente (canal de prioridad alta, con vibración).
async function pipAlert(msg){if(!(pipMode||document.visibilityState==='hidden'))return;const L=typeof nativeLN==='function'?nativeLN():null;if(!L)return;
 const txt=typeof tr==='function'?tr(msg):msg;
 try{if(!pipChannel){await L.createChannel({id:'forja-alerts',name:tr('Avisos del entrenamiento'),description:tr('Zona de pulso, descansos y cambios de tramo'),importance:4,vibration:true});pipChannel=true}
  await L.schedule({notifications:[{id:2000+(pipAlertN++%3),title:'Forja',body:txt,channelId:'forja-alerts',smallIcon:'ic_stat_forja'}]})}catch(e){}}
// Al empezar un temporizador o una grabación en la app: pide el permiso de notificaciones si aún no se ha pedido.
async function pipPrepare(){const L=isNativeApp()&&typeof nativeLN==='function'?nativeLN():null;if(!L)return;
 try{const p=await L.checkPermissions();if(p.display==='prompt'||p.display==='prompt-with-rationale')await L.requestPermissions()}catch(e){}}

/* ---- Escala al volver de la ventana flotante ----
   Android trata el cambio de tamaño de la ventana como un giro de pantalla y, al volver, amplía la página en la misma
   proporción en que se achicó; en la app no se puede pellizcar para reducirla. Por eso la escala queda fija en 1.
   Si aun así queda ampliada: zoom nativo hacia fuera y, como último recurso, recargar retomando el temporizador. */
const PIP_VIEWPORT='width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, viewport-fit=cover';
function pipViewport(){const m=document.querySelector('meta[name=viewport]');if(!m||!(typeof isNativeApp==='function'&&isNativeApp()))return;
 // Un valor distinto y luego el bueno obliga al navegador a recalcular la escala.
 m.setAttribute('content',PIP_VIEWPORT.replace('initial-scale=1','initial-scale=1.0'));requestAnimationFrame(()=>m.setAttribute('content',PIP_VIEWPORT))}
pipViewport();
function pipCheckScale(n){const sc=window.visualViewport?visualViewport.scale:1;if(pipMode||sc<1.02)return;
 pipViewport();const P=nativePip();if(P)P.fixZoom().catch(()=>{});
 if(n<1){setTimeout(()=>pipCheckScale(n+1),800);return}
 let last=0;try{last=+sessionStorage.getItem('forja.pipfix')||0}catch(e){}if(Date.now()-last<60000)return;
 try{sessionStorage.setItem('forja.pipfix',String(Date.now()))}catch(e){}pipReload()}
// Recarga sin perder el temporizador guiado ni el descanso en curso (la sesión y la grabación ya se guardan solas).
function pipReload(){try{const r=SEQ.phases&&SEQ.go?{go:SEQ.go,i:SEQ.i,rem:SEQ.paused??(SEQ.end-Date.now())}:{},t=T&&!SEQ.phases?{rem:T.end-Date.now(),next:T.next,title:T.title,msg:T.msg,side:T.side}:null;
 if(r.go||t)sessionStorage.setItem('forja.resume',JSON.stringify({...r,t}))}catch(e){}location.reload()}
window.addEventListener('load',()=>{let r=null;try{r=JSON.parse(sessionStorage.getItem('forja.resume')||'null');sessionStorage.removeItem('forja.resume')}catch(e){}
 if(!r||!U()||!U().active)return;
 if(r.go&&typeof A!=='undefined'&&A[r.go.a]){A[r.go.a]({v:r.go.v});if(SEQ.phases){SEQ.i=Math.min(r.i,SEQ.phases.length-1);SEQ.end=Date.now()+Math.max(1000,r.rem);SEQ.from=Date.now();seqRender()}}
 else if(r.t&&r.t.rem>1000)startTimer(Math.ceil(r.t.rem/1000),r.t.next,{title:r.t.title,msg:r.t.msg,side:r.t.side})});
