// Kleiner .xlsx-Schreiber/-Leser ohne Fremdbibliothek (funktioniert offline).
const enc = new TextEncoder();
const x = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CRC = Array.from({length:256}, (_,n) => { for (let k=0;k<8;k++) n = n&1 ? 0xedb88320 ^ (n>>>1) : n>>>1; return n>>>0; });
const crc = b => { let c = ~0; for (const v of b) c = CRC[(c^v)&255] ^ (c>>>8); return ~c>>>0; };
const colName = i => i < 26 ? String.fromCharCode(65+i) : colName(Math.floor(i/26)-1) + colName(i%26);
const colIndex = ref => [...ref.match(/^[A-Z]+/)[0]].reduce((n,c) => n*26 + c.charCodeAt(0)-64, 0) - 1;

function zip(files){
  const parts=[], dir=[]; let offset=0;
  const head = (size, fields) => { const v = new DataView(new ArrayBuffer(size)); let p=0; for (const [n,val] of fields) { n===2 ? v.setUint16(p,val,true) : v.setUint32(p,val,true); p+=n; } return new Uint8Array(v.buffer); };
  for (const [name,text] of files) {
    const n = enc.encode(name), d = enc.encode(text), c = crc(d);
    const common = [[2,20],[2,0x800],[2,0],[2,0],[2,0x21],[4,c],[4,d.length],[4,d.length],[2,n.length],[2,0]];
    parts.push(head(30, [[4,0x04034b50],...common]), n, d);
    dir.push(head(46, [[4,0x02014b50],[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,offset]]), n);
    offset += 30 + n.length + d.length;
  }
  const size = dir.reduce((a,b)=>a+b.length,0);
  return new Blob([...parts, ...dir, head(22, [[4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,size],[4,offset],[2,0]])],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
// Zelle: Zahl, Text, null, {date:'JJJJ-MM-TT'} oder {f:'Formel', v:Wert}
function cell(v, ref, header){
  if (v == null || v === '') return '';
  if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
  if (v.date) return `<c r="${ref}" s="2"><v>${Date.parse(v.date+'T00:00:00Z')/864e5 + 25569}</v></c>`;
  if (v.f) return `<c r="${ref}"><f>${x(v.f)}</f><v>${v.v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${header?' s="1"':''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
}
export function writeXlsx(sheets){
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files = [
    ['[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${ct}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s,i)=>`<sheet name="${x(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s,i) => [`xl/worksheets/sheet${i+1}.xml`, `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${s.rows[0].map((h,c)=>`<col min="${c+1}" max="${c+1}" width="${Math.max(11, String(h).length+4, c===4&&s.name==='Training'?24:0)}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r,y)=>`<row r="${y+1}">${r.map((v,c)=>cell(v, colName(c)+(y+1), y===0)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${colName(s.rows[0].length-1)}${s.rows.length}"/></worksheet>`]),
  ];
  return zip(files);
}
async function unzip(buffer){
  const v = new DataView(buffer), bytes = new Uint8Array(buffer), dec = new TextDecoder();
  let end = buffer.byteLength - 22; while (end >= 0 && v.getUint32(end,true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Das ist keine .xlsx-Datei.');
  let p = v.getUint32(end+16,true); const out = {};
  for (let i = v.getUint16(end+10,true); i > 0; i--) {
    const method = v.getUint16(p+10,true), size = v.getUint32(p+20,true), nl = v.getUint16(p+28,true), at = v.getUint32(p+42,true);
    const name = dec.decode(bytes.subarray(p+46, p+46+nl));
    const start = at + 30 + v.getUint16(at+26,true) + v.getUint16(at+28,true);
    const raw = bytes.subarray(start, start+size);
    out[name] = async () => method === 0 ? dec.decode(raw) : new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    p += 46 + nl + v.getUint16(p+30,true) + v.getUint16(p+32,true);
  }
  return out;
}
// Ergibt {Blattname: [[Zellwert,…],…]}
export async function readXlsx(buffer){
  const files = await unzip(buffer);
  const xml = async n => new DOMParser().parseFromString(await files[n](), 'application/xml');
  const all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
  const text = el => all(el,'t').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  if (!files['xl/workbook.xml']) throw new Error('Das ist keine .xlsx-Datei.');
  const shared = files['xl/sharedStrings.xml'] ? all(await xml('xl/sharedStrings.xml'),'si').map(text) : [];
  const targets = Object.fromEntries(all(await xml('xl/_rels/workbook.xml.rels'),'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const out = {};
  for (const s of all(await xml('xl/workbook.xml'),'sheet')) {
    const t = targets[s.getAttribute('r:id')], path = t.startsWith('/') ? t.slice(1) : 'xl/' + t;
    out[s.getAttribute('name')] = all(await xml(path),'row').map(row => {
      const cells = [];
      all(row,'c').forEach(c => {
        const type = c.getAttribute('t'), v = all(c,'v')[0]?.textContent;
        cells[colIndex(c.getAttribute('r'))] = type === 'inlineStr' ? text(c) : v == null ? null : type === 's' ? shared[+v] : type === 'str' || type === 'e' ? v : +v;
      });
      return cells;
    });
  }
  return out;
}
