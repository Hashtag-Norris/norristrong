import {DAYS, LIFTS, GROUPS, WEEK_PCT, EVENT_TYPES, dayByName} from './plan.js';
import {data, save, replace, merge, onChange, uid} from './store.js';
import * as od from './onedrive.js';
import * as ol from './outlook.js';
const VERSION = '25.12.2026 · Datumskorrektur, Info-Symbol'; // bei jeder Änderung anpassen
import {exportXlsx, importXlsx} from './excel.js';
import {MOVES, MOVE_BY_NAME, VIDEOS, createFigure} from './figure.js';

const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v).replace(',','.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const fmt = n => n == null ? '' : (Math.round(n*100)/100).toLocaleString('de-DE', {useGrouping:false});
const iso = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const de = s => s.split('-').reverse().join('.');
const dayOf = k => DAYS.find(d => d.key === k);
const wd = (d, style='short') => new Date(d+'T12:00').toLocaleDateString('de-DE',{weekday:style});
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
// Übungen eines Tages: feste aus plan.js plus eigene (data.custom)
const customs = dk => Object.values(data.custom).filter(c => !c.deleted && c.day === dk).sort((a,b) => a.created - b.created);
const toPlan = c => ({name:c.name, group:c.group, cid:c.id, sets:Array.from({length:c.n}, () => ({reps:c.reps, sec:c.sec, kg:c.kg}))});
const dayEx = d => [...d.ex, ...customs(d.key).map(toPlan)];
function mkEx(e, week){
  const last = e.lift ? null : lastSets(e.name);
  return {name:e.name, group:e.group, ...(e.cid ? {cid:e.cid} : {}), sets:e.sets.map((p,i) => {
    const prev = last && (last.sets[i] || last.sets.at(-1));
    const kg = e.lift ? planKg(e.lift, week, p.pct) : p.kg ?? prev?.kg ?? null;
    return {kg, reps: p.reps ?? prev?.reps ?? null, sec: p.sec ?? null, pct:p.pct ?? null, pReps:p.reps ?? null, pKg: e.lift ? kg : null, done:false};
  })};
}
function build(day){
  const {week, cycle} = data.settings;
  return {id:uid(), date:iso(), day:day.key, week, cycle, updatedAt:Date.now(), ex: dayEx(day).map(e => mkEx(e, week))};
}
// Neu angelegte Übungen erscheinen auch im Training der aktuellen Woche. Ältere Trainings bleiben unverändert.
function addMissing(s){
  const {week, cycle} = data.settings; if (s.week !== week || s.cycle !== cycle) return;
  const have = new Set(s.ex.flatMap(e => [e.cid, e.name]));
  const add = customs(s.day).filter(c => !have.has(c.id) && !have.has(c.name));
  if (!add.length) return;
  add.forEach(c => s.ex.push(mkEx(toPlan(c), week)));
  if (data.sessions[s.id]) touch(s);
}
let draft = null; // erst speichern, wenn etwas eingetragen wurde
function session(id){ return data.sessions[id] || (draft?.id === id ? draft : null); }
function touch(s){ s.updatedAt = Date.now(); data.sessions[s.id] = s; save(); }

// ---- 3D-Ansicht ----
const moveOf = e => { const c = e.cid && data.custom[e.cid]; const k = (c && !c.deleted ? c.move : null) || MOVE_BY_NAME[e.name]; return k && MOVES[k] ? k : null; };
let demo = null;
const ARM_VIDEOS = {Pronation:'pronation', Rising:'rising', Cup:'cup', 'Back Pressure':'back-pressure'};
function closeDemo(fromPop){
  if (!demo) return; const d = demo; demo = null;
  d.stop(); d.el.remove(); document.body.classList.remove('noscroll'); removeEventListener('keydown', d.key); removeEventListener('popstate', d.pop);
  if (!fromPop && history.state?.demo) history.back();
  d.opener?.isConnected && d.opener.focus?.();
}
// key = Bewegung aus figure.js (oder null), video = Dateiname in anim/ (ohne Endung)
function openDemo(key, title, opener, video = key && VIDEOS[key]){
  if (demo) closeDemo();
  const mv = key && MOVES[key], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div'); el.className = 'modal';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dm-t">
    <div class="row"><div class="grow"><small>${video ? 'Animation' : 'Info'}</small><h2 id="dm-t">${esc(title)}</h2></div><button class="icon" data-d="close" aria-label="Schließen">✕</button></div>
    <div class="dm-stage"></div>
    <div class="dm-bar"><button class="btn alt" data-d="play" aria-pressed="${!calm}">${calm ? '▶ Abspielen' : '❚❚ Pause'}</button>
      <button class="btn alt" data-d="slow" aria-pressed="false">½ Tempo</button></div>
    <div class="dm-fig" hidden><div class="dm-bar" role="group" aria-label="Blickwinkel"><button class="btn alt" data-yaw="0">Vorne</button><button class="btn alt" data-yaw="0.6">Schräg</button><button class="btn alt" data-yaw="1.5708">Seite</button></div>
    <p class="muted dm-hint">Mit dem Finger ziehen zum Drehen.</p></div>
    ${mv ? `<p><b>Beansprucht:</b> ${esc(mv.muscles)}</p><ul class="dm-tips">${mv.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="muted dm-note" ${video ? 'hidden' : ''}>Vereinfachte Darstellung, die Ausführung kann je nach Körperbau abweichen.</p></div>`;
  document.body.append(el); document.body.classList.add('noscroll');
  const stage = el.querySelector('.dm-stage'); let ctl = {play(){}, slow(){}, stop(){}};
  const showFigure = () => {
    ctl.stop(); stage.replaceChildren(); const cv = document.createElement('canvas'); cv.setAttribute('role','img'); cv.setAttribute('aria-label', 'Animierte Figur: ' + mv.name); stage.append(cv);
    el.querySelector('.dm-fig').hidden = false; el.querySelector('.dm-note').hidden = false;
    const fig = createFigure(cv, {move:key, u:0, yaw:.6, playing:!calm}); fig.start();
    const ro = new ResizeObserver(() => fig.resize()); ro.observe(cv);
    el.querySelector('[data-d="play"]').setAttribute('aria-pressed', String(!calm));
    ctl = {play:on => fig.play(on), slow:on => fig.set({speed:on ? .5 : 1}), yaw:v => fig.set({yaw:v}), stop(){ ro.disconnect(); fig.stop(); }};
  };
  if (video) {
    const base = 'anim/' + video, poster = document.createElement('img'); poster.src = base + '.jpg'; poster.alt = ''; stage.append(poster);
    let url = null, dead = false;
    const fail = why => { if (dead || !mv) return; showFigure(); const w = document.createElement('p'); w.className = 'muted dm-warn'; w.textContent = `Die Animation konnte nicht geladen werden (${why}). Gezeigt wird die Ersatzfigur. Ist der Ordner „anim" mit allen Dateien hochgeladen?`; stage.after(w); };
    ctl = {play(){}, slow(){}, stop(){ dead = true; url && URL.revokeObjectURL(url); }};
    fetch(base + '.mp4').then(r => { if (!r.ok) throw new Error('Fehler ' + r.status); return r.blob(); }).then(b => {
      if (dead) return; url = URL.createObjectURL(b);
      const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.poster = base + '.jpg';
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-label', 'Animation: ' + title);
      const btn = el.querySelector('[data-d="play"]'), mark = on => { btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? '❚❚ Pause' : '▶ Abspielen'; };
      v.addEventListener('play', () => mark(true)); v.addEventListener('pause', () => mark(false));
      v.addEventListener('error', () => fail('Video nicht abspielbar'), {once:true});
      v.src = url; stage.replaceChildren(v); if (!calm) v.play().catch(() => {});
      ctl = {play:on => on ? v.play().catch(() => {}) : v.pause(), slow:on => { v.playbackRate = on ? .5 : 1; }, stop(){ dead = true; v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }};
    }).catch(e => fail(e?.message || 'nicht erreichbar'));
  } else showFigure();
  history.pushState({demo:1}, '');
  const key_ = ev => { if (ev.key === 'Escape') closeDemo(); };
  const pop = () => closeDemo(true);
  demo = {el, stop:() => ctl.stop(), opener, key:key_, pop}; addEventListener('keydown', key_); addEventListener('popstate', pop);
  el.onclick = ev => {
    if (ev.target === el) return closeDemo();
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.d === 'close') closeDemo();
    else if (b.dataset.d === 'play') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.textContent = on ? '❚❚ Pause' : '▶ Abspielen'; ctl.play(on); }
    else if (b.dataset.d === 'slow') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); ctl.slow(on); }
    else if (b.dataset.yaw) ctl.yaw?.(+b.dataset.yaw);
  };
  el.querySelector('[data-d="close"]').focus();
}

function workoutView(id){
  const s = session(id);
  if (!s || s.deleted) return go('start');
  addMissing(s);
  // Noch nichts abgehakt: Datum ist immer der heutige Tag (ein früher angelegtes, unbenutztes Training behält nicht sein altes Datum)
  if (!started(s) && s.date !== iso()) { s.date = iso(); if (data.sessions[s.id]) s.updatedAt = Date.now(); }
  const day = dayOf(s.day), [d,t] = count(s);
  view.innerHTML = `
  <header class="sticky"><a class="icon" href="#start" aria-label="Zurück">‹</a>
    <div class="grow"><small>${wd(s.date)} ${de(s.date)} · Z${+s.cycle} W${+s.week}</small><h1>${esc(day?.name ?? s.day)}</h1></div>
    <div class="pill">${d}/${t}</div><div class="bar"><i style="width:${100*d/t}%"></i></div></header>
  ${s.ex.map((e,i) => {
    const last = lastSets(e.name, s.id);
    const best = last && last.sets.reduce((a,x) => (x.kg||0) >= (a.kg||0) ? x : a);
    const time = e.sets[0].sec != null;
    return `<section class="card" data-ex="${i}">
      <div class="row"><h2 class="grow">${esc(e.name)}</h2>${moveOf(e) ? `<button class="ghost demo" data-act="demo" aria-label="Info und Animation: ${esc(e.name)}">ⓘ</button>` : ''}<button class="ghost" data-act="all">Alle ✓</button></div>
      <p class="muted">${last ? `Zuletzt ${wd(last.date)} ${de(last.date)}: ${[best.kg ? fmt(best.kg)+' kg' : '', best.sec != null ? best.sec+' s' : best.reps != null ? best.reps+' Wdh' : ''].filter(Boolean).join(' × ') || 'erledigt'}` : 'Noch kein früherer Eintrag'}</p>
      ${time ? timerPanel(id, i, e) : ''}
      <div class="set head"><span>Satz</span><span>${time?'Sek.':'Wdh'}</span><span>kg</span><span></span></div>
      ${e.sets.map((x,j) => `<div class="set ${x.done?'done':''} ${x.pct===100?'top':''}" data-set="${j}">
        <span class="idx ${time?'pick':''} ${time&&j===targetSet(id,i,e)?'sel':''}" ${time?'data-act="pick"':''}>${j+1}${x.pct?`<em>${x.pct}%</em>`:''}</span>
        <input inputmode="numeric" data-f="${time?'sec':'reps'}" value="${fmt(time?x.sec:x.reps)}" placeholder="–" aria-label="${time?'Sekunden':'Wiederholungen'} Satz ${j+1}">
        <div class="step"><button data-act="minus" aria-label="weniger Gewicht">−</button><input inputmode="decimal" data-f="kg" value="${fmt(x.kg)}" placeholder="–" aria-label="Gewicht Satz ${j+1}"><button data-act="plus" aria-label="mehr Gewicht">+</button></div>
        <button class="check" data-act="done" aria-pressed="${x.done}" aria-label="Satz ${j+1} erledigt">✓</button></div>`).join('')}
    </section>`;}).join('')}
  <a class="btn wide alt" href="#uebung/new:${s.day}">+ Übung zu ${esc(day?.name ?? '')} hinzufügen</a>
  <div class="card row"><div class="grow"><small>Volumen</small><b class="big">${fmt(Math.round(vol(s)))} kg</b></div>
    <a class="btn" href="#start">Fertig</a></div>
  <label class="card row">Datum des Trainings<input type="date" id="s-date" value="${s.date}" max="${iso()}" aria-label="Datum des Trainings"></label>
  ${data.sessions[s.id] ? '<button class="ghost danger" data-act="delete">Training löschen</button>' : ''}`;

  view.onclick = ev => {
    const s = session(id); if (!s || s.deleted) return go('start');
    const b = ev.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'delete') { if (confirm('Dieses Training löschen?')) { data.sessions[s.id] = {id:s.id, deleted:true, date:s.date, updatedAt:Date.now()}; save(); go('start'); } return; }
    if (act === 'demo') { const e = s.ex[+b.closest('[data-ex]').dataset.ex], k = moveOf(e); if (k) openDemo(k, e.name, b); return; }
    if (['tstart','tstop','pick'].includes(act)) {
      const i = +b.closest('[data-ex]').dataset.ex;
      if (act === 'pick' && !tm) tsel[id+':'+i] = +b.closest('[data-set]').dataset.set;
      if (act === 'tstart') startTimer(id, i, targetSet(id, i, s.ex[i]), s.ex[i].sets[targetSet(id, i, s.ex[i])].sec);
      if (act === 'tstop') stopTimer(s, i);
      return keepScroll(() => workoutView(id));
    }
    const e = s.ex[b.closest('[data-ex]').dataset.ex];
    const j = +b.closest('[data-set]')?.dataset.set;
    if (act === 'all') { const v = !e.sets.every(x=>x.done); e.sets.forEach(x => x.done = v); }
    else if (act === 'done') e.sets[j].done = !e.sets[j].done;
    else setKg(e, j, Math.max(0, (e.sets[j].kg||0) + (act==='plus'?1:-1) * (e.sets[j].pct ? data.settings.round : 2.5)));
    touch(s); keepScroll(() => workoutView(id));
  };
  view.onchange = ev => {
    if (ev.target.hasAttribute('data-cd')) { localStorage.setItem('norristrong.cd', ev.target.value); document.querySelectorAll('[data-cd]').forEach(x => x.value = ev.target.value); return; }
    if (ev.target.id === 's-date') { const s = session(id), v = ev.target.value; if (s && /^\d{4}-\d{2}-\d{2}$/.test(v)) { s.date = v; touch(s); keepScroll(() => workoutView(id)); } return; }
    const f = ev.target.dataset.f; if (!f) return;
    const s = session(id); if (!s || s.deleted) return go('start');
    const e = s.ex[ev.target.closest('[data-ex]').dataset.ex], j = +ev.target.closest('[data-set]').dataset.set;
    const v = num(ev.target.value);
    if (f === 'kg') setKg(e, j, v); else e.sets[j][f] = v == null ? null : Math.round(v);
    touch(s);
    // Nicht neu zeichnen, damit der Fokus beim Tippen erhalten bleibt
    e.sets.forEach((x,k) => { const inp = ev.target.closest('[data-ex]').querySelector(`[data-set="${k}"] [data-f="kg"]`); inp.value = fmt(x.kg); });
  };
}
// ---------- Stoppuhr für Übungen mit Zeit ----------
let tm = null, tmIv = null, ac = null; const tsel = {};
const cdSetting = () => +(localStorage.getItem('norristrong.cd') ?? 5);
function targetSet(id, i, e){
  const v = tsel[id+':'+i]; if (v != null && e.sets[v]) return v;
  const n = e.sets.findIndex(x => !x.done); return n < 0 ? e.sets.length - 1 : n;
}
function beep(f, ms){
  try { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = .2; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + ms/1000); } catch {}
}
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
function tmRead(){
  const now = Date.now();
  if (now < tm.start) return {txt:String(Math.ceil((tm.start-now)/1000)), phase:'count'};
  const s = Math.floor((now-tm.start)/1000);
  return {txt:`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`, phase:'run', s};
}
function tick(){
  if (!tm) return;
  const r = tmRead(), ok = r.phase === 'run' && tm.target && r.s >= tm.target, el = document.getElementById('tm-time');
  if (el) { el.textContent = r.txt; el.className = 'tm-time ' + r.phase + (ok ? ' ok' : ''); }
  if (r.phase === 'count' && r.txt !== tm.lastTxt) { tm.lastTxt = r.txt; beep(660, 90); }
  if (r.phase === 'run' && !tm.started) { tm.started = true; beep(990, 400); buzz(200); }
  if (ok && !tm.hit) { tm.hit = true; beep(880, 150); setTimeout(() => beep(880, 150), 250); buzz([150,80,150]); }
}
function startTimer(sid, i, j, target){
  killTimer();
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch {}
  const cd = cdSetting();
  tm = {sid, ex:i, set:j, start:Date.now() + cd*1000, target, started:cd === 0, hit:false, lastTxt:''};
  tmIv = setInterval(tick, 200);
  try { navigator.wakeLock?.request('screen').then(l => { if (tm) tm.lock = l; else l.release(); }).catch(() => {}); } catch {}
}
function killTimer(){ clearInterval(tmIv); try { tm?.lock?.release(); } catch {} tm = null; }
// Stopp übernimmt die gelaufene Zeit in den Satz und hakt ihn ab. Beim Vorlauf bricht Stopp nur ab.
function stopTimer(s, i){
  if (!tm) return;
  const now = Date.now();
  if (now >= tm.start) { const x = s.ex[i].sets[tm.set]; x.sec = Math.max(1, Math.floor((now - tm.start)/1000)); x.done = true; touch(s); }
  delete tsel[tm.sid+':'+i]; killTimer();
}
function timerPanel(id, i, e){
  const j = targetSet(id, i, e), x = e.sets[j], mine = tm && tm.sid === id && tm.ex === i, cd = cdSetting(), r = mine ? tmRead() : null;
  return `<div class="timer"><div class="row"><b class="grow">Stoppuhr · Satz ${j+1}${x.sec ? ` <span class="muted">Ziel ${fmt(x.sec)} s</span>` : ''}</b>
    <select data-cd aria-label="Vorlauf" ${mine?'disabled':''}>${[0,3,5,10,15].map(v => `<option value="${v}" ${v===cd?'selected':''}>${v ? 'Vorlauf '+v+' s' : 'Ohne Vorlauf'}</option>`).join('')}</select></div>
    <div class="tm-time ${r ? r.phase : ''}" ${mine ? 'id="tm-time"' : ''}>${r ? r.txt : '0:00'}</div>
    <button class="btn wide ${mine?'stop':''}" data-act="${mine?'tstop':'tstart'}">${mine ? 'Stopp' : 'Start'}</button></div>`;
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
const dayState = d => { const s = current(d.key); return s && started(s) ? {s, n:count(s)} : {s:null, n:[0, dayEx(d).reduce((a,e)=>a+e.sets.length,0)]}; };
// Heute angefangenes Training fortsetzen, sonst der erste Tag der Woche ohne Eintrag.
const dayDone = d => { const {s,n} = dayState(d); return !!s && n[0] === n[1]; };
function planNote(next){
  const today = iso(), tp = planOn(today), ev = upcomingEvents(1)[0], up = upcoming(3).find(p => p.date > today);
  const first = tp && tp === next ? '<p class="plan-note">Für heute geplant</p>'
    : up ? `<p class="plan-note"><a href="#woche">Als Nächstes geplant: ${shortDate(up.date)} · ${dayOf(up.day).name}</a></p>` : '';
  const second = ev ? `<p class="plan-note ev-note"><a href="#woche">${ev.date === today ? 'Heute' : shortDate(ev.date)}: ${esc(evLabel(ev))}</a></p>` : '';
  return first + second;
}
function nextDay(){
  return DAYS.find(d => { const {s,n} = dayState(d); return s && s.date === iso() && n[0] < n[1]; })
    || DAYS.find(d => !dayState(d).s) || null;
}
function setWeek(w){ data.settings.week = Math.min(8, Math.max(1,w)); data.settings.updatedAt = Date.now(); save(); }
function sessionRow(s){
  const [a,b] = count(s);
  return `<a class="item" href="#training/${s.id}"><div class="date"><b>${s.date.slice(8)}.${s.date.slice(5,7)}.</b><span>${wd(s.date)}</span></div>
    <div class="grow"><b>${esc(dayOf(s.day)?.name ?? s.day)}</b> · ${esc(dayOf(s.day)?.focus ?? '')}<br><span class="muted">${a}/${b} Sätze · ${fmt(Math.round(vol(s)))} kg</span></div><span class="chev">›</span></a>`;
}
function startView(){
  const {week,cycle,oneRm} = data.settings, tp = planOn(iso()), next = tp && !dayDone(tp) ? tp : nextDay();
  const hist = sessions().filter(started).reverse();
  const cur = next && dayState(next);
  view.innerHTML = `<div class="hero"><h1><img src="logo.jpg" alt="NorriStrong" width="900" height="738"></h1>
      <small>${new Date().toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</small></div>
    <section class="card today"><small>Training heute</small>${planNote(next)}
      ${next ? `<h2 class="xl">${next.name}</h2><p>${next.focus}</p><p class="muted">${dayEx(next).map(e=>e.name).join(' · ')}</p>
        <button class="btn wide" data-day="${next.key}">${cur.s ? `Weitermachen (${cur.n[0]}/${cur.n[1]})` : 'Training starten'}</button>`
      : `<h2 class="xl">Woche geschafft</h2>${week<8 ? '<button class="btn wide" data-week="1">Weiter zur nächsten Woche</button>' : '<a class="btn wide" href="#zyklus">Neuen Zyklus starten</a>'}`}
      <div class="days">${DAYS.map((d,i) => { const {s,n} = dayState(d); return `<button data-day="${d.key}" class="${s?(n[0]===n[1]?'full':'part'):''} ${d===next?'sel':''}" aria-label="${d.name} öffnen">Tag ${i+1}${s&&n[0]===n[1]?' ✓':''}</button>`; }).join('')}</div>
    </section>
    <section class="card"><small>Aktueller Zyklus und Woche</small>
      <div class="row"><button class="icon" data-week="-1" aria-label="Woche zurück">‹</button>
        <div class="grow center"><b class="xl">Woche ${+week}</b><span class="muted">Zyklus ${+cycle} · ${fmt(WEEK_PCT[week])} %${week===4?' Deload':''}</span></div>
        <button class="icon" data-week="1" aria-label="Woche vor">›</button></div>
      <div class="weeks">${[1,2,3,4,5,6,7,8].map(w=>`<i class="${w<week?'past':w===week?'now':''}"></i>`).join('')}</div>
      ${week===8 && next ? '<a class="btn wide alt" href="#zyklus">Neuen Zyklus starten</a>' : ''}</section>
    <a class="card link" href="#max"><div class="row"><small class="grow">Aktuelle Max-Werte (1RM)</small><span class="chev">›</span></div>
      <div class="maxes">${Object.entries(LIFTS).map(([k,l])=>`<div><span>${l[0]}</span><b>${fmt(oneRm[k])}<em> kg</em></b></div>`).join('')}</div></a>
    <section class="card"><div class="row"><small class="grow">Historie</small>${hist.length?'<a class="more" href="#historie">Alle ›</a>':''}</div>
      ${hist.slice(0,3).map(sessionRow).join('') || '<p class="muted">Noch keine Trainings eingetragen.</p>'}</section>
    <div class="reveal"></div>`;
  view.onclick = ev => {
    const w = ev.target.closest('[data-week]'); if (w) { setWeek(data.settings.week + +w.dataset.week); return keepScroll(startView); }
    const d = ev.target.closest('[data-day]'); if (d) open(d.dataset.day);
  };
}
function historyView(){
  const hist = sessions().filter(started).reverse();
  const cycles = [...new Set(hist.map(s=>s.cycle))].sort((a,b)=>b-a);
  view.innerHTML = `<header><a class="icon" href="#start" aria-label="Zurück">‹</a><div class="grow"><small>${hist.length} Trainings</small><h1>Historie</h1></div></header>
    ${cycles.map(c => `<h3>Zyklus ${+c}</h3><section class="card">${hist.filter(s=>s.cycle===c).map(sessionRow).join('')}</section>`).join('') || '<section class="card"><p class="muted">Noch keine Trainings eingetragen.</p></section>'}`;
}
function maxView(){
  const s = data.settings;
  const best = name => Math.max(0, ...sessions().flatMap(x=>x.ex.filter(e=>e.name===name).flatMap(doneSets)).map(e1rm));
  view.innerHTML = `<header><a class="icon" href="#start" aria-label="Zurück">‹</a><div class="grow"><small>Woche ${+s.week} · ${fmt(WEEK_PCT[s.week])} %</small><h1>Max-Werte</h1></div></header>
    ${Object.entries(LIFTS).map(([k,l]) => { const b = Math.round(best(l[0])*2)/2; return `<section class="card"><h2>${l[0]}</h2>
      <label>1RM (kg)<input inputmode="decimal" data-rm="${k}" value="${fmt(s.oneRm[k])}"></label>
      <p class="muted">Topsatz diese Woche: <b>${fmt(planKg(k,s.week,100))} kg</b>${b?`<br>Bestes geschätztes 1RM aus Trainings: ${fmt(b)} kg`:''}</p></section>`; }).join('')}
    <a class="btn wide" href="#zyklus">Neuen Zyklus starten</a>`;
  view.onchange = ev => { const t = ev.target; if (!t.dataset.rm) return; const v = num(t.value);
    if (v) { s.oneRm[t.dataset.rm] = v; s.updatedAt = Date.now(); save(); } keepScroll(maxView); };
}
// ---------- Kalender / Planung ----------
const cal = {m:null, sel:null, form:null};
const addDays = (s,n) => { const d = new Date(s+'T12:00'); d.setDate(d.getDate()+n); return iso(d); };
const planOn = date => { const p = data.plan[date]; return p && !p.deleted ? dayOf(p.day) || null : null; };
const upcoming = (n=5) => Object.values(data.plan).filter(p => !p.deleted && p.date >= iso() && dayOf(p.day)).sort((a,b) => a.date.localeCompare(b.date)).slice(0,n);
const eventsOn = date => Object.values(data.events).filter(v => !v.deleted && v.date === date).sort((x,y) => (x.time||'99').localeCompare(y.time||'99'));
const upcomingEvents = (n=5) => Object.values(data.events).filter(v => !v.deleted && v.date >= iso()).sort((x,y) => (x.date+(x.time||'99')).localeCompare(y.date+(y.time||'99'))).slice(0,n);
const evLabel = v => `${v.time ? v.time+' · ' : ''}${v.type}${v.title ? ' – '+v.title : ''}`;
const shortDate = s => `${wd(s)} ${de(s).slice(0,5)}`;
function setPlan(date, key){
  const old = data.plan[date], now = Date.now();
  if (key) data.plan[date] = {id:date, date, day:key, updatedAt:now};
  else if (old && !old.deleted) data.plan[date] = {id:date, date, deleted:true, updatedAt:now};
  save();
}
function evForm(){
  if (!cal.form) return '<button class="btn wide alt" data-evnew="1">+ Termin hinzufügen</button>';
  const old = cal.form.id && data.events[cal.form.id], v = old && !old.deleted ? old : {type:'Sparring', title:'', time:'', note:''};
  return `<div class="evform"><label>Art<select id="ev-type">${EVENT_TYPES.map(t => `<option${t===v.type?' selected':''}>${t}</option>`).join('')}</select></label>
    <label class="col">Titel (optional)<input id="ev-title" value="${esc(v.title)}" maxlength="80" placeholder="z. B. Gegner, Verein, Ort" autocomplete="off"></label>
    <label>Uhrzeit (optional)<input id="ev-time" type="time" value="${esc(v.time)}"></label>
    <label class="col">Notiz (optional)<input id="ev-note" value="${esc(v.note)}" maxlength="200" autocomplete="off"></label>
    <div class="row"><button class="btn grow" data-evsave="1">Speichern</button><button class="btn alt" data-evcancel="1">Abbrechen</button></div>
    ${old && !old.deleted ? '<button class="btn wide alt" data-evdel="1">Termin löschen</button>' : ''}</div>`;
}
function calendarHtml(){
  const today = iso(); cal.sel ||= today; cal.m ||= cal.sel.slice(0,7);
  const [y,mo] = cal.m.split('-').map(Number), lead = (new Date(y,mo-1,1).getDay()+6)%7, n = new Date(y,mo,0).getDate();
  const done = new Set(sessions().filter(started).map(s => s.date));
  const cells = Array(lead).fill('<span></span>');
  for (let i = 1; i <= n; i++) {
    const date = `${cal.m}-${String(i).padStart(2,'0')}`, p = planOn(date), d = done.has(date), evs = eventsOn(date);
    const evk = evs.some(v=>v.type==='Wettkampf') ? 'w' : evs.some(v=>v.type==='Sparring') ? 's' : evs.length ? 'o' : '';
    cells.push(`<button class="cd${date===today?' today':''}${date===cal.sel?' sel':''}${d?' done':''}${p?' plan':''}${p&&!d&&date<today?' miss':''}${evk?' ev ev-'+evk:''}" data-date="${date}" aria-pressed="${date===cal.sel}" aria-label="${wd(date,'long')} ${de(date)}${p?', '+p.name+' geplant':''}${d?', trainiert':''}${evs.map(v=>', '+v.type).join('')}"><b>${i}</b><i>${d?'✓':p?'T'+(DAYS.indexOf(p)+1):''}</i></button>`);
  }
  const sel = cal.sel, p = planOn(sel), sd = sessions().filter(s => started(s) && s.date === sel);
  const mon = addDays(sel, -((new Date(sel+'T12:00').getDay()+6)%7));
  const up = [...upcoming(8).map(p => ({date:p.date, k:'0', html:`<b>${shortDate(p.date)}</b><span>${dayOf(p.day).name} · ${dayOf(p.day).focus}</span>`})),
    ...upcomingEvents(8).map(v => ({date:v.date, k:v.time||'1', html:`<b>${shortDate(v.date)}${v.time ? ' · '+v.time : ''}</b><span>${esc(v.type)}${v.title ? ' – '+esc(v.title) : ''}</span>`}))]
    .sort((x,y) => (x.date+x.k).localeCompare(y.date+y.k)).slice(0,8);
  return `<section class="card"><small>Planung</small>
    <div class="row"><button class="icon" data-cm="-1" aria-label="Voriger Monat">‹</button><b class="grow center">${new Date(y,mo-1,1).toLocaleDateString('de-DE',{month:'long',year:'numeric'})}</b><button class="icon" data-cm="1" aria-label="Nächster Monat">›</button></div>
    <div class="cal" role="group" aria-label="Kalender">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(w=>`<em>${w}</em>`).join('')}${cells.join('')}</div>
    <button class="btn wide alt" data-cm="0">Heute</button></section>
  <section class="card"><small>${wd(sel,'long')}</small><h2>${de(sel)}</h2>
    <div class="chips" role="group" aria-label="Trainingstag planen">${DAYS.map((d,i)=>`<button class="chip${p===d?' on':''}" data-set="${d.key}" aria-pressed="${p===d}">Tag ${i+1}</button>`).join('')}<button class="chip${!p?' on':''}" data-set="" aria-pressed="${!p}">Frei</button></div>
    ${p ? `<p><b>${p.name}</b> · ${p.focus}</p><p class="muted">${dayEx(p).map(e=>esc(e.name)).join(' · ')}</p>` : '<p class="muted">Kein Training geplant.</p>'}
    ${sd.map(sessionRow).join('')}
    ${p && sel === today ? `<button class="btn wide" data-start="${p.key}">Training starten</button>` : ''}
    <h3>Termine</h3>
    ${eventsOn(sel).map(v => `<div class="row evrow"><div class="grow"><b>${esc(evLabel(v))}</b>${v.note ? `<br><span class="muted">${esc(v.note)}</span>` : ''}</div><button class="ghost" data-evedit="${esc(v.id)}" aria-label="Termin bearbeiten">Ändern</button></div>`).join('') || '<p class="muted">Keine Termine.</p>'}
    ${evForm()}
    <button class="btn wide alt" data-copy="1">Woche ab ${de(mon).slice(0,5)} in die nächste Woche kopieren</button></section>
  <section class="card"><small>Als Nächstes geplant</small>
    ${up.map(u => `<button class="up" data-date="${u.date}">${u.html}</button>`).join('') || '<p class="muted">Noch nichts geplant. Wähle oben einen Tag und tippe auf Tag 1 bis Tag 5 oder füge einen Termin hinzu.</p>'}</section>`;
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
    ${calendarHtml()}
    <h3>Zyklus-Übersicht</h3>
    <div class="card scroll"><table class="grid"><tr><th>Woche</th>${DAYS.map(d=>`<th>${d.name}</th>`).join('')}</tr>
    ${[1,2,3,4,5,6,7,8].map(w => `<tr class="${w===data.settings.week?'now':''}"><th>${w} <em>${fmt(WEEK_PCT[w])}%</em></th>${DAYS.map(d=>cell(d,w)).join('')}</tr>`).join('')}</table></div>
    <h3>Topgewichte je Woche (kg)</h3>
    <div class="card scroll"><table><tr><th>Woche</th>${Object.values(LIFTS).map(l=>`<th>${l[0]}</th>`).join('')}</tr>
    ${[1,2,3,4,5,6,7,8].map(w=>`<tr class="${w===data.settings.week?'now':''}"><th>${w}</th>${Object.keys(LIFTS).map(k=>`<td>${fmt(planKg(k,w,100))}</td>`).join('')}</tr>`).join('')}</table></div>`;
  view.onchange = null;
  view.onclick = ev => {
    const t = ev.target.closest('button'); if (!t) return; const q = t.dataset;
    if (q.evnew) cal.form = {id:null};
    else if (q.evedit) cal.form = {id:q.evedit};
    else if (q.evcancel) cal.form = null;
    else if (q.evsave) { const id = cal.form?.id || uid(), old = data.events[id];
      data.events[id] = {id, date:old && !old.deleted ? old.date : cal.sel, type:$('#ev-type').value, title:$('#ev-title').value.trim(), time:$('#ev-time').value || '', note:$('#ev-note').value.trim(), updatedAt:Date.now()};
      cal.form = null; save(); }
    else if (q.evdel) { if (!confirm('Termin löschen?')) return; const old = data.events[cal.form.id]; data.events[cal.form.id] = {id:old.id, date:old.date, deleted:true, updatedAt:Date.now()}; cal.form = null; save(); }
    else if (q.date) { cal.sel = q.date; cal.m = q.date.slice(0,7); cal.form = null; }
    else if (q.cm != null) { cal.form = null; if (!+q.cm) { cal.sel = iso(); cal.m = cal.sel.slice(0,7); } else { const [y,m] = cal.m.split('-').map(Number); cal.m = iso(new Date(y, m-1+ +q.cm, 1)).slice(0,7); } }
    else if (q.set != null) { cal.form = null; setPlan(cal.sel, q.set); }
    else if (q.copy) { const mon = addDays(cal.sel, -((new Date(cal.sel+'T12:00').getDay()+6)%7));
      for (let i = 0; i < 7; i++) { const src = planOn(addDays(mon,i)), dst = addDays(mon,7+i); if (src && !planOn(dst)) setPlan(dst, src.key); }
      cal.sel = addDays(cal.sel, 7); cal.m = cal.sel.slice(0,7); }
    else if (q.start) return open(q.start);
    else return;
    keepScroll(weekView);
  };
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
  const names = [...new Set(DAYS.flatMap(d=>dayEx(d).map(e=>e.name)).concat(all.flatMap(s=>s.ex.map(e=>e.name))))];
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
  view.onchange = ev => { if (ev.target.id==='sel') { sel = ev.target.value; const e = DAYS.flatMap(dayEx).find(e=>e.name===sel); metric = e?.sets[0].sec ? 'sec' : 'top'; } if (ev.target.id==='metric') metric = ev.target.value; if (ev.target.id==='scope') scope = ev.target.value; keepScroll(progressView); };
  view.onclick = ev => { const h = ev.target.closest('[data-tip]'); if (h) h.closest('section').querySelector('.tip').textContent = h.dataset.tip; };
}

// ---------- Mehr ----------
const ARM = ['Pronation','Rising','Cup','Back Pressure','Sparring'];
function moreView(){
  const s = data.settings;
  const logs = Object.values(data.arm).filter(a=>!a.deleted).sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt-a.updatedAt);
  view.innerHTML = `<header><div class="grow"><small>Einstellungen und Werkzeuge</small><h1>Mehr</h1></div></header>
  <section class="card"><h2>Zyklus und Anzeige</h2><a class="btn wide alt" href="#max">Max-Werte bearbeiten</a>
    <label>Schriftgröße<select id="size">${[[16,'Normal'],[18,'Groß'],[20,'Sehr groß']].map(([v,n])=>`<option value="${v}" ${v===textSize()?'selected':''}>${n}</option>`).join('')}</select></label>
    <label>Zyklus<input inputmode="numeric" id="cycle" value="${+s.cycle}"></label>
    <label>Gewichte runden auf<select id="round">${[0.5,1,1.25,2.5].map(v=>`<option value="${v}" ${v===s.round?'selected':''}>${fmt(v)} kg</option>`).join('')}</select></label>
    <a class="btn wide" href="#zyklus">Neuen Zyklus starten</a></section>
  <section class="card"><h2>Eigene Übungen</h2><p class="muted">Sie erscheinen im Training des gewählten Tages. Bereits eingetragene Trainings bleiben unverändert.</p>
    ${DAYS.map(d => { const l = customs(d.key); return l.length ? `<h3>${d.name} · ${d.focus}</h3>` + l.map(c => `<a class="item" href="#uebung/${encodeURIComponent(c.id)}"><div class="grow"><b>${esc(c.name)}</b><br><span class="muted">${c.n} × ${c.kind==='time' ? fmt(c.sec)+' s' : fmt(c.reps)+' Wdh'}${c.kg ? ' · '+fmt(c.kg)+' kg' : ''}</span></div><span class="chev">›</span></a>`).join('') : ''; }).join('')}
    <a class="btn wide" href="#uebung/new">+ Neue Übung</a></section>
  <section class="card"><h2>Hintergrund</h2><label class="btn wide alt">Eigenes Foto wählen<input type="file" id="bg" accept="image/*" hidden></label>
    ${localStorage.getItem('norristrong.bg') ? '<button class="btn wide alt" data-act="bgoff">Standard-Hintergrund verwenden</button>' : ''}</section>
  <section class="card"><h2>1RM-Rechner</h2><label>Gewicht (kg)<input inputmode="decimal" id="cw"></label><label>Wiederholungen (1–12)<input inputmode="numeric" id="cr" value="5"></label><p id="cres" class="big">–</p></section>
  <section class="card"><h2>Armwrestling</h2><div class="filters row"><select id="at" aria-label="Technik" class="grow">${ARM.map(a=>`<option>${a}</option>`).join('')}</select><button class="ghost demo" id="atdemo" data-act="armdemo" aria-label="Info und Animation zur Technik">ⓘ</button></div>
    <label>Gewicht (kg)<input inputmode="decimal" id="aw"></label><label>Wiederholungen<input inputmode="numeric" id="ar"></label><label>Dauer (Min.)<input inputmode="numeric" id="ad"></label><label>Gegner / Notiz<input id="an"></label>
    <button class="btn wide" data-act="arm">Eintragen</button>
    ${logs.slice(0,15).map(a=>`<div class="row log"><div class="grow"><b>${esc(a.technique)}</b><br><span class="muted">${de(esc(a.date))}${a.kg?' · '+fmt(a.kg)+' kg':''}${a.reps?' × '+fmt(a.reps):''}${a.min?' · '+fmt(a.min)+' Min.':''}${a.note?' · '+esc(a.note):''}</span></div><button class="ghost" data-del="${esc(a.id)}" aria-label="Eintrag löschen">✕</button></div>`).join('')}</section>
  <section class="card"><h2>OneDrive</h2><p class="muted">${od.connected() ? esc(od.status.msg || 'Verbunden') : esc(od.status.msg || 'Nicht verbunden. Die Daten liegen nur auf diesem Gerät.')}</p>
    ${od.connected() ? '<button class="btn wide" data-act="sync">Jetzt abgleichen</button><button class="btn wide alt" data-act="off">Verbindung trennen</button>'
    : `<label class="col">Client-ID (siehe Anleitung)<input id="client" value="${esc(od.clientId())}" autocomplete="off" spellcheck="false"></label>
    <p class="muted">Umleitungs-URI für die Registrierung:<br><code>${esc(od.redirectUri())}</code></p><button class="btn wide" data-act="on">Mit OneDrive verbinden</button>`}</section>
  <section class="card"><h2>Outlook-Kalender</h2>
    ${od.outlookCfg()?.on ? `<p class="muted" id="olmsg">${esc(ol.status.msg || 'Aktiv. Wird beim nächsten Abgleich eingetragen.')}</p>
      <label class="chk">Trainingstage mit eintragen<input type="checkbox" id="olplan" ${od.outlookCfg().plan ? 'checked' : ''}></label>
      <button class="btn wide" data-act="olsync">Jetzt in Outlook eintragen</button>
      ${ol.status.state === 'auth' ? '<button class="btn wide" data-act="olon">Outlook-Kalender neu verbinden</button>' : ''}
      <button class="btn wide alt" data-act="oloff">Outlook-Abgleich ausschalten</button>`
    : `<p class="muted">Trägt deine Termine in einen eigenen Outlook-Kalender „NorriStrong“ ein, auf Wunsch auch die geplanten Trainingstage. Nur in diese Richtung, Änderungen in Outlook werden nicht zurückgelesen. Es wird dieselbe Microsoft-Anmeldung wie bei OneDrive genutzt.</p>
      <button class="btn wide" data-act="olon">Outlook-Kalender aktivieren</button>`}</section>
  <section class="card"><h2>Excel Export / Import</h2><p class="muted">${lastExport()}</p>
    <button class="btn wide" data-act="export">Als Excel exportieren</button>
    <label class="btn wide alt">Excel einlesen<input type="file" id="file" accept=".xlsx" hidden></label>
    <label class="btn wide alt">CSV aus der alten App einlesen<input type="file" id="oldcsv" accept=".csv" hidden></label></section>
  <p class="muted center ver">NorriStrong · Version ${VERSION}<br><span id="cachever"></span></p>`;
  caches?.keys().then(k => { const el = $('#cachever'); if (el) el.textContent = 'Zwischenspeicher: ' + (k.filter(x => x.startsWith('norristrong')).sort().at(-1) || 'keiner'); });
  view.onclick = async ev => {
    const del = ev.target.closest('[data-del]');
    if (del) { if (confirm('Eintrag löschen?')) { data.arm[del.dataset.del] = {id:del.dataset.del, deleted:true, date:iso(), updatedAt:Date.now()}; save(); keepScroll(moreView); } return; }
    const a = ev.target.closest('[data-act]')?.dataset.act;
    if (a === 'arm') { const id = uid(); data.arm[id] = {id, date:iso(), technique:$('#at').value, kg:num($('#aw').value), reps:num($('#ar').value), min:num($('#ad').value), note:$('#an').value.trim(), updatedAt:Date.now()}; save(); keepScroll(moreView); }
    if (a === 'armdemo') { const t = $('#at').value; openDemo(null, t, $('#atdemo'), ARM_VIDEOS[t]); return; }
    if (a === 'olon') { const c = $('#client'); if (c) od.setClientId(c.value); if (!od.clientId()) return alert('Bitte zuerst die Client-ID eintragen (Abschnitt OneDrive).'); od.connect(true).catch(e=>alert(e.message)); }
    if (a === 'olsync') { await ol.sync(); keepScroll(moreView); }
    if (a === 'oloff') { if (confirm('Abgleich ausschalten? Bereits eingetragene Termine bleiben in Outlook bestehen.')) { od.setOutlookCfg(null); keepScroll(moreView); } }
    if (a === 'on') { od.setClientId($('#client').value); od.connect().catch(e=>alert(e.message)); }
    if (a === 'off') { od.disconnect(); keepScroll(moreView); }
    if (a === 'sync') { await od.sync(); keepScroll(moreView); }
    if (a === 'bgoff') { localStorage.removeItem('norristrong.bg'); applyLook(); keepScroll(moreView); }
    if (a === 'export') { download(`NorriStrong_${iso()}.xlsx`, exportXlsx(data)); localStorage.setItem('norristrong.export', Date.now()); keepScroll(moreView); }
  };
  view.onchange = async ev => {
    const t = ev.target;
    if (t.id === 'at') $('#atdemo').hidden = !ARM_VIDEOS[t.value];
    if (t.id === 'olplan') { od.setOutlookCfg({...od.outlookCfg(), plan:t.checked}); ol.sync(); }
    if (t.id === 'client') od.setClientId(t.value);
    if (t.id === 'size') { localStorage.setItem('norristrong.size', t.value); applyLook(); }
    if (t.id === 'bg' && t.files[0]) { try { await setBackground(t.files[0]); applyLook(); keepScroll(moreView); } catch { alert('Das Bild konnte nicht übernommen werden.'); } }
    if (t.id === 'cycle') { s.cycle = Math.max(1, Math.round(num(t.value)||1)); s.updatedAt = Date.now(); save(); }
    if (t.id === 'round') { s.round = +t.value; s.updatedAt = Date.now(); save(); }
    if (t.id === 'cw' || t.id === 'cr') { const w = num($('#cw').value), r = Math.min(12, Math.max(1, Math.round(num($('#cr').value)||1)));
      $('#cres').textContent = w ? `1RM ≈ ${fmt(rnd(r===1 ? w : (w*(1+r/30) + w*36/(37-r))/2))} kg` : '–'; }
    if ((t.id === 'file' || t.id === 'oldcsv') && t.files[0]) {
      try {
        if (t.id === 'oldcsv') alert(`${fromCsv(await t.files[0].text())} Trainings übernommen.`);
        else { const {data:next, result:r} = await importXlsx(await t.files[0].arrayBuffer(), data); replace(next);
          alert(`Eingelesen: ${r.neu} neu, ${r.geaendert} geändert${r.behalten ? `, ${r.behalten} nicht übernommen (in der App neuer)` : ''}.`); }
        save(); moreView();
      } catch(e) { alert('Einlesen fehlgeschlagen: ' + e.message); t.value = ''; }
    }
  };
}
function exerciseView(raw){
  const id = decodeURIComponent(raw || 'new'), isNew = id.startsWith('new');
  const c = isNew ? {day: dayOf(id.split(':')[1]) ? id.split(':')[1] : DAYS[0].key, group:'arme', kind:'reps', n:3, reps:10, sec:30, kg:null, name:'', move:null} : data.custom[id];
  if (!c || c.deleted) return go('mehr');
  const back = () => history.length > 1 ? history.back() : go('mehr');
  view.innerHTML = `<header><button class="icon" data-act="back" aria-label="Zurück">‹</button><div class="grow"><small>Übung</small><h1>${isNew ? 'Neue Übung' : 'Übung bearbeiten'}</h1></div></header>
    <section class="card">
      <label class="col">Name<input id="f-name" value="${esc(c.name)}" maxlength="40" autocomplete="off" placeholder="z. B. Reverse Curl"></label>
      <label>Tag<select id="f-day">${DAYS.map(d=>`<option value="${d.key}" ${d.key===c.day?'selected':''}>${d.name}</option>`).join('')}</select></label>
      <label>Muskelgruppe<select id="f-group">${Object.entries(GROUPS).map(([k,l])=>`<option value="${k}" ${k===c.group?'selected':''}>${l}</option>`).join('')}</select></label>
      <label>Art<select id="f-kind"><option value="reps" ${c.kind==='reps'?'selected':''}>Wiederholungen</option><option value="time" ${c.kind==='time'?'selected':''}>Zeit</option></select></label>
      <label>Sätze<input id="f-n" inputmode="numeric" value="${c.n}"></label>
      <label id="r-reps" ${c.kind==='time'?'hidden':''}>Wiederholungen<input id="f-reps" inputmode="numeric" value="${fmt(c.reps)}"></label>
      <label id="r-sec" ${c.kind==='reps'?'hidden':''}>Sekunden je Satz<input id="f-sec" inputmode="numeric" value="${fmt(c.sec)}"></label>
      <label>Info-Animation<select id="f-move"><option value="">Keine</option>${Object.entries(MOVES).map(([k,m])=>`<option value="${k}" ${k===c.move?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>
      <label>Gewicht in kg (optional)<input id="f-kg" inputmode="decimal" value="${fmt(c.kg)}" placeholder="–"></label>
      <p class="muted">Alle Sätze starten mit diesen Werten. Im Training kannst du jeden Satz einzeln ändern.</p>
      <button class="btn wide" data-act="save">Speichern</button>
      ${isNew ? '' : '<button class="ghost danger" data-act="del">Übung löschen</button>'}</section>`;
  view.onchange = ev => { if (ev.target.id === 'f-kind') { $('#r-reps').hidden = ev.target.value === 'time'; $('#r-sec').hidden = ev.target.value === 'reps'; } };
  view.onclick = ev => {
    const a = ev.target.closest('[data-act]')?.dataset.act;
    if (a === 'back') return back();
    if (a === 'del') { if (confirm('Diese Übung löschen? Eingetragene Trainings bleiben erhalten.')) { data.custom[id] = {id, deleted:true, date:iso(), updatedAt:Date.now()}; save(); back(); } return; }
    if (a !== 'save') return;
    const name = $('#f-name').value.trim(), kind = $('#f-kind').value, n = Math.round(num($('#f-n').value) || 0);
    const reps = num($('#f-reps').value), sec = num($('#f-sec').value);
    if (!name) return alert('Bitte einen Namen eingeben.');
    if (n < 1 || n > 12) return alert('Sätze: bitte 1 bis 12 eintragen.');
    if (kind === 'reps' && !(reps > 0)) return alert('Bitte die Wiederholungen eintragen.');
    if (kind === 'time' && !(sec > 0)) return alert('Bitte die Sekunden eintragen.');
    const cid = isNew ? uid() : id;
    data.custom[cid] = {id:cid, name, group:$('#f-group').value, day:$('#f-day').value, kind, n, reps: kind==='reps' ? Math.round(reps) : null, sec: kind==='time' ? Math.round(sec) : null,
      kg:num($('#f-kg').value), move:$('#f-move').value || null, created:data.custom[cid]?.created ?? Date.now(), updatedAt:Date.now()};
    save(); back();
  };
}
function cycleView(){
  const s = data.settings;
  const best = name => Math.max(0, ...sessions().filter(x=>x.cycle===s.cycle).flatMap(x=>x.ex.filter(e=>e.name===name).flatMap(doneSets)).map(e1rm));
  view.innerHTML = `<header><a class="icon" href="#start" aria-label="Zurück">‹</a><div class="grow"><small>Zyklus ${+s.cycle} abschließen</small><h1>Neuer Zyklus ${s.cycle+1}</h1></div></header>
    <section class="card"><p class="muted">Neue 1RM-Werte eintragen. Der Plan beginnt wieder bei Woche 1.</p>
    ${Object.entries(LIFTS).map(([k,l])=>{const b = Math.round(best(l[0])*2)/2; return `<label>${l[0]} <span class="muted">bisher ${fmt(s.oneRm[k])}${b?', geschätzt '+fmt(b):''}</span><input inputmode="decimal" data-new="${k}" value="${fmt(s.oneRm[k])}"></label>`;}).join('')}
    <button class="btn wide" data-act="start">Zyklus ${s.cycle+1} starten</button></section>`;
  view.onchange = null;
  view.onclick = ev => {
    if (!ev.target.closest('[data-act="start"]')) return;
    const vals = [...view.querySelectorAll('[data-new]')].map(i => [i.dataset.new, num(i.value)]);
    if (vals.some(v => !v[1])) return alert('Bitte für jede Übung einen Wert eintragen.');
    Object.assign(s.oneRm, Object.fromEntries(vals)); s.cycle++; s.week = 1; s.updatedAt = Date.now(); save(); go('start');
  };
}

// ---------- Import der CSV aus der bisherigen App ----------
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
    const day = dayByName(r[T]); if (!day) throw new Error('Unbekannter Tag: '+r[T]);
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
function lastExport(){
  const t = +localStorage.getItem('norristrong.export');
  return t ? `Letzter Export: ${new Date(t).toLocaleDateString('de-DE')}.` : 'Noch nie exportiert.';
}
function download(name, blob){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}

// ---------- Navigation ----------
const textSize = () => +localStorage.getItem('norristrong.size') || 18;
function applyLook(){
  document.documentElement.style.fontSize = textSize() + 'px';
  const bg = localStorage.getItem('norristrong.bg');
  document.getElementById('backdrop').style.backgroundImage = bg ? `linear-gradient(#111113c0,#111113e6), url(${bg})` : '';
}
// Eigenes Foto verkleinern, damit es in den Gerätespeicher passt.
async function setBackground(file){
  const img = await createImageBitmap(file), f = Math.min(1, 1400/Math.max(img.width,img.height));
  const c = Object.assign(document.createElement('canvas'), {width:Math.round(img.width*f), height:Math.round(img.height*f)});
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  localStorage.setItem('norristrong.bg', c.toDataURL('image/jpeg', .75));
}
const routes = {start:startView, woche:weekView, fortschritt:progressView, mehr:moreView, zyklus:cycleView, max:maxView, historie:historyView};
function go(r){ if (location.hash === '#'+r) render(); else location.hash = r; }
function render(){
  const [r,id] = location.hash.slice(1).split('/');
  view.onclick = view.onchange = null;
  if (tm && !(r === 'training' && id === tm.sid)) killTimer();
  if (r === 'training') workoutView(id); else if (r === 'uebung') exerciseView(id); else (routes[r] || startView)();
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#'+(r === 'uebung' ? 'mehr' : routes[r] ? (['max','historie','zyklus'].includes(r) ? 'start' : r) : 'start')));
}
addEventListener('hashchange', () => { render(); scrollTo(0,0); });
addEventListener('storage', ev => { if (ev.key === 'norristrong.data.v1') location.reload(); }); // zweiter Tab hat gespeichert
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
// ---------- OneDrive-Abgleich ----------
let timer;
const syncSoon = (ms=3000) => { clearTimeout(timer); timer = setTimeout(syncNow, ms); };
async function syncNow(){
  const before = JSON.stringify(data);
  await od.sync();
  if (od.connected()) await ol.sync();
  // nur neu zeichnen, wenn Neues ankam und gerade nicht getippt wird
  if (JSON.stringify(data) !== before && !['INPUT','SELECT'].includes(document.activeElement?.tagName)) keepScroll(render);
}
ol.onStatus(() => { const el = $('#olmsg'); if (el) el.textContent = ol.status.msg; });
od.onStatus(() => { const el = $('#sync'), {state,msg} = od.status; el.hidden = !['auth','error','offline'].includes(state); el.textContent = msg; });
$('#sync').onclick = () => od.status.state === 'auth' ? od.connect() : syncNow();
onChange(() => syncSoon());
addEventListener('online', () => syncSoon(0));
document.addEventListener('visibilitychange', () => syncSoon(0));

applyLook();
await od.handleRedirect();
render();
syncNow();
