'use strict';
// Portale comodati Magrini. I dati stanno solo su Supabase, protetti dal login: qui c'e' soltanto la pagina.
const VER='2026-12-27w',SB_URL='https://strpuvlrmjmasxtvppuj.supabase.co',SB_KEY='sb_publishable_d6jV8NZCL3Ds-bnfNlcCdQ__gPAMSb0',DOMINIO='comodati.magrinigelati.it';
const CDN='https://cdn.jsdelivr.net/npm/',PDFJS=CDN+'pdfjs-dist@3.11.174/legacy/build/',XLS=CDN+'xlsx@0.18.5/dist/xlsx.full.min.js',XLSB=CDN+'xlsx-js-style@1.2.0/dist/xlsx.bundle.js';   // XLSB: stessa libreria, ma scrive anche colori e bordi
const sb=supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],e=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const dt=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'';
const dto=d=>d?new Date(d).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(',',''):'';
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const nr=n=>Number(n).toLocaleString('it-IT'),bdg=(t,k='')=>`<span class="b ${k}">${t}</span>`;
const inp=(id,t,k='text',v='')=>`<div class="f"><label for="${id}">${t}</label><input type="${k}" id="${id}" value="${e(v)}" autocomplete="off"${k==='date'?' data-vuota':''}></div>`;
const opt=(o,v)=>Object.entries(o).map(([a,t])=>`<option value="${e(a)}" ${a===String(v)?'selected':''}>${e(t)}</option>`).join('');
const vuoto=t=>`<div class="list vuoto">${t}</div>`;

/* ---------- memoria del telefono (serve senza linea) ---------- */
const db=new Promise((ok,no)=>{const r=indexedDB.open('comodati',1);r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('coda',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const idb=(s,m,...a)=>db.then(d=>new Promise((ok,no)=>{const t=d.transaction(s,/^get/.test(m)?'readonly':'readwrite'),q=t.objectStore(s)[m](...a);t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error||q.error)}));
const tieni=(k,v)=>idb('kv','put',v,k).catch(()=>{}),prendi=k=>idb('kv','get',k).catch(()=>null);

/* ---------- stato ---------- */
let ME=null,D=null,CODA=[],RIC=[],EVASE=null,MIEI=[],RIT=null,ARC=null,UT=null,ANOM=null,IMP=null,OFF=false,letto=0;
let tab='',cl=null,form=null,q='',pv='',mostra=60,ok='',okT='g',sub='da',qa='',fs='da',ft='',fo='data',fr={},sto={},storichi={},vecchi={},vecC={},attAp=null,CON=new Map(),conAp=false,VEC=new Map(),vecOk=false,VTUT=new Set(),ri=0;
const RT={ritiro:'Ritiro da fare',riparazione:'Riparazione',sostituzione:'Sostituzione',consegna:'Consegna attrezzatura',nuovo:'Consegna a cliente nuovo',anomalia:'Anomalia da controllare'};
const TAB={autista:[['cerca','Clienti'],['rich','Richieste'],['usc','Movimenti'],['miei','I miei ritiri']],agente:[['cerca','I miei clienti'],['rich','Richieste'],['usc','Movimenti'],['ver','Da verificare']],
 admin:[['cerca','Clienti'],['rich','Richieste'],['usc','Movimenti'],['rit','Ritiri'],['ver','Da verificare'],['anom','Anomalie'],['mat','Banchi Ferrero'],['ut','Utenti'],['vis','Visibilità'],['file','File']]};
const RUOLI={admin:'Ufficio (amministratore)',autista:'Autista/Tecnico',agente:'Agente o padroncino'};
const ST={da_inserire:['Da inserire','o'],inserito:['Inserito in Mexal','g'],contabilizzato:['Inserito e verificato','g'],annullato:['Annullato','']};
const adm=()=>ME.ruolo==='admin',cli=c=>D.cli.get(c),cliR=c=>cli(c)||VEC.get(c);   // cliR: anche chi oggi non ha attrezzatura
const senzaRete=x=>!navigator.onLine||/fetch|network|load failed|timeout/i.test(String(x?.message||x));
async function rpc(f,a){const {data,error}=await sb.rpc(f,a);if(error)throw error;return data}
async function sel(p){const {data,error}=await p;if(error)throw error;return data}

/* ---------- accesso ---------- */
function schermo(id){for(const s of ['#s-login','#s-pass','#s-app'])$(s).hidden=s!==id;instAgg()}
$('#f-login').onsubmit=async v=>{v.preventDefault();const m=$('#l-msg');m.textContent='';if(!$('#l-user').value.trim()||!$('#l-pass').value)return m.textContent='Scrivi nome utente e password';
  const {error}=await sb.auth.signInWithPassword({email:$('#l-user').value.trim().toLowerCase()+'@'+DOMINIO,password:$('#l-pass').value});
  if(error)return m.textContent=/invalid/i.test(error.message)?'Nome utente o password non corretti':senzaRete(error)?'Manca la linea, riprova.':/ban/i.test(error.message)?'Accesso disattivato. Chiama l\'ufficio.':error.message;
  avvia()};
$('#f-pass').onsubmit=async v=>{v.preventDefault();const a=$('#p1').value,m=$('#p-msg');if(a.length<8)return m.textContent='Servono almeno 8 caratteri';if(a!==$('#p2').value)return m.textContent='Le due password non coincidono';
  const {error}=await sb.auth.updateUser({password:a});if(error)return m.textContent=/different/i.test(error.message)?'Scegli una password diversa da quella di prima':error.message;
  await sb.rpc('password_cambiata');$('#f-pass').reset();m.textContent='';avvia()};
$('#p-back').onclick=()=>schermo('#s-app');
$('#cambiapw').onclick=()=>{$('#menu').hidden=true;$('#p-back').hidden=false;schermo('#s-pass')};
$('#chi').onclick=()=>{const m=$('#menu');m.hidden=!m.hidden;$('#chi').setAttribute('aria-expanded',!m.hidden)};
$('#aggiorna').onclick=async()=>{$('#menu').hidden=true;await svuotaCoda();await carica();vai()};
$('#esci').onclick=async()=>{const n=CODA.length;if(n&&!await chiedi(`Hai ${n} invii ancora sul telefono. Restano salvati e partono quando rientri con questo utente. Esci lo stesso?`))return;
  await sb.auth.signOut({scope:'local'});for(const k of ['me','elenco','rich','miei','con','vec','mat'])await idb('kv','delete',k).catch(()=>{});location.reload()};
async function avvia(){
  let s=null;try{s=(await sb.auth.getSession()).data.session}catch(_){}
  const vecchio=await prendi('me');
  if(s){
    const {data:p,error}=await sb.from('profili').select('*').eq('id',s.user.id).maybeSingle();
    if(error&&vecchio?.id===s.user.id)ME=vecchio;
    else if(error){schermo('#s-login');return $('#l-msg').textContent=senzaRete(error)?'Manca la linea, riprova.':error.message}
    else if(!p||!p.attivo){await sb.auth.signOut({scope:'local'});schermo('#s-login');return $('#l-msg').textContent='Account non abilitato al portale comodati'}
    else ME=p;
  }else if(vecchio&&!navigator.onLine)ME=vecchio;
  else return schermo('#s-login');
  if(ME.cambio_password){$('#p-back').hidden=true;return schermo('#s-pass')}
  fo=ME.ruolo==='autista'?'zona':'data';tieni('me',ME);if(!TAB[ME.ruolo].some(t=>t[0]===tab))tab=TAB[ME.ruolo][0][0];
  $('#chi').textContent=ME.nome;schermo('#s-app');$('#m').innerHTML='<p class="nota">Carico i dati…</p>';
  CODA=(await idb('coda','getAll').catch(()=>[])).filter(x=>x.uid===ME.id);
  await svuotaCoda();await carica();vai();riprovaMail();caricaVec()}

/* ---------- dati ---------- */
async function carica(){
  try{
    const [ma,ve,el,ri,co,mi,rt]=await Promise.all([rpc('elenco_matricole').catch(x=>{if(senzaRete(x))throw x;return{}}),rpc('elenco_verifiche').catch(x=>{if(senzaRete(x))throw x;return{}}),rpc('elenco_comodati'),rpc('elenco_richieste'),rpc('elenco_contatti'),
      ME.ruolo==='autista'?sel(sb.from('ritiri').select(CAMPI).eq('autista',ME.id).order('ritirato_il',{ascending:false}).limit(100)):[],
      adm()?sel(sb.from('ritiri').select(CAMPI).eq('stato','da_inserire').order('ritirato_il',{ascending:false}).limit(1000)):null]);
    contatti(co);verifiche(ve);tieni('ver',ve);matricole(ma);tieni('mat',ma);RIC=ri;MIEI=mi;RIT=rt;ARC=EVASE=ANOM=IMP=US=UFF=null;storichi={};vecchi={};vecC={};IND=CERTI=NUOVI=COMP=null;OFF=false;letto=Date.now();monta(el);
    tieni('elenco',{uid:ME.id,el,il:letto});tieni('rich',ri);tieni('con',co);tieni('miei',mi);
  }catch(x){
    const c=await prendi('elenco');OFF=true;
    if(c?.uid===ME.id){letto=c.il;matricole(await prendi('mat')||{});monta(c.el);RIC=await prendi('rich')||[];contatti(await prendi('con')||[]);verifiche(await prendi('ver')||{});MIEI=await prendi('miei')||[];RIT=RIT||[]}
    else monta({clienti:[],righe:[],tipi:{}});
    if(!senzaRete(x)){ok='I dati non si sono caricati: '+e(x.message||x);okT='r'}
  }}
// clienti senza attrezzatura: servono solo per scegliere il cliente di una richiesta, si caricano a parte
async function caricaVec(){
  if(vecOk)return;let l;
  try{l=await rpc('clienti_tutti');vecOk=true;tieni('vec',{uid:ME.id,l})}catch(_){const c=await prendi('vec');l=c?.uid===ME.id?c.l:[]}
  VTUT=new Set(l.map(x=>x[0]));VEC=new Map();for(const x of l)if(!cli(x[0]))VEC.set(x[0],nuovoCli(x));
  if($('#rq')){rfil();rsel()}}
const CAMPI='id,autista,autista_nome,fonte,cod,ragione,localita,indirizzo,articolo,descrizione,quantita,matricole,accessori,note,foto,firma_nome,mail_cliente,mail_il,fuori_elenco,carta,ritirato_il,ricevuta_num,ricevuta_anno,stato,avviso,bolla,bolla_il,altre_bolle,inserito_il,contabilizzato_il';
const contatti=l=>{CON=new Map(l.map(([cod,...x])=>[cod,x.map(y=>y||'')]))};
// banchi da verificare: clienti con un banco ma senza fatturato ne' bolle recenti. L'ultimo esito vale, anche se e' ancora sul telefono
let VRF={da:new Set(),es:new Map()};
const EV={da:'Da verificare',ce:'C\'è ancora',non_ce:'Non c\'è più',chiuso:'Locale chiuso'},EVC={ce:'g',non_ce:'r',chiuso:'r'};
const verifiche=v=>{VRF={da:new Set(v.da||[]),es:new Map((v.esiti||[]).map(([c,...x])=>[c,x]))}};
const esitoV=c=>{const q=CODA.filter(x=>x.tipo==='verifica'&&x.p.cod===c.cod).at(-1);return q?[q.p.esito,q.p.nota,ME.nome,q.p.il]:VRF.es.get(c.cod)};
const statoV=c=>ME.ruolo==='autista'||!pezzi(c)?'':esitoV(c)?.[0]||(VRF.da.has(c.vero)?'da':'');
// segnalazioni per l'ufficio: in cima i banchi non trovati e le note mai aperte; "nuova" finche' non si apre il cliente
let segAp=false,LETTE=JSON.parse(localStorage.getItem('ver_viste')||'{}');
const nuovaV=c=>{const x=esitoV(c);return !!x&&adm()&&LETTE[c.cod]!==x[3]};
const segnala=c=>{const s=statoV(c),x=esitoV(c);return !!s&&!!x&&(s!=='ce'||!!x[1]&&nuovaV(c))};
const segnalati=()=>adm()?[...VRF.es.keys()].map(cli).filter(c=>c&&segnala(c)):[];
const recenti=(x,y)=>nuovaV(y)-nuovaV(x)||String(esitoV(y)?.[3]).localeCompare(String(esitoV(x)?.[3]));
// aiuto per l'ufficio: che errore puo' esserci. Solo con un indizio concreto (Alfonso: niente forzature), altrimenti niente; dal piu' sicuro: [grado 1-3, titolo, perche', cosa controllare]
function ipotesi(c,f){
  const S=[],ban=c.a.filter(a=>a.tipo!=='accessorio'&&resta(a)>0),B=f.bolle.filter(x=>!x[7]&&x[6]!=='accessorio'),gg=(a,b)=>Math.abs(new Date(a)-new Date(b))/864e5,n=l=>[...new Set(l)].map(x=>`<b>${e(x)}</b>`).join(', '),
    ult=art=>B.find(x=>x[3]===art&&x[1]==='C')?.[0]||'',bo=x=>x[2].split('/').slice(1).join('/'),t0=B[0]?.[0]||'';
  const par=d=>new Set(norm(d).split(/[^a-z0-9]+/).filter(w=>w.length>2&&!/^\d+$/.test(w)&&!/^(cof|csv|tbtp|epta|led|vetro|plus|neutro|cucina|cornetti|cons|conserv|conservatore|espos|esp|espositore|vetrina|armadio|forno|orzina|per|scorta|iarp|iar|isa|framec|mondial|ucinque|smeg|spm|bianco|nero|giallo|rosso|rossa|new|mod)$/.test(w))),
    simili=(x,y)=>{const p=par(y);return [...par(x)].some(w=>p.has(w))};
  for(const x of f.negativi){
    const g=ban.filter(a=>a.tipo===x[3]),st=g.find(a=>a.art===x[0]),sm=g.find(a=>simili(x[1],a.d)),a=st||sm||g.find(a=>resta(a)===-x[2])||g[0];if(!a)continue;
    if(st)S.push([3,'Stesso banco su due indirizzi',`${n([a.d])} risulta ${resta(a)} in ${e([a.ind||c.ind,a.loc||c.loc].filter(Boolean).join(', '))} e ${x[2]} ${x[4]?'in '+e(x[4]):'senza indirizzo'}.`,'Il reso sembra fatto sull\'indirizzo sbagliato: messi insieme, i due si annullano.']);
    else S.push([sm?3:g.length===1&&resta(a)===-x[2]?2:1,'Reso registrato con un altro codice',`In Mexal questo cliente ha ${x[2]} ${n([x[1]])}, che non torna, e risulta ancora ${n([a.d])}${sm?', che si chiama quasi uguale':', dello stesso tipo'}.`,'Guarda se il reso andava sul codice '+e(a.art)+' invece che su '+e(x[0])+'.'])}
  for(const x of f.bolle.filter(x=>x[7]&&ban.some(a=>a.art===x[3])))S.push([3,'Bolla con il magazzino sbagliato',`La bolla ${e(bo(x))} del ${dt(x[0])} (${n([x[4]])}) ha il magazzino sbagliato.`,'Correggi il magazzino della bolla in Mexal.']);
  for(const [cod,nome,ind,tl,ug,u,comp,neg] of f.altri){
    const an=ban.find(a=>neg.includes(a.art)),giu=an?` Su quel codice ${n([an.d])} è in negativo.`:'';
    const att=comp||u>='2025-01-01',dove=ind&&tl?'stesso indirizzo e stesso telefono':ind?'stesso indirizzo':'stesso telefono',vivo=(comp?'ha comprato nel 2025-26':'')+(u?`${comp?', ':''}ultima bolla del ${dt(u)}`:'');
    if(ug)S.push([an?3:ind&&tl?2:1,'Stesso cliente con due codici',`${n([nome])} c'è anche con il codice ${e(cod)}: ${dove}${vivo?', '+vivo:''}.${giu}`,`Guarda se il reso o il banco è finito sul codice ${e(cod)}.`]);
    else if(att||ind&&u&&u>t0)S.push([an?3:ind&&att?2:1,ind?'Cambio di gestione':'Stesso telefono, altro cliente',`Con lo ${dove} c'è ${n([nome])}, codice ${e(cod)}${vivo?': '+vivo:''}.${giu}`,'Il banco può essere rimasto lì, passato al nuovo cliente senza il giro in Mexal. Chiedi a loro.'])}
  for(const a of ban){
    const C=B.filter(x=>x[3]===a.art&&x[1]==='C');for(let i=0;i<C.length-1;i++)if(C[i][5]===C[i+1][5]&&C[i][2]!==C[i+1][2]&&gg(C[i][0],C[i+1][0])<=10&&!B.some(x=>x[3]===a.art&&x[1]==='R'&&x[0]>=C[i+1][0]&&x[0]<=C[i][0])){S.push([2,'Consegna registrata due volte',`${n([a.d])}: due bolle vicine, la ${e(bo(C[i+1]))} del ${dt(C[i+1][0])} e la ${e(bo(C[i]))} del ${dt(C[i][0])}.`,'Controlla se i banchi consegnati erano davvero due.']);break}
    const d0=ult(a.art),z=B.find(x=>x[1]==='C'&&x[6]===a.tipo&&x[3]!==a.art&&x[0]>d0&&simili(x[4],a.d)&&!B.some(y=>y[1]==='R'&&y[6]===a.tipo&&gg(y[0],x[0])<=20));
    if(z)S.push([1,'Sostituito senza registrare il ritiro',`Il ${dt(z[0])} è arrivato ${n([z[4]])}, dello stesso tipo, e in quei giorni non risulta nessun ritiro. ${n([a.d])} era già lì.`,`Chiedi se quel giorno è stato portato via il vecchio (bolla ${e(bo(z))}).`])}
  if(B[0]?.[1]==='R'){const g=B.filter(x=>x[0]===t0&&x[1]==='R'),r=ban.filter(a=>ult(a.art)<t0&&!g.some(x=>x[3]===a.art));if(r.length&&r.length<=2&&new Set(g.map(x=>x[3])).size>1)S.push([r.length===1&&new Set(g.map(x=>x[3])).size>2?2:1,'Ritiro registrato solo in parte',`Il ${dt(t0)} risulta ritirato ${n(g.map(x=>x[4]))}, ma non ${n(r.map(a=>a.d))}. Da allora nessun altro movimento.`,`Riguarda il foglio di quel ritiro (bolla ${e(bo(g[0]))}): forse manca una riga.`])}
  const v=new Set();return S.filter(x=>{const k=x[1]+x[2];return !v.has(k)&&v.add(k)}).sort((a,b)=>b[0]-a[0]).slice(0,4)}
const LIV=[,['Possibile',''],['Probabile','o'],['Quasi sicuro','r']],liv=x=>bdg(...LIV[x]);
let IND=null,indN=false,solIpo=false,ipoAp=null;
const ipoDi=c=>IND?.[c.vero]&&!c.div?IND[c.vero].s??=ipotesi(c,IND[c.vero]):[];
async function caricaInd(){if(!adm()||IND||indN||OFF)return;indN=true;try{IND=await rpc('indizi');if(tab==='ver'&&form===null)disegna()}catch(_){}indN=false}
const vIpo=c=>{const l=ipoDi(c);return !l.length?'':ipoAp===c.cod?`<div class="ipo"><b>${l.length>1?'Suggerimenti':'Suggerimento'}</b>${l.map(([g,t,p,q])=>`<div>${liv(g)} <b>${t}</b><p>${p}</p><p class="nota">${q}</p></div>`).join('')}<small>Sono ipotesi ricavate dalle bolle e da Mexal, non certezze.</small></div>`:'<button class="btn full" data-ipo>Suggerimento: cosa può essere successo</button>'};
function vVerifica(c){const s=statoV(c),x=esitoV(c);if(!s)return '';
  if(x&&nuovaV(c)){LETTE[c.cod]=x[3];localStorage.setItem('ver_viste',JSON.stringify(LETTE))}
  if(x&&!verAp)return `<div class="avv ${EVC[x[0]]}"><b>${EV[x[0]]}</b>, verificato da ${e(x[2])} il ${dto(x[3])}${x[1]?`<br>${e(x[1])}`:''}${adm()&&x[0]!=='ce'?'<br><small>Quando il reso è registrato in Mexal, il cliente esce da solo da questo elenco.</small>':''}<div class="az"><button class="btn" data-verapri>Cambia esito</button><button class="btn" data-verannulla>Rimetti in Da verificare</button></div></div>`;
  return `<div class="avv"><b>Banco da verificare</b><br>${x?'':'Dal 2025 non ci risultano acquisti, consegne o ritiri. '}Il banco è ancora qui?<input type="text" id="vnota" maxlength="300" placeholder="Nota (facoltativa)" aria-label="Nota" style="margin-top:8px"><div class="az"><button class="btn main" data-ver="ce">C'è ancora</button><button class="btn" data-ver="non_ce">Non c'è più</button><button class="btn" data-ver="chiuso">Locale chiuso</button></div></div>`}
// gruppi grandi (Conad, Ce.Di. Marche...): ogni punto vendita e' un cliente a parte, con chiave codice#indirizzo|localita'
let DIV=new Set();
const vero=c=>(c||'').split('#')[0];
function nuovoCli([cod,nome,ind,loc,prov,tel,ag]){const g=DIV.has(vero(cod)),n=g?nome.replace(/\s+SOCIETA'\s*COOP.*$/i,''):nome;
  return{cod,vero:vero(cod),div:g,nome:!g?nome:cod.includes('#')?`${n}, ${loc||ind}`:`${n}, punto vendita da definire`,ind,loc,prov,tel,ag,a:[],nas:[]}}
const sotto=c=>`${c.div&&c.ind?e(c.ind)+', ':''}${e(c.loc)}${c.prov?' ('+e(c.prov)+')':''}, cod. ${e(c.vero)}`;
function monta(el){
  DIV=new Set(el.divisi||[]);  const m=new Map();for(const x of el.clienti)m.set(x[0],nuovoCli(x));
  // ved=false: accessorio nascosto dall'ufficio, l'autista lo trova solo nella scheda di ritiro
  for(const [cod,fonte,art,d,tipo,q,rit,cons,ind,ved] of el.righe){const c=m.get(cod);if(c)(ved===false&&!adm()?c.nas:c.a).push({i:c.a.length,cod:c.vero,loc:c.div?c.loc:null,fonte,art,d,tipo,q,rit,cons,ind:ind||c.ind,alt:!!ind})}
  colloca([...m.values()]);
  for(const c of m.values())c.k=norm([c.vero,c.nome,c.ind,c.loc,c.tel,c.a.map(a=>a.art+' '+a.d+' '+(a.mat||[]).map(x=>x.m+' '+x.f).join(' ')).join(' ')].join(' '));
  D={cli:m,tipi:el.tipi||{},agg:el.aggiornato||{}}}
// matricole dei banchi Ferrero: ognuna va sulla riga del suo cliente, prima dove combacia l'indirizzo e poi dove c'e' posto. Comandano le giacenze
let MAT={art:new Set(),l:[]};
const matricole=v=>{MAT={art:new Set(v.articoli||[]),l:(v.righe||[]).map(([id,m,f,art,st,cod,ind,loc,dal,bolla,ctl,nota])=>({id,m,f:f||'',art,st,cod,ind,loc,dal,bolla,ctl,nota}))}};
function colloca(cc){
  const g=new Map(),add=(k,x)=>g.has(k)?g.get(k).push(x):g.set(k,[x]);
  for(const c of cc)for(const a of c.a){if(MAT.art.has(a.art)){a.mat=[];a.cl=c;add(a.cod+'|'+a.art,a)}}
  for(const x of MAT.l){x.a=null;if(x.st!=='cliente')continue;const r=g.get(x.cod+'|'+x.art);if(r)x.a=r.find(a=>a.ind===x.ind&&(a.loc===null||a.loc===x.loc)&&a.mat.length<a.q+a.cons-a.rit)||null;if(x.a)x.a.mat.push(x)}
  for(const x of MAT.l)if(x.st==='cliente'&&!x.a){const r=g.get(x.cod+'|'+x.art);if(r){x.a=r.find(a=>a.mat.length<a.q+a.cons-a.rit)||r[0];x.a.mat.push(x)}}}
const mancaM=a=>a.mat?Math.max(0,resta(a)-a.mat.length):0,troppeM=a=>a.mat?Math.max(0,a.mat.length-Math.max(0,resta(a))):0;
const inCoda=a=>CODA.filter(x=>x.tipo==='ritiro'&&vero(x.p.cod)===a.cod&&(a.loc===null||x.p.localita===a.loc)&&x.p.articolo===a.art&&x.p.fonte===a.fonte&&x.p.indirizzo===a.ind).reduce((s,x)=>s+x.p.quantita,0);
const resta=a=>a.q+a.cons-a.rit-inCoda(a);

/* ---------- invii: partono subito o restano sul telefono finche' torna la linea ---------- */
let giro=null;
const blob=async u=>(await fetch(u)).blob();
async function invia1(x){
  if(x.tipo==='ritiro'){
    const foto=[];
    for(const [i,f] of x.foto.entries()){const k=`${ME.id}/${x.id}/${i+1}.jpg`,{error}=await sb.storage.from('ritiri').upload(k,await blob(f),{contentType:'image/jpeg'});
      if(error&&!/exist|duplicate/i.test(error.message))throw error;foto.push(k)}
    const p={...x.p,foto};
    try{await rpc('registra_ritiro',{p})}catch(er){if(!/fuori elenco/i.test(er.message))throw er;await rpc('registra_ritiro',{p:{...p,articolo:null}})}
  }else if(x.tipo==='verifica')await rpc('segna_verifica',{p:x.p});else await rpc('invia_richiesta',{p:x.p});
  await idb('coda','delete',x.id);CODA=CODA.filter(c=>c.id!==x.id);
  if(x.tipo!=='verifica'&&(x.tipo!=='ritiro'||x.p.mail_cliente)){ult={id:x.id,tipo:x.tipo,a:x.p.mail_cliente||UFFICIO};mail(x.tipo,x.id)}}
// un giro alla volta: chi arriva mentre si sta gia' inviando entra nello stesso giro
function svuotaCoda(){return giro||(giro=inviaTutti().finally(()=>giro=null))}
async function inviaTutti(){
  if(!CODA.length||!navigator.onLine)return 0;let n=0;const visti=new Set();
  for(let x;x=CODA.find(c=>!visti.has(c.id));){visti.add(x.id);try{await invia1(x);n++}catch(er){if(senzaRete(er))break;x.errore=er.message;await idb('coda','put',x).catch(()=>{})}}
  return n}
async function manda(x){x.uid=ME.id;await idb('coda','put',x);CODA.push(x);await svuotaCoda();const r=CODA.find(c=>c.id===x.id);if(!r)await carica();return r?(r.errore?'errore':'linea'):'ok'}
// POSTA: esito della mail in questa sessione (invio, ok, ko). Vale piu' di mail_il, che il server riempie gia' mentre sta spedendo
const POSTA={},INVII={},UFFICIO='info@magrinigelati.it';let ult=null;
const mail=(tipo,id)=>INVII[id]||(INVII[id]=(async()=>{POSTA[id]='invio';aggPosta(id);let va=false;
  try{const {data,error}=await sb.functions.invoke('mail-comodati',{body:{tipo,id}});va=!error&&!!data?.inviata}catch(_){}
  POSTA[id]=va?'ok':'ko';INVII[id]=null;aggPosta(id);return va})());
const statoMail=r=>POSTA[r.id]||(r.mail_il?'ok':'ko');
const txtMail=(id,tipo,a,st)=>st==='ok'?`<b style="color:var(--green)">✓ Mail inviata</b> a ${e(a)}`:st==='invio'?`Mail in partenza per ${e(a)}…`:`<b style="color:var(--red)">Mail non partita</b> verso ${e(a)}<br><button class="btn" data-rimail="${id}" data-tipo="${tipo}">Riprova a inviare la mail</button>`;
const posta=(r,tipo,a)=>`<span data-posta="${r.id}" data-tipo="${tipo}" data-a="${e(a)}">${txtMail(r.id,tipo,a,statoMail(r))}</span>`;
function avvPosta(){if(!ult||cl||form!==null||tab!==(ult.tipo==='ritiro'?'miei':'rich'))return '';const st=POSTA[ult.id],m=ult.tipo==='ritiro';
  return `<div class="avv ${{ok:'g',ko:'r'}[st]||''}" id="posta" role="status">${txtMail(ult.id,ult.tipo,ult.a,st)}${st==='ko'?`<br><small>${m?'Il ritiro è comunque registrato: non rifarlo':'La richiesta è comunque registrata: non rifarla'}.</small>`:''}</div>`}
// cambia solo le scritte della mail, senza ridisegnare la pagina sotto le dita
function aggPosta(id){for(const s of $$(`[data-posta="${id}"]`))s.innerHTML=txtMail(id,s.dataset.tipo,s.dataset.a,POSTA[id]);if(ult?.id===id&&$('#posta'))$('#posta').outerHTML=avvPosta()}
// la mail e' partita solo se mail_il e' pieno: se il server di posta non rispondeva si riprova alla prossima apertura
function riprovaMail(){if(OFF)return;for(const r of MIEI)if(r.mail_cliente&&statoMail(r)==='ko')mail('ritiro',r.id);for(const r of RIC)if(statoMail(r)==='ko'&&(adm()||r.utente_nome===ME.nome))mail('richiesta',r.id)}
addEventListener('online',async()=>{if(!ME)return;const n=await svuotaCoda();await carica();if(n){ok=`Linea tornata: ${n} ${n===1?'invio partito':'invii partiti'}.`;okT='g'}if(libero())disegna();else linea()});
// si ridisegna da solo soltanto se nessuno sta scrivendo o compilando qualcosa
const libero=()=>form===null&&!pre&&!fu&&!conAp&&!pwNuova&&!document.activeElement?.matches('input,textarea')&&!document.querySelector('.tn-p,.tn-f');
addEventListener('offline',()=>{if(ME)linea()});
document.addEventListener('visibilitychange',async()=>{if(document.hidden||!ME||!libero()||Date.now()-letto<6e5||!navigator.onLine)return;await svuotaCoda();await carica();if(libero())disegna()});

/* ---------- clienti ---------- */
const pezzi=c=>c.a.filter(a=>a.tipo!=='accessorio').reduce((s,a)=>s+Math.max(0,resta(a)),0);
const FL0={ag:'',loc:'',tipo:'',art:'',seg:''};let verAp=false,FL={...FL0},flAp=null;
const flA=()=>!!(FL.tipo||FL.art||FL.seg),passaA=a=>{const r=resta(a);return (!FL.tipo||a.tipo===FL.tipo)&&(!FL.art||a.art===FL.art)&&(FL.seg==='neg'?r<0:FL.seg==='pos'?r>0&&(a.tipo!=='accessorio'||FL.tipo||FL.art):r!==0)};
const pezziF=c=>flA()?c.a.filter(passaA).reduce((s,a)=>s+(FL.seg==='neg'?resta(a):Math.max(0,resta(a))),0):pezzi(c);
function vFiltri(tutti){
  const uni=f=>[...new Set(tutti.map(f).filter(Boolean))].sort((x,y)=>x.localeCompare(y)),opz=(l,v)=>l.map(([k,t])=>`<option value="${e(k)}" ${k===v?'selected':''}>${e(t)}</option>`).join('');
  const una=(id,et,vuota,l,v)=>`<div><label for="${id}">${et}</label><select id="${id}"><option value="">${vuota}</option>${opz(l,v)}</select></div>`;
  const ag=uni(c=>c.ag),loc=[...new Set(tutti.filter(c=>!pv||c.prov===pv).map(c=>c.loc).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
  const tp=new Set(),mo=new Map();for(const c of tutti)for(const a of c.a){tp.add(a.tipo);if(!FL.tipo||a.tipo===FL.tipo)mo.set(a.art,a.d)}
  return `<div class="card filtri">${adm()&&ag.length>1?una('fl_ag','Agente','Tutti',ag.map(x=>[x,x]),FL.ag):''}${una('pv','Provincia','Tutte',uni(c=>c.prov).map(x=>[x,x]),pv)}${una('fl_loc','Località','Tutte',loc.map(x=>[x,x]),FL.loc)}
  ${una('fl_tipo','Tipo di attrezzatura','Tutti',Object.entries(D.tipi).filter(([k])=>tp.has(k)),FL.tipo)}${una('fl_art','Modello','Tutti',[...mo].sort((x,y)=>x[1].localeCompare(y[1])).map(([k,d])=>[k,d+' ('+k+')']),FL.art)}
  ${una('fl_seg','Quantità','Tutte',[['pos','Solo chi ha attrezzatura'],...(adm()?[['neg','Solo negative (errori)']]:[])],FL.seg)}</div>`}
function vCerca(){
  const k=norm(q).trim().split(/\s+/).filter(Boolean),tutti=[...D.cli.values()],l=tutti.filter(c=>(!pv||c.prov===pv)&&(!FL.ag||c.ag===FL.ag)&&(!FL.loc||c.loc===FL.loc)&&(!flA()||c.a.some(passaA))&&k.every(x=>c.k.includes(x)));
  const nf=[pv,...Object.values(FL)].filter(Boolean).length;if(flAp===null)flAp=adm()&&innerWidth>700;
  return vComp()+`<div><input type="search" id="q" value="${e(q)}" placeholder="Cliente, codice, paese o modello" aria-label="Cerca"></div>
  <div class="az"><button class="btn" data-fl="apri" aria-expanded="${flAp}">${flAp?'Chiudi i filtri':'Filtri'}${nf?` <span class="n">${nf}</span>`:''}</button>${nf||q?'<button class="btn" data-fl="via">Togli i filtri</button>':''}</div>${flAp?vFiltri(tutti):''}
  <p class="nota"><b>${nr(l.length)} client${l.length===1?'e':'i'}, ${nr(l.reduce((s,c)=>s+pezziF(c),0))} pezzi</b>${flA()?'':' (accessori esclusi)'}${D.agg.generale?', dati Mexal del '+dt(D.agg.generale):''}${D.agg.ferrero?', Ferrero del '+dt(D.agg.ferrero):''}</p>
  ${l.length?`<div class="list">${l.slice(0,mostra).map(c=>`<button class="row" data-cl="${e(c.cod)}"><span class="t"><b>${e(c.nome)}</b><small>${sotto(c)}</small></span>${bdg(pezziF(c)+' pz')}</button>`).join('')}</div>`:vuoto(D.cli.size?'Nessun cliente trovato':'Non ci sono ancora dati')}
  ${l.length>mostra?'<button class="btn full" data-altri>Mostra altri</button>':''}
  ${ME.ruolo==='autista'?'<button class="btn full" data-form="fuori">Ritiro presso un cliente non in elenco</button>':''}`}
// menu "Da verificare": agenti, padroncini e ufficio. In Clienti non se ne vede traccia
let vq='',vs='da',VF={ag:'',prov:'',loc:''},vfAp=false;
// errori certi: consegne e ritiri che ci sono nelle bolle ma non nelle quantita' di Mexal, bolle col magazzino sbagliato. Solo ufficio
let CERTI=null,cerAp=false;
function vCerti(){
  if(!adm())return '';
  if(!CERTI){CERTI=[];rpc('errori_certi').then(x=>{CERTI=x.sort((a,b)=>/^conta/.test(a.cosa)-/^conta/.test(b.cosa));if(tab==='ver'&&!cl)disegna()}).catch(()=>{CERTI=null})}
  if(!CERTI.length)return '';
  const nb=x=>`Bolla ${e(x.bolla.split('/').slice(1).join('/'))} del ${dt(x.data)}`,Q=x=>x.res>0?` Mexal segna ancora ${x.res===1?"1 pezzo":nr(x.res)+" pezzi"}.`:'';
  // magazzino scritto per esteso: quello della bolla e quello giusto (Ferrero 24 e 25)
  const giusto=(x,R)=>{const f=[x.da,x.al].some(m=>m==='24'||m==='25'),l=f?[24,25]:[1,3];return R?`dal ${l[1]} al ${l[0]}`:`dal ${l[0]} al ${l[1]}`};
  const mag=(x,R)=>`<b class="er">${x.da&&x.al?'Magazzino sbagliato':'Magazzino mancante'}</b>${nb(x)}: ${R?'il ritiro':'la consegna'} ${x.da&&x.al?`è dal ${e(x.da)} al ${e(x.al)}`:x.da?`parte dal ${e(x.da)} ma non c'è il magazzino di arrivo`:'non ha nessun magazzino'}, deve essere ${giusto(x,R)}.`;
  const testo=x=>x.cosa==='ritiro'?mag(x,1)+Q(x):x.cosa==='consegna'?mag(x)+` Al cliente ${x.q===1?'manca 1 pezzo':`mancano ${nr(x.q)} pezzi`}.`
    :x.cosa==='conta'?`<b class="er">Ritiro non scalato</b>${nb(x)}: il magazzino è giusto${x.da&&x.al?` (dal ${e(x.da)} al ${e(x.al)})`:''}, ma ${x.nb===1?'Mexal non ha tolto il pezzo':`nelle bolle i ritirati sono ${x.q} e in Mexal ${x.resa}`}.${x.doppia?' Risulta invece una consegna in più.':''}${Q(x)}`
    :`<b class="er">Consegna non contata</b>${nb(x)}: il magazzino è giusto${x.da&&x.al?` (dal ${e(x.da)} al ${e(x.al)})`:''}, ma ${x.nb===1?'Mexal non ha aggiunto il pezzo':`nelle bolle i consegnati sono ${x.q} e in Mexal ${x.resa}`}.`;
  const riga=x=>{const l=[...D.cli.values()].filter(c=>c.vero===x.cod),h=l.length>1?l.filter(c=>c.a.some(a=>a.art===x.art&&a.q>0)):l,c=!/^cons|contac/.test(x.cosa)||l.length===1?h.length===1?h[0]:null:null,t=`<span class="t"><b>${e(c?.nome||x.nome||'Cliente')}</b><small>${c?sotto(c):'cod. '+e(x.cod)+(h.length>1?', punto vendita da capire':'')}</small><small class="nt"><b>${e(x.d)}</b></small><small>${testo(x)}</small></span>`;return c?`<button class="row" data-cl="${e(c.cod)}">${t}</button>`:`<div class="row">${t}</div>`};
  return `<div class="sez">Errori certi, da correggere in Mexal (${nr(CERTI.length)})</div><div class="list">${CERTI.slice(0,cerAp?1e4:3).map(riga).join('')}</div>${CERTI.length>3?`<button class="btn full" data-cerap>${cerAp?'Mostrane solo 3':'Vedi tutti'}</button>`:''}`}
function vVer(){
  caricaInd();
  const k=norm(vq).trim().split(/\s+/).filter(Boolean),g=c=>{const s=statoV(c);return s==='chiuso'?'non_ce':s},tutti=[...D.cli.values()].filter(g),n=x=>tutti.filter(c=>g(c)===x).length,di=tutti.filter(c=>g(c)===vs);
  const uni=(l,f)=>Object.fromEntries([...new Set(l.map(f).filter(Boolean))].sort((x,y)=>x.localeCompare(y)).map(x=>[x,x])),una=(id,et,vuota,l,v)=>`<div><label for="${id}">${et}</label><select id="${id}">${opt({'':vuota,...l,...v?{[v]:v}:{}},v)}</select></div>`;
  const fil=c=>(!VF.ag||c.ag===VF.ag)&&(!VF.prov||c.prov===VF.prov)&&(!VF.loc||c.loc===VF.loc)&&k.every(x=>c.k.includes(x)),ni=di.filter(c=>ipoDi(c).length).length,l=di.filter(c=>fil(c)&&(!solIpo||!ni||ipoDi(c).length)).sort((x,y)=>(solIpo&&ni?ipoDi(y)[0][0]-ipoDi(x)[0][0]||ipoDi(y).length-ipoDi(x).length:adm()&&vs!=='da'?recenti(x,y):0)||x.loc.localeCompare(y.loc)||x.nome.localeCompare(y.nome)),su=vs==='da'?segnalati().sort(recenti):[],nf=Object.values(VF).filter(Boolean).length;
  const riga=c=>{const x=esitoV(c),nu=nuovaV(c);return `<button class="row${nu?' nuova':''}" data-cl="${e(c.cod)}"><span class="t"><b>${e(c.nome)}</b><small>${sotto(c)}</small>${x?`<small>${nu?bdg('Nuova','o')+' ':''}${EV[x[0]]}, ${e(x[2])} ${dto(x[3])}</small>${x[1]?`<small class="nt">${e(x[1])}</small>`:''}`:''}${ipoDi(c).length?`<small class="sug">${liv(ipoDi(c)[0][0])} ${ipoDi(c)[0][1]}</small>`:''}</span>${bdg(pezzi(c)+' pz')}</button>`};
  return `<div class="kpi tre">${[['da','Da verificare'],['ce','C\'è ancora'],['non_ce','Non trovati']].map(([s,t])=>`<button data-vs="${s}" aria-pressed="${vs===s}"><b>${nr(n(s))}</b>${t}</button>`).join('')}</div>
  ${vs==='da'?vCerti():''}
  ${su.length?`<div class="sez">Segnalazioni da controllare (${nr(su.length)})</div><div class="list">${su.slice(0,segAp?1e4:5).map(riga).join('')}</div>${su.length>5?`<button class="btn full" data-segap>${segAp?'Mostrane solo 5':'Vedi tutte'}</button>`:''}`:''}${su.length||vs==='da'&&adm()&&CERTI?.length?'<div class="sez">Ancora da verificare</div>':''}
  <p class="nota">${{da:'Hanno un banco, ma dal 2025 non ci risultano acquisti, consegne o ritiri. Apri il cliente e segna se il banco c\'è ancora.',ce:'Il banco è stato visto dal cliente.',non_ce:'Il banco non c\'è più o il locale è chiuso. Quando il reso è in Mexal, il cliente esce da solo da qui.'}[vs]}</p>
  <input type="search" id="vq" value="${e(vq)}" placeholder="Cliente, codice, paese o modello" aria-label="Cerca tra i banchi da verificare">
  <div class="az"><button class="btn" data-vfil aria-expanded="${vfAp}">${vfAp?'Chiudi i filtri':'Filtri'}${nf?` <span class="n">${nf}</span>`:''}</button>${nf||vq?'<button class="btn" data-vniente>Togli i filtri</button>':''}</div>${vfAp?`<div class="card filtri" style="margin-top:10px">${adm()?una('vf_ag','Agente','Tutti',uni(di,c=>c.ag),VF.ag):''}${una('vf_prov','Provincia','Tutte',uni(di,c=>c.prov),VF.prov)}${una('vf_loc','Località','Tutte',uni(di.filter(c=>!VF.prov||c.prov===VF.prov),c=>c.loc),VF.loc)}</div>`:''}
  ${ni?`<button class="btn${solIpo?' main':''}" data-solipo aria-pressed="${solIpo}">${solIpo?'Mostra tutti':`Solo con un suggerimento (${nr(ni)})`}</button>`:''}
  ${solIpo&&ni?`<p class="nota">Dal più sicuro al meno sicuro: ${[3,2,1].map(g=>nr(l.filter(c=>ipoDi(c)[0][0]===g).length)+' '+['','possibili','probabili','quasi sicuri'][g]).join(', ')}.</p>`:''}
  <p class="nota"><b>${nr(l.length)} client${l.length===1?'e':'i'}, ${nr(l.reduce((t,c)=>t+pezzi(c),0))} pezzi</b> (accessori esclusi)</p>
  ${l.length?`<div class="list">${l.slice(0,mostra).map(riga).join('')}</div>`:vuoto(vs==='da'&&!di.length?'Nessun banco da verificare':'Nessun cliente trovato')}
  ${l.length>mostra?'<button class="btn full" data-altri>Mostra altri</button>':''}`}
// quando e' stata consegnata un'attrezzatura: si legge dalle bolle toccando la riga (non per i gruppi, le bolle non dicono il punto vendita)
async function vecchio(cod){cod=vero(cod);return vecC[cod]??=await rpc('storico_vecchio',{p_cod:cod})}
async function quando(i){
  const c=cli(cl),a=c?.a.find(x=>x.i===i),el=$(`[data-quando="${i}"]`);if(!a||!el)return;el.hidden=false;el.innerHTML='<small>Cerco le bolle…</small>';
  let l,v;try{[l,v]=await Promise.all([storico(c.cod),vecchio(c.cod)])}catch(_){if(attAp===i&&el.isConnected)el.innerHTML='<small>Le date si vedono solo con la linea.</small>';return}
  if(attAp!==i||!el.isConnected)return;
  const m=[...l,...v.righe.filter(y=>!l.some(z=>z[2]===y[2]))].filter(x=>x[3]===a.art),da=v.pronto?'2017':'maggio 2025';
  const qui=c.a.filter(x=>x.art===a.art).reduce((t,x)=>t+resta(x)+x.rit+inCoda(x),0),pr=Math.min(qui,qui-m.reduce((t,x)=>t+(x[1]==='R'?-x[5]:+x[5]),0));
  el.innerHTML=m.map(x=>`<small>${bdg(x[1]==='R'?'Ritirato':'Consegnato',x[1]==='R'?'':'g')} il ${dt(x[0])}${x[5]>1?', '+x[5]+' pezzi':''}, bolla ${e(x[2].split('/').slice(1).join('/'))}</small>`).join('')
   +(!m.length?`<small>Nessuna consegna ${da==='2017'?'dal 2017':'da '+da} a oggi: è qui da prima.</small>`:pr>0?`<small>${pr===1?'1 pezzo risulta arrivato':pr+' pezzi risultano arrivati'} prima ${da==='2017'?'del 2017':'di '+da}.</small>`:'')}
function apriAtt(t){const i=+t.dataset.att,ap=attAp===i;for(const x of $$('[data-att]')){x.setAttribute('aria-expanded','false');x.querySelector('.qd').hidden=true}attAp=ap?null:i;if(!ap){t.setAttribute('aria-expanded','true');quando(i)}}
const puoM=()=>adm()||ME.ruolo==='autista',nomeM=x=>`<span class="mt">${e(x.m)}</span>${x.f?', '+e(x.f):''}`;
function vMatA(a){if(!a.mat)return '';const n=mancaM(a);
  return a.mat.map(x=>`<small>Matricola ${nomeM(x)}${x.ctl?' '+bdg('Da controllare','o'):''}${adm()?` <button class="lk" data-medit="${x.id}">Modifica</button>`:''}</small>`).join('')
   +(troppeM(a)?`<small class="er">${a.mat.length} matricole per ${Math.max(0,resta(a))} banch${resta(a)===1?'o':'i'}: una è rientrata</small>`:'')
   +(n?`<small class="ma">${n===1?'Matricola mancante':n+' matricole mancanti'}</small>${puoM()&&!OFF?`<button class="btn mb" data-mnew="${a.i}">Inserisci la matricola</button>`:''}`:'')}
function rigaAtt(a){const w=a.rit+inCoda(a),re=resta(a),k=!cli(cl)?.div,ap=k&&attAp===a.i;
  return `<div class="row"><span class="q" ${re<0?'style="color:var(--red)"':''}>${re}</span><span class="t"${k?` role="button" tabindex="0" data-att="${a.i}" aria-expanded="${ap}"`:''}><b>${e(a.d)}</b><small>${e(D.tipi[a.tipo]||a.tipo)}, ${e(a.art)}${a.fonte==='ferrero'?', proprietà Ferrero':''}</small>${a.alt?`<small>presso ${e(a.ind)}</small>`:''}
  ${w?`<small>${w} già ritirat${w>1?'i':'o'}, ancora da scaricare in Mexal</small>`:''}${a.cons>0?`<small>${a.cons} consegnat${a.cons>1?'i':'o'} da poco, non ancora nel file Mexal</small>`:a.cons<0?`<small>${-a.cons} res${a.cons<-1?'i':'o'} con bolla, non ancora nel file Mexal</small>`:''}${a.q<0?'<small>quantità negativa: errore in Mexal</small>':''}${vMatA(a)}${k?`<span class="qd" data-quando="${a.i}"${ap?'':' hidden'}></span>`:''}</span>
  ${ME.ruolo==='autista'&&a.tipo!=='accessorio'?(re>0?`<button class="btn main" data-form="${a.i}">Ritira</button>`:bdg('Già ritirato','o')):a.fonte==='ferrero'?bdg('Ferrero'):''}</div>`}
function vCliente(){
  const c=cli(cl);if(!c)return vuoto('Cliente non più in elenco');const pri=c.a.filter(a=>a.tipo!=='accessorio'),acc=c.a.filter(a=>a.tipo==='accessorio'),k=CON.get(c.cod)||['','','','',''];
  return `<button class="btn" data-back>Torna all'elenco</button>
  <div class="card" style="margin-top:10px"><h3>${e(c.nome)}</h3><dl class="kv"><dt>Codice</dt><dd>${e(c.vero)}</dd><dt>Indirizzo</dt><dd>${c.ind||c.loc?`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.ind+', '+c.loc+' '+c.prov)}" target="_blank" rel="noopener">${e([c.ind,c.loc].filter(Boolean).join(', '))}${c.prov?' ('+e(c.prov)+')':''}</a>`:'arriva col prossimo file generale'}</dd>
  ${k[4]?`<dt>Il banco è in</dt><dd><b>${e(k[4])}</b></dd>`:''}<dt>Telefono</dt><dd>${c.tel?`<a href="tel:${e(c.tel.replace(/[^\d+]/g,''))}">${e(c.tel)}</a>`:'manca in Mexal'}</dd><dt>Agente</dt><dd>${e(c.ag)}</dd>${k[1]||k[0]?`<dt>Cellulare</dt><dd>${k[1]?tel(k[1]):''} ${e(k[0])}</dd>`:''}${k[2]?`<dt>Orari</dt><dd>${e(k[2])}</dd>`:''}${k[3]?`<dt>Chiuso</dt><dd>${e(k[3])}${chiuso(k[3])?' '+bdg('Oggi chiuso','r'):''}</dd>`:''}</dl>${k[4]?portami(k[4]):portami(c.ind,c.loc,c.prov)}
  ${conAp?`${campiCon(k,c)}<div class="az"><button class="btn main" data-consalva>Salva</button><button class="btn" data-con>Annulla</button></div>`:`<button class="btn" data-con>${k.some(Boolean)?'Modifica':'Aggiungi'} orari, cellulare e luogo</button>`}</div>
  ${RIC.filter(x=>x.cod===c.cod).map(x=>`<div class="avv"><b>${RT[x.tipo]}</b> ${bdgFase(x)}${x.attrezzature.length?': '+e(x.attrezzature.join(', ')):''}${subitoR(x)?', <b>il prima possibile</b>':''}${x.dal_il&&!x.fatta_il?', <b>non prima del '+dt(x.dal_il)+'</b>':''}${x.per_il?', per il '+dt(x.per_il):''}${x.note?`<br>${e(x.note)}`:''}</div>`).join('')}
  ${tab==='ver'?vVerifica(c):''}${tab==='ver'&&adm()&&statoV(c)?`<div id="ipo">${vIpo(c)}</div>`:''}
  <div class="sez">Attrezzature in comodato</div>
  ${pri.length?`<div class="list">${pri.map(rigaAtt).join('')}</div>`:vuoto('Nessuna attrezzatura in comodato')}
  ${acc.length?`<details><summary>Accessori (${acc.length})</summary><div class="list">${acc.map(rigaAtt).join('')}</div></details>`:''}
  ${ME.ruolo==='autista'?'<button class="btn full" data-form="extra">Ritira un banco che non è in elenco</button>':''}
  <button class="btn ${ME.ruolo==='agente'?'main ':''}full" data-form="rich">Nuova richiesta per questo cliente</button><div id="sto" style="margin-top:14px"></div>`}
async function storico(cod){cod=vero(cod);if(storichi[cod])return storichi[cod];return storichi[cod]=await rpc('storico_cliente',{p_cod:cod})}
// righe dello storico raggruppate per anno
const perAnno=l=>[...new Set(l.map(x=>x[0].slice(0,4)))].map((a,i)=>`<details ${i?'':'open'}><summary>${a}</summary><dl class="kv">${l.filter(x=>x[0].startsWith(a)).map(x=>`<dt>${dt(x[0]).slice(0,5)}</dt><dd>${bdg(x[1]==='R'?'Ritirato':'Consegnato',x[1]==='R'?'':'g')} ${x[5]} ${e(x[4])}<small style="display:block;color:var(--muted);font-weight:400">bolla ${e(x[2].split('/').slice(1).join('/'))}</small></dd>`).join('')}</dl></details>`).join('');
// movimentazioni dal 2017 a oggi: le vecchie si leggono solo quando si preme il pulsante e si uniscono alle recenti
const VEDIV='Vedi le movimentazioni precedenti<br>dal 2017 a oggi';
function vSto(l){const x=vecchi[cl],r=x?.pronto?[...l,...x.righe.filter(y=>!l.some(z=>z[2]===y[2]))]:l,c=(t,h)=>`<div class="card"><h3>${t}</h3>${h}</div>`;
  $('#sto').innerHTML=x?.pronto?c('Movimentazioni dal 2017 a oggi',r.length?perAnno(r):`<p class="nota">Nessuna consegna e nessun ritiro dal 2017.${cli(cl).a.some(a=>resta(a)>0)?' Quello che risulta qui è arrivato prima.':''}</p>`)
   :(l.length?c('Storico consegne e ritiri',perAnno(l)):'')+(x?'<p class="nota">Le movimentazioni precedenti non sono ancora state caricate.</p>':`<button class="btn full" data-vecchie>${VEDIV}</button>`)}
async function vStorico(){
  const cod=cl;let l;try{l=await storico(cod)}catch(x){if(cl===cod&&$('#sto'))$('#sto').innerHTML='<p class="nota">Lo storico si vede solo con la linea.</p>';return}
  if(cl!==cod||!$('#sto'))return;
  vSto(l)}
// attrezzatura rientrata negli ultimi 14 mesi e non riconsegnata: e' quella della stagione scorsa
function annoScorso(l){const da=iso(new Date(Date.now()-425*864e5)),m=new Map();
  for(const x of [...l].reverse()){if(x[0]<da||x[6]==='accessorio')continue;const v=m.get(x[3])||{d:x[4],n:0};v.n=x[1]==='R'?v.n+x[5]:Math.max(0,v.n-x[5]);v.d=x[4];m.set(x[3],v)}
  return [...m.values()].filter(v=>v.n>0).map(v=>v.n>1?`${v.n} x ${v.d}`:v.d)}

/* ---------- ritiro ---------- */
let foto=[],rifirma=false,fc=null,fa=null;                         // cliente e banco fissati quando si apre il modulo
function vRitiro(){
  const c=fc,a=fa,max=a?resta(a):1,acc=c?[...c.a,...c.nas].filter(x=>x.tipo==='accessorio'&&resta(x)>0):[];
  return `<button class="btn" data-annulla>Annulla</button><div class="card" style="margin-top:10px"><h3>${a?'Ritiro '+e(a.d):'Ritiro fuori elenco'}</h3><p class="nota">${c?e(c.nome)+', '+e(a?a.ind+' ':'')+e(c.loc):'Cliente non presente nel file di Mexal'}</p>
  ${c?'':inp('cnome','Nome del locale')+inp('cloc','Paese')}${a?'':inp('cdesc','Modello o descrizione del banco')}
  ${max>1?`<div class="f"><label for="cq">Quanti ne ritiri</label><select id="cq">${Array.from({length:Math.min(max,50)},(_,i)=>`<option>${i+1}</option>`).join('')}</select></div>`:''}
  <div id="mats"></div>
  <div class="f"><span class="l">Foto del banco</span><div class="foto"><label class="btn">Scatta o scegli la foto<input type="file" accept="image/*" id="ffoto" multiple hidden></label><span id="vfoto" class="foto"></span></div></div>
  ${acc.length?`<div class="f"><span class="l">Accessori ritirati (facoltativo)</span>${acc.map(x=>`<label class="sp"><input type="checkbox" data-acc="${e(x.d)}"> ${e(x.d)}, ne ha ${resta(x)}</label>`).join('')}</div>`:''}
  <div class="f"><label for="note">Nota (facoltativa)</label><textarea id="note" rows="2" placeholder="Stato del banco o altro"></textarea></div>
  ${inp('fnome','Chi firma per il cliente (nome e cognome)')}
  <div class="f"><span class="l">Firma del cliente</span><canvas id="firma"></canvas><div class="az"><button class="btn" type="button" id="puli">Cancella firma</button><label class="sp"><input type="checkbox" id="nofirma"> Nessuno può firmare</label></div></div>
  <div class="f" id="miaf"></div>
  ${inp('cmail','Mail del cliente per la ricevuta (facoltativa)','email')}<p class="nota">Riceve la ricevuta in PDF, con la foto e le due firme.</p>
  ${c?RIC.filter(x=>x.cod===c.cod&&!x.fatta_il&&['ritiro','sostituzione'].includes(x.tipo)&&(!x.presa_nome||x.presa_mia)).map(x=>`<div class="avv g"><b>${RT[x.tipo]}</b> chiesto da ${e(x.utente_nome)}: ${e(x.attrezzature.join(', '))}<label class="sp"><input type="checkbox" data-rfat="${x.id}" ${x.tipo==='ritiro'&&x.attrezzature.length===1&&(!a||x.attrezzature[0]===a.d)?'checked':''}> Con questo ritiro la richiesta è completa</label></div>`).join(''):''}
  <p class="err" id="err" role="alert"></p><button class="btn main full" id="inviaR">Conferma il ritiro</button></div>`}
function mats(){const n=+($('#cq')?.value||1),p=$$('#mats input[type=text]').map(x=>x.value);$('#mats').innerHTML=Array.from({length:n},(_,i)=>`<div class="f"><label for="mat${i}">Matricola${n>1?' del banco '+(i+1):''}</label><input type="text" id="mat${i}" autocapitalize="characters" autocomplete="off" value="${e(p[i]||'')}">${fa?.mat?.length?`<div class="az" style="margin:6px 0 0"><small class="nota" style="margin:0">Qui ci risulta:</small>${fa.mat.map(x=>`<button type="button" class="btn" data-mset="${i}" data-v="${e(x.m)}">${e(x.m)}</button>`).join('')}</div>`:''}<label class="sp"><input type="checkbox" id="ill${i}"> Illeggibile o mancante</label></div>`).join('')}
// riquadro dove si firma col dito: data-ok vale 1 quando c'e' un segno
function tela(c,puli){const x=c.getContext('2d');c.width=c.clientWidth*1.5;c.height=210;x.scale(1.5,1.5);x.lineWidth=2.2;x.lineCap='round';x.strokeStyle='#14243a';let g=0;
  const p=v=>{const b=c.getBoundingClientRect();return[v.clientX-b.left,v.clientY-b.top]};
  c.onpointerdown=v=>{g=1;try{c.setPointerCapture(v.pointerId)}catch(_){}x.beginPath();x.moveTo(...p(v))};c.onpointermove=v=>{if(g){x.lineTo(...p(v));x.stroke();c.dataset.ok=1}};c.onpointerup=c.onpointercancel=()=>g=0;
  puli.onclick=()=>{x.clearRect(0,0,9999,9999);delete c.dataset.ok}}
const FIRMA=/^data:image\/png;base64,[\w+/=]+$/,firmaMia=()=>FIRMA.test(ME.firma||'')&&!rifirma;
function miaFirma(){$('#miaf').innerHTML=firmaMia()?`<span class="l">La tua firma, ${e(ME.nome)}</span><div class="az"><img class="firmina" src="${ME.firma}" alt="La tua firma"><button class="btn" type="button" data-rifirma>Rifai la firma</button></div>`
  :`<span class="l">La tua firma, ${e(ME.nome)}</span><p class="nota">La fai una volta sola: dal prossimo ritiro la mette il portale.</p><canvas id="firma2"></canvas><div class="az"><button class="btn" type="button" id="puli2">Cancella firma</button></div>`;if(!firmaMia())tela($('#firma2'),$('#puli2'))}
const mostraFoto=()=>$('#vfoto').innerHTML=foto.map((f,i)=>`<button type="button" data-tfoto="${i}" aria-label="Togli la foto ${i+1}"><img class="mini" src="${f}" alt="Foto ${i+1}"></button>`).join('')+(foto.length?'<small class="nota">tocca una foto per toglierla</small>':'');
const riduci=f=>new Promise((ok,no)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>{const k=document.createElement('canvas'),s=Math.min(1,1400/Math.max(i.width,i.height));k.width=i.width*s;k.height=i.height*s;k.getContext('2d').drawImage(i,0,0,k.width,k.height);URL.revokeObjectURL(u);ok(k.toDataURL('image/jpeg',.72))};i.onerror=no;i.src=u});
async function inviaRitiro(b){
  const c=fc,a=fa,n=+($('#cq')?.value||1),mat=[],er=m=>{$('#err').textContent=m},v=i=>$('#'+i)?.value.trim()||'';
  if(!c&&!(v('cnome')&&v('cloc')))return er('Scrivi il nome del locale e il paese.');if(!a&&!v('cdesc'))return er('Scrivi il modello del banco.');
  for(let i=0;i<n;i++){if(!v('mat'+i)&&!$('#ill'+i).checked)return er('Scrivi la matricola o spunta "Illeggibile".');mat.push(v('mat'+i).toUpperCase()||'Illeggibile')}
  if(!foto.length)return er('Manca la foto del banco.');
  const nf=$('#nofirma').checked;if(!nf&&(!v('fnome')||!$('#firma').dataset.ok))return er('Mancano il nome o la firma del cliente.');
  const nuova=firmaMia()?null:$('#firma2').dataset.ok?$('#firma2').toDataURL('image/png'):'';if(nuova==='')return er('Manca la tua firma, sotto quella del cliente.');
  if(v('cmail')&&!$('#cmail').checkValidity())return er('Controlla la mail del cliente.');
  b.disabled=true;er('');const id=crypto.randomUUID();
  const p={id,fonte:a?.fonte??null,cod:c?.vero??null,articolo:a?.art??null,descrizione:a?a.d:v('cdesc').toUpperCase(),ragione:c?c.nome:v('cnome').toUpperCase(),localita:c?c.loc:v('cloc').toUpperCase(),indirizzo:a?a.ind:c?.ind||'',quantita:n,matricole:mat,
    accessori:$$('[data-acc]:checked').map(x=>x.dataset.acc),note:v('note'),firma_nome:nf?'':v('fnome'),firma:nf?null:$('#firma').toDataURL('image/png'),mail_cliente:v('cmail'),firma_autista:nuova,richieste:$$('[data-rfat]:checked').map(x=>x.dataset.rfat),ritirato_il:new Date().toISOString()};
  let s;try{s=await manda({id,tipo:'ritiro',p,foto:[...foto]})}catch(x){b.disabled=false;return er('Non riesco a salvare sul telefono: '+x.message)}
  if(nuova){ME.firma=nuova;tieni('me',ME)}
  ok={ok:'Ritiro inviato. L\'ufficio lo trova in Da inserire.',linea:'Ritiro salvato sul telefono. Parte da solo appena torna la linea.',errore:'Il ritiro è salvato sul telefono ma l\'ufficio non lo ha ricevuto: guarda sotto.'}[s];okT=s==='errore'?'r':'g';form=cl=null;tab='miei';vai()}
function carta(r,az=''){const loc=r.locale;
  return `<div class="card"><div class="az" style="margin:0;justify-content:space-between"><h3>${e(r.descrizione)}</h3>${loc?bdg(r.errore?'Non inviato':'In attesa di linea',r.errore?'r':'o'):r.avviso==='non_scaricato'?bdg('Non scaricato','r'):bdg(...ST[r.stato])}</div>
  <dl class="kv"><dt>Cliente</dt><dd>${e(r.ragione)}${r.cod?', cod. '+e(r.cod):' (non in elenco)'}</dd>${r.indirizzo||r.localita?`<dt>Dove</dt><dd>${e([r.indirizzo,r.localita].filter(Boolean).join(', '))}</dd>`:''}${r.articolo?`<dt>Codice</dt><dd>${e(r.articolo)}${r.fonte==='ferrero'?', Ferrero':''}</dd>`:''}<dt>Quantità</dt><dd>${r.quantita}</dd>${r.carta?'':`<dt>Matricola</dt><dd>${e(r.matricole.join(', '))}</dd>`}
  ${r.carta?`<dt>Ritirato</dt><dd><b>Con il blocco di carta</b>, il ${dt(r.ritirato_il)}. Segnato da ${e(r.autista_nome)}</dd>`:`<dt>Ritirato da</dt><dd>${e(r.autista_nome||ME.nome)}, ${dto(r.ritirato_il)}</dd><dt>Firma</dt><dd>${e(r.firma_nome||'nessuno presente')}</dd>`}${r.accessori?.length?`<dt>Accessori</dt><dd>${e(r.accessori.join(', '))}</dd>`:''}${r.mail_cliente?`<dt>Ricevuta</dt><dd>${loc?'parte con il ritiro, verso '+e(r.mail_cliente):posta(r,'ritiro',r.mail_cliente)}</dd>`:''}${r.note?`<dt>Nota</dt><dd>${e(r.note)}</dd>`:''}${r.bolla?`<dt>Bolla Mexal</dt><dd>${[r.bolla,...(r.altre_bolle||[])].map(nBolla).join(', ')}${r.bolla_il?' del '+dt(r.bolla_il):''}</dd>`:''}</dl>
  ${r.errore?`<div class="avv r">${e(r.errore)}</div>`:''}
  ${loc||r.carta?'':`<button class="btn" data-media="${r.id}">Foto e firma</button>${r.ricevuta_num?` <button class="btn" data-pdf="${r.id}" data-n="${r.ricevuta_num}-${r.ricevuta_anno}">Ricevuta PDF</button>`:''}<div class="media" id="md${r.id}"></div>`}
  ${adm()&&r.fuori_elenco?'<div class="avv">Banco non previsto nel file: controlla prima di inserirlo in Mexal.</div>':''}
  ${adm()&&r.avviso==='non_scaricato'?'<div class="avv r">Era già stato spuntato, ma nel file nuovo non risulta. Controlla nella bolla il magazzino (da 3 a 1, Ferrero da 25 a 24) e la data, che deve essere quella del ritiro, poi spuntalo di nuovo.</div>':''}
  ${adm()&&r.avviso==='gia_in_mexal'?`<div class="avv">${r.bolla?`In Mexal c'è già la bolla ${e(r.bolla.split('/').slice(1).join('/'))} ${r.bolla_il?`del <b>${dt(r.bolla_il)}</b>, mentre il ritiro è del <b>${dt(r.ritirato_il)}</b>. Cliente e modello sono gli stessi, la data no.`:'per questo cliente e questo modello.'}`:'Mexal mostra già una resa per questo cliente e questo modello.'} È questo ritiro o un altro?</div>`:''}${az}</div>`}
async function ricevutaPdf(b){const t=b.textContent;b.disabled=true;b.textContent='Preparo…';
  try{const {data,error}=await sb.functions.invoke('mail-comodati',{body:{tipo:'pdf',id:b.dataset.pdf}});if(error||!(data instanceof Blob))throw error||Error();
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));a.download=`Ricevuta ritiro ${b.dataset.n}.pdf`;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},5000);b.textContent='Scaricata, la trovi nei Download'}
  catch(x){b.textContent=navigator.onLine?'Non riuscita, riprova':'Serve la linea'}
  setTimeout(()=>{b.disabled=false;b.textContent=t},3500)}
async function media(id){const d=$('#md'+id);if(d.innerHTML){d.innerHTML='';return}d.innerHTML='<small>Carico…</small>';
  try{const r=await sel(sb.from('ritiri').select('foto,firma,firma_autista').eq('id',id).maybeSingle()),u=await sel(sb.storage.from('ritiri').createSignedUrls(r.foto,3600));
    d.innerHTML=u.map(x=>x.signedUrl?`<a href="${e(x.signedUrl)}" target="_blank" rel="noopener"><img src="${e(x.signedUrl)}" alt="Foto del banco"></a>`:'<small>Foto non trovata</small>').join('')+[[r.firma,'Firma del cliente'],[r.firma_autista,'Firma di chi ha ritirato']].map(([f,t])=>FIRMA.test(f||'')?`<figure><img src="${f}" alt="${t}"><figcaption>${t}</figcaption></figure>`:'').join('')
  }catch(x){d.innerHTML='<small>Serve la linea per vedere foto e firma.</small>'}}
const daCoda=t=>CODA.filter(x=>x.tipo===t).map(x=>({...x.p,locale:1,errore:x.errore}));
function vMiei(){const l=daCoda('ritiro').concat(MIEI);return `<p class="nota">I tuoi ritiri, dal più recente</p>${CODA.length?'<button class="btn main full" data-riprova style="margin:0 0 10px">Riprova a inviare</button>':''}`+(l.map(r=>carta(r)).join('')||vuoto('Non hai ancora registrato ritiri'))}

/* ---------- ritiri, ufficio ---------- */
function vRit(){
  const l=sub==='da'?[...RIT].sort((a,b)=>(b.avviso==='non_scaricato')-(a.avviso==='non_scaricato')):ARC;if(!l)caricaArc();
  const k=norm(qa).trim(),v=(l||[]).filter(r=>!k||norm([r.ragione,r.cod,r.descrizione,r.autista_nome,r.matricole.join(' '),r.localita].join(' ')).includes(k));
  return `<div class="kpi">${[['da','Da inserire',RIT.length],['arc','Archivio',ARC?ARC.length:'…']].map(([s,t,n])=>`<button data-sub="${s}" aria-pressed="${sub===s}"><b>${n}</b>${t}</button>`).join('')}</div>
  <p class="nota">${sub==='da'?'Da scrivere in Mexal con magazzino da 3 a 1 (Ferrero da 25 a 24), poi si spuntano qui.':'Già scritti in Mexal. Con la stampa dei ritiri o col file successivo il portale li verifica da solo.'}</p>
  <input type="search" id="qa" value="${e(qa)}" placeholder="Cerca cliente, matricola, autista" aria-label="Cerca nei ritiri" style="margin-bottom:10px">
  ${!l?'<p class="nota">Carico…</p>':v.slice(0,mostra).map(r=>carta(r,r.stato==='da_inserire'?(r.avviso==='gia_in_mexal'?`<div class="az"><button class="btn main" data-seg="inserito" data-id="${r.id}">È questo, archivia</button><button class="btn" data-seg="altro_ritiro" data-id="${r.id}">Era un altro ritiro</button></div>`:`<div class="az"><button class="btn main" style="flex:1" data-seg="inserito" data-id="${r.id}">Inserito in Mexal</button><button class="btn" data-seg="annulla" data-id="${r.id}">Annulla ritiro</button></div>`)
    :r.stato==='contabilizzato'?'':`<div class="az"><button class="btn" data-seg="rimetti" data-id="${r.id}">Rimetti in Da inserire</button>${r.stato==='inserito'&&r.fuori_elenco?`<button class="btn" data-seg="contabilizza" data-id="${r.id}">Segna come verificato</button>`:''}</div>`)).join('')||vuoto('Nessun ritiro in questa sezione')}
  ${v.length>mostra?'<button class="btn full" data-altri>Mostra altri</button>':''}`}
async function caricaArc(){try{ARC=await sel(sb.from('ritiri').select(CAMPI).neq('stato','da_inserire').order('ritirato_il',{ascending:false}).limit(1000));if(tab==='rit'&&!cl&&!form)disegna()}catch(x){avviso(x)}}

/* ---------- richieste ---------- */
const SK=[['Dati del cliente',[['nome','Ragione sociale','text',1],['ins','Insegna','text',1],['ind','Indirizzo della sede legale','text',1],['loc','Località'],['com','Comune'],['prov','Provincia'],['cap','CAP'],['tel','Telefono','tel'],['cell','Cellulare','tel'],['piva','Partita IVA'],['cf','Codice fiscale'],['mail','Mail','email',1]]],
['Fatturazione elettronica',[['sdi','Codice univoco SDI'],['pec','PEC','email']]],
['Il locale',[['eser','Esercizio',['Di proprietà','In gestione']],['gen','Genere del locale'],['rip','Riposo settimanale'],['vis','Visita in data','date'],['stima','Stima fatturato (€)'],['aper','Nuova apertura, data','date'],['prv','Provenienza',['Algida','Motta','Sammontana','Bindi','Altro']],['int','Interessato a','text',1]]]];
const AT=[['Frigo orizzontale',['Lt. 200','Lt. 300','Lt. 400','Lt. 500','Lt. 680 con scorta']],['Vetrina mantecato',['Mt. 1,35','Mt. 1,70','Carrettino']],['Isola',['Mt. 1,50','Mt. 2,00','Mt. 2,50']],['Forno',['Piccolo','Grande']],['Espositore per croissant',['Riscaldato','Normale']],['Macchinetta orzina',['Ginseng','Orzo','Guaranà']]];
// obbligatori per consegna e fattura (Alfonso, 27/12): questi, piu' un telefono e almeno uno tra SDI e PEC
const OBB=['nome','ind','loc','prov','cap','piva'],OBB1=['tel','cell'],OBB2=['sdi','pec'];
// il locale quando non e' alla sede legale: si apre con la spunta e diventa il luogo del banco
const CONS=[['cind','Indirizzo'],['cloc','Località'],['cprov','Provincia'],['ccap','CAP']];
const pivaOk=t=>/^\d{11}$/.test(t)&&+t>0&&[...t].reduce((n,c,i)=>{const x=+c*(i%2?2:1);return n+(x>9?x-9:x)},0)%10===0;
// campo da correggere -> cosa scrivere sotto. Se manca e basta non si scrive niente: bastano il rosso, l'asterisco e la legenda in fondo (Alfonso, 27/12)
function mancaScheda(v){
  const k={},x=i=>v('n_'+i),cifre=t=>t.replace(/\D/g,'').length,piva=x('piva').replace(/^IT/i,'').replace(/[\s.]/g,''),sdi=x('sdi').replace(/\s/g,''),posta=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const altrove=$('#n_div').checked;
  for(const i of altrove?[...OBB,...CONS.map(c=>c[0])]:OBB)if(!x(i))k[i]='';
  for(const c of altrove?['','c']:['']){
    if(x(c+'prov')&&!/^[a-z]{2}$/i.test(x(c+'prov')))k[c+'prov']='Due lettere, es. TE';
    if(x(c+'cap')&&!/^\d{5}$/.test(x(c+'cap')))k[c+'cap']='Sono 5 cifre'}
  if(piva&&!pivaOk(piva))k.piva=/^\d{11}$/.test(piva)?'Non è valida: ricontrolla le cifre':'Sono 11 cifre';
  if($('#n_agente')&&!x('agente'))k.agente='';
  if(!x('tel')&&!x('cell'))k.tel=k.cell='';
  for(const i of OBB1)if(x(i)&&cifre(x(i))<6)k[i]='Numero incompleto';
  const senza=!sdi||/^0+$/.test(sdi);
  if(senza&&!x('pec'))k.sdi=k.pec='';else if(!senza&&!/^[a-z0-9]{6,7}$/i.test(sdi))k.sdi='Sono 7 caratteri';
  for(const i of ['pec','mail'])if(x(i)&&!posta.test(x(i)))k[i]='Indirizzo scritto male';
  return k}
function segnaScheda(k){
  for(const f of $$('.f.ko')){f.classList.remove('ko');f.querySelector('.ko-t')?.remove();f.querySelector('input,select').removeAttribute('aria-invalid')}
  for(const [i,m] of Object.entries(k)){const c=$('#n_'+i),f=c.closest('.f');f.classList.add('ko');c.setAttribute('aria-invalid','true');if(m)f.insertAdjacentHTML('beforeend',`<span class="ko-t">${m}</span>`)}
  const p=$('.f.ko');if(p){p.scrollIntoView({block:'center'});p.querySelector('input,.tn,select').focus({preventScroll:true})}}
const attrSk={prov:' maxlength="2"',cap:' inputmode="numeric" maxlength="5"',cind:' maxlength="90" placeholder="Via e numero"',cloc:' maxlength="50"',cprov:' maxlength="2"',ccap:' inputmode="numeric" maxlength="5"',piva:' inputmode="numeric"',com:' placeholder="Se diverso"'};
const inpSk=(i,l,k)=>inp('n_'+i,l,k||'text').replace('</label><input',([...OBB,...OBB1,...OBB2,...CONS.map(c=>c[0])].includes(i)?' <b class="st">*</b>':'')+'</label><input'+(attrSk[i]||''));
const consegnaSk=()=>`<div style="grid-column:1/-1"><label class="sp"><input type="checkbox" id="n_div" aria-controls="n_cons"> Luogo di consegna o ritiro diverso dalla sede legale</label><div id="n_cons" hidden><p class="nota">Dove si trova davvero il locale: è qui che va l'autista.</p>${inpSk(...CONS[0])}${inpSk(...CONS[1])}<div class="g2">${CONS.slice(2).map(c=>`<div>${inpSk(...c)}</div>`).join('')}</div></div></div>`;
const scheda=()=>SK.map(([t,c])=>`<div class="sez">${t}</div><div class="g2">${c.map(([i,l,k,w])=>`<div ${w?'style="grid-column:1/-1"':''}>${Array.isArray(k)?`<div class="f"><label for="n_${i}">${l}</label><select id="n_${i}"><option value="">Scegli</option>${k.map(x=>`<option>${x}</option>`).join('')}</select></div>`:inpSk(i,l,k)}</div>${i==='cap'?consegnaSk():''}`).join('')}</div>`).join('')
 +(ME.ruolo==='agente'?'':`<div class="sez">Agente</div><div class="f"><label for="n_agente">Agente che lo serve <b class="st">*</b></label><select id="n_agente">${opt({'':'Scegli',...Object.fromEntries([...new Set([...D.cli.values()].map(c=>c.ag).filter(Boolean))].sort((x,y)=>x.localeCompare(y)).map(x=>[x,x]))},'')}</select></div>`)
 +`<div class="sez">Attrezzatura richiesta</div>${AT.map(([t,v])=>`<div class="f"><span class="l">${t}</span><div class="pil">${v.map(x=>`<label><input type="checkbox" data-ratt="${e(t+' '+x)}"><span>${x}</span></label>`).join('')}</div><input type="text" data-altro="${e(t)}" maxlength="120" placeholder="Altro: scrivi modello o misura" aria-label="${e(t)}, altro" style="margin-top:8px"></div>`).join('')}${inp('n_vert','Espositore verticale, tipo')}${inp('raltro','Altra attrezzatura')}${inp('n_ora','Ora consigliata per la consegna')}`;
const GG=['lunedì','martedì','mercoledì','giovedì','venerdì','sabato','domenica'];
// chiusura salvata come "lunedì, domenica"
// luogo del banco di una richiesta, e la zona da cui ci si passa davvero
// una scelta sola; toccandola di nuovo si toglie
// niente "per il giorno": il giorno esatto non si puo' garantire (Alfonso, 27/12)
const QUA={subito:'Il prima possibile',dal:'Non prima del'},quaR=()=>$('#rqua input:checked')?.value||'';
function segnaQua(k){$$('#rqua input').forEach(x=>x.checked=x.value===k);$('#rquad').hidden=k!=='dal'}
// interventi che si possono fare solo da una certa data: finche' non arriva stanno in fondo (Alfonso, 27/12)
const oggiL=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')};
const dopoR=x=>x.stato!=='evasa'&&!x.fatta_il&&!!x.dal_il&&x.dal_il>oggiL(),subitoR=x=>!!x.subito&&x.stato!=='evasa'&&!x.fatta_il,avvDal=x=>subitoR(x)?'<div class="avv r"><b>Il prima possibile</b></div>':!x.dal_il||x.stato==='evasa'||x.fatta_il?'':dopoR(x)?`<div class="avv dopo"><b>Non prima del ${dt(x.dal_il)}</b></div>`:`<div class="avv g"><b>Si può fare</b>, era da aspettare il ${dt(x.dal_il)}</div>`;
const doveR=x=>x.dove||CON.get(x.cod)?.[4]||'',zonaR=x=>{const m=doveR(x).match(/, \d{5} (.+) \(([A-Z]{2})\)$/);return m?[m[2],m[1]]:[x.prov||'',x.localita||'']};
const giorni=(id,v='')=>`<div class="f"><span class="l">Giorno di chiusura</span><div class="pil" id="${id}">${GG.map(g=>`<label><input type="checkbox" value="${g}" ${v.includes(g)?'checked':''}><span>${g.slice(0,3)}</span></label>`).join('')}</div></div>`;
const chiusi=id=>$$(`#${id} input:checked`).map(x=>x.value).join(', ');
const chiuso=(s,d=new Date())=>!!s&&s.includes(GG[(d.getDay()+6)%7]);
// apre Google Maps già in navigazione; la posizione la usa Maps, il portale non la chiede e non la vede
const portami=(i,l,p)=>i?`<a class="btn full" style="text-decoration:none;color:inherit;margin-bottom:10px" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([i,l,p].filter(Boolean).join(', '))}&travelmode=driving&dir_action=navigate" target="_blank" rel="noopener">Portami lì</a>`:'';
const tel=t=>`<a href="tel:${e(t.replace(/[^\d+]/g,''))}">${e(t)}</a>`,mappa=(i,l,p)=>`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([i,l,p].filter(Boolean).join(', '))}" target="_blank" rel="noopener">${e([i,l].filter(Boolean).join(', '))}${p?' ('+e(p)+')':''}</a>`;
// il luogo del banco parte dall'indirizzo del cliente: si salva solo se viene cambiato
const baseInd=c=>c?[c.ind,c.loc].filter(Boolean).join(', ').slice(0,160):'',liscio=t=>norm(t).replace(/[^a-z0-9]/g,'');
const luogo=c=>{const x=$('#rdove')?.value.trim()||'';return liscio(x)===liscio(baseInd(c))?'':x};
const campiCon=(k,c)=>{const [rf,ce,or,ch,dv]=k||['','','','',''];return `<div class="g2">${inp('rref','Con chi parlare','text',rf)}${inp('rcell','Cellulare','tel',ce)}</div>${inp('rorari','Orari di apertura','text',or).replace('<input','<input placeholder="Es. 7-13 e 16-21"')}${giorni('rchiu',ch)}${inp('rdove','Dove si trova il banco','text',dv||baseInd(c)).replace('<input','<input maxlength="160" placeholder="Via, numero e paese"')}<p class="nota">${dv?'Luogo già salvato, diverso dall\'indirizzo del cliente'+(baseInd(c)?': '+e(baseInd(c)):'')+'.':'È l\'indirizzo del cliente: cambialo solo se il banco è da un\'altra parte.'}</p>`};
function rcon(){const el=$('#rcon'),n=fr.tipo==='nuovo',c=CON.get(fr.cod);$('#rleg').innerHTML=n?'<b class="st">*</b> Dati obbligatori. Basta un numero tra telefono e cellulare, e uno tra codice SDI e PEC.':'';if(!n&&!cliR(fr.cod))return el.innerHTML='';
  el.innerHTML=`<div class="sez">Per andarci</div>${n?inp('rorari','Orari di apertura').replace('<input','<input placeholder="Es. 7-13 e 16-21"'):campiCon(c,cliR(fr.cod))}<label class="sp"><input type="checkbox" id="rtel"> Telefonare prima di andare</label>${n?'':'<p class="nota">Restano collegati al cliente: la prossima volta li trovi già scritti.</p>'}`}
const vRichN=()=>`<button class="btn" data-annulla>Annulla</button><div class="card" style="margin-top:10px"><h3>Nuova richiesta</h3>
  <div class="f"><label for="rt">Cosa serve</label><select id="rt">${opt(RT,fr.tipo)}</select></div><div id="rcli"></div><div id="rdyn"></div><div id="rcon"></div>
  <div class="f"><span class="l">Per quando (facoltativo)</span><div class="pil" id="rqua">${Object.entries(QUA).map(([k,t])=>`<label><input type="checkbox" value="${k}"><span>${t}</span></label>`).join('')}</div></div><div id="rquad" hidden>${inp('rdata','Da che data si può fare','date')}</div><div class="f"><label for="note">Note</label><textarea id="note" rows="4" maxlength="1500" placeholder="Tutto quello che serve sapere: scale, accesso, parcheggio, cosa non funziona…"></textarea></div>
  <p class="nota" id="rleg"></p><p class="nota">Arriva anche per mail all'ufficio.</p><p class="err" id="err" role="alert"></p><button class="btn main full" id="inviaS">Invia la richiesta</button></div>`;
// scelta del cliente: si scrive e i risultati escono subito sotto, senza una seconda ricerca
function rcli(){if(fr.tipo==='nuovo')return $('#rcli').innerHTML='';const c=cliR(fr.cod);
  $('#rcli').innerHTML=c?`<div class="f"><span class="l">Cliente</span><div class="az" style="margin:0;align-items:center"><b>${e(c.nome.trim())},</b> ${e(c.div&&c.ind?c.ind:c.loc)} <button class="btn main" type="button" data-cambia>Cambia cliente</button></div></div>`
   :`<div class="f"><label for="rq">Cliente</label><input type="search" id="rq" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="rc" placeholder="Scrivi nome, codice o paese"><div id="rfil"></div><div id="rc"></div></div>`;if(!c){rfil();rsel();caricaVec()}}
// filtri del cliente nella richiesta, come in Clienti. Stanno in un riquadro loro: il campo di ricerca non si ricrea mai
const RF0={ag:'',prov:'',loc:'',tipo:'',art:'',seg:''};let RF={...RF0},rfAp=false;
const rtutti=()=>[...D.cli.values(),...[...VEC.values()].filter(c=>!cli(c.cod))];
const rfa=c=>c.a.some(a=>resta(a)>0&&(RF.tipo||RF.art||a.tipo!=='accessorio')&&(!RF.tipo||a.tipo===RF.tipo)&&(!RF.art||a.art===RF.art));
const rpassa=c=>(!RF.ag||c.ag===RF.ag)&&(!RF.prov||c.prov===RF.prov)&&(!RF.loc||c.loc===RF.loc)&&(!(RF.tipo||RF.art||RF.seg)||rfa(c));
function rfil(){
  const el=$('#rfil');if(!el)return;const n=Object.values(RF).filter(Boolean).length,t=rtutti(),uni=(l,f)=>Object.fromEntries([...new Set(l.map(f).filter(Boolean))].sort((x,y)=>x.localeCompare(y)).map(x=>[x,x])),una=(k,et,vuota,l)=>`<div><label for="rf_${k}">${et}</label><select id="rf_${k}">${opt({'':vuota,...l},RF[k])}</select></div>`;
  let h='';if(rfAp){const tp=new Set(),mo=new Map();for(const c of t)for(const a of c.a)if(resta(a)>0){tp.add(a.tipo);if(!RF.tipo||a.tipo===RF.tipo)mo.set(a.art,a.d)}
    h=`<div class="filtri" style="margin-bottom:10px">${adm()?una('ag','Agente','Tutti',uni(t,c=>c.ag)):''}${una('prov','Provincia','Tutte',uni(t,c=>c.prov))}${una('loc','Località','Tutte',uni(t.filter(c=>!RF.prov||c.prov===RF.prov),c=>c.loc))}${una('tipo','Tipo di attrezzatura','Tutti',Object.fromEntries(Object.entries(D.tipi).filter(([k])=>tp.has(k))))}<div><label for="rf_art">Modello</label><select id="rf_art"><option value="">Tutti</option>${[...mo].sort((x,y)=>x[1].localeCompare(y[1])).map(([k,d])=>`<option value="${e(k)}" ${k===RF.art?'selected':''}>${e(d)} (${e(k)})</option>`).join('')}</select></div>${una('seg','Clienti','Tutti',{pos:'Solo chi ha attrezzatura'})}</div>`}
  el.innerHTML=`<div class="az"><button type="button" class="btn" data-rfil="apri" aria-expanded="${rfAp}">${rfAp?'Chiudi i filtri':'Filtri'}${n?` <span class="n">${n}</span>`:''}</button>${n?'<button type="button" class="btn" data-rfil="via">Togli i filtri</button>':''}</div>${h}`}
function rsel(){
  const q=norm($('#rq').value).trim(),k=q.split(/\s+/).filter(Boolean),fil=Object.values(RF).some(Boolean),tutti=rtutti().filter(rpassa),el=$('#rc');ri=0;$('#rq').setAttribute('aria-expanded',String(!!q||fil));
  if(!q&&!fil)return el.innerHTML=`<p class="nota">Cerca tra ${nr(tutti.length)} clienti.</p>`;
  const l=tutti.filter(c=>{c.kr??=norm([c.nome,c.vero,c.loc,c.ind,c.tel].join(' '));return k.every(x=>c.kr.includes(x))}).map(c=>[q&&norm(c.nome).startsWith(q)?0:1,c]).sort((a,b)=>a[0]-b[0]||a[1].nome.localeCompare(b[1].nome)).map(x=>x[1]);
  el.innerHTML=l.length?`<div class="list ris" role="listbox" aria-label="Clienti trovati">${l.slice(0,100).map((c,i)=>`<button type="button" class="row${i?'':' su'}" role="option" aria-selected="${!i}" data-rcod="${e(c.cod)}"><span class="t"><b>${e(c.nome)}</b><small>${sotto(c)}${VEC.has(c.cod)?', oggi senza attrezzatura':''}</small></span></button>`).join('')}</div><p class="nota">${l.length>100?`Primi 100 di ${nr(l.length)}: scrivi qualcosa o usa i filtri per restringere.`:l.length===1?'1 cliente trovato':nr(l.length)+' clienti trovati'}</p>`
   :`<p class="nota">Nessun cliente trovato${fil?' con questi filtri':''}. Se è nuovo, in "Cosa serve" scegli "Consegna a cliente nuovo".</p>`}
function rmuovi(n){const r=$$('#rc [data-rcod]');if(!r.length)return;ri=Math.max(0,Math.min(r.length-1,ri+n));r.forEach((x,i)=>{x.classList.toggle('su',i===ri);x.setAttribute('aria-selected',String(i===ri))});r[ri].scrollIntoView({block:'nearest'})}
const rprendi=c=>{fr.cod=c;rcli();rdyn();rcon()};
async function rdyn(){
  const t=fr.tipo,c=cliR(fr.cod),box=d=>`<label class="sp"><input type="checkbox" data-ratt="${e(d)}"> ${e(d)}</label>`,el=$('#rdyn');
  if(t==='nuovo')return el.innerHTML=scheda();if(!c)return el.innerHTML='';
  if(t==='consegna'&&c.div)return el.innerHTML=inp('raltro','Attrezzatura da portare');
  if(t==='consegna'){el.innerHTML='<div id="annob"><p class="nota">Cerco cosa aveva l\'anno scorso…</p></div>'+inp('raltro','Altra attrezzatura da portare');
    let l=null;try{l=annoScorso(await storico(c.cod))}catch(_){}
    if($('#annob')&&fr.cod===c.cod)$('#annob').innerHTML=l===null?'<p class="nota">Senza linea non vedo cosa aveva l\'anno scorso: scrivilo qui sotto.</p>':l.length?`<div class="f"><label class="sp"><input type="checkbox" id="anno"> <b>Uguale all'anno scorso</b></label><div id="annol">${l.map(box).join('')}</div></div>`:'<p class="nota">Nell\'ultimo anno non risulta attrezzatura rientrata da questo cliente.</p>';return}
  const l=c.a.filter(a=>a.tipo!=='accessorio'&&resta(a)>0);
  el.innerHTML=`<div class="f"><span class="l">${{ritiro:'Cosa va ritirato',riparazione:'Cosa va riparato',sostituzione:'Cosa va sostituito',anomalia:'Quale banco'}[t]}</span>${l.map(a=>box(a.d)).join('')||'<p class="nota">Nessuna attrezzatura in elenco</p>'}</div>`
   +(t==='sostituzione'?inp('raltro','Con cosa sostituirlo'):t==='anomalia'?`<div class="f"><label for="ran">Cosa non torna</label><select id="ran">${["Il banco non c'è più","C'è un banco che non risulta","Il modello è diverso","Locale chiuso o cambio gestione","Banco spento o usato per altro"].map(x=>`<option>${x}</option>`).join('')}</select></div>`:inp('raltro','Altro banco non in elenco'))}
async function inviaRich(b){
  const er=m=>{$('#err').textContent=m},v=i=>$('#'+i)?.value.trim()||'',t=fr.tipo,al=v('raltro').toUpperCase(),att=$$('[data-ratt]:checked').map(x=>x.dataset.ratt),id=crypto.randomUUID();
  let p={id,tipo:t,cod:fr.cod},cons='';
  if(t==='nuovo'){const ko=mancaScheda(v),nk=Object.keys(ko).length;segnaScheda(ko);if(nk)return er('Completa o correggi i campi segnati in rosso.');for(const x of $$('[data-altro]'))if(x.value.trim())att.push(x.dataset.altro+': '+x.value.trim());if(v('n_vert'))att.push('Espositore verticale '+v('n_vert'));
    cons=$('#n_div').checked?`${v('n_cind')}, ${v('n_ccap')} ${v('n_cloc')} (${v('n_cprov').toUpperCase()})`:'';
    const righe=SK.flatMap(([,c])=>c.map(([i,l,k])=>[l,k==='date'?dt(v('n_'+i)):v('n_'+i)])).concat([['Luogo di consegna o ritiro',cons],['Ora consigliata',v('n_ora')]]).filter(x=>x[1]);
    p={id,tipo:t,ragione:v('n_nome'),localita:v('n_loc'),prov:v('n_prov').toUpperCase(),telefono:v('n_tel')||v('n_cell'),scheda:righe}}
  else if(!cliR(fr.cod))return er('Scegli il cliente.');
  if(t==='sostituzione'){if(!att.length)return er('Scegli cosa va sostituito.');p.sostituire_con=al}else if(al)att.push(al);
  if(!att.length&&t!=='anomalia')return er('Indica almeno un\'attrezzatura.');
  const nv=t==='nuovo';if($('#n_agente'))p.agente=v('n_agente');Object.assign(p,{referente:v('rref'),cellulare:nv?v('n_cell'):v('rcell'),orari:v('rorari'),chiusura:nv?v('n_rip'):chiusi('rchiu'),telefonare:$('#rtel')?.checked||false,indirizzo:nv?v('n_ind'):'',dove:nv?cons:luogo(cliR(fr.cod)),dove_base:!nv&&!!v('rdove')&&!luogo(cliR(fr.cod))});
  if(p.telefonare&&!nv&&!p.cellulare&&!cliR(fr.cod)?.tel)return er('Per telefonare prima serve un numero: scrivi il cellulare.');
  const qua=quaR(),da=v('rdata');if(qua==='dal'&&!da)return er('Scegli la data di "Non prima del".');
  // la data scritta solo nelle note non la vede l'elenco: si chiede di metterla al suo posto
  const nd=qua!=='dal'&&v('note').match(/(?:dopo(?: il)?|non prima del?|a partire dal?|(?<![a-zà-ù])dal) *(?:giorno )?\d{1,2}(?: *[\/.-] *\d{1,2}| +(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*)/i);
  if(nd&&await chiedi(`Nelle note c'è scritto "${nd[0]}". Se l'intervento va fatto dopo quella data, mettila in "Per quando", "Non prima del": così è chiara a tutti.`,'Metto la data','Invia così')){segnaQua('dal');$('#rqua').scrollIntoView({block:'center'});return}
  Object.assign(p,{attrezzature:att,anno_scorso:!!$('#anno')?.checked,dal_il:qua==='dal'?da:'',subito:qua==='subito',note:[v('ran'),v('note')].filter(Boolean).join('. ')});
  b.disabled=true;er('');let s;try{s=await manda({id,tipo:'richiesta',p})}catch(x){b.disabled=false;return er('Non riesco a salvare sul telefono: '+x.message)}
  ok={ok:'Richiesta inviata: l\'ufficio la vede già nel portale.',linea:'Richiesta salvata sul telefono. Parte da sola appena torna la linea.',errore:'La richiesta è salvata sul telefono ma non è partita: guarda sotto.'}[s];okT=s==='errore'?'r':'g';if(nv&&s==='ok'){vecOk=false;caricaVec()}form=cl=null;tab='rich';fs='da';ft='';if(ME.ruolo!=='autista')fo='data';vai()}
// clienti creati da "Consegna a cliente nuovo": codice provvisorio finche' l'ufficio non mette quello di Mexal
let NUOVI=null,nuo=null;const provv=c=>String(c||'').startsWith('NUOVO-');
function caricaNuovi(){if(!adm()||NUOVI)return;NUOVI=[];rpc('elenco_nuovi').then(x=>{NUOVI=x;if(tab==='rich'&&form===null&&!cl)disegna()}).catch(()=>{NUOVI=null})}
function vNuovi(){const l=(NUOVI||[]).filter(x=>provv(x[0]));return l.length?`<div class="sez">Clienti nuovi senza codice Mexal (${nr(l.length)})</div><div class="list">${l.map(x=>`<button class="row" data-anag="${e(x[0])}"><span class="t"><b>${e(x[1])}</b><small>${e(x[3])}${x[4]?' ('+e(x[4])+')':''}, ${e(x[6]||'senza agente')}</small><small>Creato il ${dto(x[7])}</small></span>${bdg('Metti il codice','o')}</button>`).join('')}</div><div class="sez">Richieste</div>`:''}
function vAnag(){const [cod,rag,ind,loc,prov,te,ag]=nuo,agl=[...new Set([...D.cli.values()].map(c=>c.ag).concat(ag).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
  return `<button class="btn" data-annulla>Annulla</button><div class="card" style="margin-top:10px"><h3>Anagrafica del cliente</h3>
  ${inp('a_cod','Codice Mexal','text',provv(cod)?'':cod).replace('<input','<input inputmode="decimal" placeholder="Es. 201.12345"')}<p class="nota">${provv(cod)?'Oggi ha un codice provvisorio. ':''}Scrivi lo stesso codice che gli ha dato Mexal: così consegne e ritiri si collegano da soli a questo cliente.</p>
  ${inp('a_rag','Ragione sociale','text',rag)}${inp('a_ind','Indirizzo','text',ind)}<div class="g2">${inp('a_loc','Località','text',loc)}${inp('a_prov','Provincia','text',prov).replace('<input','<input maxlength="2"')}</div>${inp('a_tel','Telefono','tel',te)}
  <div class="f"><label for="a_ag">Agente</label><select id="a_ag">${opt({'':'Nessuno',...Object.fromEntries(agl.map(x=>[x,x]))},ag)}</select></div>
  <p class="err" id="err" role="alert"></p><button class="btn main full" data-anagsalva>Salva</button></div>`}
async function salvaAnag(b){const v=i=>$('#a_'+i).value.trim(),p={cod:nuo[0],codice:v('cod'),ragione:v('rag'),indirizzo:v('ind'),localita:v('loc'),prov:v('prov'),telefono:v('tel'),agente:$('#a_ag').value};b.disabled=true;$('#err').textContent='';
  try{let x=await rpc('modifica_cliente',{p});
    if(x.esiste){if(!await chiedi(`Il codice ${p.codice} nel portale c'è già: ${x.esiste}. È lo stesso cliente? Se sì, le richieste passano su quello e restano i suoi dati di Mexal.`,'Sì, è lui','No')){b.disabled=false;return}x=await rpc('modifica_cliente',{p:{...p,unisci:true}})}
    form=nuo=null;vecOk=false;await carica();caricaVec();ok=x.unito?'Cliente collegato a quello di Mexal.':'Anagrafica salvata.';okT='g';vai()}
  catch(x){b.disabled=false;$('#err').textContent=senzaRete(x)?'Serve la linea per salvare.':x.message}}
/* ---------- clienti trovati nella stampa e mai visti prima ----------
   Dopo il caricamento si propone subito la scheda; chi non si completa resta in cima a Clienti. Col file dei comodati i dati inseriti si confrontano con quelli di Mexal. */
let COMP=null,com=null,comFila=false,comTutti=false,comAltri=false;
async function caricaComp(){if(!adm()||COMP)return;COMP={nuovi:[],diversi:[]};try{COMP=await rpc('clienti_da_completare')}catch(_){COMP={nuovi:[],diversi:[]}}}
const nComp=()=>COMP?COMP.nuovi.length+COMP.diversi.length:0;
const cosaC=x=>['C','R'].map(v=>{const l=x[3].filter(p=>p[0]===v);return l.length?(v==='C'?'Consegnato: ':'Ritirato: ')+l.map(p=>(p[2]>1?p[2]+' ':'')+p[1]).join(', '):''}).filter(Boolean).join('. ');
function vComp(){if(!adm()||!nComp())return'';const n=COMP.nuovi,l=comTutti?n:n.slice(0,4);
  return (n.length?`<div class="sez">Clienti nuovi da completare (${nr(n.length)})</div><div class="list comp">${l.map(x=>`<button class="row" data-comp="${e(x[0])}"><span class="t"><b>${e(x[4]||'Cliente '+x[0])}</b><small>${x[4]?e(x[0])+', ':''}${e(x[1]||'senza agente')}, dal ${dt(x[2])}</small><small>${e(cosaC(x))}</small></span>${bdg('Inserisci i dati','o')}</button>`).join('')}</div>${n.length>l.length?`<button class="btn full" data-comptutti style="margin-bottom:10px">Mostra tutti</button>`:''}`:'')
   +(COMP.diversi.length?`<div class="sez">Clienti nuovi: dati diversi da Mexal (${nr(COMP.diversi.length)})</div>${COMP.diversi.map(x=>`<div class="card"><h3>${e(x.ragione)}</h3><p class="nota" style="margin-top:0">${e(x.cod)}. Nel portale ora valgono i dati di Mexal: se sono sbagliati, si correggono lì.</p><dl class="kv">${x.campi.map(c=>`<dt>${e(c[0])}</dt><dd>${c[2]?`<b>${e(c[2])}</b>`:'<b>manca in Mexal</b>'}<br><small>Avevi scritto: ${e(c[1])}</small></dd>`).join('')}</dl><button class="btn full" data-compok="${e(x.cod)}">Ho controllato</button></div>`).join('')}`:'')
   +(tab==='cerca'?'<div class="sez">Tutti i clienti</div>':'')}
const COB={rag:'ragione',ind:'indirizzo',loc:'localita',prov:'prov',tel:'telefono',ag:'agente'};
function vCompila(){const ag=com[1],l=(NUOVI||[]).filter(x=>provv(x[0])).sort((a,b)=>(b[6]===ag)-(a[6]===ag)),agl=[...new Set([...D.cli.values()].map(c=>c.ag).concat(ag).filter(Boolean))].sort((x,y)=>x.localeCompare(y)),i=(k,t,ty,v)=>inp('c_'+k,t,ty,v).replace('</label>',' <b class="st">*</b></label>');
  return `<button class="btn" data-compdopo>Lo faccio dopo</button><div class="card" style="margin-top:10px"><h3>Cliente nuovo, codice ${e(com[0])}</h3><p class="nota" style="margin-top:0">${e(cosaC(com))}, dal ${dt(com[2])}.</p>
  ${l.length?`<p><b>È uno di questi?</b> Li abbiamo già dalle richieste: toccalo e prende il codice di Mexal con tutti i suoi dati.</p><div class="list">${(comAltri?l:l.slice(0,4)).map(x=>`<button class="row" data-compe="${e(x[0])}"><span class="t"><b>${e(x[1])}</b><small>${e(x[3])}${x[4]?' ('+e(x[4])+')':''}, ${e(x[6]||'senza agente')}</small></span>${bdg('È lui','o')}</button>`).join('')}</div>${l.length>4&&!comAltri?'<button class="btn" data-compaltri>Mostra gli altri</button>':''}<p><b>Altrimenti inserisci i dati</b></p>`:''}
  ${i('rag','Ragione sociale','text',com[4])}${i('ind','Indirizzo','text','')}<div class="g2">${i('loc','Località','text','')}${i('prov','Provincia','text','').replace('<input','<input maxlength="2"')}</div>${i('tel','Telefono o cellulare','tel','')}
  <div class="f"><label for="c_ag">Agente che lo serve <b class="st">*</b></label><select id="c_ag">${opt({'':'Scegli',...Object.fromEntries(agl.map(x=>[x,x]))},ag)}</select></div>
  <p class="err" id="err" role="alert"></p><button class="btn main full" data-compsalva>Salva</button><p class="nota"><b class="st">*</b> Dati obbligatori. Quando carichi il file dei comodati li confronto con quelli di Mexal.</p></div>`}
async function salvaComp(b,collega){const p={cod:com[0]};$('#err').textContent='';
  if(collega)p.collega=collega;else{let m=null;for(const k in COB){const el=$('#c_'+k);p[COB[k]]=el.value.trim();const no=k==='tel'?el.value.replace(/\D/g,'').length<6:k==='prov'?!/^[a-z]{2}$/i.test(p.prov):!p[COB[k]];el.closest('.f').classList.toggle('ko',no);if(no)m??=el}
    if(m){$('#err').textContent='Completa i campi segnati in rosso.';m.closest('.f').scrollIntoView({block:'center'});return m.focus()}}
  b.disabled=true;
  try{await rpc('completa_cliente',{p});const era=com[0];vecOk=false;await carica();await Promise.all([caricaComp(),caricaVec()]);
    ok=collega?'Cliente collegato: ora ha il codice di Mexal.':'Cliente inserito.';okT='g';com=comFila?COMP.nuovi.find(x=>x[0]!==era):null;if(com)await prendiNuovi();
    if(com)ok+=` Ne ${COMP.nuovi.length===1?'resta 1':'restano '+COMP.nuovi.length}.`;else{comFila=false;form=null;tab='cerca'}vai()}
  catch(x){b.disabled=false;$('#err').textContent=senzaRete(x)?'Serve la linea per salvare.':x.message}}
async function prendiNuovi(){try{NUOVI=await rpc('elenco_nuovi')}catch(_){}}
async function apriComp(cod,fila){com=COMP?.nuovi.find(x=>x[0]===cod);if(!com)return;comFila=!!fila;comAltri=false;await prendiNuovi();form='comp';vai()}
// fasi di una richiesta. "Contabilizzata" nel database e' stato='evasa'; riparazioni e anomalie non hanno bolla e si chiudono a mano
const FASI={da:'Da fare',prep:'Preparate',fatte:'Fatte',evasa:'Contabilizzate'},FATTA={ritiro:'Ritirata',consegna:'Consegnata',nuovo:'Consegnata',sostituzione:'Sostituita',riparazione:'Riparata',anomalia:'Controllata'};
// l'autista ha le preparate insieme a quelle da fare, con il loro segno: non deve cercarle altrove
/* uscite e ritiri di sostituzioni e riparazioni (con Alfonso, 27/12). Ogni banco che esce ha la bolla; il vecchio puo' tornare col blocco di carta.
   Che cos'e' quell'uscita lo decide sempre l'ufficio: il portale propone e basta. */
let dec=null;                                        // {id,cosa}: seconda domanda aperta
const giorniDa=d=>{const n=Math.round((new Date(iso(new Date()))-new Date(String(d).slice(0,10)))/864e5);return n<1?'da oggi':n===1?'da ieri':`da ${n} giorni`};
const nBolla=b=>e(b.split('/').slice(1).join('/')),chiRit=r=>r.da?`${r.carta?'con il blocco di carta':'da '+e(r.da)} il ${dt(r.il)}`:`bolla ${nBolla(r.bolla)} del ${dt(r.il)}`;
const manca2=x=>!!x.uscita_bolla&&!x.con_ritiro&&x.stato==='aperta';
const pezziR=x=>{const c=cliR(x.cod);return x.attrezzature.length===1&&c?.a?Math.max(1,...c.a.filter(a=>a.d===x.attrezzature[0]).map(resta)):1};
const vCarta=(x,cosa,nota)=>`<div class="g2 cartaR">${inp('fd'+x.id,'Data del ritiro *','date',cosa==='cambio'&&x.uscita?String(x.uscita.il).slice(0,10):'')}<div class="f"><label for="fg${x.id}">Numero del foglio (facoltativo)</label><input type="text" id="fg${x.id}" maxlength="40" autocomplete="off"></div>${pezziR(x)>1&&!x.uscita?`<div class="f"><label for="fq${x.id}">Quanti pezzi</label><input type="number" id="fq${x.id}" min="1" max="${pezziR(x)}" value="1"></div>`:''}</div><p class="nota">Metti il giorno scritto sul foglio: con quello riconosco la bolla quando arriva da Mexal.${nota?' '+nota:''}</p><div class="az"><button class="btn main" data-dec="${cosa}" data-carta="1" data-id="${x.id}">${cosa==='torna'?'Salva':'Sì, con il blocco'}</button>`;
function vUscita(x){const u=x.uscita,rip=x.tipo==='riparazione',b=(c,t,m='')=>`<button class="btn full ${m}" data-dec1="${c}" data-id="${x.id}">${t}</button>`,ap=dec?.id===x.id?dec.cosa:null;
  const testa=`<div class="card"><h3>${e(x.ragione)}</h3><p style="margin:0 0 8px">È uscito <b>${e(u.d)}</b> il ${dt(u.il)}, bolla ${nBolla(u.bolla)}. ${rip?'Aveva in riparazione':'Aveva da sostituire'} <b>${x.attrezzature.map(e).join(', ')}</b>.</p>${x.ritirato?`<p class="nota">Il ritiro del vecchio risulta già: ${chiRit(x.ritirato)}.</p>`:''}`;
  if(!ap)return testa+`<p><b>Che cos'è?</b></p>${rip?b('torna','È il suo banco che torna riparato',u.stesso?'main':''):''}${b('cambio',rip?'Sostituisce quello rotto':'Sostituisce il vecchio',rip&&u.stesso?'':'main')}${b('in_piu','È un banco in più')}</div>`;
  if(ap==='torna')return testa+`<p><b>Per tornare riparato è stato prima ritirato</b>, ma il ritiro non risulta: lo segno io, così il cliente resta con un banco e non due.</p>${vCarta(x,'torna','')}<button class="btn" data-dec0>Indietro</button></div></div>`;
  return testa+`<p><b>Il vecchio è stato ritirato?</b></p>${vCarta(x,'cambio','Se è stato ritirato lo tolgo subito al cliente e lo metto in Ritiri, da inserire in Mexal.')}<button class="btn" data-dec="cambio" data-id="${x.id}">Non ancora</button><button class="btn" data-dec0>Indietro</button></div></div>`}
function vUscite(){const l=adm()?RIC.filter(x=>x.uscita):[];return l.length?`<div class="sez">Uscite da collegare (${nr(l.length)})</div>${l.map(vUscita).join('')}${vNuovi()?'':'<div class="sez">Richieste</div>'}`:''}
const avvVecchio=x=>x.uscita_bolla&&x.stato==='aperta'?(manca2(x)?`<div class="avv r"><b>Vecchio da ritirare.</b> ${x.uscita_tipo==='torna'?'Il banco riparato':'Il nuovo'} è stato consegnato il ${dt(x.uscita_il)}, bolla ${nBolla(x.uscita_bolla)}: il vecchio risulta ancora dal cliente ${giorniDa(x.uscita_il)}.</div>`:`<div class="avv g">Uscita con la bolla ${nBolla(x.uscita_bolla)} del ${dt(x.uscita_il)}${x.uscita_tipo==='torna'?', è tornato riparato':''}. Si chiude da sola quando il ritiro del vecchio risulta in Mexal.</div>`):x.tipo==='riparazione'&&x.ritirato&&x.stato==='aperta'?`<div class="avv">Il banco è stato ritirato: ${chiRit(x.ritirato)}.</div>`:'';
async function decidi(id,a,b){if(b)b.disabled=true;try{const x=await rpc('decidi_uscita',{p_id:id,p_carta:false,p_foglio:null,p_q:1,p_data:null,p_bolla:null,...a});dec=null;await carica();
    ok={chiusa:'Collegata: il ritiro del vecchio c\'era già.',ritiro:'Fatto. Il ritiro è in Ritiri, da inserire in Mexal.',da_ritirare:'Fatto. Il vecchio resta in vista tra le richieste da fare finché non viene ritirato.',in_piu:'Va bene: resta come banco in più e la richiesta rimane aperta.',annullata:'Annullato: ti richiedo che cos\'è quell\'uscita.'}[x];okT='g';vai()}catch(x){if(b)b.disabled=false;throw x}}
const inFase=(x,f)=>fase(x)===f||f==='da'&&ME.ruolo==='autista'&&fase(x)==='prep';
const fase=x=>x.stato==='evasa'?'evasa':x.fatta_il?'fatte':x.preparata_il?'prep':'da',conBolla=x=>!['riparazione','anomalia'].includes(x.tipo),nBolle=l=>l.map(b=>e(b.split('/').slice(1).join('/')+' del '+b.slice(0,4))).join(' e ');
const bdgFase=x=>({da:()=>x.presa_nome?bdg(x.presa_mia?'La fai tu':'Presa in carico'):bdg('Da fare','o'),prep:()=>bdg('Preparata'),fatte:()=>bdg(FATTA[x.tipo]+', da confermare','g'),evasa:()=>bdg(conBolla(x)?'Contabilizzata':'Chiusa','g')})[fase(x)]();
function azUff(x){
  if(!adm()||x.locale)return '';const f=fase(x),b=(a,t,m='')=>`<button class="btn ${m}" data-fase="${a}" data-id="${x.id}">${t}</button>`,nota=t=>`<div class="f"><label for="ri${x.id}">${t}</label><input type="text" id="ri${x.id}" maxlength="300" autocomplete="off"></div>`;
  if(f==='evasa')return `<button class="btn full" data-fase="riapri" data-id="${x.id}">Riapri</button>`;
  const col=dec?.id===x.id&&dec.cosa==='carta'?vCarta(x,'carta','Lo tolgo subito al cliente e lo metto in Ritiri, da inserire in Mexal.')+'<button class="btn" data-dec0>Indietro</button></div>':'';
  const bloc=['ritiro','sostituzione','riparazione'].includes(x.tipo)&&x.cod&&x.attrezzature.length&&!x.con_ritiro&&!x.ritirato&&!x.uscita&&!x.bolla_vista?.length?`<button class="btn full${manca2(x)?' main':''}" data-dec1="carta" data-id="${x.id}">${x.tipo==='riparazione'?'Portato in sede con il blocco di carta':(x.tipo==='sostituzione'?'Vecchio ritirato':'Ritirato')+' con il blocco di carta'}</button>`:'';
  if(col)return col;
  if(manca2(x))return bloc+`<button class="btn full" data-decx="${x.id}">Ho sbagliato, ricollega l'uscita</button>`;
  const vista=x.bolla_vista?.length?`<div class="avv"><b>In Mexal c'è la bolla ${nBolle(x.bolla_vista)}</b> per questo cliente. È di questa richiesta?<div class="az">${b('contabilizzata','Sì, contabilizza','main')}${b('non_e_questa','No')}</div></div>`:'';
  if(f==='fatte')return bloc+vista+(conBolla(x)&&!vista&&!x.uscita_bolla?`<p class="nota">${DIV.has(x.cod)?'Quando carichi la stampa ti chiedo conferma: le bolle non dicono il punto vendita.':'Passa in Contabilizzate da sola quando carichi la stampa PDF o il file comodati.'}</p>`:'')+`<div class="az">${vista?'':b('contabilizzata',conBolla(x)||x.uscita_bolla?'Contabilizza a mano':'Conferma',conBolla(x)||x.uscita_bolla?'':'main')}${x.con_ritiro?'':(x.preparata_il?b('preparate','Rimetti in Preparate'):'')+b('da_fare','Rimetti in Da fare')}</div>`;
  return bloc+vista+inp('rd'+x.id,'Non prima del','date',x.dal_il||'').replace('<input',`<input data-dal="${x.id}"`)+nota('Nota (facoltativa)').replace('<input','<input placeholder="Es. fatta da Marco, sentito per telefono"')+`<div class="az">${f==='da'&&['consegna','nuovo','sostituzione'].includes(x.tipo)?b('preparata','Segna come preparata','main'):''}${b('fatta','Segna come '+FATTA[x.tipo].toLowerCase(),f==='prep'||!['consegna','nuovo','sostituzione'].includes(x.tipo)?'main':'')}${f==='prep'?b('da_fare','Rimetti in Da fare'):''}${x.tipo==='riparazione'?`<button class="btn" data-nonrip="${x.id}">Non si ripara: da sostituire</button>`:''}</div>`}
function azRich(x){if(x.locale||x.stato!=='aperta'||x.fatta_il||ME.ruolo==='agente')return '';const b=(a,t,m='')=>`<button class="btn ${m}" data-az="${a}" data-id="${x.id}">${t}</button>`;
  if(adm())return x.presa_nome?`<div class="az">${b('lascia','Togli a '+e(x.presa_nome))}</div>`:'';
  // tecnici e autisti hanno gli stessi pulsanti: chi prepara non e' per forza chi consegna, quindi "preparata" c'e' anche se l'ha presa un altro
  const daPrep=['consegna','nuovo','sostituzione'].includes(x.tipo)&&!x.uscita_bolla,prep=!daPrep?'':!x.preparata_il?b('preparata','Segna come preparata'):x.preparata_nome===ME.nome?b('non_preparata','Non è pronta'):'';
  if(x.presa_nome&&!x.presa_mia)return prep?`<div class="az">${prep}</div>`:'';
  const qui=x.presa_mia||!conBolla(x),rip=x.tipo==='riparazione';
  return (qui?`<div class="f"><label for="ri${x.id}">${rip?'Cosa hai fatto':'Nota'} (facoltativo)</label><input type="text" id="ri${x.id}" maxlength="300" autocomplete="off"${rip?' placeholder="Es. cambiato il termostato"':''}></div>`:'')
   +`<div class="az">${x.presa_mia?(x.cod&&cli(x.cod)&&['ritiro','sostituzione'].includes(x.tipo)?`<button class="btn main" data-cl="${e(x.cod)}">Vai al ritiro</button>`:''):b('prendi','La prendo io',conBolla(x)?'main':'')}${qui?b('fatta','Segna come '+FATTA[x.tipo].toLowerCase(),x.tipo==='ritiro'?'':'main'):''}${prep}${rip?`<button class="btn" data-nonrip="${x.id}">Non si ripara: da sostituire</button>`:''}${x.presa_mia?b('lascia','Non posso più'):''}</div>`}
// foglio da stampare per chi va dal cliente (Alfonso, 27/12): tutte le attrezzature che ha, in evidenza quelle della richiesta, e quello che si sa del cliente
const DAF={ritiro:'DA RITIRARE',sostituzione:'DA SOSTITUIRE',riparazione:'DA RIPARARE',anomalia:'DA CONTROLLARE'};
function foglio(x){
  const c=cliR(x.cod),k=CON.get(x.cod)||['','','','',''],qui=DAF[x.tipo],ha=(c?.a||[]).filter(a=>resta(a)>0),mia=a=>!!qui&&x.attrezzature.includes(a.d),pri=ha.filter(a=>a.tipo!=='accessorio'||mia(a)).sort((a,b)=>mia(b)-mia(a)),acc=ha.filter(a=>a.tipo==='accessorio'&&!mia(a)),fuori=x.attrezzature.filter(d=>!qui||!ha.some(a=>a.d===d)),dv=doveR(x);
  const dl=l=>`<table class="fd">${l.filter(y=>y[1]).map(([a,b])=>`<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>`,riga=(q,d,m,p='')=>`<tr${m?' class="si"':''}><td class="fq">${q}</td><td>${e(d)}${p?`<small>${p}</small>`:''}</td><td class="fs">${m||''}</td></tr>`;
  const quando=x.stato==='evasa'||x.fatta_il?'':subitoR(x)?'IL PRIMA POSSIBILE':x.dal_il?'NON PRIMA DEL '+dt(x.dal_il):'';
  return `<div class="ft"><img src="img/logo-carta.png" alt=""><div><b>MAGRINI R. &amp; CECI G. S.n.c.</b><br>Via Norvegia, 5 - 64026 Roseto degli Abruzzi (TE)<br>Tel. 085 8941066</div></div>
  <h1>${e(RT[x.tipo])}</h1>${quando?`<p class="fw ${x.subito?'fr':'fo'}">${quando}</p>`:''}${x.telefonare?'<p class="fw">TELEFONARE PRIMA DI ANDARE</p>':''}
  ${dl([['Cliente',`<b>${e(x.ragione)}</b>${x.cod&&!provv(x.cod)?', cod. '+e(vero(x.cod)):' (nuovo)'}`],[dv?'Luogo del banco':'Indirizzo',dv?`<b>${e(dv)}</b>`:e([x.indirizzo||c?.ind,x.localita].filter(Boolean).join(', '))+(x.prov?` (${e(x.prov)})`:'')],[x.tipo==='nuovo'?'Sede legale':'Indirizzo in Mexal',dv?e([x.indirizzo||c?.ind,x.localita].filter(Boolean).join(', '))+(x.prov?` (${e(x.prov)})`:''):''],['Telefono',e(x.telefono||c?.tel||'')],['Cellulare',e(x.cellulare||k[1])],['Con chi parlare',e(x.referente||k[0])],['Giorno di chiusura',e(x.chiusura||k[3])&&`<b>${e(x.chiusura||k[3])}</b>`],['Orari',e(x.orari||k[2])],['Agente',e(x.agente)],['Note',e(x.note||'').replace(/\n/g,'<br>')],['Nota ufficio',e(x.risposta||'')]])}
  ${!qui&&fuori.length?`<h2>Da consegnare</h2><table class="fa">${fuori.map(d=>riga('',d,'DA CONSEGNARE')).join('')}</table>`:''}
  ${x.sostituire_con?`<h2>Da portare al suo posto</h2><table class="fa">${riga('',x.sostituire_con,'DA CONSEGNARE')}</table>`:''}
  <h2>Attrezzature che ha il cliente</h2>
  ${pri.length||qui&&fuori.length?`<table class="fa"><tr><th class="fq">Pezzi</th><th>Attrezzatura</th><th></th></tr>${qui?fuori.map(d=>riga('',d,qui,'non è nell\'elenco del cliente')).join(''):''}${pri.map(a=>riga(nr(resta(a)),a.d,mia(a)?qui:'',[e(a.art),a.fonte==='ferrero'?'proprietà Ferrero':'',a.alt?'presso '+e(a.ind):'',mia(a)&&resta(a)>1&&x.tipo==='ritiro'?'quanti pezzi: ______':''].filter(Boolean).join(', '))).join('')}</table>`:'<p>Nessuna attrezzatura in elenco.</p>'}
  ${acc.length?`<p class="fc"><b>Accessori:</b> ${acc.map(a=>`${nr(resta(a))} ${e(a.d)}`).join(', ')}</p>`:''}
  <p class="fn">Richiesta di ${e(x.utente_nome)}${x.creata_il?' del '+dto(x.creata_il):''}. Stampato il ${dto(new Date().toISOString())}.</p>`}
async function stampaRich(id){
  const x=[...RIC,...(EVASE||[])].find(y=>y.id===id);if(!x)return;$('#stampa')?.remove();
  const f=document.createElement('div');f.id='stampa';f.innerHTML=foglio(x);document.body.append(f);
  try{await f.querySelector('img').decode()}catch(_){f.querySelector('img').remove()}
  const t=document.title;document.title=`${RT[x.tipo]} - ${x.ragione}`;window.print();document.title=t}
function vRich(){
  caricaNuovi();
  if(!EVASE&&!OFF)rpc('elenco_richieste',{p_evase:true}).then(x=>{EVASE=x;if(tab==='rich'&&form===null&&!cl)disegna()}).catch(avviso);
  const l=(fs!=='evasa'?daCoda('richiesta').map(x=>({...x,ragione:x.ragione||cliR(x.cod)?.nome||'',localita:x.localita||cliR(x.cod)?.loc||'',prov:x.prov||'',agente:cliR(x.cod)?.ag||'',utente_nome:ME.nome,creata_il:null})).concat(RIC):EVASE||[]).filter(x=>inFase(x,fs)&&(!ft||x.tipo===ft)),quante=f=>f==='evasa'?EVASE?.length??'…':RIC.filter(x=>inFase(x,f)).length+(f==='da'?daCoda('richiesta').length:0);
  const k={data:()=>'',agente:x=>x.agente||'zz',zona:x=>zonaR(x).join(' ')}[fo];l.sort((a,b)=>(fo==='zona'?zonaR(a)[0].localeCompare(zonaR(b)[0]):k(a).localeCompare(k(b)))||manca2(b)-manca2(a)||subitoR(b)-subitoR(a)||k(a).localeCompare(k(b))||(fo==='data'?0:1)&&String(b.creata_il).localeCompare(String(a.creata_il)));
  const poi=l.filter(dopoR).sort((a,b)=>a.dal_il.localeCompare(b.dal_il)),np=l.length-poi.length;l.splice(0,l.length,...l.filter(x=>!dopoR(x)),...poi);let g='';
  return `<button class="btn main full" style="margin-top:0" data-form="rich">Nuova richiesta</button>${vUscite()}${adm()?vNuovi():''}
  <div class="kpi fasi${ME.ruolo==='autista'?' tre':''}">${Object.entries(FASI).filter(([f])=>f!=='prep'||ME.ruolo!=='autista').map(([f,t])=>`<button data-fs="${f}" aria-pressed="${fs===f}"><b>${quante(f)}</b>${t}</button>`).join('')}</div>
  <div class="fil"><label>Tipo<select id="ft">${opt({'':'Tutti',...RT},ft)}</select></label><label>Ordina per<select id="fo">${opt({data:'Data',agente:'Agente',zona:'Zona'},fo)}</select></label></div>`
  +(np||!poi.length?'':'<p class="nota">Per ora niente da fare subito.</p>')+(l.map((x,i)=>{const h=i>=np?(i===np?`Più avanti (${poi.length})`:g):fo==='agente'?x.agente||'Senza agente':fo==='zona'?'Provincia '+(zonaR(x)[0]||'?'):'',t=h&&h!==g?`<div class="sez">${e(h)}</div>`:'';g=h;return t+`<div class="card"><div class="az" style="margin:0;justify-content:space-between"><h3>${RT[x.tipo]}${x.era_riparazione&&x.tipo==='sostituzione'?' <small>(era una riparazione)</small>':''}</h3>${x.locale?bdg(x.errore?'Non inviata':'In attesa di linea',x.errore?'r':'o'):x.uscita?bdg('Uscita da collegare','o'):manca2(x)?bdg('Vecchio da ritirare','r'):bdgFase(x)}</div>${avvVecchio(x)}${manca2(x)?'':avvDal(x)}${x.telefonare&&x.stato==='aperta'&&!x.fatta_il?'<div class="avv"><b>Telefonare prima di andare.</b></div>':''}
  <dl class="kv"><dt>Cliente</dt><dd>${e(x.ragione)}${x.cod&&!provv(x.cod)?', cod. '+e(vero(x.cod)):' (nuovo)'}</dd>${x.tipo==='nuovo'&&doveR(x)?`<dt>Consegna</dt><dd>${mappa(doveR(x))}</dd><dt>Sede legale</dt><dd>${mappa(x.indirizzo,x.localita,x.prov)}</dd>`:`<dt>Dove</dt><dd>${mappa(x.indirizzo||x.locale&&cliR(x.cod)?.ind,x.localita,x.prov)}</dd>${doveR(x)?`<dt>Il banco è in</dt><dd><b>${e(doveR(x))}</b></dd>`:''}`}${x.telefono?`<dt>Telefono</dt><dd>${tel(x.telefono)}</dd>`:''}${x.cellulare||x.referente?`<dt>Cellulare</dt><dd>${x.cellulare?tel(x.cellulare):''}${x.referente?` ${e(x.referente)}`:''}</dd>`:''}${x.orari?`<dt>Orari</dt><dd>${e(x.orari)}</dd>`:''}${x.chiusura?`<dt>Chiuso</dt><dd>${e(x.chiusura)}${x.stato==='aperta'&&chiuso(x.chiusura)?' '+bdg('Oggi chiuso','r'):''}</dd>`:''}${x.attrezzature.length?`<dt>Cosa</dt><dd>${x.attrezzature.map(e).join('<br>')}${x.anno_scorso?'<br>'+bdg('Come l\'anno scorso'):''}</dd>`:''}${x.sostituire_con?`<dt>Con</dt><dd>${e(x.sostituire_con)}</dd>`:''}${x.per_il?`<dt>Per il</dt><dd>${dt(x.per_il)}</dd>`:''}${x.agente?`<dt>Agente</dt><dd>${e(x.agente)}</dd>`:''}<dt>Inviata da</dt><dd>${e(x.utente_nome)}${x.creata_il?', '+dto(x.creata_il):''}</dd>${!x.locale&&(adm()||x.utente_nome===ME.nome)&&(x.stato==='aperta'||x.mail_il)?`<dt>Mail</dt><dd>${posta(x,'richiesta',UFFICIO)}</dd>`:''}${x.note?`<dt>Note</dt><dd style="white-space:pre-line">${e(x.note)}</dd>`:''}${x.presa_nome?`<dt>In carico a</dt><dd>${e(x.presa_nome)}, ${dto(x.presa_il)}</dd>`:''}${x.preparata_il?`<dt>Preparata</dt><dd>${e(x.preparata_nome)}, ${dto(x.preparata_il)}</dd>`:''}${x.fatta_il?`<dt>${FATTA[x.tipo]}</dt><dd>${dto(x.fatta_il)}, ${e(x.fatta_nome||'')}${x.fatta_nota?', '+e(x.fatta_nota):''}</dd>`:''}${x.evasa_il?`<dt>${conBolla(x)?'Contabilizzata':'Chiusa'}</dt><dd>${dto(x.evasa_il)}${x.contab_bolle?.length?', bolla '+nBolle(x.contab_bolle):x.contab_da==='file'?', dal file comodati':x.contab_da==='mano'?', a mano':''}</dd>`:''}${x.risposta?`<dt>Nota ufficio</dt><dd>${e(x.risposta)}</dd>`:''}</dl>
  ${x.errore?`<div class="avv r">${e(x.errore)}</div>`:''}${x.scheda?.length?`<details><summary>Scheda cliente${x.scheda_num?' n. '+x.scheda_num:''}</summary><dl class="kv">${x.scheda.map(([a,b])=>`<dt>${e(a)}</dt><dd>${e(b)}</dd>`).join('')}</dl></details>`:''}
  ${x.stato==='aperta'&&!x.fatta_il?portami(...doveR(x)?[doveR(x)]:[x.indirizzo,x.localita,x.prov]):''}${x.locale?'':`<button class="btn full" style="margin-bottom:10px" data-stampa="${x.id}">Stampa il foglio</button>`}${azRich(x)}${adm()&&(NUOVI||[]).some(n=>n[0]===x.cod)?`<button class="btn full" data-anag="${e(x.cod)}">Modifica anagrafica${provv(x.cod)?' e codice':''}</button>`:''}${azUff(x)}</div>`}).join('')||(fs==='evasa'&&!EVASE&&!OFF?'<p class="nota">Carico…</p>':vuoto('Nessuna richiesta')))}

/* ---------- uscite: cosa e' stato consegnato (o ritirato) in un giorno o in un periodo ---------- */
let US=null,uq='',up='sett',ud='',ua='',uv='',uc=0;
const PER={ultimo:'Ultimo giorno',sett:'Ultimi 7 giorni',mese:'Ultimi 30 giorni',date:'Scegli le date'};
async function caricaUsc(){
  const n=++uc,oggi=new Date(),fa=g=>iso(new Date(oggi-g*864e5));let a={p_verso:uv||null};
  if(up==='sett')a={...a,p_dal:fa(6),p_al:iso(oggi)};else if(up==='mese')a={...a,p_dal:fa(29),p_al:iso(oggi)};else if(up==='date')a={...a,p_dal:ud,p_al:ua<ud?ud:ua};
  try{const x=await rpc('uscite',a);if(n===uc)US=x}catch(x){if(n===uc)US={errore:senzaRete(x)?'Le uscite si vedono solo con la linea.':x.message,righe:[]}}
  if(n===uc&&tab==='usc'&&!cl&&form===null)disegna()}
function vUsc(){
  if(!US)caricaUsc();
  const k=norm(uq).trim().split(/\s+/).filter(Boolean),l=(US?.righe||[]).filter(x=>k.every(y=>norm(x.join(' ')).includes(y))),gg=new Map();
  for(const x of l){const g=gg.get(x[0])||new Map();gg.set(x[0],g);const c=g.get(x[3])||[];g.set(x[3],c);c.push(x)}
  const pz=v=>l.reduce((s,x)=>x[1]===v?s+x[10]:s,0),nz=(n,a,b)=>`${nr(n)} ${n===1?a:b}`,giorno=d=>new Date(d+'T12:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  return `<div class="fil due2"><label>Periodo<select id="up">${opt(PER,up)}</select></label><label>Cosa<select id="uv">${opt({'':'Consegne e ritiri',C:'Solo consegne',R:'Solo ritiri'},uv)}</select></label>${up==='date'?`<label>Dal<input type="date" id="ud" value="${e(ud)}"></label><label>Al<input type="date" id="ua" value="${e(ua)}"></label>`:''}</div>
  <input type="search" id="uq" value="${e(uq)}" placeholder="Cliente, paese, ${ME.ruolo==='agente'?'':'agente, '}modello" aria-label="Cerca nei movimenti">
  ${!US?'<p class="nota">Carico…</p>':US.errore?vuoto(e(US.errore)):`<p class="nota"><b>${(n=>nr(n)+(n===1?' cliente':' clienti'))(new Set(l.map(x=>x[3])).size)}, ${[uv!=='R'&&nz(pz('C'),'pezzo consegnato','pezzi consegnati'),uv!=='C'&&nz(pz('R'),'ritirato','ritirati')].filter(Boolean).join(', ')}</b>${US.ultimo?`. Bolle caricate fino al ${dt(US.ultimo)}`:''}</p>`
   +([...gg].map(([d,g])=>`<div class="sez">${giorno(d)}</div><div class="list">${[...g].map(([cod,r])=>{const x=r[0],t=D.cli.has(cod)||DIV.has(cod)?'button':'div';return `<${t} class="row" ${t==='button'?`${DIV.has(cod)?'data-gr':'data-cl'}="${e(cod)}"`:''}><span class="t"><b>${e(x[4])}</b><small>${e(x[5])}${x[6]?' ('+e(x[6])+')':''}${ME.ruolo!=='agente'&&x[7]?', agente '+e(x[7]):''}</small>${r.map(y=>`<span class="us">${bdg(y[1]==='R'?'Ritirato':'Consegnato',y[1]==='R'?'o':'g')} ${nr(y[10])} x ${e(y[9])}</span>`).join('')}</span></${t}>`}).join('')}</div>`).join('')||vuoto(US.ultimo?'Niente in questo periodo':'Non ci sono ancora dati'))}`}

/* ---------- file di Mexal e stampe ---------- */
const COL=[['prov','Provincia'],['loc','Località'],['ag','Agente'],['tipo','Tipo di attrezzatura'],['art','Modello'],['res','Residuo']];
let pre=null,aperto='',cercaP='',esito='',arts=null,occupato='';
const nuoviF=()=>({tolti:{res:['0']},mano:[]}),FF={};
const tipoDa=d=>/^(SPATOL|VASCH|PORTA ?CONI|PORTAPAL|EUROSUPP|SUPPORTO|CESTELL|CARTELL|CAVALLETT|ADESIV|COPERCHI|INSEGNA|SEDI|TAVOL|OMBREL|GAZEBO|GETTAC|TEGLIE|SPECCHIO|VELA|SOFT GR)/i.test(d)?'accessorio':/\bORZ|DELIX/i.test(d)?'orzina':/SCALDAC|FRULLAT|MONTAPANNA|PIASTRA|GRIGLIA|CREPIER|PORZIONAT/i.test(d)?'altro':/FORN(O|ETTO)/i.test(d)?'forno':/SOFT ICE|MACCHINA SOFT|GRANIT|SORBY|MANTECATORE|MANTY|PASTORIZZ/i.test(d)?'soft':/VETRIN|FESTIVAL|ISETTA|ISABELLA/i.test(d)?'vetrina':/C[O0]NS|\bESP|ISOLA|FREEZER|IGLOO|ICE CUBE|VIC ?22|CANTINETTA|CARRETT|CARRELLO|FROST|UGUR|GLOBO|SLANT|ARMADIO|AVANCASSA|CONGELATORE/i.test(d)?'banco':'accessorio';
const script=u=>new Promise((ok,no)=>{if($(`script[src="${u}"]`))return ok();const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>{s.remove();no(Error('Serve la linea per leggere il file'))};document.head.append(s)});
const respira=()=>new Promise(r=>setTimeout(r,30));
function lavoro(t){occupato=t;const l=$('#lav');if(l)l.textContent=t}
async function preparaTipi(){if(arts)return;arts={};for(let i=0;;i+=1000){const l=await sel(sb.from('articoli').select('codice,tipo').order('codice').range(i,i+999));for(const a of l)arts[a.codice]=a.tipo;if(l.length<1000)break}}
const chiave=r=>[r.cod,r.art,r.ind,r.loc].join('|');
const rigaF=r=>{r.k=chiave(r);r.tipo=r.tipo||arts[r.art]||tipoDa(r.d);r.res=String(r.residuo);return r};
async function leggiExcel(f,fonte){
  await script(XLS);lavoro('Leggo il file…');await respira();
  const w=XLSX.read(await f.arrayBuffer(),{sheets:['Movimentato'],cellFormula:false,cellHTML:false,cellText:false,cellStyles:false}),s=w.Sheets.Movimentato;
  if(!s)throw Error('Non è il file dei comodati: manca il foglio "Movimentato".');
  const t=XLSX.utils.sheet_to_json(s,{header:1,raw:true,defval:null}),h=(t[1]||[]).map(x=>norm(x).trim());
  if(!/^cod.?cliente/.test(h[0]||'')||!/mov/.test(h[16]||'')||!/resa/.test(h[17]||'')||h[18]!=='residuo')throw Error('Le colonne del file non sono quelle solite: fammelo vedere prima di caricarlo.');
  const x=v=>String(v??'').trim(),n=v=>{const k=Math.round(Number(v||0));if(!Number.isFinite(k))throw Error('Nel file c\'è una quantità che non è un numero: '+v);return k};
  const righe=t.slice(2).filter(r=>x(r[0])).map(r=>rigaF({cod:typeof r[0]==='number'?r[0].toFixed(5):x(r[0]),nome:x(r[1]),ind:x(r[2]),loc:x(r[3]),prov:x(r[4]),tel:x(r[5]),ag:x(r[6]),art:x(r[10]),d:x(r[12]),mov:n(r[16]),resa:n(r[17]),residuo:n(r[18])}));
  if(fonte==='ferrero'&&righe.length>10000)throw Error('Questo sembra il file generale, non quello Ferrero.');
  if(fonte==='generale'&&righe.length<10000&&!await chiedi(`Il file ha solo ${nr(righe.length)} righe: il generale di solito ne ha più di 30.000. Vado avanti lo stesso?`))throw Error('Caricamento fermato.');
  return righe}
// una riga della stampa "scheda movimenti di magazzino". Codice articolo = primi 12 caratteri
const RXM=/^(.*?)\s*(\d{3}\.\d{5})\s+(\d{3}\.\d{5})?\s*(\d\d)\/(\d\d)\/(\d\d)\s*\*?\s+\*?\w+\s+(\d+)\s*\/\s*(\d+)\s+\w+\s+((?:\d+\*)?-?[\d.]+(?:,\d+)?)\s+(.*)$/;
function rigaStampa(items){
  let t='',cod='',taglio=null;const x0=items[0].x;
  for(const i of items){if(taglio===null&&i.s.trim()&&i.x>x0+28){taglio=t.length;cod=t.trim()}t+=i.s}
  const m=t.trimEnd().match(RXM);if(!m)return null;
  let testa=m[1].trimEnd(),art,d;
  if(cod.length<=12&&taglio<=testa.length){art=cod;d=testa.slice(taglio).trim()}else{art=testa.slice(0,12).trim();d=testa.slice(12).trim()}
  const z=m[10].match(/E\s.*?\d,\d+\s+(\d+)(?![\d,.+\/])(?:\s+(\d+)(?![\d,.+\/]))?/);
  return [m[7],+m[8],`20${m[6]}-${m[5]}-${m[4]}`,m[2],art,d||art,m[9].split('*').reduce((t,v)=>t*Number(v.replace(/\./g,'').replace(',','.')),1),z?z[1]:'',z?.[2]||'',m[3]||'',false]}
async function leggiStampa(f){
  await script(PDFJS+'pdf.min.js');pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.js';
  const d=await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise,out=[],strane=[];let titolo=false;
  for(let p=1;p<=d.numPages;p++){
    if(p%5===1){lavoro(`Leggo la stampa: pagina ${p} di ${d.numPages}`);await respira()}
    const g=await d.getPage(p),t=await g.getTextContent();let r=[],y=null;
    const chiudi=()=>{const s=r.map(i=>i.s).join('');if(/MOVIMENTI DI MAGAZZINO/.test(s))titolo=true;if(/\d{3}\.\d{5}/.test(s)&&/\d\d\/\d\d\/\d\d/.test(s)){const m=rigaStampa(r);m&&Number.isInteger(m[6])?out.push(m):strane.push(s.trim())}r=[]};
    for(const i of t.items){const yy=Math.round(i.transform[5]);if(y!==null&&Math.abs(yy-y)>1&&r.length)chiudi();y=yy;if(i.str)r.push({x:i.transform[4],s:i.str})}
    if(r.length)chiudi();g.cleanup()}
  if(!titolo||!out.length)throw Error('Non è la "Stampa scheda movimenti di magazzino" di Mexal, o è vuota.');
  if(strane.length)throw Error(`${strane.length} righe della stampa non si leggono, quindi non carico niente. La prima: ${strane[0].slice(0,120)}`);
  return out}
const errMag=r=>{const m=r[7]+'-'+r[8];return !(r[0]==='2'?['3-1','25-24']:['1-3','24-25','3-1','25-24']).includes(m)};
// della stampa entrano solo le bolle dalla data scelta in poi
function taglia(da){pre.da=da;pre.st=pre.tutte.filter(r=>r[2]>=da);pre.err=pre.st.filter(errMag);pre.righe=pre.righeT.filter(r=>r.r[2]>=da);const c=new Set(pre.righe.map(r=>r.cod));pre.nuovi=pre.nuoviT.filter(x=>c.has(x))}
// anagrafica di Mexal: solo i clienti e solo i dati che servono, i fornitori restano fuori
async function apriAna(f){
  esito='';lavoro('Leggo il file…');disegna();
  try{
    await script(XLS);await respira();const w=XLSX.read(await f.arrayBuffer(),{cellFormula:false,cellHTML:false,cellText:false,cellStyles:false}),t=XLSX.utils.sheet_to_json(w.Sheets[w.SheetNames[0]],{header:1,raw:true,defval:null});
    const x=v=>String(v??'').trim(),h0=t.slice(0,6).findIndex(r=>{const l=r.map(y=>norm(y).trim());return l.includes('codice')&&l.includes('tipo')}),h=(t[h0]||[]).map(y=>norm(y).trim().replace(/['’`.]/g,'')),c=k=>h.findIndex(y=>k.test(y));
    const k=[c(/^codice$/),c(/^(descrizione|ragione sociale)/),c(/^indirizzo/),c(/^localita/),c(/^prov/),c(/^tel/),c(/agente/)],ti=c(/^tipo$/),ce=c(/^cell/);
    if(h0<0||k.slice(0,5).some(y=>y<0))throw Error('Non è l\'anagrafica di Mexal: servono le colonne Codice, Descrizione, Tipo, Indirizzo, Località e Prov.');
    const D1=t.slice(h0+1).filter(r=>x(r[k[0]])),cl=D1.filter(r=>/^clienti?$/.test(norm(r[ti]).trim())).map(r=>k.map((y,i)=>y<0?'':i===0&&typeof r[y]==='number'?r[y].toFixed(5):x(r[y])||(i===5&&ce>=0?x(r[ce]):'')));
    if(!cl.length)throw Error('Nel file non ci sono clienti.');
    if(!await chiedi(`${nr(cl.length)} clienti da caricare. ${nr(D1.length-cl.length)} fornitori restano fuori. Vado avanti?`)){occupato='';return disegna()}
    const lotto=await mandaLotto(cl);lavoro('Aggiorno il portale…');const y=await rpc('applica_anagrafica',{p_lotto:lotto,p_nome:f.name});
    vecOk=false;await caricaVec();esito=`<div class="avv g"><b>Anagrafica caricata: ${nr(y.clienti)} clienti</b>, ${nr(y.nuovi)} nuovi. Li trovi in Nuova richiesta.</div>${y.con_attrezzatura_fuori?`<div class="avv"><b>${nr(y.con_attrezzatura_fuori)} clienti hanno attrezzatura ma non sono più nell'anagrafica.</b> Li trovi in Anomalie.</div>`:''}`;ANA=null
  }catch(x){esito=`<div class="avv r"><b>File non caricato.</b> ${e(x.message||x)}</div>`}
  occupato='';if(tab==='file')disegna()}
// stampe degli anni passati: vanno in un archivio a parte e si vedono solo a richiesta
async function apriVecchie(f){
  esito='';lavoro('Leggo il file…');disegna();
  try{
    await preparaTipi();const st=await leggiStampa(f),v=st.filter(r=>r[2]<'2025-05-01');if(!v.length)throw Error('In questa stampa non ci sono bolle prima del 01/05/2025.');
    const lotto=await mandaLotto(v);lavoro('Aggiorno il portale…');const x=await rpc('carica_bolle_vecchie',{p_lotto:lotto});
    vecchi={};vecC={};VEN=null;esito=`<div class="avv g"><b>${nr(x.nuove)} righe vecchie caricate</b>${x.righe>x.nuove?`, ${nr(x.righe-x.nuove)} c'erano già`:''}. Le quantità non cambiano.</div>`
  }catch(x){esito=`<div class="avv r"><b>File non caricato.</b> ${e(x.message||x)}</div>`}
  occupato='';if(tab==='file')disegna()}
async function apriFile(t,f){
  if(t==='anagrafica')return apriAna(f);if(t==='vecchie')return apriVecchie(f);
  esito='';lavoro('Leggo il file…');disegna();
  try{
    await preparaTipi();
    if(t!=='stampa'){const righe=await leggiExcel(f,t),v=(await sel(sb.from('impostazioni').select('valore').eq('chiave','filtri_'+t).maybeSingle())).valore;FF[t]={tolti:{...v.tolti},mano:[...v.mano]};pre={t,righe,nome:f.name,data:iso(new Date(f.lastModified))}}
    else{
      const st=await leggiStampa(f),imp=D.agg,date=st.map(r=>r[2]).sort(),rec=st.filter(r=>{const l=imp[r[7]==='24'||r[7]==='25'?'ferrero':'generale'];return l&&r[2]>l&&!errMag(r)});
      const info=new Map();for(const c of D.cli.values())info.set(c.cod,c);const manca=[...new Set(rec.map(r=>r[3]).filter(c=>!info.has(c)))];
      for(let i=0;i<manca.length;i+=100)for(const c of await sel(sb.from('comodati').select('cod,ragione,localita,prov,agente').in('cod',manca.slice(i,i+100)).limit(1000)))info.set(c.cod,{nome:c.ragione,loc:c.localita,prov:c.prov,ag:c.agente});
      const nomi={},senza=manca.filter(c=>!info.has(c));
      for(let i=0;i<senza.length;i+=100)for(const c of await sel(sb.from('anagrafica').select('cod,ragione,localita,prov,agente').in('cod',senza.slice(i,i+100)).limit(1000))){info.set(c.cod,{nome:c.ragione,loc:c.localita,prov:c.prov,ag:c.agente});nomi[c.cod]=c.ragione}
      const ag=Object.fromEntries((await sel(sb.from('agenti').select('codice,nome'))).map(a=>[a.codice,a.nome]));
      FF.stampa={tolti:{},mano:[]};
      pre={t,tutte:st,nome:f.name,dal:date[0],al:date[date.length-1],nuoviT:manca.filter(c=>!info.has(c)),nomi,righeT:rec.map((r,i)=>{const c=info.get(r[3])||{nome:'Cliente nuovo '+r[3],loc:'',prov:'',ag:ag[r[9]]||''},rit=r[0]==='2'||r[7]==='3'||r[7]==='25';
        return Object.assign(rigaF({cod:r[3],nome:c.nome,ind:'',loc:c.loc,prov:c.prov,ag:c.ag,art:r[4],d:r[5],residuo:rit?-r[6]:r[6]}),{k:'r'+i,r,b:r[0]+'/'+r[1]+' del '+dt(r[2])})})};taglia(localStorage.getItem('stampa_da')||'2025-05-01')}
    aperto=cercaP='';mostra=60;
  }catch(x){esito=`<div class="avv r"><b>File non caricato.</b> ${e(x.message||x)}</div>`}
  occupato='';vai()}
function calcola(){const T=FF[pre.t].tolti,S=COL.map(([k])=>[k,new Set(T[k]||[])]),M=new Set(FF[pre.t].mano);const passa=(r,s)=>S.every(([k,v])=>k===s||!v.has(r[k]));return{passa,entra:r=>passa(r)&&!M.has(r.k),M}}
const nomeV=(k,v)=>k==='tipo'?D.tipi[v]||v:k==='res'?v+(v<0&&pre.t!=='stampa'?' (errore)':v==='0'?' (tutto reso)':''):v||'(vuoto)';
function vPre(){
  const F=FF[pre.t],{passa,entra,M}=calcola(),k=norm(cercaP).trim(),l=pre.righe.filter(r=>passa(r)&&(!k||norm(r.cod+' '+r.nome+' '+r.d+' '+r.art).includes(k))),n=pre.righe.reduce((s,r)=>s+entra(r),0),st=pre.t==='stampa';
  let sc='';if(aperto){const m=new Map(),et={};for(const r of pre.righe)if(passa(r,aperto)){m.set(r[aperto],(m.get(r[aperto])||0)+1);if(aperto==='art')et[r.art]=r.d+' ('+r.art+')'}const tolti=new Set(F.tolti[aperto]||[]);for(const v of tolti)if(!m.has(v))m.set(v,0);
    const vv=[...m.keys()].map(v=>[v,et[v]||nomeV(aperto,v)]).sort((a,b)=>aperto==='res'?a[0]-b[0]:a[1].localeCompare(b[1]));
    sc=`<div class="scelte"><div class="az" style="margin:0 0 4px"><button class="btn" data-tutti="1">Tutti</button><button class="btn" data-tutti="0">Nessuno</button></div>${vv.length>15?'<input type="search" id="cercav" placeholder="Cerca un valore" aria-label="Cerca un valore">':''}${vv.map(([v,t])=>`<label class="sp" data-t="${e(norm(t))}"><input type="checkbox" data-val="${e(v)}" ${tolti.has(v)?'':'checked'}><span>${e(t)}</span><small>${nr(m.get(v))} rig${m.get(v)===1?'a':'he'}</small></label>`).join('')}</div>`}
  return `<button class="btn" data-lascia>Annulla</button><div class="card" style="margin-top:10px"><h3>${{ferrero:'File Ferrero',generale:'File generale',stampa:'Stampa movimenti'}[pre.t]}: cosa carico?</h3>
  ${st?`<p class="nota">La stampa ha ${nr(pre.tutte.length)} righe, dal ${dt(pre.dal)} al ${dt(pre.al)}.</p>${inp('sda','Carica solo le bolle dal','date',pre.da)}${!pre.st.length?'<div class="avv">Nessuna bolla da questa data in poi.</div>':`<p class="nota"><b>Ne entrano ${nr(pre.st.length)}</b>${pre.tutte.length>pre.st.length?`, ${nr(pre.tutte.length-pre.st.length)} più vecchie restano fuori`:''}. ${pre.righe.length?`${nr(pre.righe.length)} sono più recenti del file Mexal e cambiano subito le quantità: le vedi qui sotto. Le altre vanno`:'Sono tutte già comprese nel file Mexal: non cambiano le quantità, vanno solo'} nello storico dei clienti. Le bolle già caricate non si contano due volte.</p>`}
   ${pre.err.length?`<div class="avv r"><b>${pre.err.length} ${pre.err.length===1?'riga ha':'righe hanno'} il magazzino sbagliato</b>: da controllare in Mexal, qui non si conta.${pre.err.slice(0,20).map(r=>`<br>Bolla ${r[0]}/${r[1]} del ${dt(r[2])}, cliente ${e(r[3])}, ${e(r[5])}: ${r[7]?'da '+r[7]+' a '+r[8]:'magazzino incompleto'}`).join('')}${pre.err.length>20?'<br>e altre '+(pre.err.length-20)+', le trovi in Anomalie':''}</div>`:''}
   ${pre.nuovi.length?`<div class="avv"><b>${pre.nuovi.length===1?'C\'è un cliente nuovo':'Ci sono '+pre.nuovi.length+' clienti nuovi'}:</b> ${pre.nuovi.map(e).join(', ')}. Nella stampa c'è solo il codice: dopo il caricamento ti chiedo i dati, oppure li inserisci quando hai tempo.</div>`:''}`
  :pre.riv?'<p class="nota">Cambi i filtri dell\'ultimo file caricato, senza ricaricarlo.</p>':`<p class="nota">Apri una colonna e togli la spunta a quello che non vuoi. I filtri restano salvati per il prossimo file.</p>${inp('pdata','Data di estrazione da Mexal','date',pre.data)}`}
  ${st&&!pre.righe.length?'':`<div class="cols">${COL.map(([c,t])=>{const z=(F.tolti[c]||[]).length;return `<button data-col="${c}" aria-expanded="${aperto===c}" class="${z?'on':''}">${st&&c==='res'?'Quantità':t}<small>${z?(z===1?'1 valore tolto':nr(z)+' valori tolti'):'tutto'}</small></button>`}).join('')}</div>${sc}
  <button class="btn" data-pulisci style="margin-top:10px">Rimetti i filtri di partenza</button>`}</div>
  ${st&&!pre.righe.length?'':`<input type="search" id="cercap" value="${e(cercaP)}" placeholder="Cerca cliente, codice o modello" aria-label="Cerca nel file">
  <p class="nota">${nr(l.length)} righe dopo i filtri. Togli la spunta per lasciarne fuori una sola.</p>
  ${l.length?`<div class="list">${l.slice(0,mostra).map(r=>`<label class="row" style="cursor:pointer"><input type="checkbox" class="ck" data-mano="${e(r.k)}" ${M.has(r.k)?'':'checked'}><span class="t"><b>${e(r.d)}</b><small>${e(r.nome)}, ${e(r.loc)}${r.prov?' ('+e(r.prov)+')':''}</small><small>${e(r.ag)}${r.b?', bolla '+e(r.b):''}</small></span><span class="q" ${r.residuo<0?'style="color:var(--red)"':''}>${r.residuo}</span></label>`).join('')}</div>`:vuoto('Nessuna riga con questi filtri')}
  ${l.length>mostra?'<button class="btn full" data-altri style="margin-bottom:10px">Mostra altre</button>':''}`}
  <div class="fondo"><span id="lav">${occupato||(st?`<b>${nr(pre.st.length-pre.err.length-pre.righe.length+n)}</b> righe da caricare`:`<b>${nr(n)}</b> righe entrano, <b>${nr(pre.righe.length-n)}</b> restano fuori`)}</span><button class="btn main" id="carica" ${(st?pre.st.length:n)&&!occupato?'':'disabled'}>${pre.riv?'Salva i filtri':'Carica nel portale'}</button></div>`}
async function mandaLotto(righe){const lotto=crypto.randomUUID(),p=[];for(let i=0;i<righe.length;i+=2000)p.push(righe.slice(i,i+2000));let f=0;const uno=async()=>{for(;p.length;){const {error}=await sb.from('caricamento').insert({lotto,dati:p.shift()});if(error)throw error;lavoro(`Carico: ${nr(Math.min(righe.length,++f*2000))} righe su ${nr(righe.length)}`)}};await Promise.all([uno(),uno(),uno()]);return lotto}
async function conferma(){
  const P=pre,{entra}=calcola(),F=FF[P.t],quale=P.t;occupato='Preparo…';$('#carica').disabled=true;lavoro('Preparo…');
  try{
    if(P.riv){const n=await rpc('salva_filtri',{p_fonte:quale,p_filtri:F});esito=`<div class="avv g"><b>Filtri salvati.</b> ${nr(n)} righe visibili nel portale.</div>`}
    else if(quale==='stampa'){
      const fuori=new Set(P.righe.filter(r=>!entra(r)).map(r=>r.r)),lotto=await mandaLotto(P.st.map(r=>fuori.has(r)?[...r.slice(0,10),true]:r));lavoro('Aggiorno il portale…');
      const x=await rpc('applica_stampa',{p_lotto:lotto,p_nomi:P.nomi});
      esito=`<div class="avv g"><b>${nr(x.nuove)} righe nuove caricate</b>${x.gia_caricate?`, ${nr(x.gia_caricate)} c'erano già`:''}. ${x.in_attesa?`${nr(x.in_attesa)} cambiano le quantità in attesa del prossimo file.`:'Le quantità non cambiano.'}</div>${x.richieste?`<div class="avv g"><b>${x.richieste===1?'1 richiesta contabilizzata':x.richieste+' richieste contabilizzate'}</b>.</div>`:''}${x.confermati?`<div class="avv g"><b>${x.confermati} ritiri verificati</b>: stesso cliente, modello e data.</div>`:''}${x.gia_in_mexal?`<div class="avv"><b>${x.gia_in_mexal} da controllare in Ritiri.</b> La bolla in Mexal ha una data vicina ma diversa: dimmi se è quel ritiro.</div>`:''}${x.errori?`<div class="avv r"><b>${x.errori} righe con magazzino sbagliato</b>: le trovi in Anomalie.</div>`:''}`}
    else{
      const estr=$('#pdata').value;if(!estr)throw Error('Metti la data di estrazione.');
      const lotto=P.lotto||(P.lotto=await mandaLotto(P.righe.map(r=>[r.cod,r.nome,r.ind,r.loc,r.prov,r.tel,r.ag,r.art,r.d,r.mov,r.resa,r.residuo])));lavoro('Aggiorno il portale…');
      const a={p_lotto:lotto,p_fonte:quale,p_estratto:estr,p_nome:P.nome,p_filtri:F};let x;
      try{x=await rpc('applica_file',a)}catch(er){if(!/più vecchio|incompleto/.test(er.message)||!await chiedi(er.message+'. Carico lo stesso?'))throw er;x=await rpc('applica_file',{...a,p_forza:true})}
      esito=`<div class="avv g"><b>${nr(x.entrate)} righe caricate</b>, ${nr(x.righe-x.entrate)} lasciate fuori dai filtri.</div>${x.richieste?`<div class="avv g"><b>${x.richieste===1?'1 richiesta contabilizzata':x.richieste+' richieste contabilizzate'}</b>.</div>`:''}${x.confermati?`<div class="avv g"><b>${x.confermati} ritiri confermati</b> e segnati come verificati.</div>`:''}${x.non_scaricati?`<div class="avv r"><b>${x.non_scaricati} non scaricati da Mexal.</b> Sono tornati in Da inserire con l'avviso.</div>`:''}${x.gia_in_mexal?`<div class="avv"><b>${x.gia_in_mexal} da controllare in Ritiri.</b> Mexal mostra già una resa: dimmi se è quel ritiro.</div>`:''}`}
    const nv=quale==='stampa'&&!P.riv?P.nuovi:null;pre=null;occupato='';arts=null;await carica();await caricaComp();
    {const n=RIC.filter(x=>x.uscita).length;if(n)esito+=`<div class="avv"><b>${n===1?'1 uscita da collegare':n+' uscite da collegare'}</b> a sostituzioni o riparazioni aperte: ${n===1?'la trovi':'le trovi'} in cima a Richieste.</div>`}
    if(!nv&&COMP.uguali)esito+=`<div class="avv g"><b>${COMP.uguali===1?'1 cliente nuovo controllato':COMP.uguali+' clienti nuovi controllati'}</b>: i dati inseriti sono uguali a quelli di Mexal.</div>`;
    if(!nv&&COMP.diversi.length)esito+=`<div class="avv"><b>${COMP.diversi.length===1?'1 cliente nuovo ha':COMP.diversi.length+' clienti nuovi hanno'} dati diversi da Mexal.</b> Li trovi in cima a Clienti.</div>`;
    const pr=nv&&COMP.nuovi.find(x=>nv.includes(x[0]));if(pr){ok=esito.replace(/<div[^>]*>|<\/div>/g,' ').trim();await apriComp(pr[0],true)}else vai();
  }catch(x){occupato='';if(!$('#carica'))return avviso(x);$('#carica').disabled=false;lavoro('');$('#lav').innerHTML=`<span style="color:var(--red)">${e(x.message||x)}</span>`}}
async function rivedi(t){lavoro('Leggo le righe…');try{const x=await rpc('righe_file',{p_fonte:t}),v=(await sel(sb.from('impostazioni').select('valore').eq('chiave','filtri_'+t).maybeSingle())).valore;
  FF[t]={tolti:{...v.tolti},mano:[...v.mano]};pre={t,riv:1,righe:x.righe.map(([cod,nome,ind,loc,prov,tel,ag,art,d,mov,resa,residuo,tipo])=>rigaF({cod,nome,ind,loc,prov,tel,ag,art,d,mov,resa,residuo,tipo}))};aperto=cercaP='';mostra=60;occupato='';vai()}catch(x){occupato='';avviso(x)}}
function vFile(){
  if(pre)return vPre();if(!IMP){IMP=[];sel(sb.from('importazioni').select('fonte,estratto_il,nome_file,righe,caricato_il').order('id',{ascending:false}).limit(8)).then(x=>{IMP=x;if(tab==='file'&&!pre)disegna()}).catch(()=>{})}
  if(!ANA){ANA={};sel(sb.from('impostazioni').select('valore').eq('chiave','anagrafica').maybeSingle()).then(x=>{ANA=x?.valore||{};if(tab==='file'&&!pre)disegna()}).catch(()=>{})}
  if(!VEN){VEN={};rpc('conta_bolle_vecchie').then(x=>{VEN=x||{};if(tab==='file'&&!pre)disegna()}).catch(()=>{})}
  const sc=(t,l,m,ac)=>`<label class="btn ${m} full">${l}<input type="file" data-file="${t}" accept="${ac}" hidden></label>`;
  return `${occupato?`<div class="avv" id="lav" role="status">${e(occupato)}</div>`:''}${esito}<div class="card"><h3>File comodati di Mexal</h3><dl class="kv"><dt>Generale</dt><dd>${D.agg.generale?'dati del '+dt(D.agg.generale):'mai caricato'}</dd><dt>Ferrero</dt><dd>${D.agg.ferrero?'dati del '+dt(D.agg.ferrero):'mai caricato'}</dd></dl>
  <p class="nota">Prima di caricarlo lo filtri come in Excel e decidi cosa entra.</p>${sc('generale','Scegli il file generale','main','.xlsm,.xlsx')}${sc('ferrero','Scegli il file Ferrero','','.xlsm,.xlsx')}
  ${D.agg.generale||D.agg.ferrero?`<div class="az">${D.agg.generale?'<button class="btn" data-riv="generale">Rivedi i filtri del generale</button>':''}${D.agg.ferrero?'<button class="btn" data-riv="ferrero">Rivedi i filtri Ferrero</button>':''}</div>`:''}</div>
  <div class="card"><h3>Stampa dei movimenti</h3><p class="nota">La stampa PDF "Scheda movimenti di magazzino", consegne o ritiri, di un giorno o di più anni. Le bolle più recenti del file aggiornano le quantità, quelle vecchie vanno solo nello storico. ${D.agg.generale?'':'<b>Carica prima il file generale.</b>'}</p>${sc('stampa','Scegli la stampa PDF','main','.pdf')}</div>
  <div class="card"><h3>Movimentazioni precedenti, dal 2017</h3><dl class="kv"><dt>Consegne</dt><dd>${VEN.c?nr(VEN.c)+' righe':'da caricare'}</dd><dt>Ritiri</dt><dd>${VEN.r?nr(VEN.r)+' righe':'da caricare'}</dd></dl><p class="nota">Le stampe degli anni passati, fino al 30/04/2025. Si vedono nella scheda del cliente solo premendo "Vedi le movimentazioni precedenti" e non cambiano le quantità.</p>${sc('vecchie','Scegli la stampa PDF','','.pdf')}</div>
  <div class="card"><h3>Anagrafica clienti</h3><dl class="kv"><dt>Clienti</dt><dd>${ANA.clienti?nr(ANA.clienti)+', caricati il '+dto(ANA.il):'già inseriti quelli movimentati nel 2025-26'}</dd></dl><p class="nota">Non serve caricare altro: in Nuova richiesta trovi già chi ha comodati e chi ha comprato nel 2025-26. Se un giorno vuoi tutti i clienti, carica qui l'Excel dell'anagrafica di Mexal: i fornitori restano fuori.</p>${sc('anagrafica','Scegli l\'anagrafica','','.xlsx,.xlsm,.xls')}</div>
  ${IMP.length?`<div class="sez">Ultimi file caricati</div><div class="list">${IMP.map(i=>`<div class="row"><span class="t"><b>${i.fonte==='ferrero'?'Ferrero':'Generale'}, dati del ${dt(i.estratto_il)}</b><small>${e(i.nome_file)}, ${nr(i.righe)} righe, caricato il ${dto(i.caricato_il)}</small></span></div>`).join('')}</div>`:''}`}

/* ---------- anomalie, visibilita', utenti ---------- */
let aq='',aco='',aag='',apr='',ANA=null,VEN=null;
const ACO={'':'Tutte',neg:'Quantità negative',acc:'Accessori negativi',bol:'Bolle con magazzino sbagliato',ana:'Non più in anagrafica',tel:'Senza telefono'};
function vAnom(){
  if(!ANOM){ANOM=[];sel(sb.from('movimenti').select('bolla,data,cod,descrizione,quantita,da,al').eq('errore',true).order('data',{ascending:false}).limit(200)).then(x=>{ANOM=x;if(tab==='anom'&&!cl)disegna()}).catch(()=>{})}
  const tutti=[...D.cli.values()],k=norm(aq).trim().split(/\s+/).filter(Boolean),attivi=!!(k.length||aco||aag||apr);
  const dentro=(c,...x)=>(!aag||c?.ag===aag)&&(!apr||c?.prov===apr)&&k.every(y=>norm([c?.cod,c?.nome,c?.ind,c?.loc,c?.ag,c?.tel,...x].join(' ')).includes(y));
  const neg=acc=>tutti.flatMap(c=>c.a.filter(a=>a.q<0&&(a.tipo==='accessorio')===acc&&dentro(c,a.d,a.art)).map(a=>[c,a])),nt=tutti.filter(c=>!c.tel&&pezzi(c)&&dentro(c)),fu=VTUT.size?tutti.filter(c=>!VTUT.has(c.cod)&&pezzi(c)&&dentro(c)):[],bo=ANOM.filter(m=>dentro(cli(m.cod)||{cod:m.cod},m.bolla,dt(m.data),m.descrizione));
  const uni=f=>[...new Set(tutti.map(f).filter(Boolean))].sort((x,y)=>x.localeCompare(y)),scelta=(id,t,l,v)=>`<div><label for="${id}">${t}</label><select id="${id}">${opt(l,v)}</select></div>`,lista=(v,l)=>({'':v,...Object.fromEntries(l.map(x=>[x,x]))});
  const blocco=(c,t,l,ap)=>aco&&aco!==c?'':`<details ${ap||attivi&&l.length?'open':''} class="card"><summary>${t} (${nr(l.length)})</summary>${l.length?`<div class="list">${l.slice(0,300).join('')}</div>${l.length>300?`<p class="nota">Vedi le prime 300: usa la ricerca per trovare le altre.</p>`:''}`:`<p class="nota">${attivi?'Niente con questi filtri':'Tutto a posto'}</p>`}</details>`;
  const riga=([c,a])=>{const s=c.a.filter(b=>b!==a&&b.tipo===a.tipo&&b.q>0);return `<button class="row" data-cl="${e(c.cod)}"><span class="q" style="color:var(--red)">${a.q}</span><span class="t"><b>${e(a.d)} (${e(a.art)})</b><small>${e(c.nome)}, ${e(c.loc)}, cod. ${e(c.vero)}</small>${s.length&&a.tipo!=='accessorio'?`<small>forse reso col codice sbagliato: ha anche ${e(s.map(b=>b.q+' '+b.art).join(', '))}</small>`:''}</span></button>`};
  return `<input type="search" id="aq" value="${e(aq)}" placeholder="Cliente, codice, paese, modello o bolla" aria-label="Cerca nelle anomalie">
  <div class="card filtri">${scelta('aco','Cosa',ACO,aco)}${scelta('aag','Agente',lista('Tutti',uni(c=>c.ag)),aag)}${scelta('apr','Provincia',lista('Tutte',uni(c=>c.prov)),apr)}</div>${attivi?'<button class="btn" data-aniente style="margin-bottom:10px">Togli i filtri</button>':''}`
  +blocco('neg','Quantità negative',neg(false).map(riga),1)
  +blocco('bol','Bolle con magazzino sbagliato',bo.map(m=>`<div class="row"><span class="t"><b>Bolla ${e(m.bolla.split('/').slice(1).join('/'))} del ${dt(m.data)}: ${m.da?'da '+e(m.da)+' a '+e(m.al):'magazzino incompleto'}</b><small>${m.quantita} ${e(m.descrizione)}</small><small>${e(cli(m.cod)?.nome||'Cliente')} ${e(m.cod)}</small></span></div>`),1)
  +blocco('acc','Accessori con quantità negativa',neg(true).map(riga))
  +blocco('ana','Hanno attrezzatura ma non sono più nell\'anagrafica Mexal',fu.map(c=>`<button class="row" data-cl="${e(c.cod)}"><span class="q">${pezzi(c)}</span><span class="t"><b>${e(c.nome)}</b><small>${e(c.loc)}, cod. ${e(c.vero)}${c.ag?', '+e(c.ag):''}</small></span></button>`))
  +blocco('tel','Clienti con attrezzatura ma senza telefono',nt.map(c=>`<button class="row" data-cl="${e(c.cod)}"><span class="t"><b>${e(c.nome)}</b><small>${e(c.loc)}, ${e(c.ag)}</small></span></button>`))}
let VIS=null;
let VART=null,visAp='',visQ='',UFF=null,ufQ='',ufV='si',ufN=40;
// clienti seguiti dall'ufficio: gli autisti vedono solo quelli spuntati, i concessionari no
const ufL=()=>{const k=norm(ufQ).trim().split(/\s+/).filter(Boolean);return UFF.filter(c=>(k.length||(ufV==='si'?c[6]||c[8]||c.toc:(c[6]||c[5]>0&&c[7])&&(ufV===''||!c[6]&&!c[8])))&&k.every(x=>norm(c.slice(0,5).join(' ')).includes(x)))};
function vUff(){
  if(!UFF){rpc('elenco_ufficio').then(x=>{UFF=x;if(tab==='vis')disegna()}).catch(avviso);return ''}
  const l=ufL(),si=UFF.filter(c=>c[6]).length;
  return `<div class="card"><h3>Clienti che hanno come agente Magrini e Ceci</h3><p class="nota">Compresi quelli di Magrini Raffaele. Quelli con la spunta li vedono tutti gli autisti: adesso <b>${nr(si)}</b>. Conad e gli altri della GDO li vede solo chi segue gli agenti scritti in verde. Se un cliente non è in elenco, cercalo per nome.</p>
  <input type="search" id="ufq" value="${e(ufQ)}" placeholder="Cerca nome, paese, provincia o agente" aria-label="Cerca un cliente dell'ufficio"><div class="f"><select id="ufv" aria-label="Quali clienti mostrare">${opt({si:'Attualmente visibili agli autisti',no:'Attualmente nascosti agli autisti','':'Tutti'},ufV)}</select></div>${ufQ.trim()?'<p class="nota">La ricerca guarda tra tutti i clienti dell\'ufficio, anche quelli fermi da anni.</p>':''}
  ${l.length?`<div class="list">${l.slice(0,ufN).map(c=>`<label class="row" style="cursor:pointer"><input type="checkbox" class="ck" data-uf="${e(c[0])}" ${c[6]?'checked':''}><span class="t"><b>${e(c[1])}</b><small>${e(c[2])}${c[3]?' ('+e(c[3])+')':''}, ${e(c[4])}</small>${c[8]&&!c[6]?`<small style="color:var(--green)">Lo vede solo chi segue: ${e(c[8])}</small>`:''}</span>${bdg(c[5]+' pz')}</label>`).join('')}</div>`:vuoto('Nessun cliente trovato')}
  ${l.length>ufN?`<button class="btn full" data-ufaltri>Mostra altri (${nr(l.length-ufN)})</button>`:''}</div>`}
async function caricaVis(){
  const [t,n]=await Promise.all([sel(sb.from('tipi').select('*').order('ordine')),sel(sb.from('impostazioni').select('valore').eq('chiave','mostra_negativi').maybeSingle())]),l=[];
  for(let i=0;;i+=1000){const x=await sel(sb.from('articoli').select('codice,descrizione,tipo,visibile').order('codice').range(i,i+999));l.push(...x);if(x.length<1000)break}
  VART=l;VIS={t,n:n.valore===true}}
const vede=a=>a.visibile??VIS.t.find(t=>t.tipo===a.tipo).visibile;
// i modelli dentro ogni voce, con la tendina per spostarli: vale per tutti e resta anche coi file nuovi
function vVis(){
  if(!VIS){caricaVis().then(()=>{if(tab==='vis')disegna()}).catch(avviso);return '<p class="nota">Carico…</p>'}
  const pz=new Map();for(const c of D.cli.values())for(const a of c.a){const r=resta(a);if(r>0){const x=pz.get(a.art)||[0,new Set()];x[0]+=r;x[1].add(c.cod);pz.set(a.art,x)}}
  const k=norm(visQ).trim().split(/\s+/).filter(Boolean),nn=a=>pz.get(a.codice)?.[0]||0;
  const riga=a=>{const p=pz.get(a.codice);return `<div class="row mod"><input type="checkbox" class="ck" data-vm="${e(a.codice)}" ${vede(a)?'checked':''} aria-label="Fai vedere ${e(a.descrizione)}"><span class="t"><b>${e(a.descrizione)}</b><small>${e(a.codice)}, ${p?`${nr(p[0])} pz da ${nr(p[1].size)} client${p[1].size===1?'e':'i'}`:'nessuno in giro adesso'}</small>${a.era?`<small style="color:var(--green)">${a.era===a.tipo?'Rimesso qui':'Spostato in '+e(VIS.t.find(t=>t.tipo===a.tipo).nome)}</small>`:''}</span><select data-sposta="${e(a.codice)}" aria-label="Tipo di ${e(a.descrizione)}">${VIS.t.map(t=>`<option value="${t.tipo}" ${t.tipo===a.tipo?'selected':''}>${e(t.nome)}</option>`).join('')}</select></div>`};
  const voce=t=>{const l=VART.filter(a=>(a.era||a.tipo)===t.tipo&&k.every(x=>norm(a.codice+' '+a.descrizione).includes(x))).sort((x,y)=>nn(y)-nn(x)||x.descrizione.localeCompare(y.descrizione)),ap=k.length?l.length>0:visAp===t.tipo;
    const tt=VART.filter(a=>a.tipo===t.tipo),si=tt.filter(vede).length,st=!tt.length?t.visibile:si===tt.length,mis=si>0&&si<tt.length;
    return `<div class="voce"><div class="vt"><label class="sp"><input type="checkbox" data-vis="${t.tipo}" ${st?'checked':''} ${mis?'data-mis':''}> <span>${e(t.nome)}${mis?`<small>${nr(si)} visibili su ${nr(tt.length)}</small>`:''}</span></label><button class="btn" data-voce="${t.tipo}" aria-expanded="${ap}" ${k.length?'disabled':''}>${k.length?nr(l.length)+(l.length===1?' trovato':' trovati'):ap?'Chiudi':'Vedi '+nr(l.length)+' modelli'}</button></div>${ap?`<div class="list">${l.map(riga).join('')}</div>`:''}</div>`};
  return `<p class="nota">La spunta decide cosa vedono autisti e agenti: tu vedi sempre tutto. La spunta della voce vale per tutti i suoi modelli; con "Vedi modelli" la metti o la togli uno per uno. Se un modello è nel posto sbagliato, lo sposti con la tendina.</p><div class="card"><h3>Attrezzature visibili</h3><input type="search" id="visq" value="${e(visQ)}" placeholder="Cerca un modello o un codice" aria-label="Cerca un modello">${VIS.t.map(voce).join('')}<p class="nota">L'autista trova comunque tutti gli accessori del cliente nella scheda di ritiro.</p></div>${vUff()}<div class="card"><h3>Errori di Mexal</h3><label class="sp"><input type="checkbox" id="neg" ${VIS.n?'checked':''}> Mostra anche le quantità negative</label></div>`}
let fu=null,pwNuova='',AGA=[];   // AGA: agenti gia' spuntati quando si crea un autista
const agenti=()=>[...new Set([...D.cli.values()].map(c=>c.ag).filter(Boolean))].sort();
function vUt(){if(!UT){sel(sb.from('profili').select('*').order('nome')).then(x=>{UT=x;if(tab==='ut')disegna()}).catch(avviso);return '<p class="nota">Carico…</p>'}
  const cam=u=>`<div class="f"><label for="uruolo">Ruolo</label><select id="uruolo">${opt(RUOLI,u.ruolo)}</select></div><div id="uag" ${u.ruolo==='admin'?'hidden':''}><span class="l">Di quali agenti vede i clienti</span><p class="nota" id="uaut" ${u.ruolo==='autista'?'':'hidden'}>${u.id?'Puoi sceglierne più di uno, per esempio se sostituisce un collega.':'Gli agenti abituali sono già spuntati: togli o aggiungi quelli che vuoi.'} I clienti di Magrini e Ceci e di Raffaele spuntati in Visibilità li vedono già tutti gli autisti: qui non serve sceglierli.</p><div class="scelte" style="margin-bottom:10px">${agenti().map(a=>`<label class="sp"><input type="checkbox" data-uag="${e(a)}" ${u.agenti_mexal.includes(a)?'checked':''}><span>${e(a)}</span></label>`).join('')||'<p class="nota">Gli agenti compaiono dopo il primo file generale.</p>'}</div></div>`;
  if(fu)return `<button class="btn" data-ufine>Annulla</button><div class="card" style="margin-top:10px"><h3>${fu.id?e(fu.nome):'Nuovo utente'}</h3>${fu.id?`<p class="nota">Nome utente: ${e(fu.username)}</p>`:inp('unome','Nome e cognome')+inp('uuser','Nome utente, senza spazi (es. RossiMario)')}${cam(fu)}<p class="err" id="err" role="alert"></p><button class="btn main full" data-usalva>${fu.id?'Salva':'Crea l\'utente'}</button></div>`;
  return `${pwNuova}<button class="btn main full" style="margin:0 0 10px" data-unuovo>Nuovo utente</button>`+UT.map(u=>`<div class="card"><div class="az" style="margin:0;justify-content:space-between"><h3>${e(u.nome)}</h3>${u.attivo?bdg(RUOLI[u.ruolo]):bdg('Disattivato','r')}</div><p class="nota">Nome utente: ${e(u.username)}${u.ruolo==='admin'?'':'<br>Vede i clienti di: '+e([...u.agenti_mexal,...u.ruolo==='autista'?['clienti dell\'ufficio spuntati in Visibilità']:[]].join(', ')||'nessun agente')}</p><div class="az"><button class="btn" data-umod="${u.id}">Modifica</button><button class="btn" data-upw="${u.id}">Nuova password</button>${u.id===ME.id?'':`<button class="btn" data-ust="${u.id}">${u.attivo?'Disattiva':'Riattiva'}</button>`}</div></div>`).join('')+`<div class="card"><h3>Backup dei dati</h3><p class="nota">Scarica uno zip con tutte le tabelle del portale e le foto dei ritiri. Non contiene password.</p><button class="btn" data-backup>Scarica backup dati</button><p class="nota" id="bk" role="status"></p></div>`}
/* backup dei dati (solo admin): tabelle in CSV e JSON, foto e firme dei ritiri */
const BK={profili:'id',clienti_nuovi:'cod',anagrafica:'cod',clienti_autisti:'cod',clienti_agenti:'cod',agenti_corretti:'cod',fatturati:'cod',verifiche:'id',contatti:'cod',tipi:'tipo',impostazioni:'chiave',articoli:'codice',agenti:'codice',importazioni:'id',comodati:'id',movimenti:'id',ritiri:'id',richieste:'id',matricole:'id',matricole_storia:'id'};
function csv(rr){if(!rr.length)return '';const k=Object.keys(rr[0]),c=v=>{const t=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);return /[";\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};return '\ufeff'+[k.join(';'),...rr.map(r=>k.map(x=>c(r[x])).join(';'))].join('\r\n')}
async function fileRitiri(c=''){let out=[];for(let da=0;;da+=1000){const l=await sel(sb.storage.from('ritiri').list(c,{limit:1000,offset:da}));for(const f of l){const p=c?c+'/'+f.name:f.name;if(f.id==null)out=out.concat(await fileRitiri(p));else if(!f.name.startsWith('.'))out.push(p)}if(l.length<1000)return out}}
async function backup(dì){
  await script(CDN+'jszip@3.10.1/dist/jszip.min.js');const z=new JSZip(),oggi=iso(new Date()),conta=[],manca=[];
  for(const [t,ch] of Object.entries(BK)){const rr=[];for(let da=0;;da+=1000){dì(`Leggo ${t}${da?`, ${nr(da)} righe`:''}…`);const l=await sel(sb.from(t).select('*').order(ch).range(da,da+999));rr.push(...l);if(l.length<1000)break}
    conta.push(`${t}: ${nr(rr.length)} righe`);z.file(`tabelle-excel/${t}.csv`,csv(rr));z.file(`tabelle-json/${t}.json`,JSON.stringify(rr))}
  dì('Cerco le foto…');const ff=await fileRitiri(),coda=[...ff];let n=0;
  await Promise.all([1,2,3,4].map(async()=>{while(coda.length){const p=coda.shift(),{data,error}=await sb.storage.from('ritiri').download(p);if(error||!data)manca.push(p);else z.file('foto-ritiri/'+p,data);dì(`Scarico le foto: ${++n} di ${ff.length}…`)}}));
  z.file('LEGGIMI.txt',`Backup dei dati del Portale Comodati Magrini del ${dt(oggi)}, fatto da ${ME.nome}.\r\n\r\ntabelle-excel: una tabella per file, si apre con Excel (separatore punto e virgola).\r\ntabelle-json: le stesse tabelle, per un eventuale ripristino.\r\nfoto-ritiri: foto e firme dei ritiri.\r\n\r\n${conta.join('\r\n')}\r\nfoto e firme: ${ff.length-manca.length} di ${ff.length}${manca.length?'\r\nNon scaricate: '+manca.join(', '):''}\r\n\r\nNon contiene password.\r\n`);
  dì('Preparo lo zip…');const b=await z.generateAsync({type:'blob',compression:'DEFLATE'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`BACKUP-COMODATI-DATI-${oggi}.zip`;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},5000);
  dì(`Fatto: ${conta.length} tabelle e ${ff.length-manca.length} foto (${(b.size/1048576).toLocaleString('it-IT',{maximumFractionDigits:1})} MB). Lo trovi nei Download.${manca.length?` Attenzione: ${manca.length} foto non scaricate.`:''}`)}
async function gestione(b){const {data,error}=await sb.functions.invoke('gestione-utenti',{body:b});if(error){let m=error.message;try{m=(await error.context.json()).errore||m}catch(_){}throw Error(m)}if(data?.errore)throw Error(data.errore);return data}
const mostraPw=(n,u,p)=>`<div class="avv g"><b>Messaggio per ${e(n)}</b><textarea id="msgpw" rows="12" style="margin:8px 0" aria-label="Messaggio da mandare">${e(`Ciao,
ecco il tuo accesso al *Portale Comodati Magrini*.

Link: https://www.magrinigelati.it/comodati/
Nome utente: ${u}
Password provvisoria: ${p}

Al primo accesso ti chiede di sceglierne una tua. Il link puoi tenerlo sul telefono con "Aggiungi a schermata Home".`)}</textarea><button class="btn main" data-copiapw>Copia il messaggio</button><br><small>Copialo adesso: poi la password non si vede più.</small></div>`;
async function salvaUt(b){const er=m=>$('#err').textContent=m,ruolo=$('#uruolo').value,ag=ruolo!=='admin'?$$('[data-uag]:checked').map(x=>x.dataset.uag):[];if(ruolo==='agente'&&!ag.length)return er('Scegli almeno un agente.');b.disabled=true;
  try{if(fu.id)await gestione({azione:'modifica',id:fu.id,ruolo,agenti_mexal:ag});else{const nome=$('#unome').value.trim(),username=$('#uuser').value.trim();if(!nome)throw Error('Scrivi nome e cognome.');const r=await gestione({azione:'crea',nome,username,ruolo,agenti_mexal:ag});pwNuova=mostraPw(nome,username,r.password)}UT=fu=null;vai()}catch(x){b.disabled=false;er(x.message)}}

/* ---------- disegno ed eventi ---------- */
/* ---------- banchi Ferrero: matricola e posizione di ognuno ---------- */
let ms='cli',mq='',mfm=null,mSto={};
const MSED='Magazzino Magrini e Ceci, Via Norvegia 5',daCtl=x=>!!x.ctl||x.st==='cliente'&&(!x.a||troppeM(x.a)>0);
const nomeArt=c=>{for(const x of D.cli.values())for(const a of x.a)if(a.art===c)return a.d;return{CONSERV130:'POZZETTO ICE CUBE 100 FERRERO',CONSERV132:'CONSERVATORE VIC2204 FERRERO',CONSERV138:'CONSERVATORE ICE CUBE 100 FERRERO',ESPOS76:'ESPOSITORE GLEE X-SLIM FERRERO'}[c]||c};
// una riga per banco: prima le giacenze, e su ognuna la matricola se c'e'
function banchiF(){
  const cl=[],o=[];for(const c of D.cli.values())for(const a of c.a){if(!a.mat)continue;for(const x of a.mat)cl.push({c,a,x});for(let i=0;i<mancaM(a);i++)cl.push({c,a,x:null})}
  cl.sort((p,q)=>p.c.loc.localeCompare(q.c.loc)||p.c.nome.localeCompare(q.c.nome));for(const x of MAT.l)if(x.st!=='cliente'||!x.a)o.push({c:null,a:null,x});return{cl,o}}
function listaF(){
  const {cl,o}=banchiF(),k=norm(mq).trim().split(/\s+/).filter(Boolean),t={cli:cl,no:cl.filter(r=>!r.x),mag:o.filter(r=>r.x.st==='magazzino'),ctl:[...cl,...o].filter(r=>r.x&&daCtl(r.x))},n={};for(const i in t)n[i]=t[i].length;
  const chiave=r=>norm([r.x?.m,r.x?.f,r.x?.ctl,r.x?.nota,r.a?.d,r.a?.art||r.x?.art,r.c?r.c.vero+' '+r.c.nome+' '+r.a.ind+' '+r.c.loc+' '+r.c.prov+' '+r.c.ag:r.x.st==='ferrero'?'riconsegnata ferrero':'magazzino'].join(' '));
  // chi cerca una matricola la trova ovunque sia, anche in magazzino o gia' riconsegnata
  const base=k.length?(ms==='cli'?[...cl,...o]:t[ms]):t[ms];return{n,l:base.filter(r=>k.every(w=>chiave(r).includes(w)))}}
const doveF=r=>r.c?[r.a.ind,r.c.loc].filter(Boolean).join(', ')+(r.c.prov?` (${r.c.prov})`:''):r.x.st==='ferrero'?'Riconsegnato a Ferrero':r.x.st==='magazzino'?'In magazzino da noi':'Non è nelle giacenze';
function vMatr(){
  const {n,l}=listaF();
  return `<div class="kpi fasi">${[['cli','Presso i clienti'],['no','Senza matricola'],['mag','In magazzino'],['ctl','Da controllare']].map(([s,t])=>`<button data-ms="${s}" aria-pressed="${ms===s}"><b>${nr(n[s])}</b>${t}</button>`).join('')}</div>
  <input type="search" id="mq" value="${e(mq)}" placeholder="Matricola, codice Ferrero, cliente o paese" aria-label="Cerca un banco Ferrero">
  <p class="nota">${{cli:'Banchi che risultano adesso ai clienti secondo le giacenze del portale. Se scrivi una matricola la trovi anche in magazzino.',no:'Al cliente risulta il banco, ma non sappiamo quale: si legge dalla targhetta, anche al primo passaggio.',mag:'Matricole rientrate o mai uscite. Quando un banco riparte, la scegli da qui.',ctl:'Qui c\'è qualcosa che non torna. Tocca la riga per sistemarla.'}[ms]}</p>
  <button class="btn main full" data-mfer>Scarica il file per Ferrero</button>
  <div class="az"><button class="btn" data-mxls ${l.length?'':'disabled'}>Scarica in Excel</button><button class="btn" data-mstampa ${l.length?'':'disabled'}>Stampa</button></div>
  <p class="nota"><b>${nr(l.length)} banch${l.length===1?'o':'i'}</b></p>
  ${l.length?`<div class="list">${l.slice(0,mostra).map(r=>`<button class="row" ${r.x?`data-medit="${r.x.id}"`:`data-mnew="${r.a.i}" data-mcl="${e(r.c.cod)}"`}><span class="t">${r.x?`<b>${e(r.x.m)}</b>${r.x.f?`<small>Codice Ferrero ${e(r.x.f)}</small>`:''}`:'<b class="ma">Matricola da inserire</b>'}<small>${e(r.a?r.a.d:nomeArt(r.x.art))}</small>${r.c?`<small class="nt"><b>${e(r.c.nome)}</b></small>`:''}<small>${e(doveF(r))}${r.x?.dal?`, dal ${dt(r.x.dal)}`:''}</small>${r.x&&r.x.a&&troppeM(r.x.a)?`<small class="er">Al cliente ${resta(r.x.a)>0?`risult${resta(r.x.a)===1?'a 1 banco':'ano '+resta(r.x.a)+' banchi'}, ma le matricole sono ${r.x.a.mat.length}`:'non risultano più banchi'}</small>`:''}${r.x?.ctl?`<small class="er">${e(r.x.ctl)}</small>`:''}</span></button>`).join('')}</div>`:vuoto(mq?'Nessun banco trovato':'Nessun banco')}
  ${l.length>mostra?'<button class="btn full" data-altri>Mostra altri</button>':''}`}
// scheda di una matricola: nuova (mfm.a) o da correggere (mfm.x)
function apriM(x,a){mfm={x,a,da:tab};form='mat';vai();if(x&&!OFF)rpc('storia_matricola',{p_id:x.id}).then(l=>{mSto[x.id]=l;const h=$('#msto');if(h&&mfm?.x===x)h.innerHTML=vStoM(l)}).catch(()=>{})}
const vStoM=l=>l.length?`<div class="sez">La sua storia</div><dl class="kv">${l.map(([il,n,t])=>`<dt>${dt(il)}</dt><dd>${e(t)}${n&&!/^(Portale|Elenco Ferrero)$/.test(n)?`<small style="display:block;color:var(--muted);font-weight:400">${e(n)}</small>`:''}</dd>`).join('')}</dl>`:'';
function vMat1(){
  const {x,a}=mfm,c=a?.cl,ma=!x&&adm()?MAT.l.filter(y=>y.st==='magazzino'&&y.art===a.art).sort((p,q)=>p.m.localeCompare(q.m)):[];
  return `<button class="btn" data-annulla>Annulla</button><div class="card" style="margin-top:10px"><h3>${x?'Matricola '+e(x.m):'Inserisci la matricola'}</h3>
  <dl class="kv"><dt>Modello</dt><dd>${e(a?a.d:nomeArt(x.art))}</dd>${c?`<dt>Cliente</dt><dd><button class="lk" style="padding:0" data-cl="${e(c.cod)}">${e(c.nome)}</button><br>cod. ${e(c.vero)}</dd>`:''}<dt>Dove</dt><dd>${e(doveF({c,a,x}))}</dd>${x?.dal?`<dt>Dal</dt><dd>${dt(x.dal)}${x.bolla?', bolla '+e(x.bolla.split('/').slice(1).join('/')):''}</dd>`:''}</dl>
  ${x?.ctl?`<div class="avv"><b>Da controllare</b><br>${e(x.ctl)}<div class="az"><button class="btn" data-maz="ok">Controllata, va bene</button></div></div>`:''}
  ${ma.length?`<div class="f"><label for="msel">Scegli tra quelle in magazzino</label><select id="msel"><option value="">Nessuna, la scrivo io</option>${ma.map(y=>`<option value="${e(y.m)}">${e(y.m)}${y.f?', '+e(y.f):''}</option>`).join('')}</select></div>`:''}
  <div class="f"><label for="mm">Matricola (o codice Ferrero)</label><input type="text" id="mm" value="${e(x?.m||'')}" autocapitalize="characters" autocomplete="off" placeholder="Es. 23EE20000" maxlength="30"></div>
  <div class="f"><label for="mf">Codice Ferrero (facoltativo)</label><input type="text" id="mf" value="${e(x?.f||'')}" autocapitalize="characters" autocomplete="off" placeholder="Es. VEP0000" maxlength="20"></div>
  ${adm()?`<div class="f"><label for="mn">Nota (facoltativa)</label><input type="text" id="mn" value="${e(x?.nota||'')}" autocomplete="off" maxlength="300"></div>`:''}
  <p class="err" id="err" role="alert"></p><button class="btn main full" data-msalva>Salva</button>
  ${x&&x.st!=='magazzino'?'<button class="btn full" data-maz="magazzino">Il banco è rientrato in magazzino</button>':''}${x&&x.st!=='ferrero'?'<button class="btn full" data-maz="ferrero">Riconsegnato a Ferrero</button>':''}
  <div id="msto">${x&&mSto[x.id]?vStoM(mSto[x.id]):''}</div></div>`}
async function salvaM(b,sposta){
  const {x,a}=mfm,er=m=>$('#err').textContent=m,m=$('#mm').value.trim(),f=$('#mf').value.trim(),nota=$('#mn')?.value.trim()||'';if(!m)return er('Scrivi la matricola che leggi sulla targhetta.');
  b.disabled=true;er('');
  try{const r=await rpc('salva_matricola',{p:x?{id:x.id,matricola:m,cod_ferrero:f,nota}:{matricola:m,cod_ferrero:f,nota,cod:a.cod,articolo:a.art,indirizzo:a.ind,localita:a.cl.loc,sposta:!!sposta}});
    if(r.altrove){if(await chiedi(`La matricola ${m.toUpperCase()} risulta ${r.altrove}. La sposto qui?`,'Sì, è qui','No'))return salvaM(b,true);b.disabled=false;return}
    await fineM('Matricola salvata.')}catch(y){b.disabled=false;er(senzaRete(y)?'Serve la linea per salvare la matricola.':y.message)}}
async function fineM(t){form=mfm=null;mSto={};await carica();ok=t;okT='g';vai()}
const righeXls=l=>l.map(r=>({Matricola:r.x?.m||'da rilevare','Codice Ferrero':r.x?.f||'',Modello:r.a?r.a.d:nomeArt(r.x.art),Ubicazione:r.c?r.c.nome:r.x.st==='ferrero'?'Riconsegnato a Ferrero':r.x.st==='magazzino'?MSED:'',Indirizzo:r.c?r.a.ind:r.x.st==='magazzino'?'VIA NORVEGIA 5':'','Località':r.c?r.c.loc:r.x.st==='magazzino'?'ROSETO DEGLI ABRUZZI':'',Prov:r.c?r.c.prov:r.x.st==='magazzino'?'TE':'','Codice cliente':r.c?r.c.vero:'','Consegnato il':dt(r.x?.dal),DDT:r.x?.bolla?r.x.bolla.split('/').slice(1).join('/'):''}));
const NOMEF={cli:'presso i clienti',no:'senza matricola',mag:'in magazzino',ctl:'da controllare'};
async function xlsM(b){const t=b.textContent;b.disabled=true;b.textContent='Preparo…';
  try{await script(XLS);const s=XLSX.utils.json_to_sheet(righeXls(listaF().l)),w=XLSX.utils.book_new();s['!cols']=[16,15,38,34,28,24,6,15,14,10].map(wch=>({wch}));s['!autofilter']={ref:s['!ref']};XLSX.utils.book_append_sheet(w,s,'Banchi Ferrero');XLSX.writeFile(w,`Banchi Ferrero ${NOMEF[ms]} ${iso(new Date())}.xlsx`);b.textContent='Scaricato, lo trovi nei Download'}
  catch(_){b.textContent=navigator.onLine?'Non riuscito, riprova':'Serve la linea'}setTimeout(()=>{b.disabled=false;b.textContent=t},3000)}
// file completo da mandare a Ferrero, con le colonne di quello del 10/11/2026: sempre tutti i banchi, qualunque elenco o ricerca sia aperta
const TIPOF={CONSERV130:'Cabinet 0,6 m (Ice Cube)',CONSERV138:'Cabinet 0,6 m (Ice Cube)',CONSERV132:'Cabinet 1 m (VIC2204)',ESPOS76:'Verticale (Glee X-Slim)'},STATIF=['Presso cliente','In magazzino Magrini','Riconsegnato a Ferrero','Da verificare'];
function fogliFer(){
  const {cl,o}=banchiF(),oggi=dt(iso(new Date())),tipo=r=>TIPOF[r.a?.art||r.x.art]||nomeArt(r.a?.art||r.x.art),stato=r=>r.c?STATIF[0]:r.x.st==='magazzino'?STATIF[1]:r.x.st==='ferrero'?STATIF[2]:STATIF[3];
  const R=[...cl,...o].map(r=>[stato(r),tipo(r),r.x?.m||'da rilevare',r.x?.f||'',r.c?r.c.nome:'',r.c?r.c.vero:'',r.c?r.a.ind:'',r.c?r.c.loc:'',r.c?r.c.prov:'',r.c?dt(r.x?.dal):'',r.c&&r.x?.bolla?r.x.bolla.split('/').slice(1).join('/'):'']);
  R.sort((p,q)=>STATIF.indexOf(p[0])-STATIF.indexOf(q[0])||p[1].localeCompare(q[1])||p[7].localeCompare(q[7])||p[4].localeCompare(q[4])||p[2].localeCompare(q[2]));
  const tt=[...new Set(R.map(r=>r[1]))].sort(),ss=STATIF.filter(s=>R.some(r=>r[0]===s)),n=(s,t)=>R.filter(r=>(!s||r[0]===s)&&(!t||r[1]===t)).length,titolo='Banchi Ferrero in carico a Magrini R. & Ceci G. snc, situazione al '+oggi;
  return{riep:[[titolo],[],['Stato',...tt,'Totale'],...ss.map(s=>[s,...tt.map(t=>n(s,t)),n(s)]),['Totale',...tt.map(t=>n('',t)),n()]],righe:[[titolo],[],['Stato','Tipo banco','Matricola costruttore','Cod. Ferrero','Punto vendita','Cod. cliente','Indirizzo','Comune','Provincia','Data consegna','DDT'],...R]}}
let XB=null;
async function xlsFer(b){const t=b.textContent;b.disabled=true;b.textContent='Preparo…';
  try{if(!XB){await script(XLSB);XB=window.XLSX}const f=fogliFer(),w=XB.utils.book_new(),bordo={style:'thin',color:{rgb:'C9D3DF'}},bb={top:bordo,bottom:bordo,left:bordo,right:bordo};
    for(const [nome,l,largh] of [['Riepilogo',f.riep,[26,26,26,26,12]],['Situazione banchi',f.righe,[24,25,22,14,36,13,34,28,10,14,11]]]){
      const s=XB.utils.aoa_to_sheet(l),W=l[2].length,fine=l.length-1;
      s['!cols']=largh.map(wch=>({wch}));s['!merges']=[{s:{r:0,c:0},e:{r:0,c:W-1}}];if(nome!=='Riepilogo')s['!autofilter']={ref:XB.utils.encode_range({s:{r:2,c:0},e:{r:fine,c:W-1}})};
      s.A1.s={font:{name:'Arial',sz:13,bold:true,color:{rgb:'1F4E78'}}};
      for(let r=2;r<=fine;r++)for(let c=0;c<W;c++){const x=s[XB.utils.encode_cell({r,c})];if(!x)continue;const tot=nome==='Riepilogo'&&(r===fine||c===W-1);
        x.s={font:{name:'Arial',sz:10,bold:r===2||tot,color:{rgb:r===2?'FFFFFF':x.v==='da rilevare'?'B45309':'14243A'}},border:bb,alignment:{vertical:'center',horizontal:nome==='Riepilogo'&&c>0?'center':'left'},...(r===2?{fill:{patternType:'solid',fgColor:{rgb:'1F4E78'}}}:{})}}
      XB.utils.book_append_sheet(w,s,nome)}
    XB.writeFile(w,`Banchi Ferrero Magrini situazione al ${dt(iso(new Date())).replace(/\//g,'-')}.xlsx`);b.textContent='Scaricato, lo trovi nei Download'}
  catch(_){b.textContent=navigator.onLine?'Non riuscito, riprova':'Serve la linea'}setTimeout(()=>{b.disabled=false;b.textContent=t},3000)}
async function stampaM(){$('#stampa')?.remove();const l=righeXls(listaF().l),f=document.createElement('div');f.id='stampa';
  f.innerHTML=`<div class="ft"><img src="img/logo-carta.png" alt=""><div><b>MAGRINI R. &amp; CECI G. S.n.c.</b><br>Via Norvegia, 5 - 64026 Roseto degli Abruzzi (TE)<br>Tel. 085 8941066</div></div><h1>Banchi Ferrero ${NOMEF[ms]}</h1><p>${nr(l.length)} banchi, situazione al ${dt(iso(new Date()))}</p><table class="fa ff"><tr><th>Matricola</th><th>Modello</th><th>Ubicazione</th></tr>${l.map(r=>`<tr><td><b>${e(r.Matricola)}</b><small>${e(r['Codice Ferrero'])}</small></td><td>${e(r.Modello)}</td><td>${e(r.Ubicazione)}<small>${e([r.Indirizzo,r['Località']].filter(Boolean).join(', '))}${r.Prov?` (${e(r.Prov)})`:''}</small></td></tr>`).join('')}</table>`;
  document.body.append(f);try{await f.querySelector('img').decode()}catch(_){f.querySelector('img').remove()}const t=document.title;document.title='Banchi Ferrero '+NOMEF[ms];window.print();document.title=t}
const VISTE={mat:vMatr,usc:vUsc,cerca:vCerca,ver:vVer,rich:vRich,miei:vMiei,rit:vRit,file:vFile,anom:vAnom,vis:vVis,ut:vUt};
function linea(){const l=$('#linea'),n=CODA.length,off=OFF||!navigator.onLine;l.hidden=!off&&!n;l.textContent=[off?`Senza linea: vedi i dati salvati${letto?' il '+dto(letto):''}.`:'',n?`${n} ${n===1?'invio aspetta':'invii aspettano'} sul telefono.`:''].filter(Boolean).join(' ')}
function avviso(x){ok=senzaRete(x)?'Serve la linea per questa operazione.':e(x.message||x);okT='r';disegna()}
// mentre si scrive in una ricerca il campo resta lo stesso e cambia solo il resto: se si ricrea, la tastiera Android perde lettere
const CERCHE=['mq','q','vq','cercap','qa','visq','uq','aq','ufq'];
function metti(h){
  const m=$('#m'),c=document.activeElement,t=document.createElement('template');
  if(c&&m.contains(c)&&CERCHE.includes(c.id)){
    t.innerHTML=h;const nu=t.content.querySelector('#'+c.id),su=(x,fine)=>{let n=0;for(;x&&x!==fine;x=x.parentNode)n++;return n};
    if(nu&&su(c,m)===su(nu,t.content)){
      if(c.value!==nu.value)c.value=nu.value;
      for(let o=c,n=nu;o!==m;o=o.parentNode,n=n.parentNode){
        const p=o.parentNode,l=[...n.parentNode.childNodes],i=l.indexOf(n);
        for(const x of [...p.childNodes])if(x!==o)x.remove();
        o.before(...l.slice(0,i));o.after(...l.slice(i+1))}
      return}}
  m.innerHTML=h}
// frecce ai lati del menu: dicono che ci sono altre sezioni. La sezione aperta si porta in vista solo quando cambia
let tabV='';
function frecce(){const t=$('#tabs'),sx=$('.tfr.sx'),dx=$('.tfr.dx'),ag=()=>{sx.hidden=t.scrollLeft<=4;dx.hidden=t.scrollLeft+t.clientWidth>=t.scrollWidth-4},vedi=()=>{const b=t.querySelector('[aria-selected=true]');if(b){const x=b.offsetLeft-t.offsetLeft,m=48;if(x-m<t.scrollLeft)t.scrollLeft=x-m;else if(x+b.offsetWidth+m>t.scrollLeft+t.clientWidth)t.scrollLeft=x+b.offsetWidth+m-t.clientWidth}ag()};
  if(!t._fr){t._fr=1;t.addEventListener('scroll',ag,{passive:true});addEventListener('resize',vedi);document.fonts?.ready.then(vedi);
    const vai=n=>t.scrollBy({left:t.clientWidth*n,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});sx.onclick=()=>vai(-.6);dx.onclick=()=>vai(.6)}
  if(tabV!==ME.id+tab){tabV=ME.id+tab;vedi()}else ag()}
let okU=null;
function disegna(){
  const y0=scrollY;
  linea();const nn={rit:RIT?.length,rich:adm()?RIC.filter(x=>['da','prep'].includes(fase(x))||fase(x)==='fatte'&&(!conBolla(x)&&!x.uscita_bolla||x.uscita)).length:0,miei:CODA.length,ver:segnalati().length,cerca:adm()?nComp():0};
  if(adm()&&!COMP)caricaComp().then(()=>{if(nComp()&&form===null&&!cl&&!pre)disegna()});
  $('#tabs').innerHTML=TAB[ME.ruolo].map(([k,t])=>`<button role="tab" data-tab="${k}" aria-selected="${tab===k}">${t}${nn[k]?`<span class="n">${nn[k]}</span>`:''}</button>`).join('');
  frecce();
  const v=form==='rich'?vRichN:form==='anag'?vAnag:form==='comp'?vCompila:form==='mat'?vMat1:form!==null?vRitiro:cl?vCliente:VISTE[tab];
  // un caricamento che finisce subito dopo ridisegna la pagina: il messaggio appena mostrato deve restare
  const qui=[tab,cl,form].join();if(ok)okU={t:ok,c:okT,q:qui,il:Date.now()};else if(okU&&okU.q===qui&&Date.now()-okU.il<3000){ok=okU.t;okT=okU.c}
  metti((ok?`<div class="avv ${okT}" role="status">${ok}</div>`:'')+avvPosta()+v());ok='';okT='g';
  $$('[data-mis]').forEach(x=>x.indeterminate=true);instAgg();
  if(form==='rich'){rcli();rdyn();rcon()}else if(['anag','comp','mat'].includes(form));else if(form!==null){foto=[];rifirma=false;mats();tela($('#firma'),$('#puli'));miaFirma()}else if(cl&&cli(cl)&&!cli(cl).div){vStorico();if(attAp!==null)quando(attAp)}
  segui(y0)}
/* ---------- tasto e gesto Indietro del telefono: ogni schermata e' una voce della cronologia ----------
   Sotto a tutto c'e' una voce "base": arrivarci vuol dire essere sulla prima schermata, e si esce solo con un secondo Indietro.
   Le voci si aggiungono solo dopo un tocco: Chrome salta quelle aggiunte da sole. */
let MUTO=0,tBase=0;
history.scrollRestoration='manual';if(history.state?.nav)history.replaceState(null,'');
const nav=()=>{const s={tab,cl,form,fu:fu?1:0,pre:pre?1:0,con:conAp,sub:tab==='rit'?sub:'',ms,mq,vs,vq,VF:{...VF},q,pv,FL:{...FL},mostra};return{s,k:JSON.stringify([tab,cl,form,s.fu,s.pre,s.con,s.sub,tab==='ver'?vs:''])}};
const muovi=n=>{MUTO++;history.go(n)};
function segui(y){
  if(MUTO||!ME)return;const h=history.state,x=nav();
  if(!h?.nav)return history.replaceState({nav:1,base:1,n:0,k:x.k,s:x.s},'');
  if(h.base)return;
  if(x.k===h.k)return void(JSON.stringify(x.s)!==JSON.stringify(h.s)&&history.replaceState({...h,...x},''));
  if(x.k===h.p)return muovi(-1);
  // da una scheda gia' inviata o lasciata non ci si torna: la schermata nuova prende il suo posto
  if(h.s.form!==null||h.s.fu||h.s.pre)return history.replaceState({...h,...x},'');
  history.replaceState({...h,y},'');history.pushState({nav:1,n:h.n+1,p:h.k,...x},'')}
document.addEventListener('click',()=>{const h=history.state;if(ME&&!MUTO&&h?.base){clearTimeout(tBase);avvisoUscita(false);history.pushState({nav:1,n:h.n+1,...nav()},'')}},true);
function avvisoUscita(si){$('#uscita')?.remove();if(si){const d=document.createElement('div');d.id='uscita';d.setAttribute('role','status');d.textContent='Torna indietro ancora una volta per uscire';document.body.append(d)}}
addEventListener('popstate',async v=>{
  const h=v.state;if(MUTO){MUTO--;return segui(scrollY)}
  if(!ME||!h?.nav)return;
  // tendina, calendario o domanda aperti: Indietro chiude solo quelli
  if(document.querySelector('.tn-f')){muovi(1);return document.querySelector('.tn-f button')?.click()}
  if(document.querySelector('.tn-p')){muovi(1);return document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))}
  if(!$('#menu').hidden){muovi(1);return $('#chi').click()}
  if(!$('#s-pass').hidden){muovi(1);return $('#p-back').hidden||$('#p-back').click()}
  if(pre&&occupato)return muovi(1);
  if(form!==null){muovi(1);if(await pulito()){form=null;vai()}return}
  if(h.base){avvisoUscita(true);clearTimeout(tBase);tBase=setTimeout(()=>{avvisoUscita(false);if(history.state?.base)muovi(1)},2500);return}
  const s=h.s;tab=TAB[ME.ruolo].some(t=>t[0]===s.tab)?s.tab:TAB[ME.ruolo][0][0];cl=s.cl;form=fu=pre=null;conAp=verAp=false;pwNuova='';if(s.sub)sub=s.sub;ms=s.ms||'cli';mq=s.mq||'';q=s.q;pv=s.pv;FL={...FL0,...s.FL};vs=s.vs;vq=s.vq;VF={...s.VF};mostra=s.mostra;
  disegna();scrollTo(0,h.y||0)});
function vai(){disegna();scrollTo(0,0)}
const pulito=async()=>form===null||form==='mat'&&(!$('#mm')||$('#mm').value===(mfm.x?.m||'')&&$('#mf').value===(mfm.x?.f||''))||chiedi(['anag','comp','mat'].includes(form)?'Lasci senza salvare?':'Lasci la scheda senza inviarla?','Sì, lascia','Resta qui');
document.addEventListener('click',async v=>{
  const at=ME&&!v.target.closest('button,a')&&v.target.closest('[data-att]');if(at)return apriAtt(at);
  const b=v.target.closest('button');if(!b||!ME)return;const d=b.dataset;
  try{
  if(pre&&occupato&&(d.tab||'lascia'in d))return;                 // caricamento in corso: si aspetta la fine
  if(d.tab){if(!await pulito())return;tab=d.tab;cl=form=pre=fu=ult=null;pwNuova='';esito='';mostra=60;vai();if(!RIT&&adm())RIT=[]}
  else if('altri'in d){mostra+=100;disegna()}
  else if(d.gr){tab='cerca';cl=null;q=d.gr;pv='';for(const k in FL)FL[k]='';mostra=60;vai()}
  else if(d.vs){vs=d.vs;mostra=60;vai()}
  else if(d.ms){ms=d.ms;mostra=60;disegna()}
  else if(d.medit){const x=MAT.l.find(y=>y.id===+d.medit);if(x)apriM(x,x.a)}
  else if(d.mnew){const c=cli(d.mcl||cl),a=c?.a[+d.mnew];if(a)apriM(null,a)}
  else if('msalva'in d)await salvaM(b);
  else if(d.mset){$('#mat'+d.mset).value=d.v;$('#ill'+d.mset).checked=false}
  else if('mxls'in d)await xlsM(b);
  else if('mfer'in d)await xlsFer(b);
  else if('mstampa'in d)await stampaM();
  else if(d.maz){const t={ok:'',magazzino:'Il banco è rientrato in magazzino?',ferrero:'Il banco è stato riconsegnato a Ferrero?'}[d.maz];if(t&&!await chiedi(t,'Sì','No'))return;b.disabled=true;await rpc('azione_matricola',{p_id:mfm.x.id,p_azione:d.maz});await fineM({ok:'Segnata come controllata.',magazzino:'Segnata in magazzino.',ferrero:'Segnata come riconsegnata a Ferrero.'}[d.maz])}
  else if('segap'in d){segAp=!segAp;disegna()}
  else if('cerap'in d){cerAp=!cerAp;disegna()}
  else if('vfil'in d){vfAp=!vfAp;disegna()}
  else if('vniente'in d){vq='';VF={ag:'',prov:'',loc:''};mostra=60;disegna()}
  else if('verannulla'in d){if(!await chiedi('Annullo l\'esito e il cliente torna in Da verificare?','Sì, annulla','No'))return;b.disabled=true;
    try{if(CODA.some(x=>x.tipo==='verifica'&&x.p.cod===cl))throw Error('L\'esito non è ancora partito dal telefono: riprova tra poco.');await rpc('annulla_verifica',{p_cod:cl});await carica();verAp=false;ok='Esito annullato: il cliente è di nuovo in Da verificare.';okT='g'}catch(x){ok=senzaRete(x)?'Serve la linea per annullare.':e(x.message);okT='r'}vai()}
  else if('verapri'in d){verAp=true;disegna()}
  else if(d.ver){b.disabled=true;const id=crypto.randomUUID(),s=await manda({id,tipo:'verifica',p:{id,cod:cl,esito:d.ver,nota:$('#vnota').value.trim(),il:new Date().toISOString()}});verAp=false;ok=s==='ok'?'Verifica salvata.':s==='linea'?'Salvata sul telefono: parte da sola quando torna la linea.':'Verifica non riuscita, riprova più tardi.';okT=s==='ok'?'g':'r';disegna()}
  else if(d.cl){if(form==='mat'){if(!await pulito())return;form=mfm=null}verAp=false;cl=d.cl;conAp=false;attAp=ipoAp=null;vai()}
  else if('back'in d){cl=null;vai()}
  else if(d.anag){nuo=NUOVI.find(x=>x[0]===d.anag);if(nuo){form='anag';vai()}}
  else if('anagsalva'in d)await salvaAnag(b);
  else if(d.comp)await apriComp(d.comp);
  else if('compaltri'in d){comAltri=true;const v=Object.keys(COB).map(k=>[k,$('#c_'+k).value]);disegna();for(const [k,x] of v)$('#c_'+k).value=x}
  else if('comptutti'in d){comTutti=true;disegna()}
  else if('compsalva'in d)await salvaComp(b);
  else if(d.compe){const x=NUOVI.find(y=>y[0]===d.compe);if(await chiedi(`${x[1]} prende il codice ${com[0]}. È proprio lui?`,'Sì, è lui','No'))await salvaComp(b,d.compe)}
  else if('compdopo'in d){if(['ind','loc','prov','tel'].some(k=>$('#c_'+k).value)&&!await pulito())return;form=com=null;comFila=false;tab='cerca';ok=`Lo trovi qui in cima, quando hai tempo.`;okT='g';vai()}
  else if(d.compok){b.disabled=true;await rpc('segna_controllato',{p_cod:d.compok});COMP=null;await caricaComp();disegna()}
  else if('annulla'in d){if(!await pulito())return;form=null;vai()}
  else if(d.form){form=/^\d+$/.test(d.form)?+d.form:d.form;fc=cl?cli(cl):null;fa=typeof form==='number'?fc.a[form]:null;if(form==='rich'){RF={...RF0};rfAp=false}if(form==='rich')fr={tipo:'ritiro',cod:cl||''};vai()}
  else if(d.rfil){if(d.rfil==='apri')rfAp=!rfAp;else RF={...RF0};rfil();rsel()}
  else if('cambia'in d){fr.cod='';rcli();rdyn();rcon();$('#rq')?.focus()}
  else if(d.rcod)rprendi(d.rcod)
  else if(d.tfoto){foto.splice(+d.tfoto,1);mostraFoto()}
  else if(b.id==='inviaR')await inviaRitiro(b);
  else if(b.id==='inviaS')await inviaRich(b);
  else if(d.rimail)await mail(d.tipo,d.rimail);
  else if('riprova'in d){b.disabled=true;const n=await svuotaCoda();await carica();ok=n?`${n} ${n===1?'invio partito':'invii partiti'}.`:'Non sono ancora partiti.';okT=n?'g':'r';disegna()}
  else if(d.pdf)await ricevutaPdf(b);
  else if(d.stampa)await stampaRich(d.stampa);
  else if('rifirma'in d){rifirma=true;miaFirma()}
  else if(d.media)await media(d.media);
  else if(d.sub){sub=d.sub;mostra=60;disegna()}
  else if(d.seg){if(d.seg==='annulla'&&!await chiedi('Annulli questo ritiro? Resta in Archivio come annullato e il banco torna al cliente.'))return;b.disabled=true;const s=await rpc('segna_ritiro',{p_id:d.id,p_azione:d.seg});await carica();ok={inserito:'Spostato in Archivio.',contabilizzato:'Archiviato e verificato.',da_inserire:'Rimesso in Da inserire.',annullato:'Ritiro annullato.'}[s];if(d.seg==='altro_ritiro')ok='Va bene, questo ritiro resta da inserire.';disegna()}
  else if(d.az){b.disabled=true;try{await(['prendi','lascia'].includes(d.az)?rpc('azione_richiesta',{p_id:d.id,p_azione:d.az}):rpc('segna_richiesta',{p_id:d.id,p_fase:d.az,p_nota:$('#ri'+d.id)?.value||''}));ok={prendi:'È tua: gli altri vedono che ci vai tu.',lascia:'La richiesta è di nuovo libera.',fatta:'Segnata: adesso la conferma l\'ufficio.',preparata:'Segnata come preparata.',non_preparata:'Rimessa tra quelle da preparare.'}[d.az];await carica();disegna()}catch(x){if(senzaRete(x))throw x;await carica();avviso(x)}}
  else if('con'in d){conAp=!conAp;disegna()}
  else if('ipo'in d){ipoAp=cl;$('#ipo').innerHTML=vIpo(cli(cl))}
  else if('solipo'in d){solIpo=!solIpo;mostra=60;disegna()}
  else if('vecchie'in d){const c=cl;b.disabled=true;b.textContent='Cerco…';try{vecchi[c]=await vecchio(c);if(cl===c&&$('#sto'))vSto(storichi[vero(c)]||[])}catch(x){b.disabled=false;b.innerHTML=VEDIV;throw x}}
  else if('consalva'in d){b.disabled=true;await rpc('salva_contatto',{p:{cod:cl,referente:$('#rref').value,cellulare:$('#rcell').value,orari:$('#rorari').value,chiusura:chiusi('rchiu'),dove:luogo(cli(cl))}});conAp=false;await carica();ok='Salvato.';disegna()}
  else if(d.fs){fs=d.fs;disegna()}
  else if(d.dec1){const x=RIC.find(y=>y.id===d.id);if(d.dec1==='in_piu'){if(await chiedi('È un banco in più: il cliente ne avrà uno in più e la richiesta resta aperta. Confermi?','Sì','No'))await decidi(d.id,{p_cosa:'in_piu',p_bolla:x.uscita.bolla},b)}
    else if(d.dec1!=='carta'&&x.ritirato)await decidi(d.id,{p_cosa:d.dec1,p_bolla:x.uscita.bolla},b);else{dec={id:d.id,cosa:d.dec1};disegna()}}
  else if('dec0'in d){dec=null;disegna()}
  else if(d.dec&&d.carta&&!$('#fd'+d.id).value){const f=$('#fd'+d.id).closest('.f');f.classList.add('ko');f.scrollIntoView({block:'center'})}
  else if(d.dec)await decidi(d.id,{p_cosa:d.dec,p_bolla:RIC.find(y=>y.id===d.id).uscita?.bolla||null,p_carta:!!d.carta,p_foglio:d.carta?$('#fg'+d.id)?.value||null:null,p_q:+($('#fq'+d.id)?.value||1),p_data:d.carta?$('#fd'+d.id).value:null},b);
  else if(d.decx){if(await chiedi('Scollego l\'uscita e te la richiedo da capo?','Sì','No'))await decidi(d.decx,{p_cosa:'annulla'},b)}
  else if(d.nonrip){const nt=$('#ri'+d.nonrip)?.value||null;if(await chiedi('La riparazione diventa una sostituzione, con lo stesso cliente e lo stesso banco. Confermi?','Sì','No')){b.disabled=true;try{await rpc('non_si_ripara',{p_id:d.nonrip,p_nota:nt})}catch(x){b.disabled=false;throw x}await carica();ok='Ora è una sostituzione da fare.';okT='g';fs='da';vai()}}
  else if(d.fase){b.disabled=true;const f=d.fase;try{await rpc('fase_richiesta',{p_id:d.id,p_fase:f,p_nota:$('#ri'+d.id)?.value||null})}catch(x){b.disabled=false;throw x}await carica();const x=RIC.find(y=>y.id===d.id);
    ok={preparata:'Segnata come preparata.',fatta:'Segnata come fatta.',da_fare:'Rimessa in Da fare.',preparate:'Rimessa in Preparate.',contabilizzata:'Richiesta chiusa.',non_e_questa:'Bolla scartata.',riapri:'Richiesta riaperta.'}[f];if(!x&&['preparata','fatta'].includes(f))ok='La bolla è già in Mexal: la richiesta è passata in Contabilizzate.';disegna()}
  else if(d.riv)await rivedi(d.riv);
  else if('aniente'in d){aq=aco=aag=apr='';disegna()}
  else if('ufaltri'in d){ufN+=100;disegna()}
  else if(d.voce){visAp=visAp===d.voce?'':d.voce;for(const a of VART)delete a.era;disegna()}
  else if(d.fl){if(d.fl==='apri')flAp=!flAp;else{FL={...FL0};pv=q=''}mostra=60;disegna()}
  else if('lascia'in d){pre=null;vai()}
  else if(d.col){aperto=aperto===d.col?'':d.col;disegna()}
  else if(d.tutti){FF[pre.t].tolti[aperto]=+d.tutti?[]:[...new Set(pre.righe.map(r=>r[aperto]).concat(FF[pre.t].tolti[aperto]||[]))];disegna()}
  else if('pulisci'in d){FF[pre.t]=pre.t==='stampa'?{tolti:{},mano:[]}:nuoviF();disegna()}
  else if(b.id==='carica')await conferma();
  else if('copiapw'in d){const x=$('#msgpw');try{await navigator.clipboard.writeText(x.value)}catch(_){x.select();if(!document.execCommand('copy'))return b.textContent='Tieni premuto sul testo e copia'}b.textContent='Copiato: incollalo su WhatsApp'}
  else if('unuovo'in d){b.disabled=true;AGA=(await sel(sb.from('impostazioni').select('valore').eq('chiave','agenti_autista').maybeSingle()))?.valore||[];fu={ruolo:'autista',agenti_mexal:AGA};pwNuova='';vai()}
  else if('ufine'in d){fu=null;vai()}
  else if(d.umod){fu=UT.find(u=>u.id===d.umod);pwNuova='';vai()}
  else if('backup'in d){b.disabled=true;const dì=t=>{const p=$('#bk');if(p)p.textContent=t};try{await backup(dì)}catch(x){dì('Backup non riuscito: '+(x.message||x))}b.disabled=false}
  else if('usalva'in d)await salvaUt(b);
  else if(d.upw){const u=UT.find(u=>u.id===d.upw);if(!await chiedi(`Creo una password nuova per ${u.nome}? Quella di adesso smette di funzionare.`))return;const r=await gestione({azione:'reimposta',id:u.id});pwNuova=mostraPw(u.nome,u.username,r.password);UT=null;vai()}
  else if(d.ust){const u=UT.find(u=>u.id===d.ust);if(!await chiedi((u.attivo?'Disattivo ':'Riattivo ')+u.nome+'?'))return;await gestione({azione:'stato',id:u.id,attivo:!u.attivo});UT=null;disegna()}
  }catch(x){b.disabled=false;avviso(x)}});
// dal PC: frecce per scorrere i clienti trovati, Invio per scegliere
document.addEventListener('keydown',v=>{if((v.key==='Enter'||v.key===' ')&&v.target.dataset?.att){v.preventDefault();return apriAtt(v.target)}if(v.target.id!=='rq')return;
  if(v.key==='ArrowDown'||v.key==='ArrowUp'){v.preventDefault();rmuovi(v.key==='ArrowDown'?1:-1)}
  else if(v.key==='Enter'){v.preventDefault();const r=$$('#rc [data-rcod]')[ri];if(r)rprendi(r.dataset.rcod)}});
let attesa;
document.addEventListener('input',v=>{const t=v.target;
  if(t.dataset.nomen)pre.nomi[t.dataset.nomen]=t.value;
  if(t.id==='pdata')pre.data=t.value;
  if(t.id==='rq')rsel();
  if(t.id==='cercav'){const k=norm(t.value);$$('.scelte [data-t]').forEach(x=>x.hidden=!x.dataset.t.includes(k))}
  if(CERCHE.includes(t.id)){if(t.id==='ufq'){ufQ=t.value;ufN=40}else if(t.id==='mq')mq=t.value;else if(t.id==='q')q=t.value;else if(t.id==='aq')aq=t.value;else if(t.id==='vq')vq=t.value;else if(t.id==='uq')uq=t.value;else if(t.id==='visq'){visQ=t.value;for(const a of VART)delete a.era}else if(t.id==='qa')qa=t.value;else cercaP=t.value;mostra=60;clearTimeout(attesa);attesa=setTimeout(disegna,250)}});
document.addEventListener('change',async v=>{const t=v.target;try{
  if(t.dataset.file){const f=t.files[0];if(f)await apriFile(t.dataset.file,f)}
  else if(t.id==='sda'){if(t.value){taglia(t.value);localStorage.setItem('stampa_da',t.value);disegna()}}
  else if(['up','uv','ud','ua'].includes(t.id)){if(t.id==='up'){up=t.value;if(up==='date'&&!ud){ua=iso(new Date());ud=ua.slice(0,8)+'01'}}else if(t.id==='uv')uv=t.value;else if(t.value){if(t.id==='ud')ud=t.value;else ua=t.value}US=null;disegna()}
  else if(['aco','aag','apr'].includes(t.id)){if(t.id==='aco')aco=t.value;else if(t.id==='aag')aag=t.value;else apr=t.value;disegna()}
  else if(t.id==='pv'){pv=t.value;FL.loc='';mostra=60;disegna()}
  else if(t.id.startsWith('rf_')){const k=t.id.slice(3);RF[k]=t.value;if(k==='prov')RF.loc='';if(k==='tipo')RF.art='';rfil();rsel()}
  else if(t.id.startsWith('vf_')){const k=t.id.slice(3);VF[k]=t.value;if(k==='prov')VF.loc='';mostra=60;disegna()}
  else if(t.id.startsWith('fl_')){const k=t.id.slice(3);FL[k]=t.value;if(k==='tipo')FL.art='';mostra=60;disegna()}
  else if(t.id==='msel'){const y=MAT.l.find(z=>z.m===t.value);$('#mm').value=y?.m||'';$('#mf').value=y?.f||''}
  else if(t.id==='cq')mats();
  else if(t.dataset.dal){await rpc('data_richiesta',{p_id:t.dataset.dal,p_dal:t.value||null});ok=t.value?`Da fare non prima del ${dt(t.value)}.`:'Data tolta: si può fare subito.';okT='g';await carica();disegna()}
  else if(t.closest('#rqua'))segnaQua(t.checked?t.value:'');
  else if(t.id==='n_div'){$('#n_cons').hidden=!t.checked;if(t.checked)$('#n_cind').focus()}
  else if(t.id==='rt'){fr.tipo=t.value;rcli();rdyn();rcon()}
  else if(t.id==='anno')$$('#annol input').forEach(x=>x.checked=t.checked);
  else if(t.id==='ft'){ft=t.value;disegna()}else if(t.id==='fo'){fo=t.value;disegna()}
  else if(t.dataset.val!==undefined){const T=FF[pre.t].tolti,x=t.dataset.val,y=$('.scelte').scrollTop,k=$('#cercav')?.value||'';T[aperto]=t.checked?(T[aperto]||[]).filter(z=>z!==x):[...T[aperto]||[],x];disegna();if(k){$('#cercav').value=k;$('#cercav').dispatchEvent(new Event('input',{bubbles:true}))}$('.scelte').scrollTop=y}
  else if(t.dataset.mano){const f=FF[pre.t],x=t.dataset.mano;f.mano=t.checked?f.mano.filter(z=>z!==x):[...f.mano,x];disegna()}
  else if(t.dataset.sposta){const a=VART.find(x=>x.codice===t.dataset.sposta),{error}=await sb.from('articoli').update({tipo:t.value}).eq('codice',a.codice);if(error){t.value=a.tipo;throw error}
    a.era=a.era||a.tipo;a.tipo=t.value;arts=null;for(const c of D.cli.values())for(const x of c.a)if(x.art===a.codice)x.tipo=a.tipo;disegna()}
  else if(t.id==='ufv'){ufV=t.value;ufN=40;disegna()}
  else if(t.dataset.uf){const c=UFF.find(x=>x[0]===t.dataset.uf);try{await rpc('vedi_clienti',{p_cods:[c[0]],p_vede:t.checked})}catch(er){t.checked=!t.checked;throw er}c[6]=t.checked;c.toc=1;disegna()}
  else if(t.dataset.vm){const a=VART.find(x=>x.codice===t.dataset.vm),{error}=await sb.from('articoli').update({visibile:t.checked}).eq('codice',a.codice);if(error){t.checked=!t.checked;throw error}a.visibile=t.checked;disegna()}
  else if(t.dataset.vis){const k=t.dataset.vis,su=t.checked;if('mis' in t.dataset&&!await chiedi('Metto la spunta a tutti i modelli di questa voce? Le scelte fatte uno per uno si perdono.'))return disegna();
    try{await rpc('vedi_voce',{p_tipo:k,p_visibile:su})}catch(er){disegna();throw er}VIS.t.find(x=>x.tipo===k).visibile=su;for(const a of VART)if(a.tipo===k)a.visibile=null;disegna()}
  else if(t.id==='neg'){const {error}=await sb.from('impostazioni').update({valore:t.checked}).eq('chiave','mostra_negativi');VIS=null;if(error)throw error}
  else if(t.id==='uruolo'){$('#uag').hidden=t.value==='admin';$('#uaut').hidden=t.value!=='autista';if(!fu.id)$$('[data-uag]').forEach(x=>x.checked=t.value==='autista'&&AGA.includes(x.dataset.uag))}
  else if(t.id==='ffoto'){for(const f of [...t.files].slice(0,6-foto.length))foto.push(await riduci(f).catch(()=>{$('#err').textContent='Foto non leggibile, riprova.'}));foto=foto.filter(Boolean);t.value='';mostraFoto()}
  }catch(x){avviso(x)}});
/* installa come app */
const INST={ev:null,KNO:'com_inst_no',KOK:'com_inst_ok'};
const instApp=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||matchMedia('(display-mode: minimal-ui)').matches||navigator.standalone===true;
function instTipo(){const ua=navigator.userAgent,ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(INST.ev)return 'auto';
  if(ios)return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)?'ios2':'ios';
  if(/Android/.test(ua)&&/Firefox/.test(ua))return 'ffa';
  if(/Macintosh/.test(ua)&&/Safari/.test(ua)&&!/Chrome|Chromium|Edg|Firefox/.test(ua))return 'mac';
  return null}
function instAgg(){const el=$('#inst');let ok=!instApp()&&!!instTipo();
  if(ok){let no=0,fatto=false;try{no=+localStorage.getItem(INST.KNO)||0;fatto=!!localStorage.getItem(INST.KOK)}catch(e){}
    if(fatto&&instTipo()!=='auto')ok=false;
    if(Date.now()-no<30*864e5)ok=false}
  if(ok)ok=!$('#s-login').hidden||(!$('#s-app').hidden&&!!ME&&tab===TAB[ME.ruolo][0][0]&&!cl&&form===null);
  el.hidden=!ok;document.body.classList.toggle('hasinst',ok)}
const INST_G={
  ios:'<ol><li>Tocca <b>Condividi</b> <span class="ico">⬆︎</span> nella barra in basso di Safari.</li><li>Scorri e tocca <b>Aggiungi alla schermata Home</b>.</li><li>Tocca <b>Aggiungi</b> in alto a destra.</li></ol><p class="nota">L\'icona "Comodati" comparirà tra le tue app.</p>',
  ios2:'<ol><li>Tocca <b>Condividi</b> <span class="ico">⬆︎</span> (vicino all\'indirizzo, oppure nel menu ⋯).</li><li>Tocca <b>Aggiungi alla schermata Home</b>.</li><li>Tocca <b>Aggiungi</b>.</li></ol><p class="nota">Se non trovi la voce, apri questa pagina con Safari e ripeti.</p>',
  ffa:'<ol><li>Tocca il menu <b>⋮</b> di Firefox.</li><li>Tocca <b>Installa</b> (o <b>Aggiungi a schermata Home</b>).</li><li>Conferma con <b>Aggiungi</b>.</li></ol>',
  mac:'<ol><li>Nella barra dei menu di Safari apri <b>File</b>.</li><li>Scegli <b>Aggiungi al Dock</b>.</li><li>Conferma con <b>Aggiungi</b>.</li></ol>'};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST.ev=e;instAgg()});
addEventListener('appinstalled',()=>{INST.ev=null;try{localStorage.setItem(INST.KOK,'1')}catch(e){}$('#instg').hidden=true;instAgg()});
$('#inst-x').onclick=()=>{try{localStorage.setItem(INST.KNO,String(Date.now()))}catch(e){}instAgg()};
$('#inst-b').onclick=async()=>{const t=instTipo();if(!t)return;
  if(t==='auto'){const ev=INST.ev;INST.ev=null;try{ev.prompt();const r=await ev.userChoice;if(r&&r.outcome==='accepted'){try{localStorage.setItem(INST.KOK,'1')}catch(e){}}}catch(e){}instAgg();return}
  $('#instg-b').innerHTML=INST_G[t];$('#instg').hidden=false};
$('#instg-ok').onclick=()=>{$('#instg').hidden=true};
try{matchMedia('(display-mode: standalone)').addEventListener('change',instAgg)}catch(e){}
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
avvia();
for(const t of['input','change'])document.addEventListener(t,v=>{if(v.target.id?.startsWith('c_')||v.target.id==='n_agente')v.target.closest('.f')?.classList.remove('ko')});
// il rosso va via appena si corregge il campo; nelle coppie (telefono o cellulare, SDI o PEC) da tutti e due
document.addEventListener('input',v=>{const f=v.target.closest?.('.f.ko');if(!f)return;const i=v.target.id.slice(2),c=[OBB1,OBB2].find(c=>c.includes(i))||[i];
  for(const k of c){const x=$('#n_'+k),g=x?.closest('.f.ko');if(g){g.classList.remove('ko');g.querySelector('.ko-t')?.remove();x.removeAttribute('aria-invalid')}}});
