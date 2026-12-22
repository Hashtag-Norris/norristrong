import {LIFTS} from './plan.js';
const KEY = 'norristrong.data.v1';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
export const fresh = () => ({version:1, settings:{oneRm:Object.fromEntries(Object.entries(LIFTS).map(([k,v])=>[k,v[1]])), week:1, cycle:1, round:0.5, updatedAt:0}, sessions:{}, arm:{}, custom:{}, plan:{}, events:{}});
export let data = load();
function load(){
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  try { return normalize(JSON.parse(raw)); }
  catch { localStorage.setItem(KEY+'.defekt', raw); return fresh(); } // nichts still überschreiben
}
export function normalize(d){
  if (!d || d.version !== 1 || !d.settings || !d.sessions) throw new Error('Unbekanntes Datenformat');
  const f = fresh();
  return {version:1, settings:{...f.settings, ...d.settings, oneRm:{...f.settings.oneRm, ...d.settings.oneRm}}, sessions:d.sessions, arm:d.arm||{}, custom:d.custom||{}, plan:d.plan||{}, events:d.events||{}};
}
export function persist(){ localStorage.setItem(KEY, JSON.stringify(data)); }
const listeners = [];
export const onChange = fn => listeners.push(fn);
export function save(){ persist(); listeners.forEach(f=>f()); }
// Zusammenführen zweier Stände: je Eintrag gewinnt die neuere Änderung; Löschungen bleiben als Markierung erhalten.
export function merge(a, b){
  const pick = (x={}, y={}) => { const out = {...x}; for (const [id,v] of Object.entries(y)) if (!out[id] || v.updatedAt > out[id].updatedAt) out[id] = v; return out; };
  return {version:1, settings: b.settings.updatedAt > a.settings.updatedAt ? b.settings : a.settings, sessions: pick(a.sessions,b.sessions), arm: pick(a.arm,b.arm), custom: pick(a.custom,b.custom), plan: pick(a.plan,b.plan), events: pick(a.events,b.events)};
}
// Das Einstellungs-Objekt bleibt dasselbe, damit offene Ansichten nach einem Abgleich nicht ins Leere schreiben.
export function replace(d){ const settings = Object.assign(data.settings, d.settings); data = {...d, settings}; persist(); }
