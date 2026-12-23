/* 파일 읽기·쓰기. 원칙: 새 파일에는 '변환을 거친 글자'만 넣는다. 원본의 숨은 부분은 아예 옮기지 않는다. */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('../lib/fflate.js') : root.fflate, isNode ? require('./engine.js') : root.SafeEngine);
  if (isNode) module.exports = api; else root.SafeFiles = api;
})(typeof self !== 'undefined' ? self : this, function (fflate, E) {
  'use strict';
  const td = new TextDecoder('utf-8');
  const te = new TextEncoder();
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const unx = (s) => (s.indexOf('&') < 0 ? s : s.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(\w+));/g, (m, h, d, n) => (h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ENT[n] || m)));
  const ex = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const attr = (tag, name) => { const m = tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')')); return m ? unx(m[1] !== undefined ? m[1] : m[2]) : null; };

  class FileError extends Error {}

  function sniff(bytes) {
    const b = bytes;
    if (b.length < 4) return 'empty';
    if (b[0] === 0x50 && b[1] === 0x4b) return 'zip';
    if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'ole';
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
    if (b[0] === 0xff && b[1] === 0xd8) return 'image'; if (b[0] === 0x89 && b[1] === 0x50) return 'image';
    const head = String.fromCharCode(...b.slice(0, 64));
    if (/DRM FILE|SCDSA|<DOCUMENT SAFER|Fasoo/i.test(head)) return 'drm';
    return 'text';
  }
  function decodeText(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\ufeff/, ''); } catch (e) { /* 한글 윈도우 */ }
    try { return new TextDecoder('euc-kr').decode(bytes); } catch (e) { return td.decode(bytes); }
  }
  function unzip(bytes, want) {
    try { return fflate.unzipSync(bytes, want ? { filter: (f) => want(f.name) } : undefined); } catch (e) { throw new FileError('압축이 깨졌거나 열 수 없는 파일이에요.'); }
  }

  /* ───────── 엑셀 ───────── */
  const BUILTIN_DATE = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
  const colNo = (ref) => { let n = 0; for (let i = 0; i < ref.length; i++) { const c = ref.charCodeAt(i); if (c < 65 || c > 90) break; n = n * 26 + c - 64; } return n - 1; };
  const serialToDate = (v, d1904) => {
    const n = parseFloat(v); if (!isFinite(n) || n < 1 || n > 80000) return v;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round((n + (d1904 ? 1462 : 0)) * 86400000));
    const p = (x) => String(x).padStart(2, '0'); const day = d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
    const hm = p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); return n % 1 && hm !== '00:00' ? day + ' ' + hm : day;
  };
  function siText(xml) { // <si>/<is> 안의 글자(윗주 제외)
    let s = xml.replace(/<rPh[\s>][\s\S]*?<\/rPh>/g, ''), out = '', m; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    while ((m = re.exec(s))) out += m[1]; return unx(out).replace(/_x000D_/g, '').replace(/\r\n?/g, '\n');
  }
  function readXlsx(bytes) {
    const z = unzip(bytes, (n) => /\.(xml|rels|vml)$/i.test(n) || /media|embeddings/.test(n));
    const S = (n) => (z[n] ? td.decode(z[n]) : '');
    const wb = S('xl/workbook.xml'); if (!wb) throw new FileError('엑셀 파일이 아니에요.');
    const rels = {}; for (const m of S('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)) rels[attr(m[0], 'Id')] = attr(m[0], 'Target');
    const d1904 = /date1904="(?:1|true)"/.test(wb);
    const ss = []; { const x = S('xl/sharedStrings.xml'); const re = /<si>([\s\S]*?)<\/si>|<si\/>/g; let m; while ((m = re.exec(x))) ss.push(m[1] ? siText(m[1]) : ''); }
    const isDate = []; { const st = S('xl/styles.xml'); const custom = {}; for (const m of st.matchAll(/<numFmt\s[^>]*>/g)) { const c = (attr(m[0], 'formatCode') || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); custom[attr(m[0], 'numFmtId')] = /[yd]|m(?![^m]*[hs0#])/i.test(c) && !/[#0]/.test(c); }
      const xfs = (st.match(/<cellXfs[\s\S]*?<\/cellXfs>/) || [''])[0]; for (const m of xfs.matchAll(/<xf\s[^>]*>/g)) { const id = +attr(m[0], 'numFmtId'); isDate.push(BUILTIN_DATE.has(id) || !!custom[id]); } }
    const active = +((wb.match(/activeTab="(\d+)"/) || [])[1] || 0);
    const sheets = []; let i = 0;
    for (const m of wb.matchAll(/<sheet\s[^>]*>/g)) {
      const name = attr(m[0], 'name'), state = attr(m[0], 'state') || 'visible', rid = attr(m[0], 'r:id') || attr(m[0], 'id');
      let path = rels[rid] || ''; path = path.startsWith('/') ? path.slice(1) : 'xl/' + path.replace(/^\.\//, '');
      const x = S(path); const sh = { name, hidden: state !== 'visible', active: i === active, rows: [], hiddenRows: new Set(), hiddenCols: new Set(), formulas: 0 }; i++;
      if (!x) continue;
      for (const c of (x.match(/<cols>[\s\S]*?<\/cols>/) || [''])[0].matchAll(/<col\s[^>]*>/g)) if (/hidden="(?:1|true)"/.test(c[0])) for (let k = +attr(c[0], 'min'); k <= Math.min(+attr(c[0], 'max'), 16384); k++) sh.hiddenCols.add(k - 1);
      const reR = /<row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g; let r, last = 0;
      while ((r = reR.exec(x))) {
        const no = +(attr(r[1] || '', 'r') || last + 1); last = no; if (!r[2]) continue;
        const row = []; const reC = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g; let c, lc = -1, any = false;
        while ((c = reC.exec(r[2]))) {
          const a = c[1] || '', ref = attr(a, 'r'); const cn = ref ? colNo(ref) : lc + 1; lc = cn; const body = c[2]; if (!body) continue;
          const ty = attr(a, 't') || 'n'; if (body.includes('<f')) sh.formulas++;
          let v = ''; if (ty === 'inlineStr') v = siText(body); else { const mv = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/); if (!mv) continue; v = unx(mv[1]); if (ty === 's') v = ss[+v] || ''; else if (ty === 'b') v = v === '1' ? 'TRUE' : 'FALSE'; else if (ty === 'e') v = ''; else if (ty === 'n' && isDate[+(attr(a, 's') || 0)]) v = serialToDate(v, d1904); else if (ty === 'n' && /e/i.test(v)) v = String(+v); else if (ty === 'n' && /\.\d{10,}/.test(v)) v = String(+(+v).toPrecision(12)); }
          v = String(v).replace(/\r\n?/g, '\n'); if (v.trim() === '') continue; row[cn] = v; any = true;
        }
        if (!any) continue; for (let k = 0; k < row.length; k++) if (row[k] === undefined) row[k] = '';
        if (/hidden="(?:1|true)"/.test(r[1] || '')) sh.hiddenRows.add(sh.rows.length);
        sh.rows.push(row);
      }
      if (sh.rows.length) sheets.push(sh);
    }
    // 숨은 정보 점검
    const names = Object.keys(z), report = []; const cnt = (re) => names.filter((n) => re.test(n));
    let ext = 0, extPhone = 0, extMail = 0;
    for (const n of cnt(/^xl\/externalLinks\/externalLink\d+\.xml$/)) { const x = S(n); ext += (x.match(/<v>/g) || []).length; extPhone += (x.match(/<v>0?1[016789]-?\d{3,4}-?\d{4}<\/v>/g) || []).length; extMail += (x.match(/<v>[^<@\s]+@[^<@\s]+\.[^<@\s]+<\/v>/g) || []).length; }
    if (ext) report.push({ k: 'ext', big: extPhone + extMail > 0, t: `다른 엑셀에서 끌어온 저장분 ${ext.toLocaleString()}칸` + (extPhone || extMail ? ` (전화번호 ${extPhone.toLocaleString()}건, 이메일 ${extMail.toLocaleString()}건)` : '') });
    let piv = 0; for (const n of cnt(/^xl\/pivotCache\/pivotCacheRecords\d+\.xml$/)) piv += (S(n).match(/<r>/g) || []).length; if (piv) report.push({ k: 'pivot', big: true, t: `피벗 표에 남은 원본 ${piv.toLocaleString()}행` });
    let com = 0; for (const n of cnt(/^xl\/(?:comments\d*|threadedComments\/threadedComment\d+)\.xml$/)) com += (S(n).match(/<(?:comment|threadedComment)\s/g) || []).length; if (com) report.push({ k: 'comment', t: `메모 ${com}개` });
    const img = cnt(/^xl\/media\//).length; if (img) report.push({ k: 'image', t: `그림 ${img}개` });
    const core = S('docProps/core.xml'); if (/<(?:dc:creator|cp:lastModifiedBy)>[^<]+</.test(core)) report.push({ k: 'author', t: '작성자·수정자 이름' });
    return { sheets, report };
  }

  // 제목 행 찾기: 앞쪽 12줄에서 '열 제목다운 줄'
  const HEAD = /이름|성명|학번|기수|캠퍼스|^반$|상담|연락|전화|핸드폰|휴대|생년|주소|학교|전공|메일|날짜|일자|일시|번호|컨설|상태|비고|직무|기업|회사|취업|성별|나이|구분|주제|내용|방법|지원|결과|담당|지역|^no\.?$|항목|제목|점수|합계|건수|주차|확인|분류/i;
  function findHeader(rows) {
    let best = -1, bs = 0;
    rows.slice(0, 15).forEach((r, i) => {
      const cells = r.filter((v) => v && v.length <= 40 && !/^[\d.,\-/: %]+$/.test(v)); let sc = cells.filter((v) => HEAD.test(v.replace(/\s+/g, ' '))).length;
      const filled = r.filter(Boolean).length; if (filled >= 2 && cells.length / filled > 0.7) sc += 0.5; if (new Set(cells).size < cells.length * 0.7) sc -= 1.5;
      if (sc > bs + 0.01) { bs = sc; best = i; }
    });
    return bs >= 1.5 ? best : -1;
  }
  const colLetter = (i) => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = (i - r - 1) / 26; } return s; };
  function toTable(sh) {
    const h = findHeader(sh.rows), body = sh.rows.slice(h + 1), w = Math.max(...sh.rows.map((r) => r.length));
    const above = sh.rows.slice(0, Math.max(h, 0));
    const hid = new Set([...sh.hiddenRows].filter((i) => i > h).map((i) => i - h - 1));
    const header = [], types = [], cols = [];
    for (let c = 0; c < w; c++) {
      let name = h >= 0 ? (sh.rows[h][c] || '') : ''; name = name.replace(/\s*\n\s*/g, ' ').trim();
      const vals = body.map((r) => r[c] || ''), n = vals.filter((v) => v.trim()).length;
      header.push(name || colLetter(c) + '열'); types.push(E.colType(name, vals));
      cols.push({ filled: n, hidden: sh.hiddenCols.has(c), named: !!name });
    }
    return { name: sh.name, header, types, cols, rows: body.map((r) => { const o = r.slice(); while (o.length < w) o.push(''); return o; }), hidden: hid, above: above.length, hasHeader: h >= 0, active: sh.active, hiddenSheet: sh.hidden, formulas: sh.formulas };
  }
  function parseCsv(text, d0) {
    const first = text.split('\n').slice(0, 5).join('\n'); const cnt = (c) => (first.match(new RegExp(c === '\t' ? '\t' : '\\' + c, 'g')) || []).length;
    const d = d0 || [',', '\t', ';', '|'].sort((a, b) => cnt(b) - cnt(a))[0]; const rows = []; let row = [], v = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
      else if (c === '"' && v === '') q = true; else if (c === d) { row.push(v); v = ''; } else if (c === '\n') { row.push(v); rows.push(row); row = []; v = ''; } else if (c !== '\r') v += c;
    }
    if (v !== '' || row.length) { row.push(v); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }

  /* ───────── 새 엑셀 만들기(값만) ───────── */
  function writeXlsx(tables) {
    const files = {}, used = new Set();
    const nm = (s, i) => { let n = String(s || '시트' + (i + 1)).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 28).trim() || '시트' + (i + 1); let k = n, j = 2; while (used.has(k.toLowerCase())) k = n.slice(0, 26) + ' ' + j++; used.add(k.toLowerCase()); return k; };
    const names = tables.map((t, i) => nm(t.name, i));
    tables.forEach((t, i) => {
      const w = t.header.length, width = t.header.map((h, c) => { let m = [...String(h)].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 2 : 1), 0); for (let r = 0; r < Math.min(t.rows.length, 200); r++) { const L = String(t.rows[r][c] || '').split('\n').reduce((a, l) => Math.max(a, [...l].reduce((x, ch) => x + (ch.charCodeAt(0) > 255 ? 2 : 1), 0)), 0); if (L > m) m = L; } return Math.max(8, Math.min(70, m + 2)); });
      const cell = (v, r, c, s) => { v = String(v == null ? '' : v); if (v === '') return ''; const ref = colLetter(c) + r; if (!s && /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,10})?$/.test(v)) return `<c r="${ref}" s="2"><v>${v}</v></c>`; return `<c r="${ref}" t="inlineStr" s="${s || 0}"><is><t xml:space="preserve">${ex(v.slice(0, 32000))}</t></is></c>`; };
      let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"' + (i ? '' : ' tabSelected="1"') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="17"/><cols>' + width.map((q, c) => `<col min="${c + 1}" max="${c + 1}" width="${q}" customWidth="1"/>`).join('') + '</cols><sheetData>';
      const out = [`<row r="1">${t.header.map((h, c) => cell(h, 1, c, 1)).join('')}</row>`];
      t.rows.forEach((r, k) => { let s = ''; for (let c = 0; c < w; c++) s += cell(r[c], k + 2, c, 0); out.push(`<row r="${k + 2}">${s}</row>`); });
      x += out.join('') + '</sheetData>' + (t.rows.length ? `<autoFilter ref="A1:${colLetter(w - 1)}${t.rows.length + 1}"/>` : '') + '</worksheet>';
      files[`xl/worksheets/sheet${i + 1}.xml`] = te.encode(x);
    });
    files['[Content_Types].xml'] = te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + tables.map((t, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>');
    files['_rels/.rels'] = te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    files['xl/workbook.xml'] = te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => `<sheet name="${ex(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>');
    files['xl/_rels/workbook.xml.rels'] = te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + names.map((n, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    files['xl/styles.xml'] = te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7EFEA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs></styleSheet>');
    return fflate.zipSync(files, { level: 6 });
  }
  const toCsv = (t) => '\ufeff' + [t.header, ...t.rows].map((r) => r.map((v) => { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
  const toMd = (t) => { const c = (v) => String(v == null ? '' : v).replace(/\|/g, '/').replace(/\n+/g, ' ⏎ ').trim(); return '| ' + t.header.map(c).join(' | ') + ' |\n|' + t.header.map(() => '---').join('|') + '|\n' + t.rows.map((r) => '| ' + r.map(c).join(' | ') + ' |').join('\n'); };

  /* ───────── 워드·PPT·한글(hwpx) ───────── */
  // 아주 작은 XML 훑개: 태그와 글자만 순서대로 넘긴다
  function walk(xml, on) { const re = /<(\/?)([\w:.-]+)((?:\s[^>]*?)?)(\/?)>|<[!?][^>]*>|([^<]+)/g; let m; while ((m = re.exec(xml))) { if (m[5] !== undefined) on.text && on.text(m[5]); else if (m[2]) { if (m[1]) on.close(m[2]); else { on.open(m[2], m[3]); if (m[4]) on.close(m[2], true); } } } }
  function blocksFrom(xml, o) {
    // o: {p, t, tr, tc, tbl, skip:Set, br:{tag:char}}
    const out = []; const stack = [{ paras: [], cur: null }]; let skip = 0, inT = 0; const top = () => stack[stack.length - 1];
    const tbls = [];
    walk(xml, {
      open(n, a) {
        if (skip || o.skip.has(n)) { skip++; return; }
        if (n === o.tbl) { tbls.push({ rows: [] }); return; }
        if (n === o.tr && tbls.length) { tbls[tbls.length - 1].rows.push([]); return; }
        if (n === o.tc && tbls.length) { stack.push({ paras: [], cur: null, cell: 1 }); return; }
        if (n === o.p) { stack.push({ paras: [], cur: '', isP: 1 }); return; }
        if (n === o.t) { inT++; return; }
        if (o.br[n] !== undefined && top().cur != null) top().cur += o.br[n];
      },
      close(n) {
        if (skip) { skip--; return; }
        if (n === o.t) { inT = Math.max(0, inT - 1); return; }
        if (n === o.p) { const f = stack.pop(); if (!f || !f.isP) { if (f) stack.push(f); return; } const tgt = top(); if (f.cur.trim() || !f.paras.length) tgt.paras.push(f.cur); tgt.paras.push(...f.paras); return; }
        if (n === o.tc && top().cell) { const f = stack.pop(); const rows = tbls.length ? tbls[tbls.length - 1].rows : null; const v = f.paras.map((x) => x.trim()).filter(Boolean).join(' / '); if (rows && rows.length) rows[rows.length - 1].push(v); else top().paras.push(v); return; }
        if (n === o.tbl && tbls.length) { const tb = tbls.pop(); const lines = tb.rows.map((r) => r.filter((x) => x !== '')).filter((r) => r.length).map((r) => (r.length === 2 && r[0].length <= 14 && !/[:：]$/.test(r[0]) ? r[0] + ': ' + r[1] : r.join(' | '))); top().paras.push(...lines); }
      },
      text(s) { if (!skip && inT && top().cur != null) top().cur += unx(s); },
    });
    out.push(...stack[0].paras); return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const W = { p: 'w:p', t: 'w:t', tr: 'w:tr', tc: 'w:tc', tbl: 'w:tbl', skip: new Set(['mc:Fallback', 'w:del', 'w:instrText', 'w:delText', 'w:pict']), br: { 'w:br': '\n', 'w:tab': '\t', 'w:cr': '\n', 'w:noBreakHyphen': '-' } };
  const A = { p: 'a:p', t: 'a:t', tr: 'a:tr', tc: 'a:tc', tbl: 'a:tbl', skip: new Set(['mc:Fallback']), br: { 'a:br': '\n' } };
  const HP = { p: 'hp:p', t: 'hp:t', tr: 'hp:tr', tc: 'hp:tc', tbl: 'hp:tbl', skip: new Set(['hp:secPr', 'hp:hiddenComment', 'hp:shapeComment', 'hp:script']), br: { 'hp:lineBreak': '\n', 'hp:tab': '\t', 'hp:nbSpace': ' ', 'hp:fwSpace': ' ' } };
  const byNo = (a, b) => (+(a.match(/(\d+)\.xml$/) || [0, 0])[1]) - (+(b.match(/(\d+)\.xml$/) || [0, 0])[1]);
  const pua = (t) => t.replace(/[\ue000-\uf8ff]+/g, '•');
  function docReport(z, S, base) {
    const n = Object.keys(z), report = []; const img = n.filter((x) => /(?:media|BinData)\/.+\.(?:png|jpe?g|gif|bmp|tiff?|emf|wmf|webp)$/i.test(x)).length; if (img) report.push({ k: 'image', t: `사진·그림 ${img}개 (그림 속 글자는 못 읽어요)` });
    const com = n.filter((x) => new RegExp(base + '/comments').test(x)).reduce((a, x) => a + (S(x).match(/<\w+:(?:comment|cm)\s/g) || []).length, 0); if (com) report.push({ k: 'comment', t: `메모 ${com}개` });
    if (/<(?:dc:creator|cp:lastModifiedBy)>[^<]+</.test(S('docProps/core.xml'))) report.push({ k: 'author', t: '작성자·수정자 이름' }); return report;
  }
  function readZipDoc(bytes) {
    const z = unzip(bytes, (n) => !/\.(?:ttf|otf|odttf|bin)$/i.test(n)); const S = (n) => (z[n] ? td.decode(z[n]) : ''); const names = Object.keys(z);
    if (z['xl/workbook.xml']) return { kind: 'xlsx' };
    if (z['xl/workbook.bin']) throw new FileError('xlsb 형식이에요. 엑셀에서 xlsx로 저장한 뒤 넣어 주세요.');
    if (z['word/document.xml']) {
      const parts = [...names.filter((n) => /^word\/header\d*\.xml$/.test(n)).sort(byNo), 'word/document.xml', ...names.filter((n) => /^word\/footer\d*\.xml$/.test(n)).sort(byNo), ...names.filter((n) => /^word\/(?:footnotes|endnotes)\.xml$/.test(n))];
      const seen = new Set(); const text = parts.map((n) => blocksFrom(S(n), W)).filter((t) => t && !seen.has(t) && seen.add(t)).join('\n\n'); const rp = docReport(z, S, 'word');
      const del = (S('word/document.xml').match(/<w:del\s/g) || []).length; if (del) rp.push({ k: 'del', t: `변경 추적에 남은 지운 글 ${del}곳` }); return { kind: 'text', text: pua(text), report: rp };
    }
    const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort(byNo);
    if (slides.length) { const rp = docReport(z, S, 'ppt'); const notes = names.filter((n) => /^ppt\/notesSlides\//.test(n) && /\.xml$/.test(n)).filter((n) => blocksFrom(S(n), A).replace(/\d+/g, '').trim()).length; if (notes) rp.push({ k: 'notes', t: `발표자 노트 ${notes}장` }); return { kind: 'text', text: slides.map((n, i) => `[${i + 1}쪽]\n` + blocksFrom(S(n), A)).join('\n\n'), report: rp }; }
    const secs = names.filter((n) => /^Contents\/section\d+\.xml$/i.test(n)).sort(byNo);
    if (secs.length) { if (/encryption/i.test(S('META-INF/manifest.xml')) && !/<hp:p[\s>]/.test(S(secs[0]))) throw new FileError('암호가 걸린 한글 문서예요. 한글에서 암호를 푼 뒤 넣어 주세요.'); return { kind: 'text', text: pua(secs.map((n) => blocksFrom(S(n), HP)).join('\n\n')), report: docReport(z, S, 'Contents') }; }
    throw new FileError('지원하지 않는 압축 파일이에요. 문서를 하나씩 꺼내서 넣어 주세요.');
  }

  /* ───────── 옛 한글(hwp 5.0) ───────── */
  function readOle(b) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); const u16 = (o) => dv.getUint16(o, true), u32 = (o) => dv.getUint32(o, true);
    const ssz = 1 << u16(30), msz = 1 << u16(32), dirStart = u32(48), cutoff = u32(56), miniStart = u32(60), nDifat = u32(72); let difat = u32(68);
    const off = (s) => (s + 1) * ssz, fatSecs = []; for (let i = 0; i < 109; i++) { const s = u32(76 + i * 4); if (s < 0xfffffffa) fatSecs.push(s); }
    for (let i = 0; i < nDifat && difat < 0xfffffffa; i++) { const o = off(difat); for (let k = 0; k < ssz / 4 - 1; k++) { const s = u32(o + k * 4); if (s < 0xfffffffa) fatSecs.push(s); } difat = u32(o + ssz - 4); }
    const next = (s) => { const f = fatSecs[Math.floor(s / (ssz / 4))]; return f === undefined ? 0xfffffffe : u32(off(f) + (s % (ssz / 4)) * 4); };
    const chain = (s, size) => { const parts = []; let n = 0, guard = 0; while (s < 0xfffffffa && guard++ < 1e6) { const o = off(s); if (o >= b.length) break; parts.push(b.subarray(o, Math.min(o + ssz, b.length))); n += ssz; s = next(s); } const out = new Uint8Array(n); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return size === undefined ? out : out.subarray(0, size); };
    const dir = chain(dirStart), ents = []; for (let o = 0; o + 128 <= dir.length; o += 128) { const d = new DataView(dir.buffer, dir.byteOffset + o, 128); const L = d.getUint16(64, true); if (!L) { ents.push(null); continue; } let nm = ''; for (let i = 0; i < L / 2 - 1; i++) nm += String.fromCharCode(d.getUint16(i * 2, true)); ents.push({ nm, type: dir[o + 66], left: d.getUint32(68, true), right: d.getUint32(72, true), child: d.getUint32(76, true), start: d.getUint32(116, true), size: d.getUint32(120, true) }); }
    const root = ents[0]; const mini = root ? chain(root.start, root.size) : new Uint8Array(0); const mf = miniStart < 0xfffffffa ? chain(miniStart) : new Uint8Array(0); const mdv = new DataView(mf.buffer, mf.byteOffset, mf.byteLength);
    const read = (e) => { if (e.size >= cutoff) return chain(e.start, e.size); const out = new Uint8Array(e.size); let s = e.start, p = 0, g = 0; while (s < 0xfffffffa && p < e.size && g++ < 1e6) { const c = mini.subarray(s * msz, s * msz + msz); out.set(c.subarray(0, Math.min(msz, e.size - p)), p); p += msz; s = s * 4 + 4 <= mf.length ? mdv.getUint32(s * 4, true) : 0xfffffffe; } return out; };
    const files = {}; const go = (i, path) => { const e = ents[i]; if (!e || i === 0xffffffff || e._v) return; e._v = 1; go(e.left, path); go(e.right, path); const p = path + e.nm; if (e.type === 1) go(e.child, p + '/'); else if (e.type === 2) files[p] = e; }; if (root) go(root.child, '');
    return { files, read: (n) => (files[n] ? read(files[n]) : null) };
  }
  function readHwp(ole) {
    const fh = ole.read('FileHeader'); const flags = fh[36] | (fh[37] << 8);
    if (flags & 2) throw new FileError('암호가 걸린 한글 문서예요. 한글에서 암호를 푼 뒤 넣어 주세요.'); if (flags & 4) throw new FileError('배포용(복사 방지) 한글 문서라 읽을 수 없어요.');
    const secs = Object.keys(ole.files).filter((n) => /^BodyText\/Section\d+$/.test(n)).sort((a, b) => +a.match(/\d+$/)[0] - +b.match(/\d+$/)[0]); const out = [];
    for (const n of secs) {
      let d = ole.read(n); if (flags & 1) d = fflate.inflateSync(d); const v = new DataView(d.buffer, d.byteOffset, d.byteLength); let o = 0;
      while (o + 4 <= d.length) {
        const h = v.getUint32(o, true); o += 4; const tag = h & 0x3ff; let sz = h >>> 20; if (sz === 0xfff) { sz = v.getUint32(o, true); o += 4; }
        if (tag === 67) { let s = '', i = o; const end = Math.min(o + sz, d.length); while (i + 2 <= end) { const c = v.getUint16(i, true); if (c >= 32) { s += String.fromCharCode(c); i += 2; } else if (c === 0 || c === 10 || c === 13 || (c >= 24 && c <= 31)) { if (c === 10) s += '\n'; else if (c === 24) s += '-'; else if (c === 30 || c === 31) s += ' '; i += 2; } else { if (c === 9) s += '\t'; i += 16; } } if (s.trim()) out.push(s); }
        o += sz;
      }
    }
    const img = Object.keys(ole.files).filter((n) => /^BinData\/.*\.(?:png|jpe?g|gif|bmp|tif|emf|wmf)$/i.test(n)).length;
    return { kind: 'text', text: out.join('\n'), report: img ? [{ k: 'image', t: `사진·그림 ${img}개 (그림 속 글자는 못 읽어요)` }] : [] };
  }

  /* ───────── PDF ───────── */
  let pdfjs = null; const setPdf = (p) => { pdfjs = p; };
  async function readPdf(bytes) {
    if (!pdfjs) throw new FileError('PDF 읽기 기능을 불러오지 못했어요.');
    let doc; try { doc = await pdfjs(bytes.slice()); } catch (e) { if (/password/i.test(e.name + e.message)) throw new FileError('암호가 걸린 PDF예요. 암호를 푼 뒤 넣어 주세요.'); throw new FileError('PDF를 열 수 없어요: ' + e.message); }
    const pages = []; let imgs = 0, empty = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i), c = await pg.getTextContent({ includeMarkedContent: false }); const L = [];
      for (const it of c.items) { if (!it.str) continue; const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10; let ln = L.find((l) => Math.abs(l.y - y) < Math.min(l.h, h) * 0.5); if (!ln) { ln = { y, h, it: [] }; L.push(ln); } ln.it.push({ x, w: it.width, s: it.str, h }); }
      L.sort((a, b) => b.y - a.y); let py = null; const rows = [];
      for (const l of L) { l.it.sort((a, b) => a.x - b.x); let s = '', end = null; for (const t of l.it) { if (!t.s.trim() && t.s) { if (s && !/\s$/.test(s)) s += ' '; end = t.x + t.w; continue; } if (end != null) { const gap = t.x - end; if (gap > t.h * 2.2) s = s.replace(/\s+$/, '') + '\t'; else if (gap > t.h * 0.18 && !/\s$/.test(s)) s += ' '; } s += t.s; end = t.x + t.w; } s = s.replace(/[ \u00a0]+/g, ' ').trim(); if (!s) continue; if (py != null && py - l.y > l.h * 2.2) rows.push(''); rows.push(s); py = l.y; }
      if (!rows.length) empty++; pages.push(rows.join('\n'));
    }
    const links = new Set(); for (let i = 1; i <= doc.numPages; i++) { try { for (const a of await (await doc.getPage(i)).getAnnotations()) if (a.url) links.add(a.url); } catch (e) { /* 무시 */ } }
    const report = []; if (empty) report.push({ k: 'scan', big: empty === doc.numPages, t: `글자가 없는 쪽 ${empty}쪽 (스캔·그림은 못 읽어요)` }); if (links.size) report.push({ k: 'link', t: `글자 뒤에 숨은 링크 ${links.size}개` });
    let info = {}; try { info = (await doc.getMetadata()).info || {}; } catch (e) { /* 무시 */ } if (info.Author) report.push({ k: 'author', t: '작성자 이름' });
    const n = doc.numPages; await doc.destroy(); return { kind: 'text', text: (n > 1 ? pages.map((p, i) => `[${i + 1}쪽]\n${p}`).join('\n\n') : pages[0] || '').trim(), report, pages: n };
  }

  /* ───────── 파일 하나 읽기 ───────── */
  async function readFile(name, bytes) {
    const ext = (name.match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase(), k = sniff(bytes);
    if (k === 'empty') throw new FileError('빈 파일이에요.');
    if (k === 'drm') throw new FileError('회사 문서보안(DRM)이 걸린 파일이에요. 보안을 해제한 사본을 넣어 주세요.');
    if (k === 'image') throw new FileError('사진·캡처 속 글자는 읽을 수 없어요. 글자로 복사해서 붙여넣어 주세요.');
    if (k === 'pdf') return readPdf(bytes);
    if (k === 'zip') { const r = readZipDoc(bytes); if (r.kind !== 'xlsx') return r; const x = readXlsx(bytes); return { kind: 'table', tables: x.sheets.map(toTable), report: x.report }; }
    if (k === 'ole') {
      const ole = readOle(bytes), f = ole.files;
      if (f.EncryptedPackage || f.EncryptionInfo) throw new FileError('열기 암호가 걸린 파일이에요. 엑셀·워드에서 연 다음 [파일 > 정보 > 통합 문서 보호 > 암호 설정]에서 암호를 지우고 저장한 사본을 넣어 주세요.');
      if (f.FileHeader && Object.keys(f).some((n) => n.startsWith('BodyText/'))) return readHwp(ole);
      if (f.Workbook || f.Book) throw new FileError('옛 엑셀(xls) 형식이에요. 엑셀에서 xlsx로 저장한 뒤 넣어 주세요.'); if (f.WordDocument) throw new FileError('옛 워드(doc) 형식이에요. docx로 저장한 뒤 넣어 주세요.'); if (f['PowerPoint Document']) throw new FileError('옛 파워포인트(ppt) 형식이에요. pptx로 저장한 뒤 넣어 주세요.');
      throw new FileError('읽을 수 없는 옛 문서 형식이에요.');
    }
    let text = decodeText(bytes); if (/^\s*\{\\rtf/.test(text.slice(0, 40))) throw new FileError('서식 있는 텍스트(rtf) 파일이에요. 워드에서 docx로 저장한 뒤 넣어 주세요.');
    if (/^\s*MIME-Version:/i.test(text.slice(0, 200))) throw new FileError('웹 문서 형식으로 저장된 파일이에요. 엑셀·워드에서 연 다음 xlsx·docx로 저장해 주세요.');
    if (/\u0000/.test(text.slice(0, 2000))) throw new FileError('글자로 된 파일이 아니에요.');
    const html = /<(?:html|table|body|!doctype html)[\s>]/i.test(text.slice(0, 4000));
    if (html && /<table[\s>]/i.test(text) && /^xls|^html?$/.test(ext)) { // 웹 시스템에서 받은 '무늬만 엑셀'
      const strip = (s) => unx(s.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')).replace(/[ \t]+/g, ' ').trim(); const tables = [];
      for (const tb of text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').match(/<table[\s>][\s\S]*?<\/table>/gi) || []) { const rows = (tb.match(/<tr[\s>][\s\S]*?(?=<tr[\s>]|<\/table>|<\/tr>)/gi) || []).map((r) => (r.match(/<t[dh][\s>][\s\S]*?(?=<t[dh][\s>]|<\/t[dh]>|$)/gi) || []).map((c) => strip(c.replace(/^<t[dh][^>]*>/i, '')))).filter((r) => r.some(Boolean)); if (rows.length > 1) tables.push(toTable({ name: '표 ' + (tables.length + 1), rows, hiddenRows: new Set(), hiddenCols: new Set(), active: !tables.length, hidden: false, formulas: 0 })); }
      if (tables.length) return { kind: 'table', tables, report: [] };
    }
    if ((ext === 'csv' || ext === 'tsv') && !E.parseKakao(text)) {
      const rows = parseCsv(text);
      if (rows.length > 1 && /^date$/i.test(rows[0][0]) && /^user$/i.test(rows[0][1] || '')) return { kind: 'text', report: [], text: rows.slice(1).map((r) => { const m = r[0].match(/(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/); const h = m ? +m[4] : 0; return m ? `${m[1]}. ${+m[2]}. ${+m[3]}. ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m[5]}, ${r[1]} : ${r[2]}` : r.join(' '); }).join('\n') };
      if (rows.length > 1) return { kind: 'table', tables: [toTable({ name: name.replace(/\.\w+$/, ''), rows, hiddenRows: new Set(), hiddenCols: new Set(), active: true, hidden: false, formulas: 0 })], report: [] };
    }
    return { kind: 'text', text: html ? text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ') : text, report: [] };
  }

  /* ───────── AI가 만든 파일 되돌리기 (모양 유지) ───────── */
  function restoreFile(name, bytes, vault, opt) {
    const k = sniff(bytes);
    if (k === 'text') { const r = E.restore(decodeText(bytes), vault, opt); return { bytes: te.encode((/\.csv$/i.test(name) ? '\ufeff' : '') + r.text), count: r.count, unknown: r.unknown }; }
    if (k !== 'zip') throw new FileError('되돌리기는 엑셀·워드·파워포인트·한글(hwpx)·글자 파일만 할 수 있어요.');
    const z = unzip(bytes); let count = 0; const unknown = new Set();
    const isPart = (n) => /^xl\/(?:sharedStrings|worksheets\/sheet\d+)\.xml$|^word\/(?:document|header\d*|footer\d*|footnotes)\.xml$|^ppt\/slides\/slide\d+\.xml$|^Contents\/section\d+\.xml$/i.test(n);
    for (const n of Object.keys(z)) {
      if (!isPart(n)) continue; const x = td.decode(z[n]); const box = /^xl\//.test(n) ? /<(si|is)>[\s\S]*?<\/\1>/g : /^word\//.test(n) ? /<w:p[ >][\s\S]*?<\/w:p>/g : /^ppt\//.test(n) ? /<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g : /<hp:p[ >][\s\S]*?<\/hp:p>/g;
      const tRe = /(<(?:w:|a:|hp:)?t(?:\s[^>]*)?>)([^<]*)(<\/(?:w:|a:|hp:)?t>)/g; let changed = false;
      const y = x.replace(box, (blk) => {
        const nodes = []; blk.replace(tRe, (m, a, t) => { nodes.push(unx(t)); return m; }); if (!nodes.length) return blk;
        const joined = nodes.join(''), r = E.restore(joined, vault, opt); r.unknown.forEach((u) => unknown.add(u)); if (!r.count) return blk; count += r.count; changed = true;
        // 바뀐 조각을 원래 글자 조각(run)들에 나눠 담아 서식을 지킨다
        const out = nodes.map(() => ''), st = []; let acc = 0; for (const t of nodes) { st.push(acc); acc += t.length; }
        const at = (p) => { let i = st.length - 1; while (i > 0 && (st[i] > p || (!nodes[i].length && p < acc))) i--; return i; };
        for (const g of r.segs) { if (g.rep) { out[at(g.s)] += g.t; continue; } let p = g.s; while (p < g.e) { const i = at(p), end = Math.min(g.e, st[i] + nodes[i].length); if (end <= p) break; out[i] += joined.slice(p, end); p = end; } }
        let i = 0; return blk.replace(tRe, (m, a, t, c) => { const v = out[i++]; const a2 = /^\s|\s$/.test(v) && !/xml:space/.test(a) && !a.startsWith('<hp:') && !a.startsWith('<a:') ? a.replace(/>$/, ' xml:space="preserve">') : a; return a2 + ex(v).replace(/&quot;/g, '"') + c; });
      });
      if (changed) z[n] = te.encode(y);
    }
    return { bytes: fflate.zipSync(z, { level: 6 }), count, unknown: [...unknown] };
  }

  return { readFile, readXlsx, toTable, writeXlsx, toCsv, toMd, restoreFile, setPdf, FileError, sniff, parseCsv, zip: (f) => fflate.zipSync(f, { level: 6 }), findHeader, colLetter };
});
