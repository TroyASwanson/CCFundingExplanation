// The funding ramp page (ramp.html): the Illinois outline that fills in colored layers as the
// reader scrolls. All dollar inputs come from data/ramp.json, in millions, and the district
// floors from data/formula-districts.csv. Without this script the page still reads as text.
Promise.all([
  fetch("data/ramp.json").then(r => { if (!r.ok) throw new Error("ramp.json " + r.status); return r.json(); }),
  fetch("data/formula-districts.csv").then(r => { if (!r.ok) throw new Error("formula-districts.csv " + r.status); return r.text(); })
]).then(([R, csv]) => {
const $ = id => document.getElementById(id), PATH = document.querySelector("#sc path").getAttribute("d");
const DIST = csv.trim().split(/\r?\n/).slice(1).map(l => l.split(",")).filter(c => /^\d+$/.test(c[0]))
  .map(c => [c[1], +c[4], +c[6]]).sort((a, b) => a[0].localeCompare(b[0]));
const B = R.base_operating, G80 = R.goal_share, FIRST = R.start_year, LAST = B.target_year;
// Each grant: now, target, and full (100% of the formula, or the full rate). In stacking order, bottom to top.
const grant = (k, name, short, d, target, full) => ({k, name, short, now:d.now, target, full, end:d.target_year, color:`var(--${k})`});
const add = d => d.now + d.gap, E = R.equalization, DC = R.dual_credit, DV = R.developmental;
const P = [
  grant("dev", "Developmental education", "Developmental", DV, add(DV), add(DV)),
  grant("dual", "Dual credit", "Dual credit", DC, add(DC), add(DC)),
  grant("eq", "Equalization", "Equalization", E, add(E), add(E)/G80),
  grant("base", "Base operating", "Base operating", B, B.full*G80, B.full)];
const sum = a => a.reduce((x,y)=>x+y,0), FULL = sum(P.map(p=>p.full)), GOAL = sum(P.map(p=>p.target));
// The bill's order: the targeted grants get equal yearly shares, and base operating gets the rest of the increase.
const Y = {[FIRST]:{v:P.map(p=>p.now), add:[0,0,0,0]}};
for (let y=FIRST+1; y<=LAST; y++) {
  const prev = Y[y-1].v, inc = P.slice(0,3).map(p => y<=p.end ? (p.target-p.now)/(p.end-FIRST) : 0);
  inc.push(Math.min(R.annual_increase-sum(inc), P[3].target-prev[3]));
  Y[y] = {v: prev.map((v,i)=>v+inc[i]), add:inc};
}
const cents = y => Math.round(Y[y].v[3]/B.full*100), m = v => "$"+(v<100?v.toFixed(1):Math.round(v))+"M", mil = v => "$"+v.toFixed(1)+" million";

// Figures in the text that follow data/ramp.json (scripts/check-data.py checks the same ones)
const FIG = {base_left:"$"+Math.round(B.full*(1-G80))+" million", base_first:mil(Y[FIRST+1].add[3]), eq_gap:mil(E.gap), eq_step:mil(Y[FIRST+1].add[2]), dual_step:mil(Y[FIRST+1].add[1]), dev_step:mil(Y[FIRST+1].add[0]),
  total_gain:"$"+Math.round(GOAL-sum(Y[FIRST].v))+" million"};
document.querySelectorAll("[data-fig]").forEach(el => { const k=el.dataset.fig; el.textContent = k.startsWith("cents_") ? cents(+k.slice(6))+"¢" : FIG[k]; });
document.documentElement.classList.add("js-story");

// ---- area of the outline below each height, so a layer's area matches its dollars
const poly = PATH.replace(/[MZ]/g,"").split("L").map(p=>p.split(",").map(Number));
const widthAt = y => { const xs=[]; poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length]; if((p[1]>y)!==(q[1]>y)) xs.push(p[0]+(y-p[1])/(q[1]-p[1])*(q[0]-p[0]));}); xs.sort((a,b)=>a-b); let w=0; for(let i=0;i+1<xs.length;i+=2) w+=xs[i+1]-xs[i]; return w; };
const cum=[0]; for(let i=0;i<562;i++) cum.push(cum[i]+widthAt(562-i-.5));
const yFor = s => { const t=s*cum[562]; let i=0; while(i<562&&cum[i+1]<t) i++; return s<=0?562:Math.max(0,562-i-(i<562?(t-cum[i])/((cum[i+1]-cum[i])||1):0)); };

// ---- drawing
const NS="http://www.w3.org/2000/svg", rects = P.map(p=>["solid","light"].map(t=>{ const r=document.createElementNS(NS,"rect"); r.setAttribute("width",316); r.style.fill = t==="solid"?p.color:`color-mix(in srgb, ${p.color} 38%, #fff)`; r.setAttribute("class","lay"); r.addEventListener("click",()=>openD(p.k)); $("layers").append(r); return r; }));
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const phone = matchMedia("(max-width:899px)");
let cur=null, raf=0;
function paint(s){ // s = [solid x4, light x4, whole, goal amount]
  let acc=0; P.forEach((p,i)=>[0,4].forEach((o,j)=>{ const a=yFor(acc/s[8]); acc+=s[i+o]; const b=yFor(acc/s[8]); const r=rects[i][j]; r.setAttribute("y",b); r.setAttribute("height",Math.max(0,a-b)); }));
  const g=yFor(s[9]/s[8]); $("gl").setAttribute("y1",g); $("gl").setAttribute("y2",g); $("glt").setAttribute("y",g-10);
  $("cents").setAttribute("y", (yFor(acc/s[8])+yFor((acc-s[3]-s[7])/s[8]))/2+16);
}
function go(to){ cancelAnimationFrame(raf); if(!cur||quiet.matches){cur=to;paint(to);return;} const from=cur, t0=performance.now();
  (function f(t){ const k=Math.min(1,Math.max(0,(t-t0)/550)), e=1-(1-k)**3; cur=from.map((v,i)=>v+(to[i]-v)*e); paint(cur); if(k<1) raf=requestAnimationFrame(f); })(t0); }

// ---- meters
$("meters").innerHTML = P.slice().reverse().map(p=>`<li><button class="meter" type="button" data-open="${p.k}" id="m-${p.k}" style="--c:${p.color}"><span class="mtop"><span><span class="wide">${p.name}</span><span class="phone-only">${p.short}</span></span><i></i></span><span class="bar"><u></u></span><span class="msub"></span></button></li>`).join("");
$("seg").innerHTML = P.slice().reverse().map(p=>`<span style="--c:${p.color}"></span>`).join("");
let year=FIRST, step=null;
function meters(y){ P.forEach((p,i)=>{ const v=Y[y].v[i], done=v>=p.target-.05, el=$("m-"+p.k);
    el.querySelector("i").textContent = done ? (phone.matches ? "✓ Met" : "✓ Target met") : p.k==="base" ? Math.round(v/p.full*100)+"¢" : m(v);
    el.querySelector("u").style.width = Math.min(100,v/p.target*100)+"%";
    el.querySelector(".msub").textContent = done ? `${m(p.target)} a year, reached FY${p.end}` : `${m(v)} of the ${m(p.target)} target, due FY${p.end}`; }); }
function setYear(y){ year=y; meters(y); const d=Y[y];
  $("yr").textContent="FY"+y; $("yrs").textContent = y===FIRST ? "Where things stand today" : `$${Math.round(sum(d.v)-sum(Y[FIRST].v))} million a year above FY${FIRST}`;
  $("year").value=y; $("year").setAttribute("aria-valuetext","FY"+y);
  const t=sum(d.add); $("split").style.visibility = y===FIRST?"hidden":"visible";
  $("splitt").textContent=`Where this year’s new $${Math.round(t)} million goes`;
  [...$("seg").children].forEach((s,j)=>{ const a=d.add[3-j]; s.style.flexGrow=a; s.style.display=a<.05?"none":""; s.textContent=a>5?"$"+(a%1<.05?a.toFixed(0):a.toFixed(1))+"M":""; });
  go([...d.v,0,0,0,0,FULL,GOAL]); $("cents").textContent=cents(y)+"¢"; $("left").style.display = y===LAST?"":"none";
  $("desc").textContent=`FY${y}: base operating at ${cents(y)} cents on the dollar. The four grants total ${m(sum(d.v))} of a ${m(GOAL)} goal.${y===LAST?" The part above the goal line is still unfunded.":""}`; }

const T = {
  base:["Base operating grants, FY"+FIRST,"The whole outline is the full formula: $"+Math.round(B.full)+" million"],
  goal:["The goal for base operating grants","The whole outline is the full formula: $"+Math.round(B.full)+" million"],
  pieces:["What fills the outline","Dark is paid today. Light is what the bill would add."],
  floor:["The FY"+FIRST+" floor","The outline is filled to what the state pays today"],
  climb:["The climb to the goal line","Projection: $"+R.annual_increase+" million more a year, formula at FY"+FIRST+" levels"]};
function show(el){ const v=el.dataset.view, side=el.dataset.side, p=el.dataset.p; document.body.dataset.view=v; stop();
  $("pt").textContent=T[v][0]; $("ps").textContent=T[v][1];
  document.querySelectorAll(".side section").forEach(s=>s.hidden=s.dataset.side!==side);
  $("yrbox").hidden=$("split").hidden=$("time").hidden=v!=="climb";
  P.forEach((q,i)=>{ const off=v==="pieces"&&p!==q.k&&p!=="none" || v==="floor"&&i<2; rects[i].forEach(r=>r.classList.toggle("off",off)); $("m-"+q.k).classList.toggle("off",v==="pieces"&&p!==q.k); });
  $("gl").style.display = v==="base"||v==="floor"?"none":""; $("glt").textContent = v==="goal"?"Goal: 80¢":v==="base"||v==="floor"?"":"Goal";
  $("cents").textContent=""; $("left").style.display="none";
  if(v==="base"||v==="goal"){ go([0,0,0,B.now,0,0,0,0,B.full,B.full*G80]); $("cents").textContent="22¢"; $("desc").textContent="Illinois outline filled to 22 percent."+(v==="goal"?" A goal line sits at 80 percent.":""); }
  if(v==="pieces"){ meters(FIRST); go([...P.map(q=>q.now),...P.map(q=>q.target-q.now),FULL,GOAL]); $("desc").textContent="Illinois outline filled to the goal line in four colored layers: "+P.map(q=>`${q.name} ${m(q.now)} today, ${m(q.target)} at target`).join("; ")+"."; }
  if(v==="floor"){ go([...Y[FIRST].v,0,0,0,0,FULL,GOAL]); $("desc").textContent="Illinois outline filled to the FY"+FIRST+" level."; }
}

// ---- scrolling: the step whose top has passed the reading line is on; years run between the climb cards
const steps=[...document.querySelectorAll(".step")]; let seen=null;
function onScroll(){ const H=innerHeight, line=H*(phone.matches?.84:.62), room=document.documentElement.scrollHeight-H;
  $("progress").style.transform=`scaleX(${Math.min(1,scrollY/room)})`;
  const tops=steps.map(s=>s.getBoundingClientRect().top-line); let i=0; tops.forEach((t,j)=>{if(t<=0)i=j;});
  const el=steps[i];
  if(el!==step){ step=el; steps.forEach(s=>s.classList.toggle("on",s===el)); show(el); seen=null; $("live").textContent=el.querySelector("h2").textContent; }
  if(el.dataset.view==="climb"){ const a=+el.dataset.y, nx=steps[i+1], b=nx?+nx.dataset.y:a, k=nx?-tops[i]/(tops[i+1]-tops[i]):0, y=Math.min(b,Math.floor(a+(b-a)*Math.max(0,(k-.5)*2.1)));
    if(y!==seen){ seen=y; stop(); setYear(y); } } }
let q=0; const later=()=>{ if(!q) q=requestAnimationFrame(()=>{q=0;onScroll();}); };
addEventListener("scroll",later,{passive:true}); addEventListener("resize",later);

// ---- a click on a layer or a meter opens that piece's More detail panel
const CARD = {base:"s4", eq:"s5", dual:"s6", dev:"s7"};
function openD(k, from){ const c=$(CARD[k]); if(window.Panels) Panels.show(c.querySelector("h2").textContent, c.querySelector(".more-body").cloneNode(true), from); }
document.addEventListener("click",e=>{ const b=e.target.closest("[data-open]"); if(b) openD(b.dataset.open, b); });

// ---- year slider and play
let timer=0; function stop(){ clearInterval(timer); timer=0; $("play").textContent="Play"; }
$("year").addEventListener("input",e=>{ stop(); setYear(+e.target.value); });
$("play").addEventListener("click",()=>{ if(timer) return stop(); let y=year>=LAST?FIRST:year; setYear(y); $("play").textContent="Pause"; timer=setInterval(()=>{ if(y>=LAST) return stop(); setYear(++y); },800); });

// ---- floor picker
$("col").innerHTML=`<option value="-1">All 39 districts</option>`+DIST.map((d,i)=>`<option value="${i}">${d[0]}</option>`).join("");
function floor(){ const i=+$("col").value, d=i<0?["All 39 districts",sum(DIST.map(x=>x[1])),sum(DIST.map(x=>x[2]))]:DIST[i], f=n=>"$"+n.toLocaleString("en-US");
  $("fn").textContent=f(d[1]+d[2]); $("fd").textContent=(i<0?"Floors for all 39 districts together: ":`${d[0]}’s floor: `)+`${f(d[1])} in base operating and ${d[2]?f(d[2]):"no"} ${d[2]?"in equalization":"equalization"} grants for FY${FIRST}.`; }
$("col").addEventListener("change",floor); floor();

$("tbl").tBodies[0].innerHTML=Object.keys(Y).map(y=>{const v=Y[y].v;return `<tr><th scope="row">FY${y}</th><td class="n">${v[3].toFixed(1)}</td><td class="n">${cents(y)}¢</td><td class="n">${v[2].toFixed(1)}</td><td class="n">${v[1].toFixed(1)}</td><td class="n">${v[0].toFixed(1)}</td><td class="n">${sum(v).toFixed(1)}</td></tr>`}).join("");
onScroll();
}).catch(err => console.error(err)); // the plain text stays in place
