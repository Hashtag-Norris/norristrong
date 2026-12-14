// OneDrive-Abgleich über Microsoft Graph (Anmeldung mit PKCE, ohne Fremdbibliothek).
// Die App darf nur ihren eigenen Ordner sehen (Apps/<App-Name>).
import {CLIENT_ID} from './config.js';
import {data, merge, replace, normalize} from './store.js';
const AUTH = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const SCOPE = 'Files.ReadWrite.AppFolder offline_access';
const FILE = 'https://graph.microsoft.com/v1.0/me/drive/special/approot:/norristrong.json';
const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/,'');
const tok = () => { try { return JSON.parse(localStorage.getItem('ns.token')) || null; } catch { return null; } };
export const clientId = () => CLIENT_ID || localStorage.getItem('ns.client') || '';
export const setClientId = v => localStorage.setItem('ns.client', v.trim());
export const connected = () => !!tok();
export const disconnect = () => localStorage.removeItem('ns.token');
export let status = {state:'idle', msg:''};
let notify = () => {};
export const onStatus = fn => notify = fn;
const set = (state,msg='') => { status = {state,msg}; notify(); };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

export async function connect(){
  if (!clientId()) throw new Error('Bitte zuerst die Client-ID eintragen.');
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const state = b64(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem('ns.pkce', JSON.stringify({verifier,state}));
  const q = new URLSearchParams({client_id:clientId(), response_type:'code', redirect_uri:redirectUri(), scope:SCOPE, state,
    code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))), code_challenge_method:'S256'});
  location.assign(`${AUTH}/authorize?${q}`);
}
async function token(body){
  const r = await fetch(`${AUTH}/token`, {method:'POST', body:new URLSearchParams({client_id:clientId(), scope:SCOPE, ...body})});
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.error), {auth:true});
  localStorage.setItem('ns.token', JSON.stringify({access:j.access_token, refresh:j.refresh_token, exp:Date.now()+(j.expires_in-60)*1000}));
}
export async function handleRedirect(){
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return;
  const s = JSON.parse(sessionStorage.getItem('ns.pkce') || 'null');
  history.replaceState(null, '', location.pathname + location.hash);
  if (p.has('error')) return set('error', p.get('error_description') || p.get('error'));
  if (!s || s.state !== p.get('state')) return set('error', 'Anmeldung ungültig, bitte erneut versuchen.');
  try { await token({grant_type:'authorization_code', code:p.get('code'), redirect_uri:redirectUri(), code_verifier:s.verifier}); }
  catch(e){ set('error', e.message); }
}
async function access(){
  const t = tok();
  if (Date.now() < t.exp) return t.access;
  await token({grant_type:'refresh_token', refresh_token:t.refresh});
  return tok().access;
}
let running = null, again = false;
export function sync(){
  if (!connected()) return Promise.resolve(false);
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await once(); } while (again);
      set('ok', 'Abgeglichen ' + new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));
      return true;
    } catch(e) {
      if (!navigator.onLine) set('offline','Offline, wird später abgeglichen');
      else if (e.auth) set('auth','Antippen, um OneDrive neu zu verbinden'); // Microsoft-Anmeldung gilt für Web-Apps nur 24 h
      else set('error', e.message);
      return false;
    } finally { running = null; }
  })();
  return running;
}
async function once(attempt=0){
  set('busy','Gleiche ab …');
  const h = {Authorization:'Bearer ' + await access()};
  const meta = await fetch(FILE, {headers:h, cache:'no-store'});
  let remote = null, etag = null;
  if (meta.ok) {
    const m = await meta.json(); etag = m.eTag;
    const file = await fetch(m['@microsoft.graph.downloadUrl'], {cache:'no-store'});
    if (!file.ok) throw new Error('Download fehlgeschlagen ('+file.status+')');
    remote = normalize(await file.json()); // bei unlesbarer Datei abbrechen statt überschreiben
    replace(merge(data, remote));
    if (JSON.stringify(data) === JSON.stringify(remote)) return;
  } else if (meta.status !== 404) throw Object.assign(new Error('OneDrive antwortet mit '+meta.status), {auth:meta.status===401});
  const url = etag ? FILE + ':/content' : FILE + ':/content?@microsoft.graph.conflictBehavior=fail';
  const put = await fetch(url, {method:'PUT', headers:{...h, 'Content-Type':'application/json', ...(etag?{'If-Match':etag}:{})}, body:JSON.stringify(data)});
  if ((put.status === 412 || put.status === 409) && attempt < 3) return once(attempt+1);
  if (!put.ok) throw new Error('Speichern fehlgeschlagen ('+put.status+')');
}
