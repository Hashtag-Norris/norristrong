// Einseitiger Abgleich in einen eigenen Outlook-Kalender „NorriStrong" (Microsoft Graph).
// Zuordnung über eine Markierung am Ende des Terminhinweises: [NorriStrong:<Schlüssel>:<Prüfsumme>].
import {data} from './store.js';
import {DAYS} from './plan.js';
import {access, outlookCfg} from './onedrive.js';
const G = 'https://graph.microsoft.com/v1.0', NAME = 'NorriStrong', CALKEY = 'norristrong.outlook.cal';
const MARK = /\[NorriStrong:([^\]:]+:[^\]:]+):([0-9a-z]+)\]/;
export let status = {state:'idle', msg:''};
let notify = () => {};
export const onStatus = fn => notify = fn;
const set = (state, msg='') => { status = {state, msg}; notify(); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const wall = (date, time, addMin=0) => { const [y,m,d] = date.split('-').map(Number), [H,M] = (time || '00:00').split(':').map(Number);
  return new Date(Date.UTC(y, m-1, d, H, M + addMin)).toISOString().slice(0,19); };

async function api(path, opt = {}){
  const r = await fetch(path.startsWith('http') ? path : G + path, {...opt, headers:{Authorization:'Bearer ' + await access(), 'Content-Type':'application/json', Prefer:'outlook.body-content-type="text"', ...opt.headers}});
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Kalenderfreigabe fehlt'), {auth:true});
  if (r.status === 404 && opt.method === 'DELETE') return null;
  if (!r.ok) throw Object.assign(new Error('Outlook antwortet mit ' + r.status), {status:r.status});
  return r.status === 204 ? null : r.json();
}
async function calendarId(){
  const known = localStorage.getItem(CALKEY);
  if (known) { try { await api(`/me/calendars/${encodeURIComponent(known)}?$select=id`); return known; } catch(e) { if (e.status !== 404) throw e; } }
  let url = '/me/calendars?$select=id,name&$top=100', id = null;
  while (url && !id) { const j = await api(url); id = j.value.find(c => c.name === NAME)?.id; url = j['@odata.nextLink']; }
  if (!id) id = (await api('/me/calendars', {method:'POST', body:JSON.stringify({name:NAME, color:'lightOrange'})})).id;
  localStorage.setItem(CALKEY, id); return id;
}
// Gewünschter Stand aus den App-Daten: Schlüssel -> Terminbeschreibung
export function desired(plan){
  const out = {};
  for (const v of Object.values(data.events || {})) if (!v.deleted && v.date) out['e:' + v.id] = {date:v.date, time:v.time || '', subject:v.type + (v.title ? ': ' + v.title : ''), note:v.note || '', show:'busy'};
  if (plan) for (const p of Object.values(data.plan || {})) { const d = DAYS.find(x => x.key === p.day);
    if (!p.deleted && d && p.date) out['p:' + p.date] = {date:p.date, time:'', subject:`Training: ${d.name} – ${d.focus}`, note:'', show:'free'}; }
  return out;
}
export function payload(key, it, tz){
  const base = {subject:it.subject, isAllDay:!it.time, showAs:it.show,
    start:{dateTime:wall(it.date, it.time), timeZone:tz}, end:{dateTime: it.time ? wall(it.date, it.time, 60) : wall(it.date, '', 1440), timeZone:tz}};
  const h = hash(JSON.stringify([base, it.note]));
  return {body:{...base, body:{contentType:'text', content:(it.note ? it.note + '\n\n' : '') + `Von NorriStrong [NorriStrong:${key}:${h}]`}}, hash:h};
}
async function existing(cal){
  const out = []; let url = `/me/calendars/${encodeURIComponent(cal)}/events?$select=id,body&$top=100`;
  while (url) { const j = await api(url); for (const e of j.value) { const m = MARK.exec(e.body?.content || ''); if (m) out.push({id:e.id, key:m[1], hash:m[2]}); } url = j['@odata.nextLink']; }
  return out;
}
let running = null, again = false;
export function sync(){
  const cfg = outlookCfg();
  if (!cfg?.on) return Promise.resolve(false);
  if (running) { again = true; return running; }
  running = (async () => {
    try { do { again = false; await once(cfg); } while (again); return true; }
    catch(e) {
      if (!navigator.onLine) set('offline', 'Offline, wird später eingetragen');
      else if (e.auth) set('auth', 'Kalenderfreigabe fehlt oder ist abgelaufen. Bitte „Outlook-Kalender aktivieren“ erneut antippen.');
      else set('error', 'Fehlgeschlagen: ' + e.message);
      return false;
    } finally { running = null; }
  })();
  return running;
}
async function once(cfg){
  set('busy', 'Trage in Outlook ein …');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
  const cal = await calendarId(), want = desired(cfg.plan), from = new Date(); from.setDate(from.getDate() - 14);
  const fromIso = iso(from), have = {}, ops = {neu:0, geaendert:0, geloescht:0};
  for (const e of await existing(cal)) {
    if (have[e.key] || !(e.key in want) ) { await api(`/me/events/${encodeURIComponent(e.id)}`, {method:'DELETE'}); ops.geloescht++; continue; } // doppelt oder nicht mehr gewünscht
    have[e.key] = e;
  }
  for (const [key, it] of Object.entries(want)) {
    if (it.date < fromIso) continue; // alte Termine nicht mehr anfassen
    const {body, hash:h} = payload(key, it, tz), old = have[key];
    if (!old) { await api(`/me/calendars/${encodeURIComponent(cal)}/events`, {method:'POST', body:JSON.stringify(body)}); ops.neu++; }
    else if (old.hash !== h) { await api(`/me/events/${encodeURIComponent(old.id)}`, {method:'PATCH', body:JSON.stringify(body)}); ops.geaendert++; }
  }
  const n = ops.neu + ops.geaendert + ops.geloescht;
  set('ok', 'Outlook abgeglichen um ' + new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}) + (n ? ` (${ops.neu} neu, ${ops.geaendert} geändert, ${ops.geloescht} gelöscht)` : ''));
}
