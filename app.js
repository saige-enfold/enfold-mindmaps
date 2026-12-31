{
const $=s=>document.querySelector(s);
const col=i=>`var(--p${((i%6)+6)%6})`;
const CUR_COLORS=['#5b7186','#b5653f','#5f7d5a','#8a5a6e','#a07a35','#7a6a9a','#3f7470','#a8524e'];
const okC=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:'#6b3fd4';
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const gid=()=>{const a='abcdefghijklmnopqrstuvwxyz0123456789';let s='';for(const b of crypto.getRandomValues(new Uint8Array(12)))s+=a[b%36];return s};
let fdb=null,K=null,base='',myName='',myColor='',cid=(()=>{try{const s=sessionStorage.getItem('mm-cid');if(s&&/^[a-z0-9]{8,20}$/.test(s))return s;const id=gid();sessionStorage.setItem('mm-cid',id);return id}catch(e){return gid()}})();
let people=new Map(),focusP=null;const PC=['#5b7186','#b5653f','#5f7d5a','#8a5a6e','#a07a35','#6d6a8f','#3f7470','#a8524e'];const pcol=p=>PC[((p&&p.color)|0)%PC.length];
let maps=new Map(),mapsReady=false,mapId=null,nodes=new Map(),offN=null,offP=null,myPres=null,fitted=false;
let sel=null,editing=null,editBefore=null,editSaved='',editTimer=0,pendingEdit=null;
let view={x:0,y:0,k:1},pos={},els=new Map(),kidsOf=new Map(),colors={},undoStack=[],here=[];
const stage=$('#stage'),world=$('#world'),edges=$('#edges'),curs=$('#curs');
function show(id){for(const s of ['boot','gate','home','mapv'])$('#'+s).classList.toggle('hide',s!==id)}
let toastT;
function toast(msg,act,fn){const t=$('#toast');t.replaceChildren();const p=document.createElement('span');p.textContent=msg;t.append(p);if(act){const b=document.createElement('button');b.type='button';b.textContent=act;b.onclick=()=>{t.classList.add('hide');fn()};t.append(b)}t.classList.remove('hide');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.add('hide'),act?7000:3500)}
function rel(ts){if(!ts)return'';const m=Math.round((Date.now()-ts)/60000);if(m<1)return'Edited just now';if(m<60)return`Edited ${m} min ago`;const h=Math.round(m/60);if(h<24)return`Edited ${h} hr ago`;return'Edited '+new Date(ts).toLocaleDateString(undefined,{month:'short',day:'numeric'})}
const R=p=>fdb.ref(base+'/'+p);

/* ---- saving ---- */
let pend=0,online=true;
function status(){const s=$('#status');s.textContent=!online?'Offline, changes will sync':pend?'Saving…':'All changes saved';s.classList.toggle('busy',!!pend||!online)}
function write(p){pend++;status();return p.catch(()=>toast("Couldn't save that change. Check your connection.")).finally(()=>{pend--;status()})}
const np=id=>`nodes/${mapId}/${id}`;
const clean=d=>{const o={};for(const k in d)if(d[k]!==undefined&&d[k]!==null)o[k]=d[k];return o};
const setN=(id,d)=>{write(R(np(id)).set(clean(d)));touch()};
const updN=(id,p)=>{write(R(np(id)).update(p));touch()};
const delN=id=>{write(R(np(id)).remove());touch()};
let touchT;function touch(){const m=mapId;clearTimeout(touchT);touchT=setTimeout(()=>{if(maps.has(m))write(R('maps/'+m).update({updatedAt:Date.now()}))},1500)}

/* ---- undo ---- */
const rec=ids=>ids.map(id=>({id,before:nodes.has(id)?{...nodes.get(id)}:null}));
function push(r){undoStack.push({map:mapId,r});if(undoStack.length>60)undoStack.shift()}
function undo(){if(editing)commit();const u=undoStack.pop();if(!u||u.map!==mapId)return;for(const {id,before} of u.r)before?setN(id,before):delN(id)}

/* ---- tree ---- */
function rootId(){const m=maps.get(mapId);if(m&&m.root&&nodes.has(m.root))return m.root;for(const [id,n] of nodes)if(!n.parent)return id;return null}
function buildKids(){kidsOf=new Map();for(const [id,n] of nodes){if(!n.parent)continue;if(!kidsOf.has(n.parent))kidsOf.set(n.parent,[]);kidsOf.get(n.parent).push(id)}for(const a of kidsOf.values())a.sort((x,y)=>(nodes.get(x).order||0)-(nodes.get(y).order||0)||(x<y?-1:1))}
const kids=id=>kidsOf.get(id)||[];
const vkids=id=>nodes.get(id)?.collapsed?[]:kids(id);
function sub(id){const out=[],seen=new Set(),st=[id];while(st.length){const x=st.pop();if(seen.has(x))continue;seen.add(x);out.push(x);st.push(...kids(x))}return out}
const sideOf=id=>nodes.get(id)?.side==='l'?'l':'r';
const endOrder=pid=>{const ks=kids(pid);return ks.length?Math.max(...ks.map(k=>nodes.get(k).order||0))+1:1};

/* ---- edits ---- */
function addChild(pid){if(!pid||!nodes.has(pid))return;if(editing)commit();const r=rootId(),ks=kids(pid),id=gid();const d={text:'',parent:pid,order:endOrder(pid),at:Date.now()};if(pid===r){const Rn=ks.filter(k=>sideOf(k)==='r').length;d.side=ks.length-Rn<Rn?'l':'r'}if(nodes.get(pid).collapsed)updN(pid,{collapsed:false});push([{id,before:null}]);sel=id;pendingEdit=id;setN(id,d)}
function addSibling(id){const n=nodes.get(id);if(!n||!n.parent)return addChild(id);if(editing)commit();let s=kids(n.parent);if(n.parent===rootId())s=s.filter(k=>sideOf(k)===sideOf(id));const nx=s[s.indexOf(id)+1],o=n.order||0;const nid=gid();const d={text:'',parent:n.parent,order:nx!=null?(o+(nodes.get(nx).order||0))/2:o+1,at:Date.now()};if(n.side)d.side=n.side;push([{id:nid,before:null}]);sel=nid;pendingEdit=nid;setN(nid,d)}
function remove(id){if(!id||id===rootId()||!nodes.has(id))return;if(editing)commit();const ids=sub(id);push(rec(ids));sel=nodes.get(id).parent;ids.forEach(delN);toast(ids.length>1?`Deleted ${ids.length} ideas`:'Deleted','Undo',undo)}
function setColor(id,i){if(!id||id===rootId())return;push(rec([id]));updN(id,{color:i})}
function toggle(id){if(!nodes.has(id)||!kids(id).length)return;updN(id,{collapsed:!nodes.get(id).collapsed})}
function moveTo(id,parent,order,side){const n=nodes.get(id),r=rootId();if(!n||id===r||!nodes.has(parent)||sub(id).includes(parent))return;const p={parent,order};if(parent===r)p.side=side||n.side||'r';push(rec([id]));if(nodes.get(parent).collapsed)updN(parent,{collapsed:false});updN(id,p)}

/* ---- text editing ---- */
let noteEd=null;
function startNote(id){const el=els.get(id),n=nodes.get(id);if(!el||!n)return;if(editing)commit();sel=id;updSel(false);const nt=el.querySelector('.nt'),before=rec([id]),orig=typeof n.note==='string'?n.note:'';noteEd=id;nt.classList.remove('hide');nt.contentEditable='plaintext-only';if(nt.contentEditable!=='plaintext-only')nt.contentEditable='true';nt.focus({preventScroll:true});const r=document.createRange();r.selectNodeContents(nt);const g=getSelection();g.removeAllRanges();g.addRange(r);
 let done=false;const fin=keep=>{if(done)return;done=true;nt.contentEditable='false';nt.removeEventListener('keydown',kd);nt.removeEventListener('blur',bl);nt.removeEventListener('pointerdown',pd);noteEd=null;const v=keep?(nt.textContent||'').replace(/\s+/g,' ').trim().slice(0,160):orig;if(keep&&v!==orig){push(before);updN(id,{note:v||null})}render()};
 const kd=e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();fin(true)}else if(e.key==='Escape'){e.preventDefault();fin(false)}};const bl=()=>fin(true),pd=e=>e.stopPropagation();nt.addEventListener('pointerdown',pd);nt.addEventListener('keydown',kd);nt.addEventListener('blur',bl)}
function startEdit(id,init){const el=els.get(id);if(!el)return;if(editing&&editing!==id)commit();sel=id;editing=id;editBefore=rec([id]);editSaved=nodes.get(id)?.text||'';const t=el.firstChild;el.classList.add('editing');t.contentEditable='plaintext-only';if(t.contentEditable!=='plaintext-only')t.contentEditable='true';if(init!=null)t.textContent=init;t.focus({preventScroll:true});const r=document.createRange();r.selectNodeContents(t);if(init!=null)r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);updSel(false);pres({sel:id});if(init!=null)render();scrollInto(id)}
function saveText(){if(!editing)return;const id=editing,txt=(els.get(id)?.firstChild.textContent||'').replace(/\s+$/,'');if(txt===editSaved)return;if(editBefore){push(editBefore);editBefore=null}editSaved=txt;updN(id,{text:txt})}
function commit(){if(!editing)return;clearTimeout(editTimer);saveText();const el=els.get(editing);editing=null;if(el){el.classList.remove('editing');el.firstChild.contentEditable='false'}stage.focus({preventScroll:true});render()}
world.addEventListener('input',()=>{if(!editing)return;render();clearTimeout(editTimer);editTimer=setTimeout(saveText,500)});
world.addEventListener('focusout',e=>{if(editing&&e.target.classList.contains('t'))setTimeout(()=>{if(editing&&!els.get(editing)?.contains(document.activeElement))commit()},0)});

/* ---- layout and drawing ---- */
const HG=46,VG=10;
function layout(r,vis){const sz={},sh={};for(const id of vis){const el=els.get(id);sz[id]=[el.offsetWidth,el.offsetHeight]}
 const subH=id=>{const ks=vkids(id);let t=0;ks.forEach((k,i)=>t+=subH(k)+(i?VG:0));return sh[id]=Math.max(t,sz[id][1])};
 const P={},[rw,rh]=sz[r];P[r]={x:-rw/2,y:-rh/2,w:rw,h:rh,dir:0};
 const place=(id,x,top,dir)=>{const [w,h]=sz[id],H=sh[id],left=dir>0?x:x-w;P[id]={x:left,y:top+H/2-h/2,w,h,dir};const ks=vkids(id);let t=ks.reduce((a,k)=>a+sh[k],0)+VG*Math.max(0,ks.length-1),ct=top+H/2-t/2;const nx=dir>0?left+w+HG:left-HG;for(const k of ks){place(k,nx,ct,dir);ct+=sh[k]+VG}};
 const rk=vkids(r);for(const [arr,dir] of [[rk.filter(k=>sideOf(k)==='r'),1],[rk.filter(k=>sideOf(k)==='l'),-1]]){arr.forEach(subH);let t=arr.reduce((a,k)=>a+sh[k],0)+VG*2*Math.max(0,arr.length-1),ct=-t/2;const x=dir>0?rw/2+HG*1.5:-rw/2-HG*1.5;for(const k of arr){place(k,x,ct,dir);ct+=sh[k]+VG*2}}
 return P}
function mk(id){const el=document.createElement('div');el.className='node new';el.dataset.id=id;const t=document.createElement('span');t.className='t';const tg=document.createElement('button');tg.className='tg';tg.type='button';tg.tabIndex=-1;tg.setAttribute('aria-label','Show or hide this branch');const nt=document.createElement('span');nt.className='nt';const o=document.createElement('span');o.className='o';const lk=document.createElement('span');lk.className='lks';const wb=document.createElement('span');wb.className='wkb';el.append(t,nt,o,lk,wb,tg);world.insertBefore(el,curs);els.set(id,el);return el}
let weekOpen=false;function wkList(){return [...nodes.entries()].filter(([k,n])=>typeof n.wk==='number').sort((a,b)=>a[1].wk-b[1].wk).map(([k])=>k)}
function render(){if(!mapId)return;buildKids();const wkR={};wkList().forEach((k,i)=>wkR[k]=i+1);const hasWk=id=>sub(id).some(x=>wkR[x]);const r=rootId(),vis=[],depth={},seen=new Set();
 if(r){const walk=(id,d)=>{if(seen.has(id))return;seen.add(id);vis.push(id);depth[id]=d;for(const k of vkids(id))walk(k,d+1)};walk(r,0)}
 colors={};if(r){const cw=(id,c)=>{const n=nodes.get(id),cc=Number.isInteger(n.color)?n.color:c;colors[id]=cc;for(const k of kids(id))if(!(k in colors))cw(k,cc)};colors[r]=0;kids(r).forEach((k,i)=>cw(k,i))}
 const vs=new Set(vis);for(const [id,el] of els)if(!vs.has(id)){el.remove();els.delete(id)}
 for(const id of vis){const n=nodes.get(id),el=els.get(id)||mk(id),t=el.firstChild,txt=typeof n.text==='string'?n.text:'';if(editing!==id&&t.textContent!==txt)t.textContent=txt;el.classList.toggle('root',id===r);{const lg=id===r&&/^\s*enfold\b/i.test(txt);el.classList.toggle('logo',lg);t.dataset.rest=lg?txt.replace(/^\s*enfold\b\s*/i,''):''}el.classList.toggle('d1',depth[id]===1);el.classList.toggle('d2',depth[id]===2);el.style.setProperty('--c',id===r?'var(--ink)':col(colors[id]));const tg=el.lastChild,kc=kids(id).length;tg.classList.toggle('hide',!kc||id===r);tg.classList.toggle('closed',!!n.collapsed);tg.textContent=n.collapsed?String(sub(id).length-1):'';const nt=el.querySelector('.nt');if(noteEd!==id){nt.textContent=typeof n.note==='string'?n.note:'';nt.classList.toggle('hide',!nt.textContent)}const lks=el.querySelector('.lks');lks.replaceChildren();for(const [key,lab] of [['asana','Asana'],['doc','Doc']]){const u=n[key];if(typeof u==='string'&&/^https:\/\//.test(u)){const a=document.createElement('a');a.className='lk'+(key==='doc'?' doc':'');a.href=u;a.target='_blank';a.rel='noopener';a.textContent=(key==='asana'?'Open in Asana':'Open Doc')+' ↗';a.onpointerdown=e=>e.stopPropagation();lks.append(a)}}lks.classList.toggle('hide',!lks.children.length);const o=el.querySelector('.o'),oids=Object.keys(n.owners||{}).filter(p=>people.has(p));o.replaceChildren(...oids.map(p=>{const b=document.createElement('span');b.className='ob';b.style.setProperty('--oc',pcol(people.get(p)));b.textContent=String(people.get(p).name||'').split(/\s+/)[0];return b}));o.classList.toggle('hide',!oids.length);el.classList.toggle('wk',!!wkR[id]);el.querySelector('.wkb').textContent=wkR[id]?'★ '+wkR[id]:'';el.classList.toggle('dim',(!!focusP&&!(n.owners&&n.owners[focusP]))||(weekOpen&&!wkR[id]))}
 pos=r?layout(r,vis):{};
 for(const id of vis){const p=pos[id],el=els.get(id);el.style.transform=`translate(${p.x}px,${p.y}px)`;el.classList.toggle('l',p.dir<0)}
 requestAnimationFrame(()=>{for(const el of world.querySelectorAll('.node.new'))el.classList.remove('new')});
 let s='';for(const id of vis){if(id===r)continue;const n=nodes.get(id),p=pos[n.parent],c=pos[id];if(!p||!c)continue;const d=c.dir,x1=d>0?p.x+p.w:p.x,y1=p.y+p.h/2,x2=d>0?c.x:c.x+c.w,y2=c.y+c.h/2,mx=(x1+x2)/2;s+=`<path d="M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" style="stroke:${col(colors[id])};stroke-width:${depth[id]===1?3:2}px${(focusP&&!sub(id).some(x=>{const m=nodes.get(x);return m&&m.owners&&m.owners[focusP]}))||(weekOpen&&!hasWk(id))?';opacity:.12':''}"/>`}
 edges.innerHTML=s;updSel(false);if(weekOpen)renderWeek();renderWho();if(!$('#ownPop').classList.contains('hide'))renderOwn();
 if(pendingEdit&&els.has(pendingEdit)){const id=pendingEdit;pendingEdit=null;startEdit(id)}
 if(!fitted&&vis.length){fitted=true;fit()}
 paintPeers()}
function updSel(p=true){for(const [id,el] of els)el.classList.toggle('sel',id===sel);const r=rootId();for(const b of document.querySelectorAll('#dock [data-need]'))b.disabled=!sel||(b.dataset.need==='nonroot'&&sel===r);for(const b of document.querySelectorAll('#sw button'))b.disabled=!sel||sel===r;{const wb=$('#dock [data-a=wk]');if(wb){const on=!!(sel&&nodes.get(sel)&&typeof nodes.get(sel).wk==='number');wb.textContent=on?'★ This week':'☆ This week';wb.classList.toggle('on',on)}}if(p)pres({sel:sel||null});if(!$('#ownPop').classList.contains('hide'))renderOwn()}
function applyView(){world.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.k})`;for(const c of curs.children)c.style.transform=`translate(${c.dataset.x}px,${c.dataset.y}px) scale(${1/view.k})`}
function fit(all){const ids=Object.keys(pos);if(!ids.length)return;let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const id of ids){const p=pos[id];a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x+p.w);d=Math.max(d,p.y+p.h)}const W=stage.clientWidth,H=stage.clientHeight-80,raw=Math.min((W-(W<600?24:80))/(c-a),(H-(W<600?24:80))/(d-b)),k=all?Math.min(1.25,Math.max(.12,raw)):Math.min(1.25,Math.max(W<600?.42:.7,1.1*raw));view.k=k;view.x=W/2-(a+c)/2*k;view.y=H/2-(b+d)/2*k;applyView()}
function zoomTo(cx,cy,k2){const r=stage.getBoundingClientRect(),px=cx-r.left,py=cy-r.top;k2=Math.min(2.5,Math.max(.2,k2));view.x=px-(px-view.x)*k2/view.k;view.y=py-(py-view.y)*k2/view.k;view.k=k2;applyView()}
function zoomCenter(f){const r=stage.getBoundingClientRect();zoomTo(r.left+r.width/2,r.top+r.height/2,view.k*f)}
function scrollInto(id){const p=pos[id];if(!p)return;const W=stage.clientWidth,H=stage.clientHeight,sx=view.x+p.x*view.k,sy=view.y+p.y*view.k,sw=p.w*view.k,sh=p.h*view.k;let dx=0,dy=0;if(sx<30)dx=30-sx;else if(sx+sw>W-30)dx=W-30-sx-sw;if(sy<30)dy=30-sy;else if(sy+sh>H-120)dy=H-120-sy-sh;if(dx||dy){view.x+=dx;view.y+=dy;applyView()}}
function nav(k){const id=sel,n=nodes.get(id),P=pos[id],r=rootId();if(!n||!P)return;let t=null;
 if(k==='ArrowUp'||k==='ArrowDown'){if(!n.parent)return;let s=vkids(n.parent);if(n.parent===r)s=s.filter(x=>sideOf(x)===sideOf(id));t=s[s.indexOf(id)+(k==='ArrowDown'?1:-1)]}
 else{const right=k==='ArrowRight';if(id===r)t=vkids(r).find(x=>sideOf(x)===(right?'r':'l'));else t=((P.dir>0)===right)?vkids(id)[0]:n.parent}
 if(t){sel=t;updSel();scrollInto(t)}}

/* ---- pointer ---- */
const pts=new Map();let pan=null,pinch=null,drag=null,lastCur=0,lastTap={id:null,t:0};
function cancelDrag(){if(!drag)return;clearTimeout(drag.timer);if(drag.on){drag.g&&drag.g.remove();els.get(drag.id)?.classList.remove('dragging');clearDrop()}els.get(drag.id)?.classList.remove('lift');drag=null}
function startPinch(){const [p,q]=[...pts.values()];const r=stage.getBoundingClientRect(),mx=(p.x+q.x)/2-r.left,my=(p.y+q.y)/2-r.top;pinch={d:Math.hypot(p.x-q.x,p.y-q.y)||1,k:view.k,wx:(mx-view.x)/view.k,wy:(my-view.y)/view.k};pan=null}
let lastPT='mouse';stage.addEventListener('pointerdown',e=>{lastPT=e.pointerType||'mouse';if(e.button>0||e.target.closest('.tg')||e.target.closest('a.lk'))return;
 pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pts.size>=2){cancelDrag();startPinch();try{stage.setPointerCapture(e.pointerId)}catch(_){}return}
 const ne=e.target.closest('.node'),touch=e.pointerType!=='mouse';
 if(ne){const id=ne.dataset.id;if(editing===id)return;if(editing)commit();sel=id;updSel();
  if(touch){pan={sx:e.clientX,sy:e.clientY,vx:view.x,vy:view.y,moved:false,onNode:true};try{stage.setPointerCapture(e.pointerId)}catch(_){}
   if(id!==rootId()){drag={id,sx:e.clientX,sy:e.clientY,on:false,touch:true,armed:false};drag.timer=setTimeout(()=>{if(drag&&drag.id===id&&!pan?.moved){drag.armed=true;pan=null;els.get(id)?.classList.add('lift');try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}}},420)}}
  else if(id!==rootId())drag={id,sx:e.clientX,sy:e.clientY,on:false};
  return}
 if(editing)commit();try{stage.setPointerCapture(e.pointerId)}catch(_){}
 pan={sx:e.clientX,sy:e.clientY,vx:view.x,vy:view.y,moved:false}});
stage.addEventListener('pointermove',e=>{const now=performance.now();if(e.pointerType==='mouse'&&now-lastCur>70){lastCur=now;const Rc=stage.getBoundingClientRect();pres({cur:{x:Math.round((e.clientX-Rc.left-view.x)/view.k),y:Math.round((e.clientY-Rc.top-view.y)/view.k)}})}
 if(pts.has(e.pointerId))pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&pts.size>=2){const [p,q]=[...pts.values()];const r=stage.getBoundingClientRect(),mx=(p.x+q.x)/2-r.left,my=(p.y+q.y)/2-r.top;const k2=Math.min(2.5,Math.max(.2,pinch.k*Math.hypot(p.x-q.x,p.y-q.y)/pinch.d));view.k=k2;view.x=mx-pinch.wx*k2;view.y=my-pinch.wy*k2;applyView();return}
 if(drag&&drag.touch&&!drag.armed){if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>8){clearTimeout(drag.timer);drag=null}}
 if(drag&&(!drag.touch||drag.armed)){if(!drag.on&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>(drag.touch?3:6)){const el=els.get(drag.id);if(!el){drag=null;return}drag.on=true;el.classList.remove('lift');try{stage.setPointerCapture(e.pointerId)}catch(_){}const g=el.cloneNode(true);g.classList.add('ghost');g.classList.remove('sel','peer','new','lift');g.style.transform='';document.body.append(g);drag.g=g;drag.bad=new Set(sub(drag.id));el.classList.add('dragging')}
  if(drag.on){const ox=drag.touch?-20:12,oy=drag.touch?-60:10;drag.g.style.left=e.clientX+ox+'px';drag.g.style.top=e.clientY+oy+'px';const t=document.elementFromPoint(e.clientX,e.clientY)?.closest('.node:not(.ghost)'),tid=t&&!drag.bad.has(t.dataset.id)?t.dataset.id:null;let mode='drop';if(tid&&tid!==rootId()){const b=t.getBoundingClientRect(),f=(e.clientY-b.top)/b.height;mode=f<.28?'drop-b':f>.72?'drop-a':'drop'}clearDrop();if(tid){els.get(tid)?.classList.add(mode);drag.t=tid;drag.mode=mode}else drag.t=null}return}
 if(pan&&pts.has(e.pointerId)){const dx=e.clientX-pan.sx,dy=e.clientY-pan.sy;if(Math.abs(dx)+Math.abs(dy)>4)pan.moved=true;if(pan.moved){view.x=pan.vx+dx;view.y=pan.vy+dy;applyView()}}});
function clearDrop(){for(const el of world.querySelectorAll('.drop,.drop-a,.drop-b'))el.classList.remove('drop','drop-a','drop-b')}
function finishDrag(e){if(!drag.on)return;drag.g.remove();els.get(drag.id)?.classList.remove('dragging');clearDrop();const id=drag.id,n=nodes.get(id),r=rootId();if(!n)return;
 if(drag.t){const t=drag.t,tn=nodes.get(t);if(!tn)return;if(drag.mode==='drop'||t===r){if(t!==n.parent)moveTo(id,t,endOrder(t))}else{const pid=tn.parent;let s=kids(pid).filter(k=>k!==id);if(pid===r)s=s.filter(k=>sideOf(k)===sideOf(t));const i=s.indexOf(t),after=drag.mode==='drop-a',nb=s[after?i+1:i-1],o=tn.order||0,no=nb!=null?nodes.get(nb).order||0:o+(after?1:-1);moveTo(id,pid,(o+no)/2,pid===r?sideOf(t):null)}}
 else if(n.parent===r){const Rc=stage.getBoundingClientRect(),wx=(e.clientX-Rc.left-view.x)/view.k,sd=wx<0?'l':'r';if(sd!==sideOf(id))moveTo(id,r,endOrder(r),sd)}}
const endP=e=>{const had=pts.has(e.pointerId);pts.delete(e.pointerId);
 if(pinch){if(pts.size<2)pinch=null;if(pts.size===1){const p=[...pts.values()][0];pan={sx:p.x,sy:p.y,vx:view.x,vy:view.y,moved:true}}else pan=null;return}
 if(drag){clearTimeout(drag.timer);els.get(drag.id)?.classList.remove('lift');if(drag.on&&e.type==='pointerup')finishDrag(e);else if(drag.on)cancelDrag();
  else if(drag.touch&&e.type==='pointerup'&&!(pan&&pan.moved)){const now=Date.now();if(lastTap.id===drag.id&&now-lastTap.t<350){lastTap={id:null,t:0};startEdit(drag.id)}else lastTap={id:drag.id,t:now}}
  drag=null}
 else if(pan&&pan.onNode&&!pan.moved&&e.type==='pointerup'&&sel){const now=Date.now();if(lastTap.id===sel&&now-lastTap.t<350){lastTap={id:null,t:0};startEdit(sel)}else lastTap={id:sel,t:now}}
 if(had&&pan&&!pan.moved&&!pan.onNode&&e.type==='pointerup'&&!pts.size){sel=null;updSel()}
 if(!pts.size)pan=null};
stage.addEventListener('pointerup',endP);stage.addEventListener('pointercancel',endP);
stage.addEventListener('pointerleave',()=>pres({cur:null}));
stage.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||e.metaKey)zoomTo(e.clientX,e.clientY,view.k*Math.exp(-e.deltaY*.01));else{view.x-=e.deltaX;view.y-=e.deltaY;applyView()}},{passive:false});
stage.addEventListener('dblclick',e=>{if(e.target.closest('.tg')||e.target.closest('a.lk')||editing||noteEd)return;{const ntEl=e.target.closest('.nt'),ne0=e.target.closest('.node');if(ntEl&&ne0){startNote(ne0.dataset.id);return}}if(lastPT!=='mouse'&&!e.target.closest('.node'))return;const ne=e.target.closest('.node');if(ne)startEdit(ne.dataset.id);else addChild(rootId())});
world.addEventListener('click',e=>{const tg=e.target.closest('.tg');if(tg){e.stopPropagation();toggle(tg.parentElement.dataset.id)}});

/* ---- keyboard ---- */
document.addEventListener('keydown',e=>{if($('#mapv').classList.contains('hide')||!$('#modal').classList.contains('hide')||!$('#nameBox').classList.contains('hide'))return;
 if(editing){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();commit()}else if(e.key==='Tab'){e.preventDefault();const id=editing;commit();e.shiftKey?addSibling(id):addChild(id)}else if(e.key==='Escape'){e.preventDefault();commit()}return}
 if(e.target.closest&&e.target.closest('input,textarea,[contenteditable="true"],[contenteditable="plaintext-only"]'))return;
 const mod=e.metaKey||e.ctrlKey;if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return}if(mod||e.altKey)return;
 if(!sel){if(e.key==='Tab'||e.key==='Enter'||e.key.startsWith('Arrow')){e.preventDefault();sel=rootId();updSel()}return}
 switch(e.key){case'Tab':e.preventDefault();e.shiftKey?addSibling(sel):addChild(sel);break;case'Enter':e.preventDefault();addSibling(sel);break;case'Delete':case'Backspace':e.preventDefault();remove(sel);break;case'F2':e.preventDefault();startEdit(sel);break;case'Escape':sel=null;updSel();break;case' ':e.preventDefault();toggle(sel);break;case'ArrowUp':case'ArrowDown':case'ArrowLeft':case'ArrowRight':e.preventDefault();nav(e.key);break;default:if(e.key.length===1){e.preventDefault();startEdit(sel,e.key)}}});

/* ---- dock ---- */
for(let i=0;i<6;i++){const b=document.createElement('button');b.type='button';b.style.setProperty('--c',col(i));b.setAttribute('aria-label','Branch colour '+(i+1));b.append(document.createElement('i'));b.onclick=()=>setColor(sel,i);$('#sw').append(b)}
$('#dock').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;if(a==='child')addChild(sel);else if(a==='sib')addSibling(sel);else if(a==='edit')startEdit(sel);else if(a==='own')toggleOwn();else if(a==='det')toggleDet();else if(a==='wk')toggleWk(sel);else if(a==='del')remove(sel);else if(a==='undo')undo();else if(a==='in')zoomCenter(1.2);else if(a==='out')zoomCenter(1/1.2);else if(a==='fit')fit(true)});

/* ---- owners ---- */
function renderWho(){const W=$('#who');W.replaceChildren();if(!people.size)return;const cnt={};for(const n of nodes.values())for(const p in (n.owners||{}))cnt[p]=(cnt[p]||0)+1;
 const ids=[...people.keys()].filter(p=>cnt[p]).sort((a,b)=>String(people.get(a).name).localeCompare(String(people.get(b).name)));if(!ids.length)return;
 const lab=document.createElement('span');lab.className='lab';lab.textContent='Owners';W.append(lab);
 const mkb=(txt,pid)=>{const b=document.createElement('button');b.type='button';if(pid){const i=document.createElement('i');i.style.setProperty('--oc',pcol(people.get(pid)));b.append(i)}b.append(document.createTextNode(txt));b.classList.toggle('on',focusP===pid);b.onclick=()=>{focusP=focusP===pid?null:pid;render()};W.append(b)};
 mkb('Everyone',null);for(const p of ids)mkb(`${people.get(p).name} ${cnt[p]}`,p)}
function toggleDet(){const P=$('#detPop');$('#ownPop').classList.add('hide');if(!P.classList.contains('hide')){P.classList.add('hide');return}const n=nodes.get(sel);if(!n)return;$('#detNote').value=n.note||'';$('#detAsana').value=n.asana||'';$('#detDoc').value=n.doc||'';P.classList.remove('hide');setTimeout(()=>$('#detNote').focus(),30)}
$('#detX').onclick=()=>$('#detPop').classList.add('hide');
$('#detForm').onsubmit=e=>{e.preventDefault();const n=nodes.get(sel);if(!n)return;const ok=u=>/^https:\/\/\S+$/.test(u)?u:null;const note=$('#detNote').value.trim().slice(0,160)||null,asana=ok($('#detAsana').value.trim()),doc=ok($('#detDoc').value.trim());if(($('#detAsana').value.trim()&&!asana)||($('#detDoc').value.trim()&&!doc)){toast('Links need to start with https://');return}push(rec([sel]));updN(sel,{note,asana,doc});$('#detPop').classList.add('hide')};
function toggleOwn(){const P=$('#ownPop');$('#detPop').classList.add('hide');if(!P.classList.contains('hide')){P.classList.add('hide');return}if(!sel)return;P.classList.remove('hide');renderOwn()}
document.addEventListener('click',e=>{const ob=e.target.closest&&e.target.closest('.node .o');if(!ob||editing||noteEd)return;const ne=ob.closest('.node');if(!ne)return;sel=ne.dataset.id;updSel();$('#detPop').classList.add('hide');$('#ownPop').classList.remove('hide');renderOwn()});
function toggleWk(id){const n=nodes.get(id);if(!n||id===rootId())return;push(rec([id]));if(typeof n.wk==='number')updN(id,{wk:null});else{const l=wkList();const mx=l.length?Math.max(...l.map(k=>nodes.get(k).wk)):0;updN(id,{wk:mx+1});toast('Added to this week')}}
function moveWk(id,d){const l=wkList(),i=l.indexOf(id),j=i+d;if(i<0||j<0||j>=l.length)return;const a=l[i],b=l[j];push(rec([a,b]));const wa=nodes.get(a).wk,wb=nodes.get(b).wk;updN(a,{wk:wb});updN(b,{wk:wa===wb?wb+1:wa})}
function clearWk(){const l=wkList();if(!l.length)return;push(rec(l));for(const k of l)updN(k,{wk:null});toast('Week cleared','Undo',undo)}
function openWeek(on){weekOpen=on;$('#weekView').classList.toggle('hide',!on);$('#weekBtn').classList.toggle('on',on);document.body.classList.toggle('weekOpen',on);render()}
function branchOf(id){const r=rootId();let c=id,p=nodes.get(c)&&nodes.get(c).parent;while(p&&p!==r){c=p;p=nodes.get(c)&&nodes.get(c).parent}return c===id?'':(nodes.get(c)?.text||'')}
function renderWeek(){const L=$('#wkList');L.replaceChildren();const l=wkList();$('#wkEmpty').classList.toggle('hide',!!l.length);$('#wkClear').disabled=!l.length;
 l.forEach((id,i)=>{const n=nodes.get(id),li=document.createElement('li');li.className='wkItem';li.style.setProperty('--c',col(colors[id]??0));
  const num=document.createElement('span');num.className='wkNum';num.textContent=i+1;
  const body=document.createElement('div');body.className='wkBody';const ti=document.createElement('button');ti.type='button';ti.className='wkTitle';ti.textContent=n.text||'Untitled';ti.onclick=()=>{let p=n.parent;const chg=[];while(p){const pn=nodes.get(p);if(pn&&pn.collapsed)chg.push(p);p=pn&&pn.parent}for(const c of chg)updN(c,{collapsed:null});sel=id;updSel();setTimeout(()=>{const P=pos[id];if(P){view.x=stage.clientWidth/2-(P.x+P.w/2)*view.k-(innerWidth>700?180:0);view.y=stage.clientHeight/2-(P.y+P.h/2)*view.k;applyView()}},chg.length?250:0)};
  const meta=document.createElement('div');meta.className='wkMeta';const br=branchOf(id);if(br){const b=document.createElement('span');b.textContent=br;meta.append(b)}
  for(const p of Object.keys(n.owners||{}).filter(p=>people.has(p))){const c=document.createElement('span');c.className='ob';c.style.setProperty('--oc',pcol(people.get(p)));c.textContent=String(people.get(p).name||'').split(/\s+/)[0];meta.append(c)}
  if(typeof n.asana==='string'&&/^https:\/\//.test(n.asana)){const a=document.createElement('a');a.className='lk';a.href=n.asana;a.target='_blank';a.rel='noopener';a.textContent='Asana ↗';meta.append(a)}
  body.append(ti,meta);if(typeof n.note==='string'&&n.note){const nt=document.createElement('div');nt.className='wkNote';nt.textContent=n.note;body.insertBefore(nt,meta)}
  const ctl=document.createElement('div');ctl.className='wkCtl';const mk2=(t,lab,fn,dis)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.setAttribute('aria-label',lab);b.disabled=!!dis;b.onclick=fn;ctl.append(b)};
  mk2('↑','Move up',()=>moveWk(id,-1),i===0);mk2('↓','Move down',()=>moveWk(id,1),i===l.length-1);mk2('✕','Take off this week',()=>{push(rec([id]));updN(id,{wk:null})});
  li.append(num,body,ctl);L.append(li)})}
$('#weekBtn').onclick=()=>openWeek(!weekOpen);$('#wkClose').onclick=()=>openWeek(false);$('#wkClear').onclick=clearWk;
function renderOwn(){const L=$('#ownList');L.replaceChildren();const n=nodes.get(sel);if(!n){$('#ownPop').classList.add('hide');return}const ids=[...people.keys()].sort((a,b)=>String(people.get(a).name).localeCompare(String(people.get(b).name)));
 if(!ids.length){const p=document.createElement('p');p.style.cssText='margin:4px 8px;color:var(--mute);font-size:14px';p.textContent='Add your team below, then tap a name to assign it.';L.append(p)}
 for(const pid of ids){const r=document.createElement('div');r.className='orow';const b=document.createElement('button');b.type='button';b.className='pick';const i=document.createElement('i');i.style.setProperty('--oc',pcol(people.get(pid)));const s=document.createElement('span');s.textContent=people.get(pid).name;b.append(i,s);if(n.owners&&n.owners[pid]){const c=document.createElement('b');c.textContent='✓';b.append(c)}
  b.onclick=()=>{const cur=nodes.get(sel);if(!cur)return;push(rec([sel]));updN(sel,{['owners/'+pid]:cur.owners&&cur.owners[pid]?null:true})};
  r.append(b);L.append(r)}}
$('#ownAdd').onsubmit=e=>{e.preventDefault();const v=$('#ownIn').value.trim().slice(0,30);if(!v)return;const ex=[...people.entries()].find(([,p])=>String(p.name).toLowerCase()===v.toLowerCase());const pid=ex?ex[0]:gid();if(!ex)write(R('people/'+pid).set({name:v,color:people.size%PC.length}));if(sel&&nodes.has(sel)){push(rec([sel]));updN(sel,{['owners/'+pid]:true})}$('#ownIn').value=''};
document.addEventListener('pointerdown',e=>{const P=$('#ownPop');if(!P.classList.contains('hide')&&!P.contains(e.target)&&!e.target.closest('[data-a=own]')&&!e.target.closest('.node'))P.classList.add('hide')});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#ownPop').classList.add('hide');$('#detPop').classList.add('hide')}});
document.addEventListener('pointerdown',e=>{const P=$('#detPop');if(!P.classList.contains('hide')&&!P.contains(e.target)&&!e.target.closest('[data-a=det]'))P.classList.add('hide')});
/* ---- people here ---- */
let presQ={},presT=0,presRaw={},presBeatT=0,presTickT=0;
const tabActive=()=>document.visibilityState!=='hidden';
function stopPresenceTimers(){clearInterval(presBeatT);clearInterval(presTickT);presBeatT=presTickT=0}
function presenceFields(){const q={color:myColor,t:Date.now()};if(myName)q.name=myName;return q}
function dropPresence(){if(!myPres)return;myPres.remove().catch(()=>{})}
function announcePresence(){if(!myPres||!mapId)return;if(!tabActive()){dropPresence();return}myPres.onDisconnect().remove();myPres.update(presenceFields()).catch(()=>{})}
function applyPresence(fromTick){const P=window.EnfoldPresence,now=Date.now(),next=P.liveSessions(P.parsePresence(presRaw),now),changed=next.map(p=>p.id+':'+(p.t||0)+':'+(p.sel||'')+':'+(p.cur&&Number.isFinite(p.cur.x)?p.cur.x+','+p.cur.y:'')).join('|')!==here.map(p=>p.id+':'+(p.t||0)+':'+(p.sel||'')+':'+(p.cur&&Number.isFinite(p.cur.x)?p.cur.x+','+p.cur.y:'')).join('|');here=next;if(mapId){for(const id of P.staleIds(presRaw,now,tabActive()?cid:null))R('presence/'+mapId+'/'+id).remove().catch(()=>{})}if(!fromTick||changed)paintPeers()}
function syncPresence(){if(!mapId||!myPres)return;if(tabActive())announcePresence();else dropPresence();applyPresence()}
function startPresenceTimers(){stopPresenceTimers();presBeatT=setInterval(()=>{if(tabActive())announcePresence()},(window.EnfoldPresence&&EnfoldPresence.BEAT_MS)||10000);presTickT=setInterval(()=>applyPresence(true),5000)}
function pres(p){if(!myPres||!tabActive())return;Object.assign(presQ,p);if(presT)return;presT=setTimeout(()=>{presT=0;const q=presQ;presQ={};if(!myPres||!tabActive())return;if(myName)q.name=myName;q.color=myColor;q.t=Date.now();myPres.update(q).catch(()=>{})},60)}
function initials(n){return(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?'}
function paintPeers(){const F=$('#faces');F.replaceChildren();curs.replaceChildren();for(const el of els.values())if(el.classList.contains('peer')){el.classList.remove('peer');delete el.dataset.who}
 const P=window.EnfoldPresence,list=P.dedupePeople(here,{id:cid,name:myName,color:myColor,me:true});let n=0;
 for(const p of list){if(++n>6)break;const f=document.createElement('span');f.className='face';f.style.setProperty('--c',okC(p.color));f.textContent=initials(p.name);f.dataset.name=p.me?(p.name||'Set your name')+' (you)':(p.name||'Guest');if(p.me){f.classList.add('me');f.onclick=()=>openName(false)}F.append(f)}
 if(list.length>6){const s=document.createElement('span');s.className='more';s.textContent='+'+(list.length-6);F.append(s)}
 for(const p of here){if(p.id===cid)continue;const c=okC(p.color),nm=typeof p.name==='string'&&p.name?p.name.slice(0,40):'Guest';
  if(typeof p.sel==='string'&&els.has(p.sel)){const el=els.get(p.sel);el.classList.add('peer');el.style.setProperty('--pc',c);el.dataset.who=nm}
  const cu=p.cur;if(cu&&Number.isFinite(cu.x)&&Number.isFinite(cu.y)){const d=document.createElement('div');d.className='cur';d.dataset.x=cu.x;d.dataset.y=cu.y;d.style.transform=`translate(${cu.x}px,${cu.y}px) scale(${1/view.k})`;d.innerHTML='<svg width="18" height="22" viewBox="0 0 18 22"><path d="M1 1l15 9-7 1.5L5.5 20z" stroke="#fff" stroke-width="1.5"/></svg>';d.querySelector('path').style.fill=c;const s=document.createElement('span');s.textContent=nm;s.style.background=c;d.append(s);curs.append(d)}}}
document.addEventListener('visibilitychange',syncPresence);
addEventListener('pagehide',()=>{if(myPres)dropPresence()});
addEventListener('pageshow',syncPresence);
document.addEventListener('freeze',()=>{if(myPres)dropPresence()});
document.addEventListener('resume',syncPresence);

/* ---- home ---- */
function mini(id){let h=0;for(const ch of id)h=(h*31+ch.charCodeAt(0))>>>0;const n=3+h%3;let s='<svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';for(let i=0;i<n;i++){const side=i%2?-1:1,y=20+((h>>(i*3))%80),x=120+side*(70+((h>>(i*2))%30));s+=`<path d="M120 60C${120+side*40} 60 ${120+side*30} ${y} ${x} ${y}" style="fill:none;stroke:var(--p${(h+i)%6});stroke-width:3px;stroke-linecap:round"/><rect x="${side>0?x:x-34}" y="${y-6}" width="34" height="12" rx="6" style="fill:var(--p${(h+i)%6});opacity:.25"/>`}return s+'<rect x="96" y="50" width="48" height="20" rx="8" style="fill:var(--ink)"/></svg>'}
function renderList(){const L=$('#list');L.replaceChildren();const arr=[...maps.entries()].sort((a,b)=>(b[1].updatedAt||0)-(a[1].updatedAt||0));$('#count').textContent=arr.length?`${arr.length} map${arr.length>1?'s':''}, shared with everyone who has the password`:'';
 if(!arr.length){const p=document.createElement('div');p.className='empty';p.textContent=mapsReady?'No maps yet. Start one, or import one.':'Loading maps…';if(mapsReady){const b=document.createElement('button');b.className='pri';b.type='button';b.textContent='Start your first map';b.onclick=newMap;p.append(document.createElement('br'),b)}L.append(p);return}
 for(const [id,m] of arr){const c=document.createElement('div');c.className='mc';c.tabIndex=0;c.setAttribute('role','link');c.innerHTML=mini(id)+'<div class="mb"><div class="mt"></div><div class="mu"></div></div><div class="mf"><span class="sp"></span></div>';c.querySelector('.mt').textContent=m.title||'Untitled map';c.querySelector('.mu').textContent=rel(m.updatedAt);
  const open=()=>{location.hash='m-'+id};c.onclick=open;c.onkeydown=e=>{if(e.key==='Enter')open()};
  const f=c.querySelector('.mf'),b=document.createElement('button');b.type='button';b.textContent='Delete';b.onclick=e=>{e.stopPropagation();f.replaceChildren();const q=document.createElement('span');q.textContent='Delete this map?';q.style.color='var(--mute)';const sp=document.createElement('span');sp.className='sp';const y=document.createElement('button');y.type='button';y.className='danger';y.textContent='Delete';y.onclick=ev=>{ev.stopPropagation();delMap(id)};const n=document.createElement('button');n.type='button';n.textContent='Keep';n.onclick=ev=>{ev.stopPropagation();renderList()};f.append(q,sp,y,n)};f.append(b);
  L.append(c)}}
async function newMap(){const id=gid(),rid=gid(),now=Date.now();try{await R(`nodes/${id}/${rid}`).set({text:'',order:0,at:now});await R('maps/'+id).set({title:'Untitled map',root:rid,createdAt:now,updatedAt:now});pendingEdit=rid;location.hash='m-'+id}catch(e){toast("Couldn't create the map. Check your connection.")}}
async function delMap(id){try{await R('nodes/'+id).remove();await R('presence/'+id).remove();await R('maps/'+id).remove();toast('Map deleted')}catch(e){toast("Couldn't delete the map.")}}
$('#newBtn').onclick=newMap;
$('#importIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const j=JSON.parse(await f.text());if(!j||typeof j.nodes!=='object')throw 0;const id=gid(),now=Date.now(),ns={};let root=null;for(const [k,v] of Object.entries(j.nodes)){if(!/^[a-z0-9]{4,40}$/.test(k)||!v||typeof v!=='object')continue;const n=clean({text:String(v.text||'').slice(0,2000),parent:typeof v.parent==='string'?v.parent:null,order:Number(v.order)||0,side:v.side==='l'?'l':v.side==='r'?'r':null,color:Number.isInteger(v.color)?v.color:null,collapsed:v.collapsed?true:null,note:typeof v.note==='string'?v.note.slice(0,160):null,asana:typeof v.asana==='string'&&/^https:\/\//.test(v.asana)?v.asana:null,doc:typeof v.doc==='string'&&/^https:\/\//.test(v.doc)?v.doc:null,wk:Number.isFinite(v.wk)?v.wk:null,owners:v.owners&&typeof v.owners==='object'?Object.fromEntries(Object.keys(v.owners).filter(x=>/^[a-z0-9]{4,40}$/.test(x)).map(x=>[x,true])):null,at:now});ns[k]=n;if(!n.parent)root=k}if(!root)throw 0;if(j.people&&typeof j.people==='object')for(const [pk,pv] of Object.entries(j.people))if(/^[a-z0-9]{4,40}$/.test(pk)&&pv&&typeof pv.name==='string'&&!people.has(pk))await R('people/'+pk).set({name:pv.name.slice(0,30),color:(pv.color|0)%8});await R('nodes/'+id).set(ns);await R('maps/'+id).set({title:String(j.title||'Imported map').slice(0,120),root,createdAt:now,updatedAt:now});toast('Map imported')}catch(_){toast("That file isn't a map export.")}};
function exportJson(){if(!mapId)return;const m=maps.get(mapId)||{};const used=new Set();for(const n of nodes.values())for(const p in (n.owners||{}))used.add(p);const data={title:m.title||'Untitled map',nodes:Object.fromEntries(nodes),people:Object.fromEntries([...used].filter(p=>people.has(p)).map(p=>[p,people.get(p)]))};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));a.download=(m.title||'map').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')+'.json';document.body.append(a);a.click();a.remove()}
$('#expBtn').onclick=e=>{e.stopPropagation();$('#expMenu').classList.toggle('hide')};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#expMenu')&&!e.target.closest('#expBtn'))$('#expMenu').classList.add('hide')});
$('#expJson').onclick=()=>{$('#expMenu').classList.add('hide');exportJson()};
$('#expPdf').onclick=()=>{$('#expMenu').classList.add('hide');printMap()};
let printing=null;
function printMap(){if(!mapId)return;if(editing)commit();const ids=Object.keys(pos);if(!ids.length)return;
 const prevSel=sel;sel=null;updSel(false);
 let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const id of ids){const p=pos[id];a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x+p.w);d=Math.max(d,p.y+p.h)}
 const pad=48,head=170,W=Math.ceil(c-a+pad*2),H=Math.ceil(d-b+pad*2+head);
 const m=maps.get(mapId)||{},title=m.title||'Mind map',today=new Date().toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});
 const ph=$('#printHead');ph.replaceChildren();const asof=document.createElement('span');asof.className='asof';asof.textContent='As of '+new Date().toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});const tt=document.createElement('span');tt.className='ttl';tt.textContent=title;ph.append(asof,tt);if(focusP&&people.has(focusP)){const sp=document.createElement('span');sp.className='sub';sp.textContent='Showing '+people.get(focusP).name+"'s ideas";ph.append(sp)}
 const st=document.createElement('style');st.id='printPage';st.textContent=`@page{size:${W}px ${H}px;margin:0}`;document.head.append(st);
 const root=document.documentElement,prevTheme=root.dataset.theme;root.dataset.theme='light';
 const mv=$('#mapv');mv.style.setProperty('--pw',W+'px');mv.style.setProperty('--ph',H+'px');
 const prevTitle=document.title;document.title=(title+' '+new Date().toLocaleDateString('en-CA')).replace(/[^\w\- ]+/g,' ').replace(/\s+/g,' ').trim();
 document.body.classList.add('printing');world.style.transform=`translate(${pad-a}px,${pad+head-b}px) scale(1)`;
 printing={prevSel,prevTheme,prevTitle,st};
 setTimeout(()=>{try{window.print()}catch(_){}finally{if(!window.matchMedia||!('onafterprint' in window))endPrint()}},50)}
function endPrint(){if(!printing)return;const p=printing;printing=null;document.body.classList.remove('printing');p.st.remove();const root=document.documentElement;if(p.prevTheme)root.dataset.theme=p.prevTheme;else delete root.dataset.theme;document.title=p.prevTitle;sel=p.prevSel;updSel(false);applyView()}
addEventListener('afterprint',endPrint);

/* ---- map view ---- */
function openMap(id){const pe=pendingEdit;closeMap();pendingEdit=pe;mapId=id;fitted=false;sel=null;show('mapv');const m=maps.get(id);$('#title').value=m?(m.title||''):'';view={x:stage.clientWidth/2,y:(stage.clientHeight-80)/2,k:1};applyView();status();
 const t=setTimeout(()=>toast("Can't reach this map yet. It'll show up when the connection returns."),10000);
 const nr=R('nodes/'+id),onN=s=>{clearTimeout(t);nodes=new Map(Object.entries(s.val()||{}).map(([k,v])=>[k,{...v}]));render()};nr.on('value',onN,()=>{clearTimeout(t);toast("This map couldn't load.")});offN=()=>nr.off('value',onN);
 myPres=R(`presence/${id}/${cid}`);announcePresence();startPresenceTimers();
 const pr=R('presence/'+id),onP=s=>{presRaw=s.val()||{};applyPresence()};pr.on('value',onP);offP=()=>pr.off('value',onP);
 const hn=$('#hint');if(matchMedia('(pointer:coarse)').matches)hn.textContent='Tap to select · Double-tap to edit · Press and hold to move · Pinch to zoom';hn.style.opacity=1;clearTimeout(window.__ht);window.__ht=setTimeout(()=>hn.style.opacity=0,6000);stage.focus({preventScroll:true})}
function closeMap(){if(weekOpen){weekOpen=false;$('#weekView').classList.add('hide');$('#weekBtn').classList.remove('on');document.body.classList.remove('weekOpen')}$('#ownPop').classList.add('hide');$('#detPop').classList.add('hide');focusP=null;if(editing)commit();stopPresenceTimers();if(offN)offN();if(offP)offP();offN=offP=null;if(myPres){myPres.onDisconnect().cancel();myPres.remove().catch(()=>{});myPres=null}here=[];presRaw={};mapId=null;nodes=new Map();for(const el of els.values())el.remove();els.clear();edges.innerHTML='';curs.replaceChildren();pos={};pendingEdit=null}
let titleT;$('#title').addEventListener('input',()=>{const m=mapId,v=$('#title').value.trim()||'Untitled map';clearTimeout(titleT);titleT=setTimeout(()=>{if(maps.has(m))write(R('maps/'+m).update({title:v,updatedAt:Date.now()}))},600)});
$('#title').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();stage.focus()}});
$('#back').onclick=()=>{location.hash=''};
$('#undoTop').onclick=()=>undo();
let ready=false;
function route(){const h=location.hash.slice(1);if(/^m-[a-z0-9]{4,40}$/.test(h)){if(h.slice(2)!==mapId)openMap(h.slice(2))}else{closeMap();show('home');renderList()}}
addEventListener('hashchange',()=>{if(ready)route()});

/* ---- password and space ---- */
async function keyFor(pw){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('enfold-mindmaps:v1:'+pw));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
let offMeta=null,offMaps=null;
function lock(msg){closeMap();if(offMeta)offMeta();if(offMaps)offMaps();offMeta=offMaps=null;ready=false;K=null;ls.del('mm-key');maps=new Map();mapsReady=false;gate(msg)}
function gate(msg){show('gate');$('#gatePw').value='';$('#gateErr').textContent=msg||'';$('#gateCreate').classList.add('hide');setTimeout(()=>$('#gatePw').focus(),50)}
async function enter(key){K=key;base='spaces/'+K;ls.set('mm-key',K);
 const mr=R('meta'),onM=s=>{if(!s.exists()&&ready)lock('The password was changed. Ask your team for the new one.')};mr.on('value',onM);offMeta=()=>mr.off('value',onM);
 const t=setTimeout(()=>{if(!mapsReady&&!maps.size){$('#list').replaceChildren();const p=document.createElement('div');p.className='empty';p.textContent="Can't reach the saved maps yet. They'll show up when the connection returns.";$('#list').append(p)}},10000);
 const ar=R('maps'),onA=s=>{mapsReady=true;clearTimeout(t);maps=new Map(Object.entries(s.val()||{}).map(([k,v])=>[k,{...v}]));if(!mapId)renderList();else{const m=maps.get(mapId);if(m&&document.activeElement!==$('#title'))$('#title').value=m.title||'';if(!m){toast('That map was deleted.');location.hash=''}}};ar.on('value',onA);offMaps=()=>ar.off('value',onA);
 const pr2=R('people'),onPe=s=>{people=new Map(Object.entries(s.val()||{}).filter(([,v])=>v&&typeof v.name==='string'));if(focusP&&!people.has(focusP))focusP=null;render()};pr2.on('value',onPe);const om=offMaps;offMaps=()=>{om();pr2.off('value',onPe)};
 ready=true;route();if(!myName)setTimeout(()=>openName(true),300)}
$('#gateForm').onsubmit=async e=>{e.preventDefault();const pw=$('#gatePw').value;if(!pw)return;$('#gateErr').textContent='Checking…';
 try{const k=await keyFor(pw);const s=await fdb.ref('spaces/'+k+'/meta').get();if(s.exists()){$('#gateErr').textContent='';enter(k)}else{$('#gateErr').textContent="That password doesn't match any team space.";const c=$('#gateCreate');c.classList.remove('hide');c.onclick=async()=>{try{await fdb.ref('spaces/'+k+'/meta').set({createdAt:Date.now()});$('#gateErr').textContent='';c.classList.add('hide');enter(k)}catch(_){$('#gateErr').textContent="Couldn't create the space. Check your connection."}}}}catch(_){$('#gateErr').textContent="Couldn't reach the server. Check your connection."}};
$('#outBtn').onclick=()=>lock('');
$('#lockBtn').onclick=()=>{$('#modal').classList.remove('hide');$('#pwNew').value='';setTimeout(()=>$('#pwNew').focus(),50)};
$('#pwClose').onclick=()=>$('#modal').classList.add('hide');
$('#modal').addEventListener('keydown',e=>{if(e.key==='Escape')$('#modal').classList.add('hide')});
$('#pwForm').onsubmit=async e=>{e.preventDefault();const pw=$('#pwNew').value;if(pw.length<6){$('#pwState').textContent='Use at least 6 characters.';return}$('#pwState').textContent='Moving every map to the new password…';
 try{const k2=await keyFor(pw);if(k2===K){$('#modal').classList.add('hide');return}const s=await fdb.ref(base).get();const v=s.val()||{};delete v.presence;v.meta={createdAt:Date.now()};await fdb.ref('spaces/'+k2).set(v);const old=K;ready=false;closeMap();if(offMeta)offMeta();if(offMaps)offMaps();await fdb.ref('spaces/'+old).remove();$('#modal').classList.add('hide');$('#pwState').textContent='Everyone on the team uses this one password.';enter(k2);toast('Password changed. Share the new one with your team.')}catch(_){$('#pwState').textContent="Couldn't change the password. Nothing was moved."}};

const TEAM=['Scott','Saige','Steve','Austin','Arthur'];
function setName(n){n=String(n||'').trim().slice(0,40);if(!n)return;myName=n;ls.set('mm-name',n);const pe=[...people.values()].find(p=>String(p.name).toLowerCase()===n.toLowerCase());if(pe){myColor=pcol(pe);ls.set('mm-color',myColor)}$('#nameBox').classList.add('hide');if(myPres&&tabActive())myPres.update({name:myName,color:myColor,t:Date.now()}).catch(()=>{});paintPeers()}
function openName(force){const B=$('#whoBtns');B.replaceChildren();for(const n of TEAM){const b=document.createElement('button');b.type='button';const pe=[...people.values()].find(p=>String(p.name).toLowerCase()===n.toLowerCase());const i=document.createElement('i');i.style.setProperty('--oc',pe?pcol(pe):'var(--mute)');b.append(i,document.createTextNode(n));b.classList.toggle('on',myName===n);b.onclick=()=>setName(n);B.append(b)}
 $('#nameIn').value=TEAM.includes(myName)?'':myName;$('#nameX').classList.toggle('hide',!!force);$('#nameBox').classList.remove('hide')}
$('#nameX').onclick=()=>$('#nameBox').classList.add('hide');
$('#nameForm').onsubmit=e=>{e.preventDefault();setName($('#nameIn').value)};
/* ---- day / night ---- */
const THEMES=[['system','◐ System'],['light','☀ Day'],['dark','☾ Night']];
function setTheme(t){const root=document.documentElement;if(t==='light'||t==='dark')root.dataset.theme=t;else delete root.dataset.theme;ls.set('mm-theme',t);const lab=(THEMES.find(x=>x[0]===t)||THEMES[0])[1];for(const b of document.querySelectorAll('.themeBtn')){b.textContent=lab;b.title='View: '+lab.slice(2)+'. Tap to switch.'}}
for(const b of document.querySelectorAll('.themeBtn'))b.onclick=()=>{const cur=ls.get('mm-theme')||'system';const i=THEMES.findIndex(x=>x[0]===cur);setTheme(THEMES[(i+1)%THEMES.length][0])};
setTheme(ls.get('mm-theme')||'system');
/* ---- start ---- */
(async()=>{if(!window.firebase||!window.FIREBASE_CONFIG||!FIREBASE_CONFIG.databaseURL){$('#bootMsg').textContent="The site isn't connected to its database yet.";return}
 firebase.initializeApp(FIREBASE_CONFIG);fdb=firebase.database();
 fdb.ref('.info/connected').on('value',s=>{online=!!s.val();status();if(online&&mapId)announcePresence()});
 myName=ls.get('mm-name')||'';myColor=ls.get('mm-color')||CUR_COLORS[Math.floor(Math.random()*CUR_COLORS.length)];ls.set('mm-color',myColor);
 const k=ls.get('mm-key');
 if(k&&/^[0-9a-f]{64}$/.test(k)){try{const s=await Promise.race([fdb.ref('spaces/'+k+'/meta').get(),new Promise((_,j)=>setTimeout(j,10000))]);if(s.exists())return enter(k)}catch(_){}}
 gate('');
})();
}
