// Trainingsplan aus "Trainingsplan_Zyklus_014.xlsx". Hier kann der Plan angepasst werden.
export const WEEK_PCT = {1:75, 2:77.5, 3:80, 4:60, 5:82.5, 6:85, 7:90, 8:100};
export const LIFTS = {kniebeuge:['Kniebeuge',103], frontbeuge:['Frontbeuge',62], kreuzheben:['Kreuzheben',134], pushpress:['Push Press',62], militarypress:['Military Press',41]};
export const EVENT_TYPES = ['Sparring','Wettkampf','Sonstiges'];
export const GROUPS = {beine:'Beine', ruecken:'Rücken', druck:'Drücken', arme:'Arme', griff:'Griff', schulter:'Schultern'};
const STEPS = [[10,20],[8,40],[5,60],[3,80],[1,100]];
const pyr = (name, group, lift, n=[1,1,1,1,1]) => ({name, group, lift, sets: STEPS.flatMap(([reps,pct],i) => Array.from({length:n[i]}, () => ({reps,pct})))});
const std = (name, group, count, reps=null, sec=null) => ({name, group, sets: Array.from({length:count}, () => ({reps, sec}))});
export const DAYS = [
  {key:'dienstag', name:'Tag 1', alt:'Dienstag', focus:'Kniebeuge + Frontbeuge', ex:[
    pyr('Kniebeuge','beine','kniebeuge'), pyr('Frontbeuge','beine','frontbeuge',[1,1,1,4,4]),
    std('Beinpresse','beine',4,10), std('Seitliches Heben KH','schulter',3,15), std('Dead Hangs','griff',3,null,30)]},
  {key:'mittwoch', name:'Tag 2', alt:'Mittwoch', focus:'Military + Push Press', ex:[
    pyr('Military Press','druck','militarypress'), pyr('Push Press','druck','pushpress'),
    std('Trizeps Kabelzug','arme',4,12), std('Bizeps Curl LH','arme',3,8), std('Bizeps Curl KH','arme',3,12), std('Grip Rollen LH','griff',4)]},
  {key:'donnerstag', name:'Tag 3', alt:'Donnerstag', focus:'Rücken + Griff', ex:[
    std('Vorgebeugtes Rudern','ruecken',5,5), std('Latzug breit','ruecken',4,10), std('Latzug eng','ruecken',4,10),
    std('Grip Fat Bar Rollen','griff',4), std('Bar Holds','griff',4,null,40)]},
  {key:'freitag', name:'Tag 4', alt:'Freitag', focus:'Frontbeuge + Arme', ex:[
    pyr('Frontbeuge','beine','frontbeuge',[1,1,1,1,4]), std('Zercher Squat','beine',4,6),
    std('Bizeps Curl LH','arme',4,8), std('Bizeps Curl KH','arme',3,12), std('Grip Rollen LH','griff',3), std('Bar Holds','griff',3,null,30)]},
  {key:'sonntag', name:'Tag 5', alt:'Sonntag', focus:'Kreuzheben', ex:[
    pyr('Kreuzheben','ruecken','kreuzheben'), std('Zercher Squat','beine',3,5), std('Beinpresse','beine',4,12),
    std('Bar Holds','griff',3,null,30), std('Dead Hangs','griff',3,null,30)]},
];
// 'alt' ist der frühere Wochentagsname, damit ältere Dateien weiter eingelesen werden können.
export const dayByName = n => DAYS.find(d => d.name === String(n).trim() || d.alt === String(n).trim());
