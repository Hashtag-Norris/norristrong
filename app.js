import {DAYS, LIFTS, GROUPS, WEEK_PCT} from './plan.js';
import {data, save, persist, replace, merge, normalize, onChange, uid} from './store.js';
import * as od from './onedrive.js';

const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v).replace(',','.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const fmt = n => n == null ? '' : (Math.round(n*100)/100).toLocaleString('de-DE', {useGrouping:false});
const iso = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const de = s => s.split('-').reverse().join('.');
const dayOf = k => DAYS.find(d => d.key === k);
const sessions = () => Object.values(data.sessions).filter(s => !s.deleted).sort((a,b) => a.date.localeCompare(b.date));
const doneSets = e => e.sets.filter(s => s.done);
const exVol = e => doneSets(e).reduce((a,s) => a + (s.kg||0)*(s.reps||0), 0);
const vol = s => s.ex.reduce((a,e) => a + exVol(e), 0);
const count = s => s.ex.reduce((a,e) => [a[0]+doneSets(e).length, a[1]+e.sets.length], [0,0]);
const e1rm = s => s.kg && s.reps ? (s.reps === 1 ? s.kg : s.kg*(1+s.reps/30)) : 0;
const rnd = v => Math.round(v / data.settings.round) * data.settings.round;
const planKg = (lift, week, pct) => rnd(data.settings.oneRm[lift] * WEEK_PCT[week] * pct / 10000);
const current = day => sessions().filter(s => s.day === day && s.week === data.settings.week && s.cycle === data.settings.cycle).pop();
const started = s => s && count(s)[0] > 0;

// ---------- Workout ----------
function lastSets(name, exceptId){
  for (const s of sessions().reverse()) {
    if (s.id === exceptId) continue;
    const e = s.ex.find(e => e.name === name && doneSets(e).length);
    if (e) return {date:s.date, sets:doneSets(e)};
  }
  return null;
}
function build(day){
  const {week, cycle} = data.settings;
  return {id:uid(), date:iso(), day:day.key, week, cycle, updatedAt:Date.now(), ex: day.ex.map(e => {
    const last = e.lift ? null : lastSets(e.name);
    return {name:e.name, group:e.group, sets:e.sets.map((p,i) => {
      const prev = last && (last.sets[i] || last.sets.at(-1));
      const kg = e.lift ? planKg(e.lift, week, p.pct) : prev?.kg ?? null;
      return {kg, reps: p.reps ?? prev?.reps ?? null, sec: p.sec ?? null, pct:p.pct ?? null, pReps:p.reps ?? null, pKg: e.lift ? kg : null, done:false};
    })};
  })};
}
let draft = null; // erst speichern, wenn etwas eingetragen wurde
function session(id){ return data.sessions[id] || (draft?.id === id ? draft : null); }
function touch(s){ s.updatedAt = Date.now(); data.sessions[s.id] = s; save(); }

function workoutView(id){
  const s = session(id);
  if (!s || s.deleted) return go('heute');
  const day = dayOf(s.day), [d,t] = count(s);
  view.innerHTML = `
  <header class="sticky"><a class="icon" href="#heute" aria-label="Zurück">‹</a>
    <div class="grow"><small>Zyklus ${+s.cycle} · Woche ${+s.week} · ${de(s.date)}</small><h1>${esc(day?.name ?? s.day)}</h1></div>
    <div class="pill">${d}/${t}</div><div class="bar"><i style="width:${100*d/t}%"></i></div></header>
  ${s.ex.map((e,i) => {
    const last = lastSets(e.name, s.id);
    const best = last && last.sets.reduce((a,x) => (x.kg||0) >= (a.kg||0) ? x : a);
    const time = e.sets[0].sec != null;
    return `<section class="card" data-ex="${i}">
      <div class="row"><h2 class="grow">${esc(e.name)}</h2><button class="ghost" data-act="all">Alle ✓</button></div>
      <p class="muted">${last ? `Zuletzt ${de(last.date)}: ${[best.kg ? fmt(best.kg)+' kg' : '', best.sec != null ? best.sec+' s' : best.reps != null ? best.reps+' Wdh' : ''].filter(Boolean).join(' × ') || 'erledigt'}` : 'Noch kein früherer Eintrag'}</p>
      <div class="set head"><span>Satz</span><span>${time?'Sek.':'Wdh'}</span><span>kg</span><span></span></div>
      ${e.sets.map((x,j) => `<div class="set ${x.done?'done':''} ${x.pct===100?'top':''}" data-set="${j}">
        <span class="idx">${j+1}${x.pct?`<em>${x.pct}%</em>`:''}</span>
        <input inputmode="numeric" data-f="${time?'sec':'reps'}" value="${fmt(time?x.sec:x.reps)}" placeholder="–" aria-label="${time?'Sekunden':'Wiederholungen'} Satz ${j+1}">
        <div class="step"><button data-act="minus" aria-label="weniger Gewicht">−</button><input inputmode="decimal" data-f="kg" value="${fmt(x.kg)}" placeholder="–" aria-label="Gewicht Satz ${j+1}"><button data-act="plus" aria-label="mehr Gewicht">+</button></div>
        <button class="check" data-act="done" aria-pressed="${x.done}" aria-label="Satz ${j+1} erledigt">✓</button></div>`).join('')}
    </section>`;}).join('')}
  <div class="card row"><div class="grow"><small>Volumen</small><b class="big">${fmt(Math.round(vol(s)))} kg</b></div>
    <a class="btn" href="#heute">Fertig</a></div>
  ${data.sessions[s.id] ? '<button class="ghost danger" data-act="delete">Training löschen</button>' : ''}`;

  view.onclick = ev => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'delete') { if (confirm('Dieses Training löschen?')) { data.sessions[s.id] = {id:s.id, deleted:true, date:s.date, updatedAt:Date.now()}; save(); go('heute'); } return; }
    const e = s.ex[b.closest('[data-ex]').dataset.ex];
    const j = +b.closest('[data-set]')?.dataset.set;
    if (act === 'all') { const v = !e.sets.every(x=>x.done); e.sets.forEach(x => x.done = v); }
    else if (act === 'done') e.sets[j].done = !e.sets[j].done;
    else setKg(e, j, Math.max(0, (e.sets[j].kg||0) + (act==='plus'?1:-1) * (e.sets[j].pct ? data.settings.round : 2.5)));
    touch(s); keepScroll(() => workoutView(id));
  };
  view.onchange = ev => {
    const f = ev.target.dataset.f; if (!f) return;
    const e = s.ex[ev.target.closest('[data-ex]').dataset.ex], j = +ev.target.closest('[data-set]').dataset.set;
    const v = num(ev.target.value);
    if (f === 'kg') setKg(e, j, v); else e.sets[j][f] = v == null ? null : Math.round(v);
    touch(s);
    // Nicht neu zeichnen, damit der Fokus beim Tippen erhalten bleibt
    e.sets.forEach((x,k) => { const inp = ev.target.closest('[data-ex]').querySelector(`[data-set="${k}"] [data-f="kg"]`); inp.value = fmt(x.kg); });
  };
}
// Geändertes Gewicht gilt auch für die folgenden offenen Sätze derselben Stufe.
function setKg(e, j, v){
  const pct = e.sets[j].pct;
  e.sets.forEach((x,k) => { if (k === j || (k > j && !x.done && x.pct === pct)) x.kg = v; });
}
const keepScroll = fn => { const y = scrollY; fn(); scrollTo(0,y); };

// ---------- Heute / Woche ----------
function open(dayKey){
  let s = current(dayKey);
  if (!s) s = draft = build(dayOf(dayKey));
  go('training/' + s.id);
}
function dayCard(d, highlight){
  const s = current(d.key), c = s ? count(s) : [0, d.ex.reduce((a,e)=>a+e.sets.length,0)];
  return `<button class="card day ${highlight?'today':''}" data-day="${d.key}">
    <div class="row"><div class="grow"><small>${highlight?'Heute · ':''}${d.name}</small><h2>${d.focus}</h2></div>
    <div class="pill">${c[0]===c[1]?'✓':c[0]+'/'+c[1]}</div></div>
    <p class="muted">${d.ex.map(e=>e.name).join(' · ')}</p>
    <div class="bar"><i style="width:${100*c[0]/c[1]}%"></i></div></button>`;
}
function weekStepper(){
  const {week,cycle} = data.settings;
  return `<div class="card row"><button class="icon" data-week="-1" aria-label="Woche zurück">‹</button>
    <div class="grow center"><small>Zyklus ${+cycle}</small><b class="big">Woche ${+week} · ${fmt(WEEK_PCT[week])} %${week===4?' (Deload)':''}</b></div>
    <button class="icon" data-week="1" aria-label="Woche vor">›</button></div>`;
}
function setWeek(w){ data.settings.week = Math.min(8, Math.max(1,w)); data.settings.updatedAt = Date.now(); save(); }
function todayView(){
  const today = DAYS.find(d => d.wd === new Date().getDay());
  const {week} = data.settings;
  const allDone = DAYS.every(d => { const s = current(d.key); return s && count(s)[0] === count(s)[1]; });
  view.innerHTML = `<header><div class="grow"><small>${new Date().toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})}</small><h1>${today?'Heute trainieren':'Ruhetag'}</h1></div></header>
    ${weekStepper()}
    ${allDone && week < 8 ? '<button class="btn wide" data-week="1">Woche geschafft, weiter</button>' : ''}
    ${week === 8 ? '<a class="btn wide" href="#zyklus">Neuen Zyklus starten</a>' : ''}
    ${today ? dayCard(today,true) + '<h3>Andere Tage</h3>' : ''}
    ${DAYS.filter(d=>d!==today).map(d=>dayCard(d)).join('')}`;
  view.onclick = ev => {
    const w = ev.target.closest('[data-week]'); if (w) { setWeek(data.settings.week + +w.dataset.week); return todayView(); }
    const d = ev.target.closest('[data-day]'); if (d) open(d.dataset.day);
  };
}
function weekView(){
  const {cycle} = data.settings;
  const cell = (d,w) => {
    const s = sessions().filter(s => s.day===d.key && s.week===w && s.cycle===cycle).pop();
    if (!started(s)) return '<td class="c0">–</td>';
    const [a,b] = count(s), p = Math.round(100*a/b);
    return `<td class="${p===100?'c2':'c1'}"><a href="#training/${s.id}" title="${d.name}, Woche ${w}: ${a} von ${b} Sätzen">${p===100?'✓':p+'%'}</a></td>`;
  };
  view.innerHTML = `<header><div class="grow"><small>Zyklus ${+cycle}</small><h1>Wochenübersicht</h1></div></header>
    <div class="card scroll"><table class="grid"><tr><th>Woche</th>${DAYS.map(d=>`<th>${d.name.slice(0,2)}</th>`).join('')}</tr>
    ${[1,2,3,4,5,6,7,8].map(w => `<tr class="${w===data.settings.week?'now':''}"><th>${w} <em>${fmt(WEEK_PCT[w])}%</em></th>${DAYS.map(d=>cell(d,w)).join('')}</tr>`).join('')}</table></div>
    <h3>Topgewichte je Woche (kg)</h3>
    <div class="card scroll"><table><tr><th>Woche</th>${Object.values(LIFTS).map(l=>`<th>${l[0]}</th>`).join('')}</tr>
    ${[1,2,3,4,5,6,7,8].map(w=>`<tr class="${w===data.settings.week?'now':''}"><th>${w}</th>${Object.keys(LIFTS).map(k=>`<td>${fmt(planKg(k,w,100))}</td>`).join('')}</tr>`).join('')}</table></div>`;
  view.onclick = view.onchange = null;
}

// ---------- Fortschritt ----------
// Eine Datenreihe je Diagramm, daher eine Farbe und keine Legende. Antippen/Überfahren zeigt den Wert.
function chart(points, unit, type){
  if (!points.length) return '<p class="muted">Noch keine Daten.</p>';
  const W=340, H=170, L=38, R=10, T=18, B=22, ys=points.map(p=>p.y);
  const max = niceMax(Math.max(...ys)), n = points.length;
  const x = i => type==='bar' ? L + (W-L-R)*(i+.5)/n : n===1 ? (L+W-R)/2 : L+6 + (W-L-R-12)*i/(n-1);
  const y = v => T + (H-T-B)*(1-v/max);
  const grid = [0,.5,1].map(f => `<line x1="${L}" x2="${W-R}" y1="${y(max*f)}" y2="${y(max*f)}" class="gl"/><text x="${L-5}" y="${y(max*f)+3}" text-anchor="end">${fmt(max*f)}</text>`).join('');
  const bw = Math.min(28, (W-L-R)/n - 2);
  const marks = type==='bar'
    ? points.map((p,i) => { const h = y(0)-y(p.y), r = Math.min(4,h,bw/2); return `<path class="fill" d="M${x(i)-bw/2} ${y(0)}v${-(h-r)}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}v${h-r}z"/>`; }).join('')
    : `<polyline class="line" points="${points.map((p,i)=>x(i)+','+y(p.y)).join(' ')}"/>` + points.map((p,i)=>`<circle class="dot" cx="${x(i)}" cy="${y(p.y)}" r="4"/>`).join('');
  const slot = (W-L-R)/n;
  const hits = points.map((p,i) => `<rect class="hit" x="${type==='bar'?x(i)-slot/2:x(i)-Math.max(12,slot/2)}" y="${T}" width="${type==='bar'?slot:Math.max(24,slot)}" height="${H-T-B}" data-tip="${esc(p.tip ?? p.label)}: ${fmt(p.y)} ${unit}"><title>${esc(p.tip ?? p.label)}: ${fmt(p.y)} ${unit}</title></rect>`).join('');
  const every = Math.ceil(n/6);
  const labels = points.map((p,i) => i%every ? '' : `<text x="${x(i)}" y="${H-6}" text-anchor="middle">${esc(p.label)}</text>`).join('');
  return `<p class="tip">Letzter Wert: <b>${fmt(ys.at(-1))} ${unit}</b></p><svg viewBox="0 0 ${W} ${H}" role="img">${grid}${marks}${labels}${hits}</svg>
  <details><summary>Als Tabelle</summary><table>${points.map(p=>`<tr><th>${esc(p.tip ?? p.label)}</th><td>${fmt(p.y)} ${unit}</td></tr>`).join('')}</table></details>`;
}
const niceMax = v => { if (v<=0) return 10; const p = 10**Math.floor(Math.log10(v)); return [1,1.2,1.5,2,2.5,3,4,5,6,8,10].find(m=>m*p>=v)*p; };
let sel = 'Kniebeuge', metric = 'top', scope = 'alle';
function progressView(){
  const all = sessions().filter(s => count(s)[0]);
  const names = [...new Set(DAYS.flatMap(d=>d.ex.map(e=>e.name)).concat(all.flatMap(s=>s.ex.map(e=>e.name))))];
  const metrics = {top:['Höchstes Gewicht','kg', x=>Math.max(0,...x.map(s=>s.kg||0))], e1:['Geschätztes 1RM','kg', x=>Math.round(2*Math.max(0,...x.map(e1rm)))/2],
    reps:['Wiederholungen gesamt','Wdh', x=>x.reduce((a,s)=>a+(s.reps||0),0)], vol:['Volumen','kg', x=>Math.round(x.reduce((a,s)=>a+(s.kg||0)*(s.reps||0),0))], sec:['Haltezeit gesamt','s', x=>x.reduce((a,s)=>a+(s.sec||0),0)]};
  const [,unit,f] = metrics[metric];
  const pts = all.flatMap(s => { const sets = s.ex.filter(e=>e.name===sel).flatMap(doneSets); const v = sets.length ? f(sets) : 0; return v ? [{y:v, label:de(s.date).slice(0,5), tip:`${de(s.date)} (Z${s.cycle} W${s.week})`}] : []; });
  const inScope = all.filter(s => scope==='alle' || s.cycle===data.settings.cycle);
  const weeks = {}; inScope.forEach(s => { const k = s.cycle*100+s.week; weeks[k] = (weeks[k]||0) + vol(s); });
  const wpts = Object.keys(weeks).sort((a,b)=>a-b).slice(-16).map(k => ({y:Math.round(weeks[k]), label: scope==='alle' ? `${Math.floor(k/100)}·${k%100}` : 'W'+k%100, tip:`Zyklus ${Math.floor(k/100)}, Woche ${k%100}`}));
  const {week,cycle} = data.settings;
  const groups = Object.entries(GROUPS).map(([g,label]) => [label, all.filter(s=>s.week===week&&s.cycle===cycle).flatMap(s=>s.ex).filter(e=>e.group===g).reduce((a,e)=>a+doneSets(e).length,0)]);
  const gmax = Math.max(1,...groups.map(g=>g[1]));
  const prs = names.map(n => { let b=null; all.forEach(s => s.ex.filter(e=>e.name===n).flatMap(doneSets).forEach(x => { if (e1rm(x) > (b?e1rm(b):0)) b = {...x, date:s.date}; })); return b && {n,...b}; }).filter(Boolean);
  view.innerHTML = `<header><div class="grow"><small>Auswertung</small><h1>Fortschritt</h1></div></header>
    <section class="card"><h2>Je Übung</h2><div class="filters"><select id="sel" aria-label="Übung">${names.map(n=>`<option ${n===sel?'selected':''}>${esc(n)}</option>`).join('')}</select>
      <select id="metric" aria-label="Kennzahl">${Object.entries(metrics).map(([k,m])=>`<option value="${k}" ${k===metric?'selected':''}>${m[0]}</option>`).join('')}</select></div>${chart(pts,unit,'line')}</section>
    <section class="card"><h2>Volumen pro Woche</h2><div class="filters"><select id="scope" aria-label="Zeitraum"><option value="alle">Alle Zyklen (Zyklus·Woche)</option><option value="zyklus" ${scope==='zyklus'?'selected':''}>Aktueller Zyklus</option></select></div>${chart(wpts,'kg','bar')}</section>
    <section class="card"><h2>Sätze je Muskelgruppe</h2><p class="muted">Zyklus ${+cycle}, Woche ${+week}, erledigte Sätze</p>
      ${groups.map(([l,v])=>`<div class="hbar"><span>${l}</span><div><i style="width:${80*v/gmax}%"></i><b>${v}</b></div></div>`).join('')}</section>
    <section class="card scroll"><h2>Bestwerte</h2>${prs.length?`<table><tr><th>Übung</th><th>Satz</th><th>e1RM</th><th>Datum</th></tr>${prs.map(p=>`<tr><th>${esc(p.n)}</th><td>${fmt(p.kg)}×${p.reps}</td><td>${fmt(Math.round(e1rm(p)*2)/2)}</td><td>${de(p.date)}</td></tr>`).join('')}</table>`:'<p class="muted">Erscheinen nach den ersten Sätzen mit Gewicht.</p>'}</section>`;
  view.onchange = ev => { if (ev.target.id==='sel') { sel = ev.target.value; const e = DAYS.flatMap(d=>d.ex).find(e=>e.name===sel); metric = e?.sets[0].sec ? 'sec' : 'top'; } if (ev.target.id==='metric') metric = ev.target.value; if (ev.target.id==='scope') scope = ev.target.value; keepScroll(progressView); };
  view.onclick = ev => { const h = ev.target.closest('[data-tip]'); if (h) h.closest('section').querySelector('.tip').textContent = h.dataset.tip; };
}

// ---------- Mehr ----------
const ARM = ['Pronation','Rising','Cup','Back Pressure','Sparring'];
function moreView(){
  const s = data.settings;
  const logs = Object.values(data.arm).filter(a=>!a.deleted).sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt-a.updatedAt);
  view.innerHTML = `<header><div class="grow"><small>Einstellungen und Werkzeuge</small><h1>Mehr</h1></div></header>
  <section class="card"><h2>1RM (kg)</h2>${Object.entries(LIFTS).map(([k,l])=>`<label>${l[0]}<input inputmode="decimal" data-rm="${k}" value="${fmt(s.oneRm[k])}"></label>`).join('')}
    <label>Zyklus<input inputmode="numeric" id="cycle" value="${+s.cycle}"></label>
    <label>Gewichte runden auf<select id="round">${[0.5,1,1.25,2.5].map(v=>`<option value="${v}" ${v===s.round?'selected':''}>${fmt(v)} kg</option>`).join('')}</select></label>
    <a class="btn wide" href="#zyklus">Neuen Zyklus starten</a></section>
  <section class="card"><h2>1RM-Rechner</h2><label>Gewicht (kg)<input inputmode="decimal" id="cw"></label><label>Wiederholungen (1–12)<input inputmode="numeric" id="cr" value="5"></label><p id="cres" class="big">–</p></section>
  <section class="card"><h2>Armwrestling</h2><div class="filters"><select id="at" aria-label="Technik">${ARM.map(a=>`<option>${a}</option>`).join('')}</select></div>
    <label>Gewicht (kg)<input inputmode="decimal" id="aw"></label><label>Wiederholungen<input inputmode="numeric" id="ar"></label><label>Dauer (Min.)<input inputmode="numeric" id="ad"></label><label>Gegner / Notiz<input id="an"></label>
    <button class="btn wide" data-act="arm">Eintragen</button>
    ${logs.slice(0,15).map(a=>`<div class="row log"><div class="grow"><b>${esc(a.technique)}</b><br><span class="muted">${de(esc(a.date))}${a.kg?' · '+fmt(a.kg)+' kg':''}${a.reps?' × '+fmt(a.reps):''}${a.min?' · '+fmt(a.min)+' Min.':''}${a.note?' · '+esc(a.note):''}</span></div><button class="ghost" data-del="${esc(a.id)}" aria-label="Eintrag löschen">✕</button></div>`).join('')}</section>
  <section class="card"><h2>OneDrive</h2><p class="muted">${od.connected() ? esc(od.status.msg || 'Verbunden') : 'Nicht verbunden. Die Daten liegen nur auf diesem Gerät.'}</p>
    <label class="col">Client-ID (siehe Anleitung)<input id="client" value="${esc(od.clientId())}" autocomplete="off" spellcheck="false"></label>
    ${od.connected() ? '<button class="btn wide" data-act="sync">Jetzt abgleichen</button><button class="ghost" data-act="off">Verbindung trennen</button>' : '<button class="btn wide" data-act="on">Mit OneDrive verbinden</button>'}</section>
  <section class="card"><h2>Daten</h2><button class="btn wide alt" data-act="backup">Sicherung speichern (JSON)</button>
    <button class="btn wide alt" data-act="csv">Historie als CSV für Excel</button>
    <label class="btn wide alt">Sicherung oder alte CSV einlesen<input type="file" id="file" accept=".json,.csv" hidden></label></section>`;
  view.onclick = async ev => {
    const del = ev.target.closest('[data-del]');
    if (del) { if (confirm('Eintrag löschen?')) { data.arm[del.dataset.del] = {id:del.dataset.del, deleted:true, date:iso(), updatedAt:Date.now()}; save(); keepScroll(moreView); } return; }
    const a = ev.target.closest('[data-act]')?.dataset.act;
    if (a === 'arm') { const id = uid(); data.arm[id] = {id, date:iso(), technique:$('#at').value, kg:num($('#aw').value), reps:num($('#ar').value), min:num($('#ad').value), note:$('#an').value.trim(), updatedAt:Date.now()}; save(); keepScroll(moreView); }
    if (a === 'on') { od.setClientId($('#client').value); od.connect().catch(e=>alert(e.message)); }
    if (a === 'off') { od.disconnect(); keepScroll(moreView); }
    if (a === 'sync') { await od.sync(); keepScroll(moreView); }
    if (a === 'backup') download(`norristrong_${iso()}.json`, JSON.stringify(data), 'application/json');
    if (a === 'csv') download(`trainingsplan_${iso()}.csv`, '﻿'+toCsv(), 'text/csv');
  };
  view.onchange = async ev => {
    const t = ev.target;
    if (t.dataset.rm) { const v = num(t.value); if (v) { s.oneRm[t.dataset.rm] = v; s.updatedAt = Date.now(); save(); } else t.value = fmt(s.oneRm[t.dataset.rm]); }
    if (t.id === 'cycle') { s.cycle = Math.max(1, Math.round(num(t.value)||1)); s.updatedAt = Date.now(); save(); }
    if (t.id === 'round') { s.round = +t.value; s.updatedAt = Date.now(); save(); }
    if (t.id === 'client') od.setClientId(t.value);
    if (t.id === 'cw' || t.id === 'cr') { const w = num($('#cw').value), r = Math.min(12, Math.max(1, Math.round(num($('#cr').value)||1)));
      $('#cres').textContent = w ? `1RM ≈ ${fmt(rnd(r===1 ? w : (w*(1+r/30) + w*36/(37-r))/2))} kg` : '–'; }
    if (t.id === 'file' && t.files[0]) {
      try { const text = await t.files[0].text();
        if (t.files[0].name.toLowerCase().endsWith('.csv')) alert(`${fromCsv(text)} Trainings übernommen.`);
        else { replace(merge(data, normalize(JSON.parse(text)))); alert('Sicherung eingelesen.'); }
        save(); moreView();
      } catch(e) { alert('Einlesen fehlgeschlagen: ' + e.message); }
    }
  };
}
function cycleView(){
  const s = data.settings;
  const best = name => Math.max(0, ...sessions().filter(x=>x.cycle===s.cycle).flatMap(x=>x.ex.filter(e=>e.name===name).flatMap(doneSets)).map(e1rm));
  view.innerHTML = `<header><a class="icon" href="#heute" aria-label="Zurück">‹</a><div class="grow"><small>Zyklus ${+s.cycle} abschließen</small><h1>Neuer Zyklus ${s.cycle+1}</h1></div></header>
    <section class="card"><p class="muted">Neue 1RM-Werte eintragen. Der Plan beginnt wieder bei Woche 1.</p>
    ${Object.entries(LIFTS).map(([k,l])=>{const b = Math.round(best(l[0])*2)/2; return `<label>${l[0]} <span class="muted">bisher ${fmt(s.oneRm[k])}${b?', geschätzt '+fmt(b):''}</span><input inputmode="decimal" data-new="${k}" value="${fmt(s.oneRm[k])}"></label>`;}).join('')}
    <button class="btn wide" data-act="start">Zyklus ${s.cycle+1} starten</button></section>`;
  view.onchange = null;
  view.onclick = ev => {
    if (!ev.target.closest('[data-act="start"]')) return;
    const vals = [...view.querySelectorAll('[data-new]')].map(i => [i.dataset.new, num(i.value)]);
    if (vals.some(v => !v[1])) return alert('Bitte für jede Übung einen Wert eintragen.');
    Object.assign(s.oneRm, Object.fromEntries(vals)); s.cycle++; s.week = 1; s.updatedAt = Date.now(); save(); go('heute');
  };
}

// ---------- CSV (Format wie in der bisherigen App) ----------
function toCsv(){
  const q = v => /[;"\n]/.test(v) ? `"${v.replace(/"/g,'""')}"` : v;
  const rows = ['Datum;Tag;Zyklus;Woche;Übung;Kategorie;Satz;Soll_Wdh;Soll_Gewicht;Ist_Wdh;Ist_Gewicht;Sekunden;Erledigt;Volumen;Working_Set'];
  sessions().filter(s=>count(s)[0]).forEach(s => s.ex.forEach(e => e.sets.forEach((x,i) => rows.push(
    [s.date, dayOf(s.day)?.name ?? s.day, s.cycle, s.week, q(e.name), e.group, i+1, x.pReps??'', fmt(x.pKg), x.reps??'', fmt(x.kg), x.sec??'', x.done?'ja':'nein', fmt(x.done?(x.kg||0)*(x.reps||0):0), x.pct===100?'ja':'nein'].join(';')))));
  return rows.join('\r\n');
}
function parseCsv(t){
  const rows=[[]]; let c='', q=false;
  for (let i=0;i<t.length;i++){ const ch=t[i];
    if (q) { if (ch==='"' && t[i+1]==='"') { c+='"'; i++; } else if (ch==='"') q=false; else c+=ch; }
    else if (ch==='"') q=true; else if (ch===';') { rows.at(-1).push(c); c=''; }
    else if (ch==='\n') { rows.at(-1).push(c.replace(/\r$/,'')); c=''; rows.push([]); } else c+=ch; }
  rows.at(-1).push(c); return rows.filter(r=>r.length>1);
}
function fromCsv(text){
  const [head,...rows] = parseCsv(text.replace(/^﻿/,''));
  const col = n => { const i = head.indexOf(n); if (i<0) throw new Error('Spalte fehlt: '+n); return i; };
  const [D,T,Z,W,U,S,IW,IG,SE,OK] = ['Datum','Tag','Zyklus','Woche','Übung','Satz','Ist_Wdh','Ist_Gewicht','Sekunden','Erledigt'].map(col);
  const found = {};
  rows.forEach(r => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[D])) throw new Error('Unerwartetes Datum: '+r[D]);
    const day = DAYS.find(d=>d.name===r[T]); if (!day) throw new Error('Unbekannter Tag: '+r[T]);
    const id = `csv-${r[D]}-${day.key}-${+r[Z]}-${+r[W]}`;
    const s = found[id] ||= {id, date:r[D], day:day.key, cycle:+r[Z], week:+r[W], updatedAt:1, ex:[]};
    let e = s.ex.at(-1);
    if (!e || e.name!==r[U] || +r[S]===1) { const p = day.ex.find(x=>x.name===r[U]); s.ex.push(e = {name:r[U], group:p?.group ?? 'arme', sets:[]}); }
    const p = day.ex.find(x=>x.name===r[U])?.sets[+r[S]-1];
    e.sets.push({kg:num(r[IG]), reps:num(r[IW]), sec:num(r[SE]), pct:p?.pct ?? null, pReps:p?.reps ?? null, pKg:null, done:r[OK]==='ja'});
  });
  replace(merge(data, {...data, sessions:found, arm:{}}));
  return Object.keys(found).length;
}
function download(name, text, type){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text],{type})); a.download = name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}

// ---------- Navigation & Abgleich ----------
const routes = {heute:todayView, woche:weekView, fortschritt:progressView, mehr:moreView, zyklus:cycleView};
function go(r){ if (location.hash === '#'+r) render(); else location.hash = r; }
function render(){
  const [r,id] = location.hash.slice(1).split('/');
  view.onclick = view.onchange = null;
  if (r === 'training') workoutView(id); else (routes[r] || todayView)();
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#'+(routes[r]?r:'heute')));
}
addEventListener('hashchange', () => { render(); scrollTo(0,0); });
let timer;
const syncSoon = (ms=3000) => { clearTimeout(timer); timer = setTimeout(syncNow, ms); };
async function syncNow(){
  const before = JSON.stringify(data);
  await od.sync();
  // nur neu zeichnen, wenn Neues ankam und gerade nicht getippt wird
  if (JSON.stringify(data) !== before && !['INPUT','SELECT'].includes(document.activeElement?.tagName)) keepScroll(render);
}
od.onStatus(() => { const el = $('#sync'); const {state,msg} = od.status; el.hidden = !['auth','error','offline'].includes(state); el.textContent = msg; });
$('#sync').onclick = () => od.status.state === 'auth' ? od.connect() : syncNow();
onChange(() => syncSoon());
addEventListener('online', () => syncSoon(0));
document.addEventListener('visibilitychange', () => syncSoon(0));
addEventListener('storage', () => location.reload()); // zweiter Tab hat gespeichert
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
await od.handleRedirect();
render();
syncNow();
