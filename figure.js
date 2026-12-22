// 3D-Figur auf Canvas (ohne Fremdbibliothek): Gelenke per Vorwärts-/Rückwärtskinematik, Painter-Algorithmus, Verlaufsschattierung.
// Koordinaten in Metern: x = links der Figur, y = oben, z = Blickrichtung der Figur.
const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const mul = (a,k) => [a[0]*k, a[1]*k, a[2]*k], dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], len = a => Math.hypot(a[0],a[1],a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
const lerp = (a,b,t) => a + (b-a)*t, clamp = (x,a=0,b=1) => Math.min(b, Math.max(a,x));
const sm = x => { x = clamp(x); return x*x*(3-2*x); };
const ramp = (u,a,b) => sm((u-a)/(b-a));
const tri = u => .5 - .5*Math.cos(2*Math.PI*u);
const pp = u => sm(tri(u));                    // 0 → 1 → 0 mit weichen Enden
const mirror = (v,sg) => [v[0]*sg, v[1], v[2]];
const tl = (r,a,b) => add(r.N, add(mul(r.up,a), mul(r.fw,b)));   // Punkt im Rumpf-Koordinatensystem

function ik(A, T, l1, l2, pole){
  const d = sub(T,A), dist = Math.max(len(d),1e-6), dir = mul(d,1/dist);
  const c = Math.min(dist, l1+l2-.001), a = (l1*l1 - l2*l2 + c*c)/(2*c), h = Math.sqrt(Math.max(0, l1*l1 - a*a));
  let pv = sub(pole, mul(dir, dot(pole,dir))); if (len(pv) < 1e-6) pv = [0,0,1];
  return add(add(A, mul(dir,a)), mul(nrm(pv), h));
}

const feet = (w=.13, z=0) => ({fL:[w,.07,z], fR:[-w,.07,z]});
const SH = .19;                                   // halbe Schulterbreite
const arm = (r,sg) => sg > 0 ? r.SL : r.SR;
// Unterarm an fixiertem Ellbogen: Winkel be (0 = waagrecht nach vorn, + nach oben)
const forearm = (r,sg,be,dx=0,low=.30) => { const S = arm(r,sg), E = add(S,[sg*.012,-low,.02]); return add(E,[-sg*dx, Math.sin(be)*.27, Math.cos(be)*.27]); };

// Animationen (anim/<name>.mp4 und .jpg als Vorschaubild)
export const VIDEOS = {squat:'kniebeuge', frontsquat:'frontbeuge', legpress:'beinpresse', lateral:'seitliches-heben-kh', hang:'dead-hangs', ohp:'military-press', pushpress:'push-press', pushdown:'trizeps-kabelzug', curlbb:'bizeps-curl-lh', curldb:'bizeps-curl-kh', wristroll:'grip-rollen-lh', row:'vorgebeugtes-rudern', latwide:'latzug-breit', latclose:'latzug-eng', fatroll:'grip-fat-bar-rollen', barhold:'bar-holds', zercher:'zercher-squat', deadlift:'kreuzheben'};

export const MOVES = {
  squat:{ name:'Kniebeuge', h:2.3, cy:.9,
    muscles:'Oberschenkelvorderseite, Gesäß, unterer Rücken, Rumpf',
    tips:['Stange liegt auf dem oberen Rücken, Griff etwas breiter als schulterbreit.','Füße etwa schulterbreit, Fußspitzen leicht nach außen.','Knie zeigen in Richtung der Fußspitzen, Rumpf bleibt angespannt, Brust offen.','Mindestens bis die Oberschenkel waagrecht sind, dann kraftvoll aufstehen.'],
    body:u => { const p = pp(u); return {P:[0,.95-.45*p,-.22*p], th:.08+.62*p, ...feet(.17), kp:[.5,0,1]}; },
    arms:(r) => { const bc = tl(r,-.05,-.12); return {L:add(bc,[.30,0,0]), R:add(bc,[-.30,0,0]), pole:[.25,-1,-.5], props:[{t:'bar',c:bc}]}; } },
  frontsquat:{ name:'Frontbeuge', h:2.3, cy:.9,
    muscles:'Oberschenkelvorderseite, Gesäß, oberer Rücken, Rumpf',
    tips:['Stange liegt auf den vorderen Schultern, Ellbogen zeigen nach vorn und oben.','Der Oberkörper bleibt aufrechter als bei der normalen Kniebeuge.','Knie folgen den Fußspitzen, Fersen bleiben am Boden.','Tief beugen und mit gespanntem Rumpf wieder aufstehen.'],
    body:u => { const p = pp(u); return {P:[0,.95-.45*p,-.14*p], th:.02+.36*p, ...feet(.16), kp:[.5,0,1]}; },
    arms:(r) => { const bc = tl(r,.01,.11); return {L:add(bc,[.21,0,0]), R:add(bc,[-.21,0,0]), pole:[.1,.4,1], props:[{t:'bar',c:bc}]}; } },
  legpress:{ name:'Beinpresse', h:3.0, cy:.6,
    muscles:'Oberschenkelvorderseite, Gesäß, Oberschenkelrückseite',
    tips:['Rücken und Gesäß bleiben fest an der Lehne.','Füße etwa schulterbreit auf die Platte, Knie zeigen zu den Fußspitzen.','Knie am Ende nicht ganz durchdrücken.','Kontrolliert absenken, unten nicht mit dem Becken von der Lehne abheben.'],
    body:u => { const p = pp(u), dist = lerp(.50,.86,p), dir = nrm([0,.55,.83]), P = [0,.42,-.50];
      return {P, th:-.95, fL:add(add(P,mul(dir,dist)),[.17,0,0]), fR:add(add(P,mul(dir,dist)),[-.17,0,0]), kp:[.3,.6,1], toe:[0,.13,-.09]}; },
    arms:(r) => ({L:[.30,r.P[1]+.12,r.P[2]+.05], R:[-.30,r.P[1]+.12,r.P[2]+.05], pole:[.5,-1,-.3],
      props:[{t:'box',c:[0,.30,-.45],s:[.46,.12,.5],col:'#3a3d43'}, {t:'quad',pts:[[.23,.30,-.68],[-.23,.30,-.68],[-.23,1.12,-1.18],[.23,1.12,-1.18]],col:'#3a3d43'}]}),
    props:(r,u) => { const p = pp(u), dir = nrm([0,.55,.83]), c = add(add(r.P,mul(dir,lerp(.50,.86,p)+.10)),[0,0,0]), n = [0,.83,-.55];
      return [{t:'quad',pts:[add(c,[.30,0,0]),add(c,[-.30,0,0]),add(add(c,[-.30,0,0]),mul(n,.55)),add(add(c,[.30,0,0]),mul(n,.55))].map(q=>add(q,mul(n,-.20))),col:'#e8500e'}]; } },
  lateral:{ name:'Seitheben mit Kurzhanteln', h:2.3, cy:.9,
    muscles:'Seitliche Schulter',
    tips:['Ellbogen leicht gebeugt lassen, kein Schwung aus dem Rücken.','Die Arme bis etwa auf Schulterhöhe seitlich anheben.','Oben kurz halten, dann langsam absenken.'],
    body:() => ({P:[0,.95,0], th:.05, ...feet(.13)}),
    arms:(r,u) => { const al = .08 + 1.30*pp(u), mk = sg => add(arm(r,sg), [sg*Math.sin(al)*.53, -Math.cos(al)*.53, .06]);
      const L = mk(1), R = mk(-1); return {L, R, pole:[0,-1,-.2], props:[{t:'db',c:L,ax:[0,0,1]},{t:'db',c:R,ax:[0,0,1]}]}; } },
  hang:{ name:'Hängen an der Stange', h:2.6, cy:1.2,
    muscles:'Griffkraft, Unterarme, Latissimus, Schultern',
    tips:['Griff fest, Daumen umschließt die Stange.','Schultern aktiv leicht nach unten ziehen, nicht passiv in den Gelenken hängen.','Körper ruhig halten, gleichmäßig atmen.'],
    body:u => { const s = tri(u), y = 1.03 + .035*s; return {P:[0,y,0], th:0, fL:[.10,y-.88,.04+.02*s], fR:[-.10,y-.88,.04+.02*s], kp:[.2,0,1], toe:[0,-.17,.05]}; },
    arms:() => ({L:[.28,2.13,0], R:[-.28,2.13,0], pole:[.4,-.2,-1],
      props:[{t:'cap',a:[-.8,2.15,0],b:[.8,2.15,0],r:.018,col:'steel'},{t:'cap',a:[.8,0,0],b:[.8,2.15,0],r:.025,col:'dark'},{t:'cap',a:[-.8,0,0],b:[-.8,2.15,0],r:.025,col:'dark'}]}) },
  ohp:{ name:'Schulterdrücken (Military Press)', h:2.7, cy:1.1,
    muscles:'Schultern, Trizeps, oberer Brustkorb, Rumpf',
    tips:['Gesäß und Bauch anspannen, nicht ins Hohlkreuz fallen.','Stange senkrecht nach oben, Kopf kurz nach hinten, dann unter die Stange schieben.','Oben die Arme strecken und die Schultern leicht hochziehen.'],
    body:u => ({P:[0,.95,0], th:-.05*pp(u), ...feet(.14)}),
    arms:(r,u) => { const p = pp(u), bc = add(r.N,[0,.02+.545*p,.10*(1-p)]); return {L:add(bc,[.25,0,0]), R:add(bc,[-.25,0,0]), pole:[.2,-.5,.8], props:[{t:'bar',c:bc}]}; } },
  pushpress:{ name:'Push Press', h:2.7, cy:1.1,
    muscles:'Beine, Schultern, Trizeps, Rumpf',
    tips:['Kurz in die Knie gehen (Dip), Oberkörper bleibt aufrecht.','Explosiv strecken, der Beinschwung bringt die Stange in Fahrt.','Mit den Armen zu Ende drücken, bis die Arme oben gestreckt sind.','Stange am Ende über der Fußmitte, kontrolliert zurück auf die Schultern.'],
    body:u => { const dip = ramp(u,0,.16) - ramp(u,.16,.30); return {P:[0,.95-.17*dip,-.03*dip], th:.07*dip, ...feet(.15), kp:[.4,0,1]}; },
    arms:(r,u) => { const p = ramp(u,.22,.50) - ramp(u,.70,.92), bc = add(r.N,[0,.02+.545*p,.10*(1-p)]);
      return {L:add(bc,[.25,0,0]), R:add(bc,[-.25,0,0]), pole:[.2,-.5,.8], props:[{t:'bar',c:bc}]}; } },
  pushdown:{ name:'Trizepsdrücken am Kabel', h:2.7, cy:1.15,
    muscles:'Trizeps',
    tips:['Ellbogen bleiben am Körper, nur die Unterarme bewegen sich.','Unten die Arme ganz strecken und kurz anspannen.','Kontrolliert zurückkommen, Oberkörper ruhig halten.'],
    body:() => ({P:[0,.95,0], th:.12, ...feet(.14)}),
    arms:(r,u) => { const be = 1.15 - 2.65*pp(u), L = forearm(r,1,be,.07), R = forearm(r,-1,be,.07), m = mix(L,R,.5);
      return {L, R, pole:[.1,-1,-.5], props:[{t:'cap',a:[0,0,0],b:[0,2.3,0],r:0,col:'none'},{t:'line',a:[0,2.3,.32],b:m},{t:'line',a:L,b:R,w:4,col:'#e8500e'},
        {t:'cap',a:[0,0,.36],b:[0,2.3,.36],r:.03,col:'dark'},{t:'cap',a:[0,2.3,.36],b:[0,2.3,.30],r:.04,col:'steel'}]}; } },
  curlbb:{ name:'Bizeps Curl (Langhantel)', h:2.3, cy:.95,
    muscles:'Bizeps, Unterarme',
    tips:['Ellbogen bleiben am Körper, kein Schwung aus dem Rücken.','Oben kurz anspannen.','Langsam absenken und unten die Arme fast ganz strecken.'],
    body:() => ({P:[0,.95,0], th:.03, ...feet(.14)}),
    arms:(r,u) => { const be = -1.5 + 3.35*pp(u), L = forearm(r,1,be,.02), R = forearm(r,-1,be,.02); return {L, R, pole:[.1,-1,-.3], props:[{t:'bar',c:mix(L,R,.5)}]}; } },
  curldb:{ name:'Bizeps Curl (Kurzhanteln)', h:2.3, cy:.95,
    muscles:'Bizeps, Unterarme',
    tips:['Abwechselnd heben, die andere Hand bleibt unten.','Ellbogen am Körper, Handgelenke gerade.','Oben anspannen, langsam absenken.'],
    body:() => ({P:[0,.95,0], th:.03, ...feet(.14)}),
    arms:(r,u) => { const L = forearm(r,1,-1.5+3.35*pp(u),.0), R = forearm(r,-1,-1.5+3.35*pp(u+.5),.0);
      return {L, R, pole:[.1,-1,-.3], props:[{t:'db',c:L,ax:[1,0,0]},{t:'db',c:R,ax:[1,0,0]}]}; } },
  wristroll:{ name:'Handgelenk-Roller', h:2.3, cy:.85, rollR:.02,
    muscles:'Unterarme, Griffkraft',
    tips:['Arme gestreckt vor dem Körper halten, nur die Handgelenke drehen.','Das Gewicht gleichmäßig hochrollen und ebenso kontrolliert wieder ablassen.','Schultern entspannt, nicht mit dem Körper mitschwingen.'],
    body:() => ({P:[0,.95,0], th:.0, ...feet(.13)}), arms:(r,u) => wrist(r,u,.02) },
  fatroll:{ name:'Fat-Bar-Roller', h:2.3, cy:.85,
    muscles:'Unterarme, Griffkraft',
    tips:['Dicker Griff: Der Stock wird mit gespreizter Hand umfasst.','Arme gestreckt vor dem Körper, nur die Handgelenke arbeiten.','Gewicht kontrolliert aufrollen und wieder ablassen.'],
    body:() => ({P:[0,.95,0], th:.0, ...feet(.13)}), arms:(r,u) => wrist(r,u,.04) },
  row:{ name:'Vorgebeugtes Rudern', h:2.0, cy:.7,
    muscles:'Oberer und mittlerer Rücken, Latissimus, hintere Schulter, Bizeps',
    tips:['Rücken gerade, Oberkörper stark vorgeneigt, Knie leicht gebeugt.','Stange zum Bauch ziehen, Ellbogen nach hinten, Schulterblätter zusammen.','Kein Schwung aus der Hüfte, Oberkörper bleibt in der Position.','Kontrolliert ablassen, bis die Arme gestreckt sind.'],
    body:() => ({P:[0,.80,-.30], th:1.15, ...feet(.15), kp:[.3,0,1]}),
    arms:(r,u) => { const p = pp(u), mk = sg => { const S = arm(r,sg); return mix(add(S,[-sg*.04,-.55,0]), add(S,[-sg*.04,-.17,-.13]), p); };
      const L = mk(1), R = mk(-1); return {L, R, pole:[.4,.2,-1], props:[{t:'bar',c:mix(L,R,.5)}]}; } },
  latwide:{ name:'Latzug breit', h:2.9, cy:1.2, ...lat(.22,.12,1.2),
    muscles:'Latissimus, Bizeps, hintere Schulter',
    tips:['Brust raus, leicht zurücklehnen, Oberschenkel unter dem Polster fixieren.','Stange zur oberen Brust ziehen, Ellbogen zeigen nach unten.','Nicht mit Schwung arbeiten, oben die Schultern nicht hochziehen.'] },
  latclose:{ name:'Latzug eng', h:2.9, cy:1.2, ...lat(.09,.08,.25),
    muscles:'Latissimus, Bizeps, unterer Rücken',
    tips:['Enger Griff, Ellbogen führen nah am Körper nach unten.','Brust raus, Schulterblätter zusammen- und nach unten ziehen.','Kontrolliert nach oben lassen, bis die Arme gestreckt sind.'] },
  barhold:{ name:'Stange halten', h:2.3, cy:.9,
    muscles:'Griffkraft, Unterarme, Trapez, Rumpf',
    tips:['Aufrecht stehen, Schultern zurück und nach unten.','Stange fest greifen und die Zeit halten.','Gleichmäßig atmen, Rumpf angespannt, nicht ins Hohlkreuz fallen.'],
    body:u => ({P:[0,.95+.004*Math.sin(2*Math.PI*u),0], th:0, ...feet(.12)}),
    arms:(r,u) => { const y = -.55 + .012*tri(u), L = add(r.SL,[.12,y,.03]), R = add(r.SR,[-.12,y,.03]); return {L, R, pole:[.2,-1,-.3], props:[{t:'bar',c:mix(L,R,.5)}]}; } },
  zercher:{ name:'Zercher Kniebeuge', h:2.3, cy:.9,
    muscles:'Oberschenkel, Gesäß, Rumpf, Bizeps, oberer Rücken',
    tips:['Stange liegt in den Ellbogenbeugen, Hände vor der Brust verschränken.','Rumpf aufrecht und gespannt, tief beugen.','Ein Handtuch oder Polster an der Stange schont die Ellbogen.'],
    body:u => { const p = pp(u); return {P:[0,.95-.45*p,-.12*p], th:.05+.45*p, ...feet(.17), kp:[.5,0,1]}; },
    arms:(r) => { const h = tl(r,-.20,.29); return {L:add(h,[.04,0,0]), R:add(h,[-.04,0,0]), pole:[.3,-.8,.4], props:[]}; },
    props:(r) => { const m = mix(r.EL,r.ER,.5); return [{t:'bar',c:add(m,[0,.035,.035])}]; } },
  deadlift:{ name:'Kreuzheben', h:2.2, cy:.8,
    muscles:'Gesäß, Oberschenkelrückseite, unterer Rücken, Griffkraft',
    tips:['Stange über der Fußmitte, Rücken gerade, Spannung aufbauen.','Mit den Beinen in den Boden drücken, Hüfte und Schultern steigen gleichzeitig.','Stange bleibt eng am Körper.','Oben die Hüfte strecken, aber nicht ins Hohlkreuz überstrecken.'],
    body:u => { const p = sm(pp(u)), th = lerp(1.05,0,p), by = lerp(.225,.80,p);
      return {P:[0,by+.55-.52*Math.cos(th), -.52*Math.sin(th)], th, hp:-.25*(1-p), ...feet(.12), kp:[.3,0,1]}; },
    arms:(r,u) => { const p = sm(pp(u)), by = lerp(.225,.80,p), bc = [0,by,0]; return {L:add(bc,[.27,0,0]), R:add(bc,[-.27,0,0]), pole:[.2,-.5,-1], props:[{t:'bar',c:bc}]}; } },
};
function wrist(r,u,rad){
  const p = pp(u), y = r.N[1]-.04, z = r.N[2]+.50, L = [.12,y,z], R = [-.12,y,z], c = [0,y,z], a = Math.PI*6*p, wy = lerp(y-1.05,y-.12,p);
  return {L, R, pole:[0,-1,-.1], props:[{t:'cap',a:[.22,y,z],b:[-.22,y,z],r:rad,col:'steel'},
    {t:'line',a:add(c,[0,Math.sin(a)*(rad+.025),Math.cos(a)*(rad+.025)]),b:c,w:3,col:'#e8500e'},
    {t:'line',a:c,b:[0,wy,z],w:2}, {t:'disc',c:[0,wy-.05,z],ax:[0,0,1],r:.11,th:.04,col:'#e8500e'}]};
}
function lat(top,bot,half){
  return {
    body:() => ({P:[0,.46,-.12], th:-.18, fL:[.16,.07,.34], fR:[-.16,.07,.34], kp:[.2,.6,1]}),
    arms:(r,u) => { const p = pp(u), mk = sg => { const S = arm(r,sg); return mix(add(S,[sg*top,.50,.06]), add(S,[sg*bot,-.08,.10]), p); };
      const L = mk(1), R = mk(-1), m = mix(L,R,.5);
      return {L, R, pole:[.5,-1,-.4], props:[{t:'bar',c:m,len:half*2,plates:false},{t:'line',a:[0,2.45,-.05],b:add(m,[half,0,0])},{t:'line',a:[0,2.45,-.05],b:add(m,[-half,0,0])},
        {t:'cap',a:[0,0,-.45],b:[0,2.45,-.45],r:.03,col:'dark'},{t:'cap',a:[0,2.45,-.45],b:[0,2.45,-.05],r:.03,col:'dark'},
        {t:'box',c:[0,.40,-.12],s:[.38,.07,.40],col:'#3a3d43'},{t:'box',c:[0,.64,.24],s:[.40,.09,.22],col:'#e8500e'}]}; } };
}
export const MOVE_BY_NAME = {'Kniebeuge':'squat','Frontbeuge':'frontsquat','Beinpresse':'legpress','Seitliches Heben KH':'lateral','Dead Hangs':'hang','Military Press':'ohp','Push Press':'pushpress',
  'Trizeps Kabelzug':'pushdown','Bizeps Curl LH':'curlbb','Bizeps Curl KH':'curldb','Grip Rollen LH':'wristroll','Vorgebeugtes Rudern':'row','Latzug breit':'latwide','Latzug eng':'latclose',
  'Grip Fat Bar Rollen':'fatroll','Bar Holds':'barhold','Zercher Squat':'zercher','Kreuzheben':'deadlift'};

function solve(mv,u){
  const b = mv.body(u), th = b.th || 0, P = b.P, up = [0,Math.cos(th),Math.sin(th)], fw = [0,-Math.sin(th),Math.cos(th)], N = add(P,mul(up,.52));
  const r = {P, th, up, fw, N, SL:add(N,[SH,0,0]), SR:add(N,[-SH,0,0]), HL:add(P,[.10,0,0]), HR:add(P,[-.10,0,0])};
  const phi = th*.6 + (b.hp || 0), hd = [0,Math.cos(phi),Math.sin(phi)];
  r.hd = hd; r.hf = [0,-Math.sin(phi),Math.cos(phi)]; r.head = add(N,mul(hd,.27)); r.neck = add(N,mul(hd,.07));
  const kp = b.kp || [.3,0,1], toe = b.toe || [0,-.055,.16];
  r.fL = b.fL; r.fR = b.fR; r.toe = toe;
  r.KL = ik(r.HL,b.fL,.45,.45,kp); r.KR = ik(r.HR,b.fR,.45,.45,mirror(kp,-1));
  const a = mv.arms ? mv.arms(r,u) : {L:add(r.SL,[.08,-.55,0]), R:add(r.SR,[-.08,-.55,0]), pole:[0,-1,-.2], props:[]};
  r.hL = a.L; r.hR = a.R;
  r.EL = ik(r.SL,a.L,.30,.27,a.pole); r.ER = ik(r.SR,a.R,.30,.27,mirror(a.pole,-1));
  r.props = [...(a.props || []), ...(mv.props ? mv.props(r,u) : [])];
  return r;
}

const COL = {skin:['#f2cfb0','#d6a67f','#8f6143'], steel:['#e6e8ec','#9aa0a8','#4b4f57'], dark:['#6a6d75','#3a3d43','#1d1f23'], skin2:['#e8b894','#c48d68','#7d5238'], hair:['#7a5538','#4a3220','#24170d'], shirt:['#8a97b5','#4c5878','#262d44'], shorts:['#6a6e78','#3a3d45','#1b1c20'], shoe:['#ffffff','#dfe2e7','#9297a2'], sole:['#4a4d55','#2b2d33','#141518'], orange:['#ff8a55','#e8500e','#8a2f08']};
export function poseAt(key,u){ return solve(MOVES[key],u); }

export function createFigure(canvas, opts = {}){
  const ctx = canvas.getContext('2d');
  const st = {key:opts.move, u:opts.u ?? 0, yaw:opts.yaw ?? .6, pit:opts.pitch ?? .2, playing:opts.playing !== false, speed:1, raf:0, last:0, dpr:1, W:0, H:0};
  function size(){
    const dpr = Math.min(2.5, window.devicePixelRatio || 1), w = canvas.clientWidth || 320, h = canvas.clientHeight || 320;
    st.dpr = dpr; st.W = w; st.H = h; canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
  }
  function frame(){
    const mv = MOVES[st.key]; if (!mv) return;
    const {W,H} = st, r = solve(mv, st.u), D = 6, ppm = H/((mv.h || 2.3)*.9), F = D*ppm, ty = mv.cy ?? .9, tz = mv.cz ?? 0;
    const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pit), sp = Math.sin(st.pit);
    const P3 = p => { const x = p[0], y = p[1]-ty, z = p[2]-tz, x1 = x*cy + z*sy, z1 = -x*sy + z*cy, y2 = y*cp - z1*sp, z2 = y*sp + z1*cp, s = F/(D - z2); return [W/2 + x1*s, H/2 - y2*s, z2, s]; };
    ctx.setTransform(st.dpr,0,0,st.dpr,0,0); ctx.clearRect(0,0,W,H);
    // Boden
    const ring = (rad,n=48) => Array.from({length:n}, (_,i) => P3([Math.cos(i/n*6.2832)*rad, 0, Math.sin(i/n*6.2832)*rad]));
    const poly = (pts,fill,stroke) => { ctx.beginPath(); pts.forEach((p,i) => i ? ctx.lineTo(p[0],p[1]) : ctx.moveTo(p[0],p[1])); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };
    poly(ring(1.25),'rgba(255,255,255,.06)','rgba(255,255,255,.16)'); poly(ring(.65),null,'rgba(255,255,255,.10)');
    [[-1.25,0,1.25,0],[0,-1.25,0,1.25]].forEach(([a,b,c,d]) => { const p = P3([a,0,b]), q = P3([c,0,d]); ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.stroke(); });
    const sc = [r.P[0], 0, r.P[2]]; poly(Array.from({length:32}, (_,i) => P3([sc[0]+Math.cos(i/32*6.2832)*.42, 0, sc[2]+Math.sin(i/32*6.2832)*.42])),'rgba(0,0,0,.35)');
    // Bauteile sammeln, nach Tiefe sortieren
    const items = [], pal = c => COL[c] || COL.skin;
    const cap = (a,b,rad,col='skin',zb=0) => { const pa = P3(a), pb = P3(b); items.push({z:(pa[2]+pb[2])/2+zb, fn:() => capsule(pa,pb,rad*(pa[3]+pb[3]),pal(col))}); };
    const ball = (c,rad,col='skin') => { const p = P3(c); items.push({z:p[2], fn:() => sphere(p,rad*p[3],pal(col))}); };
    const line = (a,b,w=2,col='rgba(230,230,235,.8)') => { const pa = P3(a), pb = P3(b); items.push({z:(pa[2]+pb[2])/2, fn:() => { ctx.beginPath(); ctx.moveTo(pa[0],pa[1]); ctx.lineTo(pb[0],pb[1]); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke(); }}); };
    const disc = (c,ax,rad,th,col) => { const a = nrm(ax), e1 = nrm(cross(a, Math.abs(a[1]) < .9 ? [0,1,0] : [1,0,0])), e2 = cross(a,e1), pc = P3(c), n = 28,
        ring2 = off => Array.from({length:n}, (_,i) => { const t = i/n*6.2832; return P3(add(add(c,mul(a,off)), add(mul(e1,Math.cos(t)*rad), mul(e2,Math.sin(t)*rad)))); });
      items.push({z:pc[2], fn:() => { const f = ring2(th/2), k = ring2(-th/2),  cols = pal(col === 'dark' ? 'dark' : 'orange');
        const faceFront = P3(add(c,mul(a,1)))[2] > P3(add(c,mul(a,-1)))[2], front = faceFront ? f : k, back = faceFront ? k : f;
        poly(back, cols[2]); for (let i = 0; i < n; i++) { const j = (i+1)%n; poly([back[i],back[j],front[j],front[i]], i < n/2 ? cols[2] : cols[1]); }
        poly(front, col === 'dark' ? '#2c2e33' : (col.startsWith('#') ? col : cols[1]), 'rgba(0,0,0,.45)'); }});
    };
    const box = (c,s,col) => { const hx = s[0]/2, hy = s[1]/2, hz = s[2]/2, V = [], faces = [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]];
      for (let i = 0; i < 8; i++) V.push(add(c,[i&1 ? hx : -hx, i&2 ? hy : -hy, i&4 ? hz : -hz]));
      const pv = V.map(P3); items.push({z:P3(c)[2], fn:() => faces.map(f => ({f, z:f.reduce((a,i) => a + pv[i][2],0)/4})).sort((a,b) => a.z-b.z).forEach(({f},k) => poly(f.map(i => pv[i]), shade(col, .62 + .12*((f[0]+f[2])%4)), 'rgba(0,0,0,.4)')) }); };
    const quad = (pts,col) => { const pv = pts.map(P3); items.push({z:pv.reduce((a,p) => a + p[2],0)/4, fn:() => poly(pv, shade(col,.85), 'rgba(0,0,0,.4)')}); };
    function shade(hex,k){ const n = parseInt(hex.slice(1),16); return `rgb(${Math.round((n>>16&255)*k)},${Math.round((n>>8&255)*k)},${Math.round((n&255)*k)})`; }
    function capsule(pa,pb,wd,c){
      const w = Math.max(2,wd*2), dx = pb[0]-pa[0], dy = pb[1]-pa[1], l = Math.hypot(dx,dy) || 1; let nx = -dy/l, ny = dx/l; if (nx*-.5 + ny*-.8 < 0) { nx = -nx; ny = -ny; }
      const mx = (pa[0]+pb[0])/2, my = (pa[1]+pb[1])/2, g = ctx.createLinearGradient(mx+nx*w/2,my+ny*w/2,mx-nx*w/2,my-ny*w/2);
      g.addColorStop(0,c[0]); g.addColorStop(.45,c[1]); g.addColorStop(1,c[2]);
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(pa[0],pa[1]); ctx.lineTo(pb[0],pb[1]); ctx.strokeStyle = 'rgba(8,8,10,.85)'; ctx.lineWidth = w+2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pa[0],pa[1]); ctx.lineTo(pb[0],pb[1]); ctx.strokeStyle = g; ctx.lineWidth = w; ctx.stroke();
    }
    function sphere(p,rad,c){ const R = Math.max(1.5,rad), g = ctx.createRadialGradient(p[0]-R*.35,p[1]-R*.4,R*.1,p[0],p[1],R); g.addColorStop(0,c[0]); g.addColorStop(.55,c[1]); g.addColorStop(1,c[2]);
      ctx.beginPath(); ctx.arc(p[0],p[1],R,0,6.2832); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(8,8,10,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    // Körper: Hose, Shirt, Haut, Schuhe
    const m3 = (a,b,t) => mix(a,b,t), U = r.up, X = [1,0,0];
    cap(r.HL,r.HR,.08,'shorts'); cap(add(r.P,mul(U,-.02)),add(r.P,mul(U,.13)),.115,'shorts');
    cap(add(r.P,mul(U,.10)),add(r.P,mul(U,.27)),.10,'shirt'); cap(add(r.P,mul(U,.25)),add(r.N,mul(U,-.11)),.135,'shirt');
    cap(r.SL,r.SR,.056,'shirt'); ball(r.SL,.062,'shirt'); ball(r.SR,.062,'shirt');
    [[r.HL,r.KL,r.fL],[r.HR,r.KR,r.fR]].forEach(([H,K,F]) => { const Hm = m3(H,K,.52), Km = m3(K,F,.38);
      cap(H,Hm,.078,'shorts'); cap(Hm,K,.062); ball(Hm,.072,'shorts'); cap(K,Km,.054); cap(Km,F,.040); });
    [[r.fL,1],[r.fR,-1]].forEach(([f,sg]) => { const heel = sub(add(f,[0,-.035,0]),mul(r.toe,.35)), tip = add(f,[sg*.015,r.toe[1],r.toe[2]]);
      cap(heel,tip,.05,'shoe'); cap(add(heel,[0,-.03,0]),add(tip,[0,-.03,0]),.026,'sole'); });
    [[r.SL,r.EL,r.hL],[r.SR,r.ER,r.hR]].forEach(([S,E,Hd]) => { const Sm = m3(S,E,.6);
      cap(S,Sm,.05,'shirt'); ball(Sm,.052,'shirt'); cap(Sm,E,.04); const Fm = m3(E,Hd,.35); cap(E,Fm,.040); cap(Fm,Hd,.031);
      const dir = nrm(sub(Hd,E)); cap(Hd,add(Hd,mul(dir,.06)),.032); });
    cap(add(r.N,mul(r.hd,.0)),sub(r.head,mul(r.hd,.07)),.042,'skin',-.05);
    ball(r.head,.108);
    ball(add(r.head,add(mul(r.hd,.045),mul(r.hf,-.03))),.109,'hair');                 // Haare
    cap(add(r.head,add(mul(r.hd,.01),mul(r.hf,-.07))),add(r.head,add(mul(r.hd,-.045),mul(r.hf,-.06))),.074,'hair');
    ball(add(r.head,add(mul(r.hf,.1),mul(r.hd,-.005))),.013,'skin2');                                          // Nase
    [.034,-.034].forEach(x => ball(add(add(r.head,add(mul(r.hf,.09),mul(r.hd,.022))),[x,0,0]),.009,'dark'));
    // Geräte
    r.props.forEach(o => {
      if (o.t === 'bar') { const half = (o.len || 2.0)/2, ax = o.ax || [1,0,0]; cap(sub(o.c,mul(ax,half)),add(o.c,mul(ax,half)),.014,'steel');
        if (o.plates !== false) [-1,1].forEach(sg => { disc(add(o.c,mul(ax,sg*.58)),ax,.225,.04,'orange'); disc(add(o.c,mul(ax,sg*.64)),ax,.17,.035,'dark'); }); }
      else if (o.t === 'db') { const ax = o.ax; cap(sub(o.c,mul(ax,.07)),add(o.c,mul(ax,.07)),.014,'steel'); [-1,1].forEach(sg => disc(add(o.c,mul(ax,sg*.10)),ax,.065,.05,'dark')); }
      else if (o.t === 'cap') { if (o.col !== 'none') cap(o.a,o.b,o.r,o.col); }
      else if (o.t === 'line') line(o.a,o.b,o.w,o.col);
      else if (o.t === 'disc') disc(o.c,o.ax,o.r,o.th,o.col);
      else if (o.t === 'box') box(o.c,o.s,o.col);
      else if (o.t === 'quad') quad(o.pts,o.col);
    });
    items.sort((a,b) => a.z - b.z).forEach(i => i.fn());
  }
  function loop(t){
    if (st.playing) { st.u = (st.u + (t - st.last)/1000 * st.speed / 3.6) % 1; }
    st.last = t; frame(); st.raf = requestAnimationFrame(loop);
  }
  const api = {
    state:st, draw:frame, resize(){ size(); frame(); },
    set(o){ Object.assign(st,o); frame(); },
    play(on){ st.playing = on; },
    start(){ size(); st.last = performance.now(); st.raf = requestAnimationFrame(loop); },
    stop(){ cancelAnimationFrame(st.raf); },
  };
  // Ziehen dreht die Ansicht
  let drag = null;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => { drag = {x:e.clientX, y:e.clientY}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; st.yaw -= (e.clientX-drag.x)*.01; st.pit = clamp(st.pit + (e.clientY-drag.y)*.006, .02, .75); drag = {x:e.clientX, y:e.clientY}; if (!st.playing) frame(); });
  const end = () => drag = null; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  size(); return api;
}
