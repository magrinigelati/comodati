'use strict';
/* Tendine, calendario e conferme disegnati dentro la pagina, sempre chiari.
   Il telefono e il browser aprirebbero i loro (neri, a tutto schermo): qui il campo vero resta nascosto
   e continua a mandare gli eventi "input" e "change", quindi il resto del programma non cambia.
   Basta caricare questo file: ogni <select> e ogni <input type="date"> si trasforma da solo. */
(()=>{
const css=`.tn-via{display:none!important}
.tn{display:flex;align-items:center;gap:8px;width:100%;min-height:48px;padding:10px 12px;border:1px solid var(--line,#d5deea);border-radius:10px;background:var(--surface,#fff);color:var(--ink,#14243a);font-size:16px;font-weight:400;text-align:left;cursor:pointer}
.tn>span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tn>i{flex:none;width:9px;height:9px;margin:-4px 3px 0 0;border:solid var(--muted,#55657a);border-width:0 2px 2px 0;transform:rotate(45deg)}
.tn[aria-expanded=true]{border-color:var(--accent,#1b4f91);box-shadow:0 0 0 1px var(--accent,#1b4f91)}.tn.vuoto-tn>span{color:var(--muted,#55657a)}.tn:disabled{opacity:.55;cursor:default}
.fil .tn{padding:10px 8px;font-size:15px}.due .tn{width:auto;max-width:42vw}.mod .tn{width:200px;flex:none}@media(max-width:560px){.mod .tn{width:100%}}
.tn-p{position:absolute;z-index:50;display:flex;flex-direction:column;background:#fff;color:#14243a;border:1px solid #b9c8da;border-radius:12px;box-shadow:0 8px 24px rgba(20,36,58,.18);overflow:hidden;font-size:16px}
.tn-c{padding:8px;border-bottom:1px solid #d5deea}.tn-c input{padding:9px 10px!important}
.tn-l{overflow-y:auto;overscroll-behavior:contain;padding:4px;outline:0;-webkit-overflow-scrolling:touch}
.tn-o{display:flex;align-items:center;gap:8px;min-height:44px;padding:8px 10px;border-radius:8px;cursor:pointer;overflow-wrap:anywhere}.tn-o.su{background:#e6edf6}.tn-o[aria-selected=true]{font-weight:600;color:#1b4f91}.tn-o[aria-selected=true]::after{content:"✓";margin-left:auto}
.tn-n{padding:14px;color:#55657a}
.tn-g{padding:10px}.tn-t{display:flex;align-items:center;justify-content:space-between;gap:2px;margin-bottom:6px}.tn-t b{flex:1;text-align:center;font-weight:600}
.tn-g button{min-width:38px;min-height:40px;border:0;border-radius:8px;background:none;color:#14243a;cursor:pointer;font-size:16px}.tn-g button:hover{background:#e6edf6}.tn-g button:disabled{opacity:.3;cursor:default}
.tn-d{display:grid;grid-template-columns:repeat(7,1fr);text-align:center}.tn-d small{color:#55657a;padding:4px 0}.tn-d button.oggi{box-shadow:inset 0 0 0 1px #1b4f91}.tn-d button[aria-pressed=true]{background:#1b4f91;color:#fff;font-weight:600}
.tn-z{display:flex;justify-content:space-between;margin-top:6px}.tn-z button{color:#1b4f91;font-weight:600;padding:6px 10px}
.tn-f{position:fixed;inset:0;z-index:70;display:grid;place-items:center;padding:16px;background:rgba(242,245,249,.8)}.tn-f>div{width:min(420px,100%);background:#fff;color:#14243a;border:1px solid #b9c8da;border-radius:14px;box-shadow:0 8px 28px rgba(20,36,58,.18);padding:18px}.tn-f p{margin:0 0 16px;font-size:17px}
.tn-f .az{justify-content:flex-end}`;
document.head.append(Object.assign(document.createElement('style'),{textContent:css}));
const nor=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n};
const due=n=>String(n).padStart(2,'0'),iso=(a,m,g)=>`${a}-${due(m+1)}-${due(g)}`,ita=d=>d?d.split('-').reverse().join('/'):'';
const MESI=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
let ap=null,conta=0;                                            // tendina aperta: {campo,btn,pan}
function chiudi(fuoco){if(!ap)return;const {btn,pan}=ap;ap=null;pan.remove();btn.setAttribute('aria-expanded','false');btn.removeAttribute('aria-activedescendant');if(fuoco)btn.focus({preventScroll:true})}
function posto(){if(!ap)return;const {btn,pan,alta}=ap;if(!btn.isConnected)return chiudi();
  const r=btn.getBoundingClientRect(),W=document.documentElement.clientWidth,H=window.visualViewport?visualViewport.height:innerHeight,w=Math.min(W-16,Math.max(r.width,alta?300:220));
  const sotto=H-r.bottom-12,sopra=r.top-12,su=sotto<Math.min(alta||260,pan.scrollHeight)&&sopra>sotto,max=Math.max(alta||180,Math.min(360,su?sopra:sotto));
  pan.style.width=w+'px';pan.style.maxHeight=max+'px';pan.style.left=scrollX+Math.max(8,Math.min(r.left,W-w-8))+'px';
  pan.style.top=scrollY+(su?Math.max(-scrollY,r.top-pan.offsetHeight-4):r.bottom+4)+'px'}
function apri(campo,btn,pan,alta){chiudi();ap={campo,btn,pan,alta};btn.setAttribute('aria-expanded','true');document.body.append(pan);posto()}
function manda(campo){for(const t of ['input','change'])campo.dispatchEvent(new Event(t,{bubbles:true}));
  // se la pagina si e' ridisegnata il fuoco torna sulla tendina nuova, utile da tastiera
  requestAnimationFrame(()=>{const a=document.activeElement;if(campo.id&&(!a||a===document.body))document.getElementById(campo.id+'-tn')?.focus({preventScroll:true})})}
const nome=c=>{const l=c.getAttribute('aria-label');if(l)return l;const x=c.labels&&c.labels[0];return x?[...x.childNodes].filter(n=>n.nodeType===3).map(n=>n.data).join(' ').trim():''};

function lista(s,b){
  const oo=[...s.options],pan=el('div','tn-p'),li=el('div','tn-l'),lungo=oo.length>12;let vis=[],i=0;const id='tn'+(++conta);
  li.id=id;li.setAttribute('role','listbox');li.setAttribute('aria-label',nome(s));b.setAttribute('aria-controls',id);
  let ce=null;if(lungo){const d=el('div','tn-c');ce=el('input');ce.type='search';ce.placeholder='Cerca';ce.setAttribute('aria-label','Cerca nella tendina');ce.autocomplete='off';d.append(ce);pan.append(d)}
  pan.append(li);
  const segna=(n,vai)=>{if(!vis.length)return;i=Math.max(0,Math.min(vis.length-1,n));vis.forEach((x,k)=>x.classList.toggle('su',k===i));(ce||b).setAttribute('aria-activedescendant',vis[i].id);if(vai){const x=vis[i],t=x.offsetTop-li.offsetTop;if(t<li.scrollTop)li.scrollTop=t-4;else if(t+x.offsetHeight>li.scrollTop+li.clientHeight)li.scrollTop=t+x.offsetHeight-li.clientHeight+4}};
  const riempi=()=>{const k=nor(ce?ce.value.trim():'');li.textContent='';vis=[];oo.forEach((o,n)=>{if(o.hidden||k&&!nor(o.text).includes(k))return;const x=el('div','tn-o',o.text||'\u00a0');x.id=id+'_'+n;x.setAttribute('role','option');x.setAttribute('aria-selected',String(o.selected));if(o.disabled)x.setAttribute('aria-disabled','true');x._o=o;li.append(x);vis.push(x)});
    if(!vis.length)li.append(el('div','tn-n',oo.length?'Nessun risultato':'Nessuna voce'));segna(Math.max(0,vis.findIndex(x=>x._o.selected)),true)};
  const prendi=x=>{if(!x||x._o.disabled)return;const cambia=s.selectedIndex!==x._o.index;chiudi(true);if(cambia){s.selectedIndex=x._o.index;testo(s,b);manda(s)}};
  li.addEventListener('click',v=>prendi(v.target.closest('.tn-o')));
  li.addEventListener('mousemove',v=>{const x=v.target.closest('.tn-o');if(x&&!x.classList.contains('su'))segna(vis.indexOf(x))});
  if(ce)ce.addEventListener('input',v=>{v.stopPropagation();riempi();li.scrollTop=0;posto()});
  let scritto='',quando=0;
  pan._tasto=v=>{const k=v.key;
    if(k==='ArrowDown'||k==='ArrowUp')segna(i+(k==='ArrowDown'?1:-1),true);
    else if(k==='PageDown'||k==='PageUp')segna(i+(k==='PageDown'?7:-7),true);
    else if((k==='Home'||k==='End')&&!ce)segna(k==='Home'?0:vis.length-1,true);
    else if(k==='Enter'||k===' '&&!ce)prendi(vis[i]);
    else if(k==='Tab')return chiudi(true);
    else if(!ce&&k.length===1&&!v.ctrlKey&&!v.metaKey){scritto=Date.now()-quando<800?scritto+k:k;quando=Date.now();const n=vis.findIndex(x=>nor(x.textContent).startsWith(nor(scritto)));if(n>=0)segna(n,true)}
    else return;v.preventDefault()};
  riempi();apri(s,b,pan);riempi();
  if(ce&&matchMedia('(pointer:fine)').matches)ce.focus({preventScroll:true})}

function calendario(c,b){
  const pan=el('div','tn-p'),g=el('div','tn-g'),n=new Date(),oggi=iso(n.getFullYear(),n.getMonth(),n.getDate());pan.append(g);pan.setAttribute('role','dialog');pan.setAttribute('aria-label',nome(c)||'Scegli la data');
  let [a,m]=(c.value||oggi).split('-').map(Number);m--;
  const fuori=d=>c.min&&d<c.min||c.max&&d>c.max,metti=d=>{const k=c.value!==d;chiudi(true);if(k){c.value=d;manda(c)}};
  const bt=(t,et,f)=>{const x=el('button','',t);x.type='button';if(et)x.setAttribute('aria-label',et);x.onclick=v=>{v.stopPropagation();f()};return x};
  const muovi=k=>{const d=new Date(a,m+k,1);a=d.getFullYear();m=d.getMonth();fai()};
  function fai(){g.textContent='';const t=el('div','tn-t'),b1=el('b','',MESI[m]+' '+a);b1.setAttribute('aria-live','polite');t.append(bt('«','Anno prima',()=>muovi(-12)),bt('‹','Mese prima',()=>muovi(-1)),b1,bt('›','Mese dopo',()=>muovi(1)),bt('»','Anno dopo',()=>muovi(12)));
    const q=el('div','tn-d');for(const x of ['lu','ma','me','gi','ve','sa','do'])q.append(el('small','',x));
    const primo=(new Date(a,m,1).getDay()+6)%7,quanti=new Date(a,m+1,0).getDate();for(let k=0;k<primo;k++)q.append(el('span'));
    for(let k=1;k<=quanti;k++){const d=iso(a,m,k),x=bt(String(k),`${k} ${MESI[m]} ${a}`,()=>metti(d));x.setAttribute('aria-pressed',String(d===c.value));if(d===oggi)x.className='oggi';x.disabled=!!fuori(d);q.append(x)}
    const z=el('div','tn-z');const og=bt('Oggi','',()=>metti(oggi));og.disabled=!!fuori(oggi);z.append(og);if('vuota'in c.dataset&&c.value)z.append(bt('Togli la data','',()=>metti('')));z.append(bt('Chiudi','',()=>chiudi(true)));g.append(t,q,z)}
  fai();pan._tasto=v=>{if(v.key==='Tab'&&!pan.contains(document.activeElement)){v.preventDefault();(g.querySelector('[aria-pressed=true]')||g.querySelector('.tn-d button')).focus()}};
  apri(c,b,pan,350)}

function testo(c,b){const s=c.tagName==='SELECT',o=s?c.options[c.selectedIndex]:null,t=s?(o?o.text:''):ita(c.value);b.firstChild.textContent=t||(s?'Scegli':'Scegli la data');b.classList.toggle('vuoto-tn',!t);b.disabled=c.disabled;const n=nome(c);if(n)b.setAttribute('aria-label',n+': '+(t||'da scegliere'))}
function veste(c){
  if(c._tn){testo(c,c._tn);return}
  const b=el('button','tn');b.type='button';b.append(el('span'),el('i'));b.setAttribute('aria-haspopup',c.tagName==='SELECT'?'listbox':'dialog');b.setAttribute('aria-expanded','false');if(c.id)b.id=c.id+'-tn';
  const P=c.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,D=Object.getOwnPropertyDescriptor(P,'value');
  Object.defineProperty(c,'value',{configurable:true,get(){return D.get.call(c)},set(v){D.set.call(c,v);testo(c,b)}});
  c.focus=o=>b.focus(o);c._tn=b;c.classList.add('tn-via');c.after(b);testo(c,b);
  const mostra=()=>c.tagName==='SELECT'?lista(c,b):calendario(c,b);
  b.addEventListener('click',v=>{v.preventDefault();if(ap&&ap.campo===c)chiudi();else mostra()});
  b.addEventListener('keydown',v=>{if(!ap&&(v.key==='ArrowDown'||v.key==='ArrowUp')){v.preventDefault();v.stopPropagation();mostra()}})}
const CAMPI='select,input[type=date]',cerca=n=>{if(n.nodeType!==1)return;if(n.matches(CAMPI))veste(n);n.querySelectorAll(CAMPI).forEach(veste)};
cerca(document.body);
new MutationObserver(mm=>{for(const x of mm){if(x.target.tagName==='SELECT')veste(x.target);else x.addedNodes.forEach(cerca)}if(ap&&!ap.btn.isConnected)chiudi()}).observe(document.body,{childList:true,subtree:true});
document.addEventListener('pointerdown',v=>{if(ap&&!ap.pan.contains(v.target)&&!ap.btn.contains(v.target))chiudi()},true);
document.addEventListener('keydown',v=>{if(!ap)return;if(v.key==='Escape'){v.preventDefault();chiudi(true)}else if(ap.pan._tasto&&(ap.pan.contains(v.target)||v.target===ap.btn))ap.pan._tasto(v)},true);
document.addEventListener('click',v=>{const l=v.target.closest&&v.target.closest('label'),c=l&&l.control;if(c&&c._tn&&!c._tn.contains(v.target)){v.preventDefault();c._tn.focus()}});
addEventListener('resize',posto);if(window.visualViewport)visualViewport.addEventListener('resize',posto);

/* domanda con due pulsanti: if(!await chiedi('Annulli?'))return */
window.chiedi=(t,si='Sì, continua',no='Annulla')=>new Promise(ok=>{
  chiudi();const prima=document.activeElement,f=el('div','tn-f'),d=el('div'),p=el('p','',t),z=el('div','az'),n=el('button','btn',no),s=el('button','btn main',si);n.type=s.type='button';p.id='tn-dom';d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','tn-dom');
  const fine=r=>{f.remove();if(prima&&prima.isConnected)prima.focus({preventScroll:true});ok(r)};n.onclick=()=>fine(false);s.onclick=()=>fine(true);
  f.addEventListener('keydown',v=>{v.stopPropagation();if(v.key==='Escape')fine(false);else if(v.key==='Tab'){v.preventDefault();(document.activeElement===s?n:s).focus()}});
  z.append(n,s);d.append(p,z);f.append(d);document.body.append(f);s.focus()});
})();
