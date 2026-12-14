// Aufbau der Austauschdatei und Zusammenführen beim Einlesen.
import {DAYS, LIFTS, dayByName} from './plan.js';
import {writeXlsx, readXlsx} from './xlsx.js';
import {uid} from './store.js';

const TRAINING = ['Datum','Wochentag','Tag','Zyklus','Woche','Übung','Satz','Wdh','kg','Sekunden','Erledigt','Volumen','Soll_Wdh','Soll_kg','Prozent','Gruppe','ID','Geändert'];
const ARM = ['Datum','Technik','kg','Wdh','Minuten','Notiz','ID','Geändert'];

export function exportXlsx(data){
  const training = [TRAINING];
  Object.values(data.sessions).filter(s => !s.deleted && s.ex.some(e => e.sets.some(x => x.done)))
    .sort((a,b) => a.date.localeCompare(b.date)).forEach(s => s.ex.forEach(e => e.sets.forEach((x,i) => {
      const r = training.length + 1;
      training.push([{date:s.date}, new Date(s.date+'T12:00').toLocaleDateString('de-DE',{weekday:'long'}), DAYS.find(d=>d.key===s.day)?.name ?? s.day, s.cycle, s.week, e.name, i+1, x.reps, x.kg, x.sec, x.done?'ja':'nein',
        {f:`IF(K${r}="ja",N(H${r})*N(I${r}),0)`, v: x.done ? (x.reps||0)*(x.kg||0) : 0}, x.pReps, x.pKg, x.pct, e.group, s.id, s.updatedAt]);
    })));
  const st = data.settings;
  const settings = [['Einstellung','Wert'], ...Object.entries(LIFTS).map(([k,l]) => ['1RM '+l[0], st.oneRm[k]]),
    ['Zyklus',st.cycle], ['Woche',st.week], ['Runden auf',st.round], ['Geändert',st.updatedAt]];
  const arm = [ARM, ...Object.values(data.arm).filter(a=>!a.deleted).map(a => [{date:a.date}, a.technique, a.kg, a.reps, a.min, a.note, a.id, a.updatedAt])];
  const gone = [['Art','ID','Datum','Geändert'], ...['sessions','arm'].flatMap(kind => Object.values(data[kind]).filter(v=>v.deleted).map(v => [kind, v.id, {date:v.date}, v.updatedAt]))];
  return writeXlsx([{name:'Training',rows:training}, {name:'Einstellungen',rows:settings}, {name:'Armwrestling',rows:arm}, {name:'Gelöscht',rows:gone}]);
}

const num = v => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',','.')); if (!Number.isFinite(n) || n < 0) throw new Error(`Keine gültige Zahl: "${v}"`); return n; };
function date(v){
  if (typeof v === 'number') return new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10);
  let m = String(v ?? '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  throw new Error(`Kein gültiges Datum: "${v}"`);
}
// Zeilen als Objekte; Spalten werden über die Überschrift gefunden, die Reihenfolge ist egal.
function table(sheets, name, needed){
  const [head, ...rows] = sheets[name] || [];
  if (!head) throw new Error(`Blatt "${name}" fehlt.`);
  needed.forEach(n => { if (!head.includes(n)) throw new Error(`Spalte "${n}" fehlt im Blatt "${name}".`); });
  return rows.map((r,i) => ({line:i+2, ...Object.fromEntries(head.map((h,c) => [h, r[c] ?? null]))})).filter(o => needed.some(n => o[n] != null && o[n] !== ''));
}
const at = (name, o, fn) => { try { return fn(); } catch(e) { throw new Error(`Blatt ${name}, Zeile ${o.line}: ${e.message}`); } };
const content = v => JSON.stringify({...v, updatedAt:0}, (k,val) => val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val);

// Liest erst alles vollständig; bei einem Fehler bleibt der Bestand unverändert.
export async function importXlsx(buffer, data){
  const sheets = await readXlsx(buffer);
  const found = {}, byKey = {};
  table(sheets,'Training',['Datum','Tag','Zyklus','Woche','Übung']).forEach(o => at('Training', o, () => {
    const d = date(o.Datum), day = dayByName(o.Tag);
    if (!day) throw new Error(`Unbekannter Tag: "${o.Tag}"`);
    const cycle = num(o.Zyklus), week = num(o.Woche);
    if (!cycle || !week) throw new Error('Zyklus oder Woche fehlt.');
    const key = [d, day.key, cycle, week].join('|');
    // Von Hand ergänzte Zeilen ohne ID gehören zum Training mit gleichem Datum, Tag, Zyklus und Woche.
    const id = o.ID || byKey[key] || Object.values(data.sessions).find(s => !s.deleted && [s.date,s.day,s.cycle,s.week].join('|') === key)?.id || uid();
    byKey[key] = id;
    const s = found[id] ||= {id, date:d, day:day.key, cycle, week, updatedAt:num(o['Geändert']) ?? 0, ex:[]};
    const name = String(o['Übung']).trim(), set = num(o.Satz);
    const plan = day.ex.find(x => x.name === name);
    let e = s.ex.at(-1);
    if (!e || e.name !== name || (set === 1 && e.sets.length)) s.ex.push(e = {name, group:o.Gruppe || plan?.group || 'arme', sets:[]});
    e.sets.push({kg:num(o.kg), reps:num(o.Wdh), sec:num(o.Sekunden), pct:num(o.Prozent), pReps:num(o.Soll_Wdh), pKg:num(o.Soll_kg), done:String(o.Erledigt).trim().toLowerCase() === 'ja'});
  }));
  const arm = {};
  if (sheets.Armwrestling) table(sheets,'Armwrestling',['Datum','Technik']).forEach(o => at('Armwrestling', o, () => {
    const id = o.ID || uid();
    arm[id] = {id, date:date(o.Datum), technique:String(o.Technik), kg:num(o.kg), reps:num(o.Wdh), min:num(o.Minuten), note:String(o.Notiz ?? ''), updatedAt:num(o['Geändert']) ?? Date.now()};
  }));
  if (sheets['Gelöscht']) table(sheets,'Gelöscht',['Art','ID']).forEach(o => at('Gelöscht', o, () => {
    (o.Art === 'arm' ? arm : found)[o.ID] = {id:o.ID, deleted:true, date:date(o.Datum), updatedAt:num(o['Geändert']) ?? 0};
  }));
  const next = structuredClone(data), result = {neu:0, geaendert:0, behalten:0};
  // Neuerer Stand gewinnt. Bei gleichem Zeitstempel und anderem Inhalt wurde in Excel bearbeitet.
  for (const [kind, incoming] of [['sessions',found], ['arm',arm]]) for (const [id,v] of Object.entries(incoming)) {
    const old = next[kind][id];
    if (!old) { next[kind][id] = v; if (!v.deleted) result.neu++; }
    else if (content(old) !== content(v)) {
      if (v.updatedAt >= old.updatedAt) { next[kind][id] = v; result.geaendert++; } else result.behalten++;
    }
  }
  if (sheets.Einstellungen) {
    const map = Object.fromEntries(table(sheets,'Einstellungen',['Einstellung']).map(o => [o.Einstellung, o.Wert]));
    const st = next.settings, ts = num(map['Geändert']) ?? 0;
    if (ts >= st.updatedAt) {
      for (const [k,l] of Object.entries(LIFTS)) st.oneRm[k] = num(map['1RM '+l[0]]) || st.oneRm[k];
      st.cycle = num(map.Zyklus) || st.cycle; st.week = Math.min(8, num(map.Woche) || st.week); st.round = num(map['Runden auf']) || st.round; st.updatedAt = ts;
    }
  }
  return {data:next, result};
}
