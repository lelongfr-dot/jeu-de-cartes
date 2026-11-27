/* Moteur de règles et bots — partagé entre le serveur (Node) et le navigateur. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Engine=factory()})(typeof self!=='undefined'?self:this,function(){
'use strict';
const RN=['3','4','5','6','7','8','9','10','V','D','R','A','2'];
const SU=['♠','♣','♦','♥'];
const PTS=[5,3,1,0], PLACE=['1er','2e','3e','4e'];
const BOMB={ps3:1,quad:2,ps4:3};
const R=c=>c>>2, SUIT=c=>c&3;
/* ---------- moteur de règles (fonctions pures sur un état g) ---------- */
const pw=(g,c)=>g.rev?51-c:c;
const rp=(g,r)=>g.rev?12-r:r;
const master=g=>g.rev?0:12;
function top(g,cs){let m=-1;for(const c of cs){const v=pw(g,c);if(v>m)m=v}return m}
const lab=c=>RN[R(c)]+SU[SUIT(c)];
const ctext=(g,cs)=>[...cs].sort((a,b)=>pw(g,a)-pw(g,b)).map(lab).join(' ');
const cname=c=>({single:'Carte simple',pair:'Paire',triple:'Brelan',quad:'Carré',straight:'Suite de '+c.n,ps3:'3 paires suivies',ps4:'4 paires suivies'})[c.t];
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}

function classify(cards){
  const n=cards.length;if(!n)return null;
  const rs=cards.map(R).sort((a,b)=>a-b);
  if(rs.every(r=>r===rs[0]))return n<=4?{t:['single','pair','triple','quad'][n-1],n,cards}:null;
  if(rs.includes(12))return null;
  const u=[...new Set(rs)];
  if(!u.every((r,i)=>i===0||r===u[i-1]+1))return null;
  if(u.length===n&&n>=3&&n<=10)return {t:'straight',n,cards};
  if((n===6||n===8)&&u.length===n/2&&u.every(r=>rs.filter(x=>x===r).length===2))return {t:n===6?'ps3':'ps4',n,cards};
  return null;
}
function beats(g,a,b){
  if(!b)return true;
  if(a.t===b.t&&a.n===b.n)return top(g,a.cards)>top(g,b.cards);
  const m=master(g), ms=b.t==='single'&&R(b.cards[0])===m, mp=b.t==='pair'&&R(b.cards[0])===m;
  if(a.t==='ps3')return ms;
  if(a.t==='quad')return b.t==='single'||mp||b.t==='ps3';
  if(a.t==='ps4')return b.t==='single'||mp||b.t==='ps3'||b.t==='quad';
  return false;
}
function combs(a,k){const o=[];const go=(s,acc)=>{if(acc.length===k){o.push(acc.slice());return}for(let i=s;i<a.length;i++){acc.push(a[i]);go(i+1,acc);acc.pop()}};go(0,[]);return o}
function cands(g,h){
  const by=Array.from({length:13},()=>[]);h.forEach(c=>by[R(c)].push(c));by.forEach(a=>a.sort((x,y)=>pw(g,x)-pw(g,y)));
  const out=[];
  for(let r=0;r<13;r++)for(let k=1;k<=by[r].length;k++)for(const cs of combs(by[r],k))out.push(cs);
  for(let len=3;len<=10;len++)for(let s=0;s+len-1<=11;s++){
    let ok=true;for(let r=s;r<s+len;r++)if(!by[r].length){ok=false;break}
    if(!ok)continue;const tr=g.rev?s:s+len-1,base=[];
    for(let r=s;r<s+len;r++)if(r!==tr)base.push(by[r][0]);
    for(const c of by[tr])out.push([...base,c]);
  }
  for(const k of [3,4])for(let s=0;s+k-1<=11;s++){
    let ok=true;for(let r=s;r<s+k;r++)if(by[r].length<2){ok=false;break}
    if(!ok)continue;const tr=g.rev?s:s+k-1,base=[];
    for(let r=s;r<s+k;r++)if(r!==tr)base.push(by[r][0],by[r][1]);
    for(const p of combs(by[tr],2))out.push([...base,...p]);
  }
  return out.map(classify).filter(Boolean);
}
const tc=g=>g.table?g.table.combo:null;
const okFirst=(g,cs)=>!g.need3||cs.includes(0);
const legal=(g,p)=>cands(g,g.hands[p]).filter(c=>beats(g,c,tc(g))&&okFirst(g,c.cards));
const drawable=g=>g.table?g.table.cards.filter(c=>R(c)!==12&&!g.table.taken.includes(c)):[];
function drawWhy(g,p){
  if(!g.table)return 'On ne pioche pas quand on ouvre le pli.';
  if(g.drawn[p])return 'Tu as déjà pioché cette manche.';
  if(!drawable(g).length)return 'Aucune carte à prendre sur la table (les 2 sont interdits).';
  if(!g.free&&legal(g,p).length)return 'Tu peux battre la table, donc pas de pioche (règle stricte). Active « Pioche libre » pour piocher quand même.';
  return '';
}
const canDraw=(g,p)=>drawWhy(g,p)==='';
const activeOf=g=>[0,1,2,3].filter(q=>!g.fin.includes(q));
function nextA(g,p){for(let i=1;i<=4;i++){const q=(p+i)%4;if(!g.fin.includes(q))return q}return p}
function lg(g,m){if(g.log)g.log.push(m)}
const NM=(g,p)=>g.names?g.names[p]:'Joueur '+(p+1);
const PLAY=combo=>({k:'play',combo});

function act(g,p,a){
  if(a.k==='play'){
    const cb=a.combo;
    g.hands[p]=g.hands[p].filter(c=>!cb.cards.includes(c));
    for(const c of cb.cards){g.out[c]=1;g.known[p].delete(c)}
    g.table={combo:cb,cards:cb.cards,taken:[],by:p};
    g.last=p;g.nonPlays=0;g.need3=false;g.status[p]='';
    lg(g,`${NM(g,p)} : ${cname(cb)} — ${ctext(g,cb.cards)}`);
    if(cb.t==='quad'){g.rev=!g.rev;lg(g,`Carré : l'ordre est maintenant ${g.rev?'inversé':'normal'}.`)}
    if(!g.hands[p].length){g.fin.push(p);lg(g,`${NM(g,p)} finit ${PLACE[g.fin.length-1]}.`);if(g.fin.length===3){finish(g);return}}
    g.turn=nextA(g,p);return;
  }
  if(a.k==='draw'){g.table.taken=[...g.table.taken,a.c];g.hands[p].push(a.c);g.out[a.c]=0;g.known[p].add(a.c);g.drawn[p]=1;g.status[p]='a pioché';lg(g,`${NM(g,p)} pioche le ${lab(a.c)}.`)}
  else{g.status[p]='a passé';lg(g,`${NM(g,p)} passe.`)}
  g.nonPlays++;
  const need=activeOf(g).length-(g.fin.includes(g.last)?0:1);
  if(g.nonPlays>=need){
    g.table=null;g.nonPlays=0;g.status=['','','',''];
    g.turn=g.fin.includes(g.last)?nextA(g,g.last):g.last;
    lg(g,`Pli terminé : ${NM(g,g.turn)} a la main.`);
  }else g.turn=nextA(g,p);
}
function finish(g){
  const lastP=activeOf(g)[0];g.fin.push(lastP);
  g.mal=g.hands[lastP].filter(c=>R(c)===master(g)).length;
  g.gain=g.fin.map((p,i)=>PTS[i]-(i===3?g.mal:0));g.ended=true;
}
function clone(g){return {...g,hands:g.hands.map(h=>h.slice()),table:g.table?{...g.table}:null,drawn:g.drawn.slice(),status:g.status.slice(),fin:g.fin.slice(),out:g.out.slice(),known:g.known.map(s=>new Set(s)),log:null}}

/* ---------- découpage optimal d'une main (nombre minimal de coups) ---------- */
const MEMO=new Map();
function gc(cnt){
  const key=cnt.join('');const hit=MEMO.get(key);if(hit!==undefined)return hit;
  let r=0;while(r<13&&!cnt[r])r++;
  if(r===13)return 0;
  let best=99;
  for(let k=1;k<=cnt[r];k++){cnt[r]-=k;best=Math.min(best,1+gc(cnt));cnt[r]+=k}
  for(let L=3;L<=10&&r+L-1<=11;L++){
    if(!cnt[r+L-1])break;
    if(L===3&&(!cnt[r+1]||!cnt[r+2]))break;
    for(let i=0;i<L;i++)cnt[r+i]--;best=Math.min(best,1+gc(cnt));for(let i=0;i<L;i++)cnt[r+i]++;
  }
  for(const k of [3,4]){
    if(r+k-1>11)break;let ok=true;for(let i=0;i<k;i++)if(cnt[r+i]<2){ok=false;break}
    if(!ok)break;
    for(let i=0;i<k;i++)cnt[r+i]-=2;best=Math.min(best,1+gc(cnt));for(let i=0;i<k;i++)cnt[r+i]+=2;
  }
  if(MEMO.size>400000)MEMO.clear();
  MEMO.set(key,best);return best;
}
function groups(h){const cnt=new Array(13).fill(0);for(const c of h)cnt[R(c)]++;return gc(cnt)}

/* ---------- bots ---------- */
function policyEasy(g,p){
  const h=g.hands[p],t=tc(g),L=legal(g,p);
  const whole=classify(h);if(whole&&beats(g,whole,t)&&okFirst(g,h))return PLAY(whole);
  const m=master(g),cheap=c=>!BOMB[c.t]&&!c.cards.some(x=>R(x)===m);
  const score=c=>c.n*2-Math.max(...c.cards.map(x=>rp(g,R(x))))*.5;
  if(!t){const pool=L.filter(cheap),use=pool.length?pool:L;use.sort((a,b)=>score(b)-score(a)||top(g,a.cards)-top(g,b.cards));return PLAY(use[0])}
  const ch=L.filter(cheap).sort((a,b)=>top(g,a.cards)-top(g,b.cards));
  if(ch.length)return PLAY(ch[0]);
  const opp=activeOf(g).filter(q=>q!==p).map(q=>g.hands[q].length),minOpp=opp.length?Math.min(...opp):13;
  if(L.length&&(minOpp<=4||h.length<=5||Math.random()<.35)){L.sort((a,b)=>(BOMB[a.t]||0)-(BOMB[b.t]||0)||top(g,a.cards)-top(g,b.cards));return PLAY(L[0])}
  if(canDraw(g,p)){const rk=new Set(h.map(R)),good=drawable(g).filter(c=>rk.has(R(c)));if(good.length)return {k:'draw',c:good[0]}}
  return {k:'pass'};
}
// cartes encore cachées pour p : tout ce qui n'est ni dans sa main ni déjà sorti
function hiddenFor(g,p){const mine=new Set(g.hands[p]),o=[];for(let c=0;c<52;c++)if(!g.out[c]&&!mine.has(c))o.push(c);return o}
function bestDraw(g,p){
  const h=g.hands[p],g0=groups(h);let best=null,bv=99;
  for(const c of drawable(g)){const v=groups([...h,c]);if(v<bv||(v===bv&&pw(g,c)>pw(g,best))){bv=v;best=c}}
  return best!=null&&bv<=g0?best:null;
}
function policyMedium(g,p,fast){
  const h=g.hands[p],t=tc(g),L=legal(g,p);
  const whole=classify(h);if(whole&&beats(g,whole,t)&&okFirst(g,h))return PLAY(whole);
  const m=master(g),g0=groups(h);
  const opp=activeOf(g).filter(q=>q!==p).map(q=>g.hands[q].length),oppMin=opp.length?Math.min(...opp):13;
  let poolC=null;
  const boss=mv=>{if(fast)return false;if(!poolC)poolC=cands(g,hiddenFor(g,p));return !poolC.some(c=>beats(g,c,mv))};
  const ev=L.map(mv=>{const rest=h.filter(c=>!mv.cards.includes(c));return {mv,rest,cost:groups(rest)-(g0-1),tp:top(g,mv.cards),ctrl:!!BOMB[mv.t]||mv.cards.some(x=>R(x)===m)}});
  if(!t){
    for(const e of ev)if(e.cost<=0&&classify(e.rest)&&boss(e.mv))return PLAY(e.mv);
    if(oppMin===1){
      const multi=ev.filter(e=>e.mv.n>1).sort((a,b)=>a.cost-b.cost||a.tp-b.tp);
      if(multi.length)return PLAY(multi[0].mv);
      return PLAY(ev.sort((a,b)=>b.tp-a.tp)[0].mv);
    }
    const base=ev.filter(e=>e.cost<=0),soft=base.filter(e=>!e.ctrl&&(fast||!boss(e.mv)));
    const use=(soft.length?soft:base.filter(e=>!e.ctrl).length?base.filter(e=>!e.ctrl):base.length?base:ev)
      .sort((a,b)=>a.cost-b.cost||a.tp-b.tp||b.mv.n-a.mv.n);
    return PLAY(use[0].mv);
  }
  if(oppMin<=2&&ev.length){ev.sort((a,b)=>(a.cost>0)-(b.cost>0)||a.tp-b.tp);return PLAY(ev[0].mv)}
  const fit=ev.filter(e=>e.cost<=0&&!e.ctrl).sort((a,b)=>a.tp-b.tp);
  if(fit.length)return PLAY(fit[0].mv);
  if(canDraw(g,p)){const c=bestDraw(g,p);if(c!=null)return {k:'draw',c}}
  const strong=ev.filter(e=>e.cost<=0&&e.ctrl).sort((a,b)=>(BOMB[a.mv.t]||0)-(BOMB[b.mv.t]||0)||a.tp-b.tp);
  if(strong.length&&(g0<=3||h.length<=6||boss(strong[0].mv)&&g0<=4))return PLAY(strong[0].mv);
  const brk=ev.filter(e=>e.cost===1&&!e.ctrl).sort((a,b)=>a.tp-b.tp);
  if(brk.length&&h.length<=6)return PLAY(brk[0].mv);
  return {k:'pass'};
}
// Difficile : on distribue au hasard les cartes cachées (en respectant ce qu'on sait), on simule la fin de manche, on garde le coup le plus rentable
function determinize(g,p){
  const d=clone(g),unk=[];const kn=new Set();d.known.forEach((s,q)=>{if(q!==p)s.forEach(c=>kn.add(c))});
  for(const c of hiddenFor(g,p))if(!kn.has(c))unk.push(c);
  shuffle(unk);let i=0;
  for(let q=0;q<4;q++){if(q===p)continue;const k=[...d.known[q]];const need=g.hands[q].length-k.length;d.hands[q]=k.concat(unk.slice(i,i+need));i+=need}
  return d;
}
function rollout(d,p){let s=0;while(!d.ended&&s<400){act(d,d.turn,policyMedium(d,d.turn,true));s++}if(!d.ended)return 1;return d.gain[d.fin.indexOf(p)]}
function policyHard(g,p,budget){
  const h=g.hands[p],t=tc(g);
  const whole=classify(h);if(whole&&beats(g,whole,t)&&okFirst(g,h))return PLAY(whole);
  const g0=groups(h);
  const acts=legal(g,p).map(mv=>({mv,c:groups(h.filter(x=>!mv.cards.includes(x)))-(g0-1),tp:top(g,mv.cards)}))
    .sort((a,b)=>a.c-b.c||a.tp-b.tp).slice(0,7).map(e=>PLAY(e.mv));
  if(t)acts.push({k:'pass'});
  if(canDraw(g,p)){const seen=new Set();for(const c of drawable(g)){if(seen.has(R(c)))continue;seen.add(R(c));acts.push({k:'draw',c});if(seen.size>=3)break}}
  if(acts.length===1)return acts[0];
  const sum=acts.map(()=>0),n=acts.map(()=>0),t0=Date.now();let it=0;
  const B=budget??600;
  while(it<acts.length*120&&(it<acts.length*12||Date.now()-t0<B)){
    const i=it%acts.length,d=determinize(g,p);act(d,p,acts[i]);sum[i]+=rollout(d,p);n[i]++;it++;
  }
  let bi=0;for(let i=1;i<acts.length;i++)if(sum[i]/n[i]>sum[bi]/n[bi])bi=i;
  return acts[bi];
}
function botAction(g,p,level,budget){return level==='hard'?policyHard(g,p,budget):level==='medium'?policyMedium(g,p,false):policyEasy(g,p)}


/* Nouvelle manche : starter = gagnant précédent (null à la 1re manche : le 3♠ commence) */
function newRound(starter,free,names){
  const d=shuffle([...Array(52).keys()]);
  const g={hands:[0,1,2,3].map(i=>d.slice(i*13,i*13+13)),rev:false,table:null,last:null,nonPlays:0,drawn:[0,0,0,0],status:['','','',''],fin:[],out:new Array(52).fill(0),known:[0,1,2,3].map(()=>new Set()),log:[],ended:false,free:!!free,instant:null,names};
  const four=g.hands.findIndex(h=>h.filter(c=>R(c)===12).length===4);
  if(four>=0){g.instant=four;g.ended=true;lg(g,`${NM(g,four)} a reçu les quatre 2 : victoire immédiate.`);return g}
  if(starter==null){g.turn=g.hands.findIndex(h=>h.includes(0));g.need3=true}else{g.turn=starter;g.need3=false}
  return g;
}
return {RN,SU,PTS,PLACE,BOMB,R,SUIT,pw,rp,master,top,lab,ctext,cname,classify,beats,cands,tc,okFirst,legal,drawable,drawWhy,canDraw,activeOf,act,groups,policyEasy,policyMedium,policyHard,botAction,newRound,lg};
});
