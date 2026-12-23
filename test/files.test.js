// 가상 인물로 만든 진짜 오피스 파일로 읽기·가리기·쓰기·되돌리기를 시험한다.
const fs = require('fs'), path = require('path');
const E = require('../src/engine.js'), F = require('../src/files.js'), fflate = require('../lib/fflate.js');
const S = (n) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'samples', n)));
const enc = (s) => new TextEncoder().encode(s);
let pass = 0, fail = 0; const show = process.argv.includes('-v');
const ok = (name, cond, more) => { if (cond) { pass++; if (show) console.log('✓', name); } else { fail++; console.log('✗', name, more === undefined ? '' : '\n   ' + String(more).slice(0, 900)); } };
const pdfjs = require('../lib/pdf.min.js'); pdfjs.GlobalWorkerOptions.workerSrc = path.join(__dirname, '../lib/pdf.worker.min.js');
F.setPdf((data) => pdfjs.getDocument({ data, cMapUrl: path.join(__dirname, '../lib/cmaps') + path.sep, cMapPacked: true, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise);
const GONE = ['한가온', '가온입니다', '서도담', '오하늬', '1234-5678', '01012345678', 'gaon', 'Gaon', '센텀중앙로', '1203호', '부경대', '03.15'];

(async () => {
  /* 워드 */
  { const r = await F.readFile('한가온_이력서.docx', S('한가온_이력서.docx')); const v = E.createVault(); const m = E.convertText(r.text, v);
    ok('docx 본문·머리글·표', /지원자 한가온/.test(r.text) && /이름: 한가온/.test(r.text) && /저는 한가온입니다/.test(r.text) && /Redis 캐시/.test(r.text), r.text);
    ok('docx 숨은 정보 보고', ['image', 'comment', 'author'].every((k) => r.report.some((x) => x.k === k)), JSON.stringify(r.report));
    ok('docx 가리기', GONE.every((g) => !m.text.includes(g)), GONE.filter((g) => m.text.includes(g)) + '\n' + m.text);
    ok('docx 내용 보존', ['Redis 캐시로 조회 성능을 1,200ms에서 180ms로', '지원동기는 귀사의', '결제 서비스', '컴퓨터공학과 졸업', '3.8/4.5'].every((k) => m.text.includes(k)), m.text);
    if (show) console.log(m.text); }
  /* PDF */
  { const r = await F.readFile('이력서_한가온.pdf', S('이력서_한가온.pdf')); const v = E.createVault(); const m = E.convertText(r.text, v);
    ok('pdf 읽기', /한가온/.test(r.text) && /Redis/.test(r.text), r.text); ok('pdf 가리기', GONE.every((g) => !m.text.includes(g)), GONE.filter((g) => m.text.includes(g)) + '\n' + m.text); if (show) console.log(r.text, '\n---\n', m.text, r.report); }
  /* PPT */
  { const r = await F.readFile('포트폴리오.pptx', S('포트폴리오.pptx')); const v = E.createVault(); const m = E.convertText(r.text, v);
    ok('pptx 읽기', /\[1쪽\]/.test(r.text) && /팀장: 서도담/.test(r.text), r.text); ok('pptx 가리기', GONE.every((g) => !m.text.includes(g)), m.text); if (show) console.log(m.text); }
  /* 엑셀 */
  let outBytes, vault;
  { const r = await F.readFile('상담일지_가상.xlsx', S('상담일지_가상.xlsx')); const v = vault = E.createVault();
    ok('xlsx 시트·숨김', r.tables.length === 3 && r.tables[0].hidden.size === 1 && r.tables[2].hiddenSheet && r.tables[0].active, JSON.stringify(r.tables.map((t) => [t.name, t.hidden.size, t.hiddenSheet, t.active])));
    const t = r.tables[0]; ok('xlsx 제목 줄·열 종류', t.header[2] === '이름' && t.types.join() === 'text,sid,name,text,text,cohort,phone,text,staff,text,company', t.header + ' | ' + t.types);
    ok('xlsx 날짜', t.rows[0][0] === '2026-12-14', t.rows[0][0]); ok('xlsx 메모 보고', r.report.some((x) => x.k === 'comment'), JSON.stringify(r.report));
    for (const x of r.tables) E.learnFromTable(v, x.header, x.rows, x.types);
    const out = r.tables.map((x) => ({ name: E.mask(x.name, v).text, header: x.header.map((h) => E.mask(h, v).text), rows: x.rows.map((row) => { const owner = E.ownerOf(v, row, x.types); return row.map((c, i) => E.maskCell(c, x.types[i], v, { owner }).text); }) }));
    outBytes = F.writeXlsx(out); const z = fflate.unzipSync(outBytes); const all = Object.values(z).map((b) => new TextDecoder().decode(b)).join('\n');
    const left = ['한가온', '서도담', '홍길동', '오하늬', '문다온', '1512399', '1512400', '01012345678', '010-9999-8888', '하늬'].filter((x) => all.includes(x)); ok('xlsx 새 파일에 남은 것 없음', !left.length, left);
    ok('xlsx 동명이인', /교육생03/.test(all) && /교육생04/.test(all) && /교육생03와 교육생04를|교육생03과 교육생04를/.test(all), out[0].rows[2]);
    fs.writeFileSync(path.join(__dirname, 'samples/out_상담일지.xlsx'), outBytes); if (show) console.log(out[0].header.join(' | ') + '\n' + out[0].rows.map((x) => x.join(' | ')).join('\n')); }
  /* 되돌리기: 엑셀 */
  { const b = F.restoreFile('out.xlsx', outBytes, vault); const r = await F.readFile('b.xlsx', b.bytes); const t = r.tables[0]; ok('xlsx 되돌리기', t.rows[0][2] === '한가온' && t.rows[1][2] === '서도담' && /한가온 교육생은 서도담과 스터디 중/.test(t.rows[0][9]) && b.count > 10, t.rows[0].join('|') + ' / ' + b.count); }
  /* 되돌리기: 워드(서식 조각이 나뉜 경우) */
  { const v = E.createVault(); const p = E.addPerson(v, { name: '한초롱', role: 'student' }); E.personToken(v, p); const q = E.addPerson(v, { name: '오하늬', role: 'staff' }); E.personToken(v, q);
    const doc = '<?xml version="1.0"?><w:document xmlns:w="x"><w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>교육</w:t></w:r><w:r><w:t>생01는</w:t></w:r><w:r><w:t xml:space="preserve"> 합격했다. A&amp;B </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>컨설턴트01이</w:t></w:r><w:r><w:t xml:space="preserve"> 확인.</w:t></w:r></w:p><w:p><w:r><w:t>교육생 3명</w:t></w:r></w:p></w:body></w:document>';
    const b = F.restoreFile('a.docx', fflate.zipSync({ 'word/document.xml': enc(doc), 'word/media/a.png': new Uint8Array([1, 2, 3]) }), v); const x = new TextDecoder().decode(fflate.unzipSync(b.bytes)['word/document.xml']); const r = await F.readFile('a.docx', b.bytes);
    ok('docx 되돌리기 글자', r.text === '한초롱은 합격했다. A&B 오하늬가 확인.\n교육생 3명', r.text); ok('docx 되돌리기 서식', x.includes('<w:rPr><w:b/></w:rPr><w:t>한초롱</w:t>') && x.includes('<w:i/>') && (x.match(/<w:r>/g) || []).length === 6, x); }
  /* 되돌리기: PPT */
  { const v = E.createVault(); E.personToken(v, E.addPerson(v, { name: '한초롱', role: 'student' })); const doc = '<p:sld xmlns:a="a" xmlns:p="p"><a:p><a:r><a:rPr b="1"/><a:t>교육생01</a:t></a:r><a:r><a:t>의 강점</a:t></a:r></a:p></p:sld>'; const b = F.restoreFile('a.pptx', fflate.zipSync({ 'ppt/slides/slide1.xml': enc(doc) }), v); const x = new TextDecoder().decode(fflate.unzipSync(b.bytes)['ppt/slides/slide1.xml']); ok('pptx 되돌리기', x.includes('<a:t>한초롱</a:t>') && x.includes('<a:t>의 강점</a:t>'), x); }
  /* 한글 hwpx */
  { const sec = '<?xml version="1.0"?><hs:sec xmlns:hp="hp" xmlns:hs="hs"><hp:p id="0"><hp:run charPrIDRef="0"><hp:secPr><hp:pagePr/></hp:secPr></hp:run><hp:run charPrIDRef="1"><hp:t>안녕하세요. 저는 문다온입니다.</hp:t></hp:run></hp:p><hp:p><hp:run><hp:tbl><hp:tr><hp:tc><hp:subList><hp:p><hp:run><hp:t>성명</hp:t></hp:run></hp:p></hp:subList></hp:tc><hp:tc><hp:subList><hp:p><hp:run><hp:t>문다온</hp:t></hp:run></hp:p></hp:subList></hp:tc></hp:tr></hp:tbl><hp:t/></hp:run></hp:p></hs:sec>';
    const b = fflate.zipSync({ mimetype: enc('application/hwp+zip'), 'Contents/section0.xml': enc(sec), 'Contents/content.hpf': enc('<x/>') }); const r = await F.readFile('자소서.hwpx', b); ok('hwpx 읽기', r.text === '안녕하세요. 저는 문다온입니다.\n성명: 문다온', JSON.stringify(r.text)); const v = E.createVault(); ok('hwpx 가리기', !/문다온/.test(E.convertText(r.text, v).text)); }
  /* CSV·카톡 CSV·인코딩 */
  { const r = await F.readFile('명단.csv', enc('\ufeff이름,연락처,메모\n한가온,010-1234-5678,"자소서, 첨삭"\n서도담,010-2222-3333,"줄\n바꿈"\n')); ok('csv', r.kind === 'table' && r.tables[0].types.join() === 'name,phone,text' && r.tables[0].rows[0][2] === '자소서, 첨삭' && r.tables[0].rows[1][2] === '줄\n바꿈', JSON.stringify(r.tables && r.tables[0])); }
  { const r = await F.readFile('KakaoTalk.csv', enc('Date,User,Message\n2026-12-14 15:12:01,"한가온","안녕하세요"\n2026-12-14 15:13:01,"오하늬","가온님 반가워요"\n2026-12-14 15:14:01,"한가온","네"\n')); const v = E.createVault(); const m = E.convertText(r.text, v); ok('카톡 csv', !!m.kakao && !/한가온|가온님|오하늬/.test(m.text), m.text); }
  { const euc = Buffer.from('c0ccb8a72cbfacb6f4c3b30ac8abb1e6b5bf2c3031302d313233342d353637380a', 'hex'); const r = await F.readFile('a.csv', new Uint8Array(euc)); ok('euc-kr csv', r.kind === 'table' && r.tables[0].rows[0][0] === '홍길동', JSON.stringify(r.tables && r.tables[0].rows)); }
  { const r = await F.readFile('명단.xls', enc('<html><body><table border=1><tr><th>성명</th><th>휴대폰</th></tr><tr><td>한가온</td><td>010-1234-5678</td></tr><tr><td>서도담</td><td>010-2222-3333&nbsp;</td></tr></table></body></html>')); ok('무늬만 엑셀(html)', r.kind === 'table' && r.tables[0].types.join() === 'name,phone' && r.tables[0].rows[1][0] === '서도담', JSON.stringify(r)); }
  { const v = E.createVault(); const k = ['12','13','14'].map((d) => `--------------- 2026년 12월 ${d}일 월요일 ---------------\n[한가온] [오후 3:12] ${d}일 이야기\n[오하늬] [오후 3:13] 네 ${d}`).join('\n'); const m = E.convertText(k, v, { from: '2026-12-13', to: '2026-12-13' }); ok('카톡 기간', /13일 이야기/.test(m.text) && !/12일 이야기|14일 이야기/.test(m.text) && m.kakao.days.length === 3 && m.kakao.used === 2, m.text); }
  /* 안내 메시지 */
  const err = async (n, b) => { try { await F.readFile(n, b); return ''; } catch (e) { return e instanceof F.FileError ? e.message : '알 수 없는 오류: ' + e.stack; } };
  ok('사진 안내', /사진/.test(await err('a.png', S('face.png')))); ok('빈 파일', /빈/.test(await err('a.txt', new Uint8Array(0)))); ok('깨진 zip', /압축|깨/.test(await err('a.xlsx', new Uint8Array([0x50, 0x4b, 3, 4, 1, 1, 1, 1]))));
  console.log(`파일 시험 통과 ${pass} / 실패 ${fail}`); process.exitCode = fail ? 1 : 0;
})();
